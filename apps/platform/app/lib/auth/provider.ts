import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { APIError } from "@basis/schema/api";
import { accessTokenClaimsSchema } from "@basis/schema/auth";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import * as oidc from "openid-client";
import { providerFetch } from "@biszmun/storage/provider-fetch";
import { authConfig } from "./config";

export async function provider() {
  const config = authConfig();
  const issuer = new URL(config.issuer);
  try {
    const discovered = await oidc.discovery(
      issuer, config.clientId, { id_token_signed_response_alg: "RS256" },
      oidc.ClientSecretBasic(config.clientSecret), {
        timeout: 5,
        [oidc.customFetch]: (url, options) => providerFetch(url, {
          ...options, body: options.body instanceof Uint8Array ? new Uint8Array(options.body) : options.body,
        }),
        execute: issuer.protocol === "http:" ? [oidc.allowInsecureRequests] : [],
      },
    );
    oidc.enableNonRepudiationChecks(discovered);
    return discovered;
  } catch (error) {
    throw Object.assign(new APIError("provider_unavailable", "The sign-in provider is unavailable. Try again later.", 503), { cause: error });
  }
}

export function invalidToken() {
  return new APIError("invalid_token", "Invalid access token", 401);
}

const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
function jwksFor(jwksUri: string) {
  let value = keySets.get(jwksUri);
  if (!value) {
    value = createRemoteJWKSet(new URL(jwksUri), { timeoutDuration: 5000, [customFetch]: providerFetch });
    keySets.set(jwksUri, value);
  }
  return value;
}

export async function accessClaims(accessToken: string) {
  const config = authConfig();
  const metadata = (await provider()).serverMetadata();
  if (!metadata.jwks_uri) throw invalidToken();
  const keySet = jwksFor(metadata.jwks_uri);
  let payload;
  try {
    ({ payload } = await jwtVerify(accessToken, keySet, {
      algorithms: ["RS256"],
      issuer: config.issuer,
      audience: config.resource,
      typ: "at+jwt",
      requiredClaims: ["sub", "client_id", "scope", "permissions", "iat", "exp", "jti"],
      clockTolerance: 5,
    }));
  } catch (error) {
    if (error instanceof TypeError || (error as { code?: string }).code === "ERR_JWKS_TIMEOUT") {
      throw Object.assign(new APIError("provider_unavailable", "The sign-in provider is unavailable. Try again later.", 503), { cause: error });
    }
    throw invalidToken();
  }
  const parsed = accessTokenClaimsSchema.safeParse(payload);
  if (
    !parsed.success || parsed.data.client_id !== config.clientId ||
    payload.gty === "client_credentials" || parsed.data.iat > Date.now() / 1000 + 5
  ) throw invalidToken();
  if (!parsed.data.scope.split(/\s+/).includes("mun.access")) {
    throw new APIError("insufficient_scope", "The mun.access scope is required.", 403);
  }
  return parsed.data;
}

export function checkAccessTokenHash(idClaims: oidc.IDToken, accessToken: string) {
  if (idClaims.at_hash === undefined) return;
  const expected = createHash("sha256").update(accessToken, "ascii").digest().subarray(0, 16).toString("base64url");
  const supplied = typeof idClaims.at_hash === "string" ? Buffer.from(idClaims.at_hash) : Buffer.alloc(0);
  const actual = Buffer.from(expected);
  if (supplied.length !== actual.length || !timingSafeEqual(supplied, actual)) throw invalidToken();
}

export async function revokeRefreshToken(token: string) {
  try {
    await oidc.tokenRevocation(await provider(), token, { token_type_hint: "refresh_token" });
  } catch {
    // Local logout must still work when the provider is unavailable.
    console.warn("Basis Auth refresh-token revocation could not be completed.");
  }
}

export { oidc };
