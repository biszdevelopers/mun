import "server-only";
import { Pool } from "pg";

const connection = globalThis as typeof globalThis & { munDatabase?: Pool };

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  return connection.munDatabase ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000,
    ...(process.env.DATABASE_SCHEMA ? { options: `-c search_path=${schemaName(process.env.DATABASE_SCHEMA)}` } : {}),
  });
}

export function schemaName(value: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error("Invalid database schema.");
  return value;
}
