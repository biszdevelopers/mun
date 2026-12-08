import "server-only";

import { createHash } from "node:crypto";
import { database } from "@biszmun/storage";
import type { Pool } from "pg";

export function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export type StoredSession = {
  id: string;
  subject: string;
  payload: string;
  accessExpiresAt: number;
  expiresAt: number;
  refreshOwner: string | null;
  refreshUntil: number | null;
};

export class AuthStore {
  constructor(private db: Pool = database()) {}

  async createLogin(id: string, state: string, payload: string, expiresAt: number) {
    await this.db.query('DELETE FROM auth_logins WHERE "expiresAt" <= $1', [Date.now()]);
    await this.db.query('INSERT INTO auth_logins (id, state, payload, "expiresAt") VALUES ($1, $2, $3, $4)', [hash(id), hash(state), payload, expiresAt]);
  }

  async consumeLogin(id: string, state: string): Promise<string | undefined> {
    const result = await this.db.query(
      'DELETE FROM auth_logins WHERE id = $1 AND state = $2 AND "expiresAt" > $3 RETURNING payload',
      [hash(id), hash(state), Date.now()],
    );
    return result.rows[0]?.payload;
  }

  async createSession(session: Omit<StoredSession, "refreshOwner" | "refreshUntil">) {
    await this.db.query('DELETE FROM auth_sessions WHERE "expiresAt" <= $1', [Date.now()]);
    await this.db.query(
      'INSERT INTO auth_sessions (id, subject, payload, "accessExpiresAt", "expiresAt") VALUES ($1, $2, $3, $4, $5)',
      [session.id, session.subject, session.payload, session.accessExpiresAt, session.expiresAt],
    );
  }

  async session(id: string): Promise<StoredSession | undefined> {
    const result = await this.db.query('SELECT * FROM auth_sessions WHERE id = $1 AND "expiresAt" > $2', [id, Date.now()]);
    return result.rows[0];
  }

  async deleteSession(id: string) {
    await this.db.query('DELETE FROM auth_sessions WHERE id = $1', [id]);
  }

  async claimRefresh(id: string, owner: string, expectedPayload: string): Promise<StoredSession | undefined> {
    const result = await this.db.query(`
      UPDATE auth_sessions SET "refreshOwner" = $2, "refreshUntil" = $3
      WHERE id = $1 AND "expiresAt" > $4 AND payload = $5 AND ("refreshOwner" IS NULL OR "refreshUntil" <= $4)
      RETURNING *
    `, [id, owner, Date.now() + 30_000, Date.now(), expectedPayload]);
    return result.rows[0];
  }

  async saveRefresh(id: string, owner: string, payload: string, accessExpiresAt: number) {
    const result = await this.db.query(`
      UPDATE auth_sessions SET payload = $3, "accessExpiresAt" = $4, "refreshOwner" = NULL, "refreshUntil" = NULL
      WHERE id = $1 AND "refreshOwner" = $2 AND "expiresAt" > $5
    `, [id, owner, payload, accessExpiresAt, Date.now()]);
    return result.rowCount === 1;
  }

  async releaseRefresh(id: string, owner: string) {
    await this.db.query('UPDATE auth_sessions SET "refreshOwner" = NULL, "refreshUntil" = NULL WHERE id = $1 AND "refreshOwner" = $2', [id, owner]);
  }

  async close() { await this.db.end(); }
}

export function authStore() { return new AuthStore(); }
