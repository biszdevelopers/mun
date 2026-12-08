import "server-only";

import { database, readLimitedText } from "@biszmun/storage";
import { logServerError } from "@biszmun/storage/logging";
import { parseSettings } from "./schema";

// Match the showcase EVENTS loader: PostgreSQL-held last-good source, conditional
// refresh after five minutes, and local fallback when no remote value is valid.
export async function remoteSettings(url: string) {
  let stored;
  try {
    const db = database();
    stored = (await db.query("SELECT * FROM remote_documents WHERE url=$1", [url])).rows[0];
    if (stored && Date.now() - stored.checked_at.getTime() < 300_000) return parseSettings(stored.body.toString("utf8"));
    const headers: Record<string, string> = {};
    if (stored?.etag) headers["If-None-Match"] = stored.etag;
    if (stored?.last_modified) headers["If-Modified-Since"] = stored.last_modified;
    const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(3000), cache: "no-store" });
    if (response.ok) {
      const source = await readLimitedText(response);
      const settings = parseSettings(source);
      await db.query(`INSERT INTO remote_documents(url,body,etag,last_modified) VALUES($1,$2,$3,$4)
        ON CONFLICT(url) DO UPDATE SET body=$2,etag=$3,last_modified=$4,checked_at=now()`,
      [url, Buffer.from(source), response.headers.get("etag"), response.headers.get("last-modified")]);
      return settings;
    }
    await response.body?.cancel();
    if (response.status !== 304) throw new Error(`HTTP ${response.status}`);
    await db.query("UPDATE remote_documents SET checked_at=now() WHERE url=$1", [url]);
  } catch (error) {
    logServerError(error, { app: "platform", status: 502, errorCode: "remote_asset_unavailable", path: url });
  }
  if (!stored) return undefined;
  try { return parseSettings(stored.body.toString("utf8")); } catch { return undefined; }
}
