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
import { startDraft, saveDraft, readDraft, findDraft, submitDraft, undoSubmission } from "../app/lib/drafts/store";
import { POST as postSubmission } from "../app/api/applications/[id]/submit/route";
import { POST as postUndo } from "../app/(dashboard)/applications/[id]/undo/route";
import { POST as postPlaces } from "../app/api/applications/[id]/places/[fieldId]/route";
import { guestCookie, guestHash, GUEST_SECONDS } from "../app/lib/drafts/guest";
import { FORM_ONE_ID, CHAIR_FORM_ID } from "../app/lib/applications/demo";
import { createDraftTestForms as createDemoForms } from "./draft-fixtures";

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

test("development Start keeps the accessed host and its draft can be saved", async () => {
  const previous = process.env.NODE_ENV;
  try {
    Object.assign(process.env, { NODE_ENV: "development" });
    const devOrigin = "http://127.0.0.1:3373";
    const response = await postStart(new NextRequest(`${devOrigin}/applications/${FORM_ONE_ID}/start`, {
      method: "POST", headers: { host: "127.0.0.1:3373", origin: devOrigin },
    }), context());
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), `${devOrigin}/applications/${FORM_ONE_ID}/fill`);
    const cookie = response.cookies.get(guestCookie().name)!;
    const saved = await patchDraft(new NextRequest(`${devOrigin}/api/applications/${FORM_ONE_ID}/draft`, {
      method: "PATCH",
      headers: { host: "127.0.0.1:3373", origin: devOrigin, cookie: `${cookie.name}=${cookie.value}`, "Content-Type": "application/json" },
      body: JSON.stringify({ answers: [{ fieldId: "full-name", type: "text", value: "Dev participant" }] }),
    }), context());
    assert.equal(saved.status, 200);
  } finally {
    if (previous === undefined) Reflect.deleteProperty(process.env, "NODE_ENV"); else Object.assign(process.env, { NODE_ENV: previous });
  }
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

test("submission validates active required fields, locks answers and supports configured undo", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await assert.rejects(submitDraft(FORM_ONE_ID, guest.token), { error: "incomplete_application", status: 400, message: "Complete all required fields." });
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [
    { fieldId: "full-name", type: "text", value: "  " },
    { fieldId: "email", type: "text", value: "casey@example.test" },
    { fieldId: "removed-question", type: "text", value: "Keep this answer" },
  ] });
  await assert.rejects(submitDraft(FORM_ONE_ID, guest.token), { error: "incomplete_application" });
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Casey" }] });
  const submitted = await Promise.all([submitDraft(FORM_ONE_ID, guest.token), submitDraft(FORM_ONE_ID, guest.token)]);
  assert.equal(submitted[0].status, "submitted");
  assert.ok(submitted[0].submittedAt);
  assert.equal(submitted[0].submittedAt, submitted[1].submittedAt);
  assert.equal((await readDraft(FORM_ONE_ID, guest.token)).readOnly, true);
  assert.equal((await startDraft(FORM_ONE_ID, guest.token)).draft.status, "submitted");
  await assert.rejects(saveDraft(FORM_ONE_ID, guest.token, { answers: [] }), { error: "application_submitted", status: 403 });
  assert.equal((await undoSubmission(FORM_ONE_ID, guest.token)).status, "in_progress");
  assert.equal((await readDraft(FORM_ONE_ID, guest.token)).readOnly, false);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "full-name", type: "text", value: "Updated Casey" }] });
  const resubmitted = await submitDraft(FORM_ONE_ID, guest.token);
  assert.equal(resubmitted.status, "submitted");
  assert.ok((await readDraft(FORM_ONE_ID, guest.token)).answers.some(answer => answer.fieldId === "removed-question" && answer.value === "Keep this answer"));
  const stranger = await startDraft(FORM_ONE_ID, undefined);
  await assert.rejects(undoSubmission(FORM_ONE_ID, undefined), { status: 404 });
  assert.equal((await readDraft(FORM_ONE_ID, stranger.token)).draft.status, "in_progress");
  catalog[FORM_ONE_ID].resubmit = false; refreshCatalog();
  try {
    await assert.rejects(undoSubmission(FORM_ONE_ID, guest.token), { error: "resubmit_disabled", status: 403 });
    catalog[FORM_ONE_ID].resubmit = true;
    catalog[FORM_ONE_ID].close = Math.floor(Date.now() / 1000) - 1; refreshCatalog();
    await assert.rejects(undoSubmission(FORM_ONE_ID, guest.token), { error: "application_closed", status: 403 });
    await assert.rejects(submitDraft(FORM_ONE_ID, stranger.token), { error: "application_closed", status: 403 });
  } finally { catalog = createDemoForms(); refreshCatalog(); }
});

test("submission endpoints require confirmation and same-origin requests", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [
    { fieldId: "full-name", type: "text", value: "Casey" },
    { fieldId: "email", type: "text", value: "casey@example.test" },
  ] });
  const submissionRequest = (confirmed: boolean, source = origin) => new NextRequest(`${origin}/api/applications/${FORM_ONE_ID}/submit`, {
    method: "POST", headers: { origin: source, cookie: `${guestCookie().name}=${guest.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: confirmed }),
  });
  const unconfirmed = await postSubmission(submissionRequest(false), context());
  assert.equal(unconfirmed.status, 400);
  assert.equal((await unconfirmed.json()).error, "confirmation_required");
  assert.equal((await postSubmission(submissionRequest(true, "https://other.test"), context())).status, 403);
  const response = await postSubmission(submissionRequest(true), context());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.equal(result.code, 200);
  assert.equal(result.draft.status, "submitted");
  assert.ok(result.draft.submittedAt);
  const malformed = submissionRequest(true);
  const invalid = new NextRequest(malformed.url, { method: "POST", headers: malformed.headers, body: "{" });
  assert.equal((await postSubmission(invalid, context())).status, 400);
  assert.equal((await postUndo(submissionRequest(true, "https://other.test"), context())).status, 403);
  assert.equal((await postUndo(submissionRequest(true), context())).status, 303);
  assert.equal((await findDraft(FORM_ONE_ID, guest.token))?.status, "in_progress");
});

test("required numbers accept zero when submitting", async () => {
  catalog[FORM_ONE_ID].questions = [{ id: "count", title: "Count", type: "number", required: true }]; refreshCatalog();
  try {
    const guest = await startDraft(FORM_ONE_ID, undefined);
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "count", type: "number", value: null }] });
    await assert.rejects(submitDraft(FORM_ONE_ID, guest.token), { error: "incomplete_application" });
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "count", type: "number", value: 0 }] });
    assert.equal((await submitDraft(FORM_ONE_ID, guest.token)).status, "submitted");
  } finally { catalog = createDemoForms(); refreshCatalog(); }
});

test("location search requires an editable owned draft and uses the form's filters", async () => {
  const fetch = globalThis.fetch;
  const key = process.env.GOOGLE_PLACES_API_KEY;
  catalog[FORM_ONE_ID].questions[0].component = "MappedInput";
  catalog[FORM_ONE_ID].questions[0].placeTypes = ["school"];
  refreshCatalog();
  process.env.GOOGLE_PLACES_API_KEY = "test-only-key";
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://places.googleapis.com/")) {
      assert.deepEqual(JSON.parse(String(init?.body)).includedPrimaryTypes, ["school"]);
      return Response.json({ suggestions: [] });
    }
    return fetch(url, init);
  };
  const locationContext = { params: Promise.resolve({ id: FORM_ONE_ID, fieldId: "full-name" }) };
  try {
    assert.equal((await postPlaces(request(undefined, "POST", { query: "Basis" }), locationContext)).status, 401);
    const guest = await startDraft(FORM_ONE_ID, undefined);
    assert.equal((await postPlaces(request(guest.token, "POST", { query: "Basis" }, "https://other.test"), locationContext)).status, 403);
    assert.equal((await postPlaces(request(guest.token, "POST", { query: "" }), locationContext)).status, 400);
    const response = await postPlaces(request(guest.token, "POST", { query: "Basis", placeTypes: ["restaurant"] }), locationContext);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).suggestions, []);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await postPlaces(request(guest.token, "POST", { query: "Basis" }), { params: Promise.resolve({ id: FORM_ONE_ID, fieldId: "grade" }) })).status, 404);
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [
      { fieldId: "full-name", type: "text", value: "Basis" },
      { fieldId: "email", type: "text", value: "casey@example.test" },
    ] });
    await submitDraft(FORM_ONE_ID, guest.token);
    assert.equal((await postPlaces(request(guest.token, "POST", { query: "Basis" }), locationContext)).status, 403);
  } finally {
    globalThis.fetch = fetch;
    if (key === undefined) delete process.env.GOOGLE_PLACES_API_KEY; else process.env.GOOGLE_PLACES_API_KEY = key;
    catalog = createDemoForms(); refreshCatalog();
  }
});

test("array and choice answers persist in PostgreSQL and enforce field constraints", async () => {
  catalog[FORM_ONE_ID].questions = [
    { id: "name", type: "text", title: "Name", required: true, maxLength: 5 },
    { id: "essay", type: "text", component: "Textarea", title: "Essay", required: true, maxLength: 20 },
    { id: "entries", type: "multiple", title: "Entries", required: true, maxLength: 10 },
    { id: "grade", type: "radio", title: "Grade", required: true, options: ["G9", "G10"] },
    { id: "committees", type: "multiselect", title: "Committees", required: true, options: ["GA", "SC", "HRC"], maxSelections: 2 },
  ]; refreshCatalog();
  try {
    const guest = await startDraft(FORM_ONE_ID, undefined);
    const answers = [
      { fieldId: "name", type: "text", value: "Casey" },
      { fieldId: "essay", type: "text", value: "Longer\nanswer" },
      { fieldId: "entries", type: "multiple", value: ["Award", "Chair"] },
      { fieldId: "grade", type: "radio", value: "G10" },
      { fieldId: "committees", type: "multiselect", value: ["GA", "SC"] },
    ];
    await saveDraft(FORM_ONE_ID, guest.token, { answers });
    const read = await readDraft(FORM_ONE_ID, guest.token);
    for (const answer of answers) assert.deepEqual(read.answers.find(item => item.fieldId === answer.fieldId), answer);
    assert.equal((await database().query("SELECT pg_typeof(text_values)::text AS type FROM draft_answers WHERE draft_id=$1 AND field_id='entries'", [guest.draft.id])).rows[0].type, "text[]");
    for (const invalid of [
      { fieldId: "name", type: "text", value: "Too long" },
      { fieldId: "essay", type: "text", value: "x".repeat(21) },
      { fieldId: "entries", type: "multiple", value: ["x".repeat(11)] },
      { fieldId: "grade", type: "radio", value: "G12" },
      { fieldId: "committees", type: "multiselect", value: ["GA", "SC", "HRC"] },
      { fieldId: "committees", type: "multiselect", value: ["GA", "GA"] },
    ]) await assert.rejects(saveDraft(FORM_ONE_ID, guest.token, { answers: [invalid] }), { error: "invalid_answer", status: 400 });
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "entries", type: "multiple", value: [] }] });
    await assert.rejects(submitDraft(FORM_ONE_ID, guest.token), { error: "incomplete_application" });
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [answers[2]] });
    const removed = catalog[FORM_ONE_ID].questions.splice(2, 1)[0]; refreshCatalog();
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [] });
    catalog[FORM_ONE_ID].questions.push(removed); refreshCatalog();
    assert.deepEqual((await readDraft(FORM_ONE_ID, guest.token)).answers.find(answer => answer.fieldId === "entries")?.value, ["Award", "Chair"]);
    assert.equal((await submitDraft(FORM_ONE_ID, guest.token)).status, "submitted");
    await database().query(await readFile(new URL("../../../packages/storage/schema.sql", import.meta.url), "utf8"));
    assert.deepEqual((await readDraft(FORM_ONE_ID, guest.token)).answers.find(answer => answer.fieldId === "committees")?.value, ["GA", "SC"]);
  } finally { catalog = createDemoForms(); refreshCatalog(); }
});

test("switching an email field to multiple inputs preserves its existing text answer", async () => {
  const guest = await startDraft(FORM_ONE_ID, undefined);
  await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "email", type: "text", value: "casey@example.test" }] });
  catalog[FORM_ONE_ID].questions.find(question => question.id === "email")!.type = "multiple"; refreshCatalog();
  try {
    const read = await readDraft(FORM_ONE_ID, guest.token);
    assert.deepEqual(read.answers.find(answer => answer.fieldId === "email" && answer.type === "multiple")?.value, ["casey@example.test"]);
    assert.equal(read.answers.find(answer => answer.fieldId === "email" && answer.type === "text")?.value, "casey@example.test");
    await saveDraft(FORM_ONE_ID, guest.token, { answers: [{ fieldId: "email", type: "multiple", value: [] }] });
    assert.deepEqual((await readDraft(FORM_ONE_ID, guest.token)).answers.find(answer => answer.fieldId === "email" && answer.type === "multiple")?.value, []);
  } finally { catalog = createDemoForms(); refreshCatalog(); }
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
