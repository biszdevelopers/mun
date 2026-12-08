import { readFile } from "node:fs/promises";
import { Pool } from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await db.connect();
try {
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('biszmun_schema_migration'))");
  await client.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  await client.query('COMMIT');
  console.log('PostgreSQL schema is ready.');
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally { client.release(); await db.end(); }
