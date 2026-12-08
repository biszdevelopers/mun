import "server-only";

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { APIError } from "@basis/schema/api";

export const SESSION_SECONDS = 60 * 60;
export const LOGIN_SECONDS = 10 * 60;

function configuredUrl(value: string): URL {
  const url = new URL(value);
  if (
    url.username || url.password || url.search || url.hash ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost"))
  ) {
    throw new APIError("auth_not_configured", "Authentication is not configured.", 503);
  }
  return url;
}

export function appOrigin() {
  return configuredUrl(
    process.env.APP_URL ||
    (process.env.NODE_ENV === "production" ? "https://my.biszmun.org" : "http://localhost:3373"),
  ).origin;
}

export function cookieSettings() {
  const secure = appOrigin().startsWith("https:");
  const prefix = secure ? "__Host-" : "";
  return {
    session: `${prefix}mybiszmun_session`,
    login: `${prefix}mybiszmun_login`,
    options: { httpOnly: true, secure, sameSite: "lax" as const, path: "/" },
  };
}

const derivedKeys = new Map<string, { signingKey: Buffer; encryptionKey: Buffer }>();
function deriveKeys(secret: string) {
  const cached = derivedKeys.get(secret);
  if (cached) return cached;
  const key = Buffer.from(secret, "base64url");
  if (key.length !== 32) {
    throw new APIError("auth_not_configured", "Authentication is not configured.", 503);
  }
  const value = {
    signingKey: Buffer.from(hkdfSync("sha256", key, "", "mybiszmun-session", 32)),
    encryptionKey: Buffer.from(hkdfSync("sha256", key, "", "mybiszmun-token-storage", 32)),
  };
  derivedKeys.set(secret, value);
  return value;
}

export function authConfig() {
  const issuer = process.env.BASIS_AUTH_ISSUER;
  const clientId = process.env.BASIS_AUTH_CLIENT_ID;
  const clientSecret = process.env.BASIS_AUTH_CLIENT_SECRET;
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!issuer || !clientId || !clientSecret || !secret) {
    throw new APIError("auth_not_configured", "Authentication is not configured.", 503);
  }
  const { signingKey, encryptionKey } = deriveKeys(secret);
  const scope = process.env.BASIS_AUTH_SCOPES || "openid profile email offline_access mun.access";
  const scopes = new Set(scope.split(/\s+/));
  if (!["openid", "offline_access", "mun.access"].every((value) => scopes.has(value))) {
    throw new APIError("auth_not_configured", "Authentication is not configured.", 503);
  }
  return {
    issuer: configuredUrl(issuer).href.replace(/\/$/, ""),
    clientId,
    clientSecret,
    resource: process.env.BASIS_AUTH_RESOURCE || "urn:basis:api:mun",
    scope,
    origin: appOrigin(),
    redirectUri: `${appOrigin()}/api/auth/callback`,
    signingKey,
    encryptionKey,
  };
}

export function encrypt(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", authConfig().encryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

export function decrypt<T>(value: string): T {
  const bytes = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", authConfig().encryptionKey, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
}
