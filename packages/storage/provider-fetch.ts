import "server-only";
import { database, readLimitedBytes } from "./index";

// Public discovery/JWKS documents live in PostgreSQL, never a process cache.
// Requests carrying credentials and token exchanges always go to the provider.
export const providerFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : undefined;
  const url = request ? request.url : String(input);
  const method = (init?.method || request?.method || "GET").toUpperCase();
  const headers = new Headers(request?.headers);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  if (method !== "GET" || headers.has("authorization")) {
    return fetch(input, init);
  }
  const db = database();
  const stored = (await db.query(
    "SELECT body, content_type FROM remote_documents WHERE url=$1 AND checked_at > now() - interval '5 minutes'", [url],
  )).rows[0];
  if (stored) return new Response(stored.body, { headers: { "Content-Type": stored.content_type || "application/json" } });
  const response = await fetch(input, { ...init, cache: "no-store" });
  if (response.status !== 200) return response;
  const body = await readLimitedBytes(response);
  await db.query(`INSERT INTO remote_documents(url,body,content_type) VALUES($1,$2,$3)
    ON CONFLICT(url) DO UPDATE SET body=$2,content_type=$3,checked_at=now()`,
  [url, body, response.headers.get("content-type")]);
  return new Response(body, { headers: response.headers });
};
