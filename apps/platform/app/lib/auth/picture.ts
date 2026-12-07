import "server-only";

import { createHash } from "node:crypto";
import { database } from "@biszmun/storage";
import { APIError } from "@basis/schema/api";
import { authConfig } from "./config";
import type { SessionUser } from "./session";

const maxBytes = 5 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

async function fetchPicture(user: Pick<SessionUser, "id" | "picture">) {
  const inline = user.picture?.match(/^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/);
  if (inline && imageTypes.has(inline[1]) && inline[2].length <= Math.ceil(maxBytes * 4 / 3) + 4) {
    const bytes = Buffer.from(inline[2], "base64");
    if (bytes.length && bytes.length <= maxBytes) return { bytes: new Uint8Array(bytes), type: inline[1] };
  }
  // Honor Basis-hosted picture links without fetching arbitrary external URLs.
  const url = new URL(`/api/picture/${encodeURIComponent(user.id)}`, authConfig().issuer);
  if (user.picture) {
    try {
      const provided = new URL(user.picture, authConfig().issuer);
      if (provided.origin === url.origin && ["http:", "https:"].includes(provided.protocol)) url.href = provided.href;
    } catch { /* Older sessions use the default endpoint. */ }
  }
  let response: Response;
  try {
    response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000), cache: "no-store" });
  } catch (error) {
    throw Object.assign(new APIError("picture_unavailable", "The profile picture is unavailable.", 502), { cause: error });
  }
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!response.ok || !type || !imageTypes.has(type) || Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw Object.assign(new APIError("picture_unavailable", "The profile picture is unavailable.", response.status === 404 ? 404 : 502), {
      cause: new Error(`Profile picture request failed (HTTP ${response.status}, content type: ${type || "missing"}).`),
    });
  }
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new APIError("picture_unavailable", "The profile picture is unavailable.", 502);
      }
      chunks.push(value);
    }
  }
  if (!size) throw new APIError("picture_unavailable", "The profile picture is unavailable.", 404);
  return { bytes: new Uint8Array(Buffer.concat(chunks)), type };
}

const pending = new Map<string, Promise<{ bytes: Uint8Array; type: string }>>();

export function profilePicture(user: Pick<SessionUser, "id" | "picture">) {
  const issuer = authConfig().issuer;
  const source = createHash("sha256").update(user.picture || "default").digest("hex");
  const key = `${issuer}:${user.id}:${source}`;
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  const task = loadPicture(user, issuer, source).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

// Concurrent requests in this process share one download. Across processes a
// duplicate download is possible but bounded; the advisory lock only guards the
// short database write, never the network fetch.
async function loadPicture(user: Pick<SessionUser, "id" | "picture">, issuer: string, source: string) {
  const read = async () => (await database().query(
    "SELECT image, content_type, updated_at FROM profile_pictures WHERE issuer=$1 AND subject=$2 AND source=$3",
    [issuer, user.id, source],
  )).rows[0];
  const cached = await read();
  if (cached && Date.now() - cached.updated_at.getTime() < 3600_000) {
    return { bytes: new Uint8Array(cached.image), type: cached.content_type as string };
  }
  let picture;
  try { picture = await fetchPicture(user); }
  catch (error) {
    if (!cached) throw error;
    return { bytes: new Uint8Array(cached.image), type: cached.content_type as string };
  }
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    // Different app processes must not store the same picture concurrently.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`picture:${issuer}:${user.id}`]);
    const stored = (await client.query(
      "SELECT image, content_type, updated_at FROM profile_pictures WHERE issuer=$1 AND subject=$2 AND source=$3",
      [issuer, user.id, source],
    )).rows[0];
    if (stored && Date.now() - stored.updated_at.getTime() < 3600_000) {
      await client.query("COMMIT");
      return { bytes: new Uint8Array(stored.image), type: stored.content_type as string };
    }
    await client.query(`INSERT INTO profile_pictures(issuer,subject,source,content_type,image) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(issuer,subject) DO UPDATE SET source=$3,content_type=$4,image=$5,updated_at=now()`,
    [issuer, user.id, source, picture.type, Buffer.from(picture.bytes)]);
    await client.query("COMMIT");
    return picture;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
