import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { APIError } from "@basis/schema/api";
import { jwtVerify, SignJWT } from "jose";
import { authConfig, decrypt, encrypt, LOGIN_SECONDS, SESSION_SECONDS } from "./config";
import { accessClaims, checkAccessTokenHash, invalidToken, oidc, provider, revokeRefreshToken } from "./provider";
import { authStore, hash } from "./store";

export type SessionUser = { id: string; name?: string; email?: string; picture?: string; permissions: string[] };
export type Session = { user: SessionUser; expiresAt: string };
type Login = { state: string; nonce: string; verifier: string };
type SessionPayload = { accessToken: string; refreshToken: string; user: Omit<SessionUser, "permissions"> };

export async function startLogin() {
  const config = authConfig();
  const discovered = await provider();
  const id = randomBytes(32).toString("base64url");
  const login: Login = {
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    verifier: oidc.randomPKCECodeVerifier(),
  };
  const url = oidc.buildAuthorizationUrl(discovered, {
    response_type: "code",
    redirect_uri: config.redirectUri,
    scope: config.scope,
    resource: config.resource,
    state: login.state,
    nonce: login.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier),
    code_challenge_method: "S256",
  });
  await authStore().createLogin(id, login.state, encrypt(login), Date.now() + LOGIN_SECONDS * 1000);
  return { id, url };
}

async function sessionId(cookie: string | undefined) {
  if (!cookie) return undefined;
  const config = authConfig();
  try {
    const { payload } = await jwtVerify(cookie, config.signingKey, {
      algorithms: ["HS256"],
      issuer: config.origin,
      audience: "mybiszmun-session",
      requiredClaims: ["jti", "iat", "exp"],
      maxTokenAge: SESSION_SECONDS,
    });
    if (
      typeof payload.jti !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(payload.jti) ||
      payload.exp! - payload.iat! > SESSION_SECONDS
    ) return undefined;
    return hash(payload.jti);
  } catch {
    return undefined;
  }
}

export async function completeLogin(id: string | undefined, callback: URL, oldCookie?: string) {
  const state = callback.searchParams.get("state");
  if (!id || !state || callback.searchParams.getAll("state").length !== 1) {
    throw new APIError("invalid_login_state", "This sign-in attempt is invalid or expired. Start sign-in again.", 400);
  }
  const stored = await authStore().consumeLogin(id, state);
  if (!stored) throw new APIError("invalid_login_state", "This sign-in attempt is invalid or expired. Start sign-in again.", 400);
  let login: Login;
  try { login = decrypt<Login>(stored); }
  catch { throw new APIError("invalid_login_state", "This sign-in attempt is invalid or expired. Start sign-in again.", 400); }
  if (callback.searchParams.has("error")) {
    throw new APIError("access_denied", "Sign-in was cancelled or denied.", 400);
  }
  const config = authConfig();
  const url = new URL(config.redirectUri);
  url.search = callback.search;
  let tokens;
  try {
    tokens = await oidc.authorizationCodeGrant(await provider(), url, {
      expectedState: login.state,
      expectedNonce: login.nonce,
      pkceCodeVerifier: login.verifier,
      idTokenExpected: true,
    });
  } catch (error) {
    if (error instanceof APIError) throw error;
    throw new APIError("authentication_failed", "Sign-in could not be completed. Start sign-in again.", 400);
  }
  const identity = tokens.claims();
  if (!identity || !tokens.refresh_token || tokens.token_type.toLowerCase() !== "bearer") throw invalidToken();
  checkAccessTokenHash(identity, tokens.access_token);
  const claims = await accessClaims(tokens.access_token);
  if (identity.sub !== claims.sub) throw invalidToken();
  const payload: SessionPayload = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    user: {
      id: identity.sub,
      ...(typeof identity.name === "string" ? { name: identity.name } : {}),
      ...(typeof identity.email === "string" ? { email: identity.email } : {}),
      ...(typeof identity.picture === "string" ? { picture: identity.picture } : {}),
    },
  };
  const identifier = randomBytes(32).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + SESSION_SECONDS;
  const cookie = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(config.origin)
    .setAudience("mybiszmun-session")
    .setJti(identifier)
    .setIssuedAt(now)
    .setExpirationTime(expiresAt)
    .sign(config.signingKey);
  await authStore().createSession({
    id: hash(identifier),
    subject: identity.sub,
    payload: encrypt(payload),
    accessExpiresAt: claims.exp * 1000,
    expiresAt: expiresAt * 1000,
  });
  const previous = await sessionId(oldCookie);
  if (previous) {
    const old = await authStore().session(previous);
    await authStore().deleteSession(previous);
    if (old) await revokeRefreshToken(decrypt<SessionPayload>(old.payload).refreshToken);
  }
  return cookie;
}

export async function getSession(cookie: string | undefined, forceRefresh = false): Promise<Session | null> {
  const id = await sessionId(cookie);
  if (!id) return null;
  const store = authStore();
  const deadline = Date.now() + 10_000;
  let wait = 50;
  while (Date.now() < deadline) {
    const stored = await store.session(id);
    if (!stored) return null;
    if (stored.refreshOwner && stored.refreshUntil! > Date.now()) {
      forceRefresh = false;
      await delay(wait);
      wait = Math.min(wait * 2, 1000);
      continue;
    }
    let payload: SessionPayload;
    try { payload = decrypt<SessionPayload>(stored.payload); }
    catch { await store.deleteSession(id); return null; }
    if (forceRefresh || stored.accessExpiresAt <= Date.now() + 30_000) {
      const owner = randomUUID();
      if (!await store.claimRefresh(id, owner, stored.payload)) {
        forceRefresh = false;
        continue;
      }
      try {
        const tokens = await oidc.refreshTokenGrant(await provider(), payload.refreshToken, {
          resource: authConfig().resource,
        });
        if (!tokens.refresh_token || tokens.token_type.toLowerCase() !== "bearer") throw invalidToken();
        const claims = await accessClaims(tokens.access_token);
        if (claims.sub !== stored.subject) throw invalidToken();
        const updated = { ...payload, accessToken: tokens.access_token, refreshToken: tokens.refresh_token };
        if (!await store.saveRefresh(id, owner, encrypt(updated), claims.exp * 1000)) {
          await revokeRefreshToken(tokens.refresh_token);
          return null;
        }
        return {
          user: { ...updated.user, permissions: claims.permissions },
          expiresAt: new Date(stored.expiresAt).toISOString(),
        };
      } catch (error) {
        if (error instanceof APIError && error.status === 403) {
          await store.deleteSession(id);
          throw error;
        }
        if ((error as { error?: string }).error === "invalid_grant" ||
            error instanceof APIError && error.status === 401) {
          await store.deleteSession(id);
          return null;
        }
        throw Object.assign(new APIError("provider_unavailable", "The sign-in provider is unavailable. Try again later.", 503), { cause: error });
      } finally {
        await store.releaseRefresh(id, owner);
      }
    }
    try {
      const claims = await accessClaims(payload.accessToken);
      if (claims.sub !== stored.subject) throw invalidToken();
      return { user: { ...payload.user, permissions: claims.permissions }, expiresAt: new Date(stored.expiresAt).toISOString() };
    } catch (error) {
      if (error instanceof APIError && error.status === 401) {
        await store.deleteSession(id);
        return null;
      }
      if (error instanceof APIError && error.status === 403) await store.deleteSession(id);
      throw error;
    }
  }
  throw new APIError("session_busy", "The session is being refreshed. Try again shortly.", 503);
}

export async function endSession(cookie: string | undefined) {
  const id = await sessionId(cookie);
  if (!id) return;
  const stored = await authStore().session(id);
  await authStore().deleteSession(id);
  if (stored) {
    try { await revokeRefreshToken(decrypt<SessionPayload>(stored.payload).refreshToken); }
    catch { /* The local session is already gone; nothing else can be revoked. */ }
  }
}

// The one-hour app session authorizes its own profile image without a network
// round trip to refresh or revalidate provider tokens on every image request.
export async function pictureUser(cookie: string | undefined) {
  const id = await sessionId(cookie);
  if (!id) return null;
  const stored = await authStore().session(id);
  if (!stored) return null;
  try { return decrypt<SessionPayload>(stored.payload).user; }
  catch { await authStore().deleteSession(id); return null; }
}
