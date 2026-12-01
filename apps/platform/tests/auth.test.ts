import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { database } from "@biszmun/storage";
import { decodeJwt, SignJWT } from "jose";
import { NextRequest } from "next/server";
import { GET as login } from "../app/api/auth/login/route";
import { GET as callback } from "../app/api/auth/callback/route";
import { GET as sessionEndpoint } from "../app/api/auth/session/route";
import { POST as refreshEndpoint } from "../app/api/auth/refresh/route";
import { POST as logoutEndpoint } from "../app/api/auth/logout/route";
import { GET as pictureEndpoint } from "../app/api/auth/picture/route";
import { authConfig, cookieSettings } from "../app/lib/auth/config";
import { completeLogin, endSession, getSession } from "../app/lib/auth/session";
import { AuthStore, authStore, hash } from "../app/lib/auth/store";
import { FORM_ONE_ID } from "../app/lib/applications/demo";
import { createDraftTestForms as createDemoForms } from "./draft-fixtures";
import { startDraft, readDraft, saveDraft, findDraft, submitDraft, undoSubmission } from "../app/lib/drafts/store";
import { POST as startApplication } from "../app/(dashboard)/applications/[id]/start/route";
import { GET as readApplication, PATCH as saveApplication } from "../app/api/applications/[id]/draft/route";
import { guestCookie, guestHash } from "../app/lib/drafts/guest";
import { clientId, clientSecret, mockProvider, profilePng, resource, scopes, type Variant } from "./mock-provider";

const databaseUrl = process.env.TEST_DATABASE_URL || "postgresql://mun:mun@localhost:5432/mun";
const schema = `mun_test_${randomBytes(8).toString("hex")}`;
const admin = new Pool({ connectionString: databaseUrl });
const origin = "http://localhost:3373";
let mock: Awaited<ReturnType<typeof mockProvider>>;

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  mock = await mockProvider();
  Object.assign(process.env, {
    APP_URL: origin, BASIS_AUTH_ISSUER: mock.state.issuer, BASIS_AUTH_CLIENT_ID: clientId,
    BASIS_AUTH_CLIENT_SECRET: clientSecret, BASIS_AUTH_RESOURCE: resource, BASIS_AUTH_SCOPES: scopes,
    AUTH_SESSION_SECRET: randomBytes(32).toString("base64url"), DATABASE_URL: databaseUrl, DATABASE_SCHEMA: schema,
  });
  await database().query(await readFile(new URL("../../../packages/storage/schema.sql", import.meta.url), "utf8"));
});

after(async () => {
  await mock.close();
  await database().end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

async function begin(variant: Variant = "valid") {
  const response = await login(new NextRequest(`${origin}/api/auth/login`));
  assert.equal(response.status, 302);
  const url = new URL(response.headers.get("location")!);
  const id = response.cookies.get(cookieSettings().login)!.value;
  const code = mock.authorize(url, variant);
  const callbackUrl = new URL(`${origin}/api/auth/callback`);
  callbackUrl.searchParams.set("code", code);
  callbackUrl.searchParams.set("state", url.searchParams.get("state")!);
  return { response, url, id, callbackUrl };
}

function request(path: string, cookie?: string, method = "GET", requestOrigin = origin) {
  return new NextRequest(`${origin}/api/auth/${path}`, {
    method, headers: {
      ...(cookie ? { cookie: `${cookieSettings().session}=${cookie}` } : {}),
      ...(method === "POST" ? { origin: requestOrigin } : {}),
    },
  });
}

async function signedIn(variant: Variant = "valid") {
  const pending = await begin(variant);
  return completeLogin(pending.id, pending.callbackUrl);
}

test("member forms require a valid Basis session to start, read and save", async () => {
  const cookie = await signedIn();
  const original = { FORMS_SYNC: process.env.FORMS_SYNC, JSON_SOURCE_FORMS: process.env.JSON_SOURCE_FORMS };
  const fetch = globalThis.fetch;
  const url = "https://assets.bisz.dev/member-test.json";
  const catalog = createDemoForms();
  catalog[FORM_ONE_ID].eligibility = "member";
  Object.assign(process.env, { FORMS_SYNC: "remote", JSON_SOURCE_FORMS: url });
  globalThis.fetch = async (input, init) => String(input) === url ? Response.json(catalog) : fetch(input, init);
  const context = { params: Promise.resolve({ id: FORM_ONE_ID }) };
  function draftRequest(method: string, guest?: string, session?: string) {
    return new NextRequest(`${origin}/api/applications/${FORM_ONE_ID}/draft`, {
      method,
      headers: {
        origin, "Content-Type": "application/json",
        cookie: [guest && `${guestCookie().name}=${guest}`, session && `${cookieSettings().session}=${session}`].filter(Boolean).join("; "),
      },
      ...(method === "PATCH" ? { body: JSON.stringify({ answers: [] }) } : {}),
    });
  }
  try {
    assert.equal((await startApplication(draftRequest("POST"), context)).status, 401);
    await assert.rejects(startDraft(FORM_ONE_ID, undefined, "forged"), { status: 401 });
    const started = await startApplication(draftRequest("POST", undefined, cookie), context);
    assert.equal(started.status, 302);
    const guest = started.cookies.get(guestCookie().name)!.value;
    assert.equal((await readApplication(draftRequest("GET", guest), context)).status, 401);
    assert.equal((await saveApplication(draftRequest("PATCH", guest), context)).status, 401);
    assert.equal((await readApplication(draftRequest("GET", guest, cookie), context)).status, 200);
    assert.equal((await saveApplication(draftRequest("PATCH", guest, cookie), context)).status, 200);
    await endSession(cookie);
    await assert.rejects(readDraft(FORM_ONE_ID, guest, cookie), { status: 401 });
    await assert.rejects(saveDraft(FORM_ONE_ID, guest, { answers: [] }, cookie), { status: 401 });
  } finally {
    globalThis.fetch = fetch;
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("drafts prefer the account, claim guest fallbacks, and survive missing browser cookies", async () => {
  const original = { FORMS_SYNC: process.env.FORMS_SYNC, JSON_SOURCE_FORMS: process.env.JSON_SOURCE_FORMS };
  const fetch = globalThis.fetch;
  const formId = randomUUID();
  const newFormId = randomUUID();
  const raceFormId = randomUUID();
  const url = `https://assets.bisz.dev/${formId}.json`;
  const form = createDemoForms()[FORM_ONE_ID];
  Object.assign(process.env, { FORMS_SYNC: "remote", JSON_SOURCE_FORMS: url });
  globalThis.fetch = async (input, init) => String(input) === url
    ? Response.json({ [formId]: form, [newFormId]: form, [raceFormId]: form }) : fetch(input, init);
  const context = { params: Promise.resolve({ id: formId }) };
  const answer = (value: string) => ({ answers: [{ fieldId: "full-name", type: "text", value }] });
  try {
    const guest = await startDraft(formId, undefined);
    await saveDraft(formId, guest.token, answer("Guest answer"));
    const cookie = await signedIn();
    assert.equal((await readDraft(formId, guest.token, cookie)).answers[0].value, "Guest answer");
    assert.equal((await database().query("SELECT user_id FROM application_drafts WHERE id=$1", [guest.draft.id])).rows[0].user_id, "user-1");
    for (const token of [undefined, "forged", randomBytes(32).toString("base64url")]) {
      assert.equal((await findDraft(formId, token, cookie))?.id, guest.draft.id);
      assert.equal((await readDraft(formId, token, cookie)).draft.id, guest.draft.id);
      await saveDraft(formId, token, answer("Account answer"), cookie);
    }
    const apiRequest = (method: string) => new NextRequest(`${origin}/api/applications/${formId}/draft`, {
      method, headers: { origin, cookie: `${cookieSettings().session}=${cookie}`, "Content-Type": "application/json" },
      ...(method === "PATCH" ? { body: JSON.stringify(answer("API answer")) } : {}),
    });
    assert.equal((await saveApplication(apiRequest("PATCH"), context)).status, 200);
    const read = await readApplication(apiRequest("GET"), context);
    assert.equal(read.status, 200);
    assert.equal((await read.json()).answers[0].value, "API answer");
    assert.equal(read.headers.get("set-cookie"), null);
    assert.equal((await startDraft(formId, undefined, cookie)).draft.id, guest.draft.id);
    await database().query("UPDATE guest_sessions SET expires_at=now()-interval '1 second' WHERE id_hash=$1", [guestHash(guest.token)]);
    assert.equal((await readDraft(formId, guest.token, cookie)).draft.id, guest.draft.id);
    await saveDraft(formId, guest.token, answer("After expiry"), cookie);

    const otherGuest = await startDraft(formId, undefined);
    await saveDraft(formId, otherGuest.token, answer("Separate browser answer"));
    assert.equal((await readDraft(formId, otherGuest.token, cookie)).draft.id, guest.draft.id);
    await saveDraft(formId, otherGuest.token, answer("User wins"), cookie);
    assert.equal((await readDraft(formId, otherGuest.token)).answers[0].value, "Separate browser answer");
    assert.equal((await database().query("SELECT user_id FROM application_drafts WHERE id=$1", [otherGuest.draft.id])).rows[0].user_id, null);
    const starts = await Promise.all(Array.from({ length: 6 }, () => startDraft(newFormId, undefined, cookie)));
    assert.equal(new Set(starts.map(result => result.draft.id)).size, 1);

    mock.state.subject = "user-2";
    const secondCookie = await signedIn();
    mock.state.subject = "user-1";
    const linked = await startDraft(newFormId, starts[0].token, cookie);
    await assert.rejects(readDraft(newFormId, linked.token, secondCookie), { status: 404 });
    const second = await startDraft(newFormId, linked.token, secondCookie);
    assert.notEqual(second.draft.id, linked.draft.id);
    assert.notEqual(second.token, linked.token);
    assert.equal((await findDraft(newFormId, undefined, secondCookie))?.id, second.draft.id);
    assert.equal((await findDraft(newFormId, undefined, cookie))?.id, linked.draft.id);
    await saveDraft(formId, undefined, { answers: [{ fieldId: "email", type: "text", value: "casey@example.test" }] }, cookie);
    assert.equal((await submitDraft(formId, undefined, cookie)).status, "submitted");
    assert.equal((await readDraft(formId, undefined, cookie)).readOnly, true);
    assert.equal((await undoSubmission(formId, undefined, cookie)).status, "in_progress");

    const raceGuest = await startDraft(raceFormId, undefined);
    const claims = await Promise.all([
      startDraft(raceFormId, raceGuest.token, cookie),
      startDraft(raceFormId, raceGuest.token, secondCookie),
    ]);
    assert.notEqual(claims[0].draft.id, claims[1].draft.id);
    assert.equal(claims.filter(result => result.draft.id === raceGuest.draft.id).length, 1);
    await database().query(await readFile(new URL("../../../packages/storage/schema.sql", import.meta.url), "utf8"));
    assert.equal((await readDraft(formId, undefined, cookie)).answers[0].value, "User wins");
  } finally {
    mock.state.subject = "user-1";
    globalThis.fetch = fetch;
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("login requests the configured audience, standard scopes, nonce and S256 PKCE", async () => {
  const { response, url } = await begin();
  assert.equal(url.searchParams.get("client_id"), clientId);
  assert.equal(url.searchParams.get("resource"), resource);
  assert.equal(url.searchParams.get("scope"), scopes);
  assert.equal(url.searchParams.get("redirect_uri"), `${origin}/api/auth/callback`);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  for (const key of ["nonce", "state", "code_challenge"]) assert.ok(url.searchParams.get(key)!.length >= 43);
  assert.ok(!url.href.includes(clientSecret));
  const cookie = response.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=lax/i);
  assert.match(cookie, /Max-Age=600/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("callback requires the matching browser cookie and state before exchanging a code", async () => {
  const pending = await begin();
  const initial = mock.state.exchanges;
  let response = await callback(new NextRequest(pending.callbackUrl));
  assert.equal(response.status, 400);
  const wrong = new URL(pending.callbackUrl);
  wrong.searchParams.set("state", "wrong-state");
  response = await callback(new NextRequest(wrong, { headers: { cookie: `${cookieSettings().login}=${pending.id}` } }));
  assert.equal(response.status, 400);
  assert.equal(mock.state.exchanges, initial);
  const cookie = await completeLogin(pending.id, pending.callbackUrl);
  assert.ok(await getSession(cookie));
  await assert.rejects(completeLogin(pending.id, pending.callbackUrl), { error: "invalid_login_state" });
});

test("callback creates a one-hour signed cookie and returns only safe session information", async () => {
  const pending = await begin();
  const response = await callback(new NextRequest(pending.callbackUrl, {
    headers: { cookie: `${cookieSettings().login}=${pending.id}` },
  }));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), `${origin}/overview`);
  const cookie = response.cookies.get(cookieSettings().session)!.value;
  const claims = decodeJwt(cookie);
  assert.equal(claims.exp! - claims.iat!, 3600);
  assert.equal(Object.keys(claims).sort().join(","), "aud,exp,iat,iss,jti");
  assert.match(response.headers.get("set-cookie")!, /Max-Age=3600/);
  const session = await sessionEndpoint(request("session", cookie));
  assert.equal(session.status, 200);
  assert.equal(session.headers.get("cache-control"), "no-store");
  const body = await session.json();
  assert.equal(body.status, 200);
  assert.equal(body.code, 200);
  assert.equal(body.user.id, "user-1");
  assert.equal(body.user.name, "Casey Delegate");
  assert.deepEqual(body.user.permissions, ["mun.participant"]);
  assert.ok(!JSON.stringify(body).includes("access_token"));
  assert.ok(!JSON.stringify(body).includes("refresh-"));
});

for (const variant of ["nonce", "signature", "issuer", "audience", "type", "client", "scope", "subject", "hash", "expired", "permissions"] as const) {
  test(`rejects invalid provider tokens: ${variant}`, async () => {
    const pending = await begin(variant);
    const response = await callback(new NextRequest(pending.callbackUrl, {
      headers: { cookie: `${cookieSettings().login}=${pending.id}` },
    }));
    assert.equal(response.status, variant === "scope" ? 403 : ["nonce", "signature"].includes(variant) ? 400 : 401);
    assert.ok(!response.cookies.get(cookieSettings().session));
    const body = await response.json();
    assert.ok(body.error && body.error_description);
    assert.ok(!JSON.stringify(body).includes(clientSecret));
  });
}

test("provider cancellation consumes the pending login without exchanging tokens", async () => {
  const pending = await begin();
  pending.callbackUrl.searchParams.delete("code");
  pending.callbackUrl.searchParams.set("error", "access_denied");
  const initial = mock.state.exchanges;
  await assert.rejects(completeLogin(pending.id, pending.callbackUrl), { error: "access_denied" });
  assert.equal(mock.state.exchanges, initial);
  await assert.rejects(completeLogin(pending.id, pending.callbackUrl), { error: "invalid_login_state" });
});

test("expired login transactions cannot exchange an authorization code", async () => {
  const before = mock.state.exchanges;
  await authStore().createLogin("expired-login", "expired-state", "expired-payload", Date.now() - 1);
  const url = new URL(`${origin}/api/auth/callback?state=expired-state&code=unused`);
  await assert.rejects(completeLogin("expired-login", url), { error: "invalid_login_state" });
  assert.equal(mock.state.exchanges, before);
});

test("expired and tampered application JWTs return the canonical 401 response", async () => {
  const cookie = await signedIn();
  const claims = decodeJwt(cookie);
  const expired = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" }).setIssuer(origin).setAudience("mybiszmun-session")
    .setJti(claims.jti!).setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
    .setExpirationTime(Math.floor(Date.now() / 1000) - 3600).sign(authConfig().signingKey);
  const forged = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" }).setIssuer(origin).setAudience("mybiszmun-session")
    .setJti(claims.jti!).setIssuedAt().setExpirationTime("1h").sign(randomBytes(32));
  for (const value of [undefined, expired, forged]) {
    const response = await sessionEndpoint(request("session", value));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("www-authenticate"), 'Bearer error="invalid_token"');
    assert.deepEqual(await response.json(), { status: 401, code: 401, error: "invalid_token", error_description: "Invalid access token" });
  }
});

test("tokens persist encrypted across store connections", async () => {
  const cookie = await signedIn();
  const other = new AuthStore(new Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` }));
  try {
    const stored = await other.session(hash(decodeJwt(cookie).jti!));
    assert.ok(stored);
    assert.ok(!stored.payload.includes("refresh-"));
  } finally { await other.close(); }
  const bytes = (await database().query("SELECT payload FROM auth_sessions")).rows.map(row => row.payload).join(" ");
  for (const token of mock.state.issuedRefreshTokens) assert.ok(!bytes.includes(token));
});

test("near-expiry access tokens refresh without extending the one-hour application session", async () => {
  const cookie = await signedIn("near-expiry");
  const initial = mock.state.refreshes;
  const session = await getSession(cookie);
  assert.ok(session);
  assert.equal(mock.state.refreshes, initial + 1);
  assert.equal(Date.parse(session.expiresAt) / 1000, decodeJwt(cookie).exp);
});

test("concurrent refreshes rotate the provider token only once", async () => {
  const cookie = await signedIn();
  const initial = mock.state.refreshes;
  mock.state.refreshDelay = 75;
  try {
    const sessions = await Promise.all(Array.from({ length: 4 }, () => getSession(cookie, true)));
    assert.ok(sessions.every(Boolean));
    assert.equal(mock.state.refreshes, initial + 1);
  } finally { mock.state.refreshDelay = 0; }
});

test("a short-lived replacement token does not cause a refresh loop in one request", async () => {
  const cookie = await signedIn();
  const before = mock.state.refreshes;
  mock.state.shortRefresh = true;
  try {
    assert.ok(await getSession(cookie, true));
    assert.equal(mock.state.refreshes, before + 1);
  } finally { mock.state.shortRefresh = false; }
});

test("invalid_grant clears the local session; temporary provider failures preserve it", async () => {
  const cookie = await signedIn();
  mock.state.failRefresh = true;
  try { await assert.rejects(getSession(cookie, true), { status: 503 }); }
  finally { mock.state.failRefresh = false; }
  assert.ok(await getSession(cookie));
  mock.state.rejectRefresh = true;
  try { assert.equal(await getSession(cookie, true), null); }
  finally { mock.state.rejectRefresh = false; }
  assert.equal(await getSession(cookie), null);
});

test("provider 503 responses log the request and original refresh failure without exposing tokens", async (t) => {
  const cookie = await signedIn();
  const log = t.mock.method(console, "error", () => {});
  mock.state.failRefresh = true;
  try {
    const response = await refreshEndpoint(request("refresh", cookie, "POST"));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, "provider_unavailable");
    assert.equal(log.mock.callCount(), 1);
    const output = log.mock.calls[0].arguments[0];
    const entry = JSON.parse(output);
    assert.equal(entry.method, "POST");
    assert.equal(entry.path, "/api/auth/refresh");
    assert.equal(entry.errorCode, "provider_unavailable");
    assert.ok(entry.error.stack);
    assert.ok(entry.error.cause.stack);
    assert.ok(!output.includes(cookie));
    assert.ok(!output.includes(clientSecret));
    for (const token of mock.state.issuedRefreshTokens) assert.ok(!output.includes(token));
  } finally { mock.state.failRefresh = false; }
  assert.ok(await getSession(cookie));
});

test("refresh and logout reject cross-origin POSTs", async () => {
  const cookie = await signedIn();
  const before = mock.state.refreshes;
  for (const handler of [refreshEndpoint, logoutEndpoint]) {
    const response = await handler(request("refresh", cookie, "POST", "https://attacker.example"));
    assert.equal(response.status, 403);
  }
  assert.equal(mock.state.refreshes, before);
  assert.ok(await getSession(cookie));
});

test("logout revokes the refresh token, clears the cookie and invalidates the server session", async () => {
  const cookie = await signedIn();
  const initial = mock.state.revoked.length;
  const response = await logoutEndpoint(request("logout", cookie, "POST"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.equal((await response.json()).authenticated, false);
  assert.match(response.headers.get("set-cookie")!, /Max-Age=0/);
  assert.equal(mock.state.revoked.length, initial + 1);
  assert.equal(await getSession(cookie), null);
});

test("profile pictures require a valid session and are served privately from Basis Auth", async () => {
  assert.equal((await pictureEndpoint(request("picture"))).status, 401);
  const cookie = await signedIn();
  const response = await pictureEndpoint(request("picture", cookie));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("cross-origin-resource-policy"), null);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), profilePng);
});

test("legacy inline Basis profile pictures are supported without a remote fetch", async () => {
  mock.state.picture = `data:image/png;base64,${profilePng.toString("base64")}`;
  try {
    const cookie = await signedIn();
    const before = mock.state.pictureRequests;
    const response = await pictureEndpoint(request("picture", cookie));
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), profilePng);
    assert.equal(mock.state.pictureRequests, before);
  } finally { mock.state.picture = undefined; }
});

test("profile proxy does not fetch an arbitrary URL supplied in the picture claim", async () => {
  mock.state.picture = "https://untrusted.example/other-picture.png";
  try {
    const cookie = await signedIn();
    const before = mock.state.pictureRequests;
    assert.equal((await pictureEndpoint(request("picture", cookie))).status, 200);
    assert.equal(mock.state.pictureRequests, before + 1);
  } finally { mock.state.picture = undefined; }
});

test("a refresh cannot resurrect a session deleted during logout", async () => {
  const cookie = await signedIn();
  const initial = mock.state.refreshes;
  mock.state.refreshDelay = 100;
  try {
    const refreshing = getSession(cookie, true);
    while (mock.state.refreshes === initial) await new Promise((resolve) => setTimeout(resolve, 5));
    await endSession(cookie);
    assert.equal(await refreshing, null);
    assert.equal(await getSession(cookie), null);
  } finally { mock.state.refreshDelay = 0; }
});

test("HTTPS uses Secure, HttpOnly host-only cookie names", () => {
  process.env.APP_URL = "https://my.biszmun.org";
  try {
    const settings = cookieSettings();
    assert.equal(settings.session, "__Host-mybiszmun_session");
    assert.equal(settings.options.secure, true);
    assert.equal(settings.options.httpOnly, true);
    assert.equal(settings.options.path, "/");
  } finally { process.env.APP_URL = origin; }
});


test("repeated and concurrent profile requests reuse PostgreSQL image bytes", async () => {
  await database().query("DELETE FROM profile_pictures");
  const cookie = await signedIn();
  const before = mock.state.pictureRequests;
  const responses = await Promise.all(Array.from({ length: 4 }, () => pictureEndpoint(request("picture", cookie))));
  assert.ok(responses.every(response => response.status === 200));
  assert.equal(mock.state.pictureRequests, before + 1);
  assert.equal((await pictureEndpoint(request("picture", cookie))).status, 200);
  assert.equal(mock.state.pictureRequests, before + 1);
  const stored = (await database().query("SELECT image FROM profile_pictures")).rows[0];
  assert.deepEqual(stored.image, profilePng);
});

test("picture requests do not refresh near-expiry provider tokens", async () => {
  const cookie = await signedIn("near-expiry");
  const before = mock.state.refreshes;
  assert.equal((await pictureEndpoint(request("picture", cookie))).status, 200);
  assert.equal(mock.state.refreshes, before);
});

test("only one concurrent callback consumes a login transaction", async () => {
  const pending = await begin();
  const results = await Promise.allSettled([
    completeLogin(pending.id, pending.callbackUrl), completeLogin(pending.id, pending.callbackUrl),
  ]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected").length, 1);
});
