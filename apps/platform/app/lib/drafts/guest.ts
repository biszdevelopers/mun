import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { database } from "@biszmun/storage";
import type { Pool, PoolClient } from "pg";
import { appOrigin } from "../auth/config";

export const GUEST_SECONDS = 30 * 24 * 60 * 60;
export function guestCookie() {
  const secure = appOrigin().startsWith("https:");
  return {
    name: secure ? "__Host-mybiszmun_guest" : "mybiszmun_guest",
    options: { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: GUEST_SECONDS },
  };
}
export function guestHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

export async function guestId(token: string | undefined, db: Pool | PoolClient = database()) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const result = await db.query("SELECT id_hash FROM guest_sessions WHERE id_hash=$1 AND expires_at>now()", [guestHash(token)]);
  return result.rows[0]?.id_hash as string | undefined ?? null;
}

export async function renewGuest(id: string, db: Pool | PoolClient = database()) {
  const result = await db.query("UPDATE guest_sessions SET expires_at=now()+($2 * interval '1 second') WHERE id_hash=$1 AND expires_at>now() RETURNING id_hash", [id, GUEST_SECONDS]);
  return result.rowCount === 1;
}

export async function ensureGuest(token: string | undefined, db: PoolClient) {
  const id = await guestId(token, db);
  if (id && await renewGuest(id, db)) return { id, token: token! };
  const next = randomBytes(32).toString("base64url");
  const hash = guestHash(next);
  await db.query("INSERT INTO guest_sessions(id_hash,expires_at) VALUES($1,now()+($2 * interval '1 second'))", [hash, GUEST_SECONDS]);
  return { id: hash, token: next };
}
