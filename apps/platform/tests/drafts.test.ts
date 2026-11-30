import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { database } from "@biszmun/storage";
import { NextRequest } from "next/server";
import { GET as getDraft, PATCH as patchDraft } from "../app/api/applications/[id]/draft/route";
import { GET as getStart, POST as postStart } from "../app/(dashboard)/applications/[id]/start/route";
import { POST as logout } from "../app/api/auth/logout/route";
import { startDraft, saveDraft, readDraft, findDraft } from "../app/lib/drafts/store";
import { guestCookie, guestHash, GUEST_SECONDS } from "../app/lib/drafts/guest";
import { createDemoForms, FORM_ONE_ID, CHAIR_FORM_ID } from "../app/lib/applications/demo";

const databaseUrl = process.env.TEST_DATABASE_URL || "postgresql://mun:mun@localhost:5432/mun";
const schema = `mun_drafts_test_${randomBytes(8).toString("hex")}`;
const admin = new Pool({ connectionString: databaseUrl });
const origin = "http://localhost:3373";
const originalFetch = globalThis.fetch;
let catalog = createDemoForms();
let version = 0;
const context = (id = FORM_ONE_ID) => ({ params: Promise.resolve({ id }) });
function refreshCatalog() { process.env.JSON_SOURCE_FORMS = `https://assets.bisz.dev/drafts-fixture.json?v=${++version}`; }
function request(token?: string, method = "GET", body?: unknown, source = origin) {
  return new NextRequest(`${origin}/api/applications/${FORM_ONE_ID}/draft`, {
    method, headers: { ...(token ? { cookie: `${guestCookie().name}=${token}` } : {}), ...(method !== "GET" ? { origin: source, "Content-Type": "application/json" } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  Object.assign(process.env, { DATABASE_URL: databaseUrl, DATABASE_SCHEMA: schema, APP_URL: origin, FORMS_SYNC: "remote" });
  await database().query(await readFile(new URL("../../../packages/storage/schema.sql", import.meta.url), "utf8"));
  refreshCatalog();
  globalThis.fetch = async () => Response.json(catalog);
});
after(async () => {
  globalThis.fetch = originalFetch;
  await database().end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

test("Start returns 302, creates a hashed guest identity and an in-progress draft", async () => {
  const response = await postStart(request(undefined, "POST"), context());
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), `${origin}/applications/${FORM_ONE_ID}/fill`);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const cookie = response.cookies.get(guestCookie().name)!;
  assert.equal(cookie.value.length, 43);
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/);
  assert.match(response.headers.get("set-cookie")!, /SameSite=lax/i);
  assert.match(response.headers.get("set-cookie")!, new RegExp(`Max-Age=${GUEST_SECONDS}`));
  const stored = (await database().query("SELECT id_hash FROM guest_sessions WHERE id_hash=$1", [guestHash(cookie.value)])).rows[0];
  assert.ok(stored); assert.notEqual(stored.id_hash, cookie.value);
  assert.equal((await readDraft(FORM_ONE_ID, cookie.value)).draft.status, "in_progress");
});

test("GET Start is non-mutating and redirects to details or an existing fill page", async () => {
  const count = async () => (await database().query("SELECT count(*)::int AS count FROM guest_sessions")).rows[0].count;
  const before = await count();
  const response = await getStart(request(), context());
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), `${origin}/applications/${FORM_ONE_ID}`);
  assert.equal(await count(), before);
  const guest = await startDraft(FORM_ONE_ID, undefined);
  assert.equal((await getStart(request(guest.token), context())).headers.get("location"), `${origin}/applications/${FORM_ONE_ID}/fill`);
});

test("concurrent resumes preserve one draft and its answers", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Existing name" }] });
  const results = await Promise.all(Array.from({ length: 4 }, () => startDraft(FORM_ONE_ID, guest.token)));
  assert.ok(results.every(result => result.draft.id === guest.draft.id));
  assert.equal((await readDraft(FORM_ONE_ID, guest.token)).answers[0].value, "Existing name");
});

test("guests and forms are isolated; missing or forged cookies cannot read drafts", async () => {
  const one = await startDraft(FORM_ONE_ID, undefined);
  const two = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, one.token, { answers: [{ fieldId: "full-name", type: "text", value: "Private name" }] });
  assert.deepEqual((await readDraft(FORM_ONE_ID, two.token)).answers, []);
  await assert.rejects(readDraft(CHAIR_FORM_ID, one.token), { status: 404 });
  for (const token of [undefined, "tampered", randomBytes(32).toString("base64url")]) assert.equal((await getDraft(request(token), context())).status, 401);
});

test("saves validate types, allow incomplete drafts and patch without replacing answers", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "" }, { fieldId: "grade", type: "number", value: 0 }] });
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "grade", type: "number", value: 11.5 }] });
  const data = await readDraft(FORM_ONE_ID, guest.token);
  assert.equal(data.answers.find(a => a.fieldId === "full-name")?.value, "");
  assert.equal(data.answers.find(a => a.fieldId === "grade")?.value, 11.5);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "grade", type: "number", value: null }] });
  assert.equal((await readDraft(FORM_ONE_ID, guest.token)).answers.find(a => a.fieldId === "grade")?.value, null);
  for (const answer of [{ fieldId: "grade", type: "number", value: "eleven" }, { fieldId: "grade", type: "number", value: Infinity }, { fieldId: "name", type: "select", value: "x" }]) await assert.rejects(saveDraft(FORM_ONE_ID, guest.token, { answers: [answer] }));
});

test("field removal, stale editors and type changes do not erase old answers", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Original" }] });
  catalog[FORM_ONE_ID].questions = catalog[FORM_ONE_ID].questions.filter(q => q.id !== "full-name"); refreshCatalog();
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Last edit before removal" }, { fieldId: "grade", type: "number", value: 12 }] });
  assert.equal((await readDraft(FORM_ONE_ID, guest.token)).answers.find(a => a.fieldId === "full-name")?.value, "Last edit before removal");
  catalog[FORM_ONE_ID].questions.push({ id: "full-name", type: "number", title: "Changed type" }); refreshCatalog();
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "number", value: 42 }] });
  catalog = createDemoForms(); refreshCatalog();
  const answers = (await readDraft(FORM_ONE_ID, guest.token)).answers;
  assert.equal(answers.find(a => a.fieldId === "full-name" && a.type === "text")?.value, "Last edit before removal");
  assert.equal(answers.find(a => a.fieldId === "full-name" && a.type === "number")?.value, 42);
});

test("expired guests lose access; a new start replaces the cookie without deleting old data", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Retained" }] });
  await database().query("UPDATE guest_sessions SET expires_at=now()-interval '1 second' WHERE id_hash=$1", [guestHash(guest.token)]);
  assert.equal(await findDraft(FORM_ONE_ID, guest.token), null);
  assert.equal((await getDraft(request(guest.token), context())).status, 401);
  assert.notEqual((await startDraft(FORM_ONE_ID, guest.token)).token, guest.token);
  assert.equal((await database().query("SELECT text_value FROM draft_answers WHERE draft_id=$1", [guest.draft.id])).rows[0].text_value, "Retained");
});

test("draft reads renew the cookie and session, with UTC timestamps", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await database().query("UPDATE guest_sessions SET expires_at=now()+interval '1 minute' WHERE id_hash=$1", [guestHash(guest.token)]);
  const response = await getDraft(request(guest.token), context());
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie")!, new RegExp(`Max-Age=${GUEST_SECONDS}`));
  assert.match((await response.json()).draft.updatedAt, /Z$/);
  assert.ok((await database().query("SELECT expires_at>now()+interval '29 days' AS renewed FROM guest_sessions WHERE id_hash=$1", [guestHash(guest.token)])).rows[0].renewed);
});

test("closed drafts remain readable but starting and saving are blocked", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Before close" }] });
  catalog[FORM_ONE_ID].close = Math.floor(Date.now() / 1000) - 1; refreshCatalog();
  try {
    const data = await readDraft(FORM_ONE_ID, guest.token);
    assert.equal(data.readOnly, true); assert.equal(data.answers[0].value, "Before close");
    await assert.rejects(startDraft(FORM_ONE_ID, guest.token), { status: 403 });
    await assert.rejects(saveDraft(FORM_ONE_ID, guest.token, { answers: [] }), { status: 403 });
  } finally { catalog = createDemoForms(); refreshCatalog(); }
});

test("write APIs enforce Origin and canonical errors; invalid IDs return 404", async () => {
  assert.equal((await postStart(request(undefined, "POST", undefined, "https://other.test"), context())).status, 403);
  const guest = await startDraft(FORM_ONE_ID, undefined);
  assert.equal((await patchDraft(request(guest.token, "PATCH", { answers: [] }, "https://other.test"), context())).status, 403);
  const invalid = await patchDraft(request(guest.token, "PATCH", { answers: [{ fieldId: "x", type: "number", value: "wrong" }] }), context());
  assert.equal(invalid.status, 400); assert.equal((await invalid.json()).error, "invalid_draft");
  const saved = await patchDraft(request(guest.token, "PATCH", { answers: [] }), context());
  assert.equal(saved.status, 200); assert.match((await saved.json()).savedAt, /Z$/);
  assert.equal((await getDraft(request(guest.token), context("invalid"))).status, 404);
});

test("Basis logout leaves the guest cookie and draft intact", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  const response = await logout(request(guest.token, "POST"));
  assert.equal(response.status, 200); assert.ok(!response.headers.get("set-cookie")?.includes(guestCookie().name));
  assert.ok(await findDraft(FORM_ONE_ID, guest.token));
});

test("HTTPS uses a secure host-only guest cookie", () => {
  process.env.APP_URL = "https://my.biszmun.org";
  try { assert.equal(guestCookie().name, "__Host-mybiszmun_guest"); assert.equal(guestCookie().options.secure, true); }
  finally { process.env.APP_URL = origin; }
});
