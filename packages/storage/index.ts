import "server-only";
import { Pool } from "pg";
import { logServerError } from "./logging";

const connection = globalThis as typeof globalThis & { munDatabase?: Pool };

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  if (connection.munDatabase) return connection.munDatabase;
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
    query_timeout: 15_000,
    idle_in_transaction_session_timeout: 15_000,
    application_name: "biszmun",
    ...(process.env.DATABASE_SCHEMA ? { options: `-c search_path=${schemaName(process.env.DATABASE_SCHEMA)}` } : {}),
  });
  // Without a listener an idle-client error would crash the process.
  pool.on("error", (error) => {
    logServerError(error, { app: "platform", status: 503, errorCode: "database_connection" });
  });
  connection.munDatabase = pool;
  return pool;
}

export async function readLimitedBytes(response: Response, maxBytes = 1024 * 1024) {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`Response body exceeds ${maxBytes} bytes.`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export async function readLimitedText(response: Response, maxBytes = 1024 * 1024) {
  return (await readLimitedBytes(response, maxBytes)).toString("utf8");
}

export function schemaName(value: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error("Invalid database schema.");
  return value;
}
