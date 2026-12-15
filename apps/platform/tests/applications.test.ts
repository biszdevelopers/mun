import { test } from "node:test";
import { register } from "../instrumentation";
import assert from "node:assert/strict";
import { APIError } from "@basis/schema/api";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { FormCatalogCache, FORM_TTL_MS, FORM_SWEEP_MS } from "../app/lib/applications/cache";
import { createDemoForms, FORM_ONE_ID, CHAIR_FORM_ID } from "../app/lib/applications/demo";
import { assetUrlSchema, formCatalogSchema } from "../app/lib/applications/schema";
import { availableApplications, getApplication } from "../app/lib/applications/store";
import { formatDeadline, formatTimeDelta } from "../app/lib/applications/dates";
import { parseSettings } from "../app/lib/settings/schema";

const settings = parseSettings('forms:\n  registration: {label: Registration, icon: form}\n  application: {label: Application, icon: star}');
const applications = () => Object.entries(createDemoForms()).map(([id, form]) => ({ ...form, id }));

test("form eligibility defaults to everyone and only accepts member or null", () => {
  const catalog = createDemoForms();
  const { eligibility, ...legacy } = catalog[FORM_ONE_ID];
  assert.equal(formCatalogSchema.parse({ [FORM_ONE_ID]: legacy })[FORM_ONE_ID].eligibility, null);
  assert.equal(formCatalogSchema.parse(catalog)[FORM_ONE_ID].eligibility, null);
  catalog[FORM_ONE_ID].eligibility = "member";
  assert.equal(formCatalogSchema.parse(catalog)[FORM_ONE_ID].eligibility, "member");
  assert.equal(formCatalogSchema.safeParse({ [FORM_ONE_ID]: { ...legacy, eligibility: "everyone" } }).success, false);
});

test("resubmit defaults to false and only accepts boolean values", () => {
  const { resubmit, ...legacy } = createDemoForms()[FORM_ONE_ID];
  assert.equal(formCatalogSchema.parse({ [FORM_ONE_ID]: legacy })[FORM_ONE_ID].resubmit, false);
  assert.equal(formCatalogSchema.parse({ [FORM_ONE_ID]: { ...legacy, resubmit: true } })[FORM_ONE_ID].resubmit, true);
  assert.equal(formCatalogSchema.safeParse({ [FORM_ONE_ID]: { ...legacy, resubmit: "true" } }).success, false);
});

test("review defaults to standard and supports rolling review", () => {
  const { review, ...legacy } = createDemoForms()[FORM_ONE_ID];
  assert.equal(formCatalogSchema.parse({ [FORM_ONE_ID]: legacy })[FORM_ONE_ID].review, "standard");
  assert.equal(formCatalogSchema.parse({ [FORM_ONE_ID]: { ...legacy, review: "rolling" } })[FORM_ONE_ID].review, "rolling");
  assert.equal(formCatalogSchema.safeParse({ [FORM_ONE_ID]: { ...legacy, review: "other" } }).success, false);
});

test("UUID catalog preserves Markdown and extra question metadata", () => {
  const catalog = createDemoForms();
  catalog[FORM_ONE_ID].extra = { future: true };
  catalog[FORM_ONE_ID].questions.push({ id: "custom", title: "Custom text", type: "text", customOptions: [null, 4, "option"] });
  assert.deepEqual(formCatalogSchema.parse(catalog), catalog);
  assert.match(catalog[FORM_ONE_ID].description, /^## /);
  assert.equal(formCatalogSchema.safeParse({ invalid: catalog[FORM_ONE_ID] }).success, false);
  catalog[FORM_ONE_ID].close = catalog[FORM_ONE_ID].open;
  assert.equal(formCatalogSchema.safeParse(catalog).success, false);
});

test("remote sources require an HTTPS file on the exact asset origin", () => {
  assert.equal(assetUrlSchema.parse("https://assets.bisz.dev/catalog.json?version=2"), "https://assets.bisz.dev/catalog.json?version=2");
  for (const value of ["http://assets.bisz.dev/catalog.json", "https://other.test/catalog.json", "https://assets.bisz.dev.evil.test/catalog.json", "https://user:pass@assets.bisz.dev/a", "https://assets.bisz.dev/", "https://assets.bisz.dev/a#fragment"]) {
    assert.equal(assetUrlSchema.safeParse(value).success, false);
  }
});

test("RAM hits and unknown UUID lookups reuse the fresh catalog", async () => {
  let loads = 0;
  const cache = new FormCatalogCache(async () => { loads++; return createDemoForms(); });
  try {
    assert.equal((await cache.list()).length, 2);
    assert.equal((await cache.get(FORM_ONE_ID))?.title, "Form 1");
    assert.equal(await cache.get("00000000-0000-4000-8000-000000000000"), null);
    assert.equal(loads, 1);
  } finally { cache.dispose(); }
});

test("concurrent misses share one catalog load", async () => {
  let loads = 0;
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  const cache = new FormCatalogCache(async () => { loads++; await ready; return createDemoForms(); });
  try {
    const requests = Array.from({ length: 8 }, () => cache.list());
    assert.equal(loads, 1);
    release();
    assert.ok((await Promise.all(requests)).every((forms) => forms.length === 2));
  } finally { cache.dispose(); }
});

test("expired catalogs remain available during one background refresh, then switch atomically", async () => {
  assert.equal(FORM_TTL_MS, 10 * 60_000);
  let now = 0, loads = 0;
  let release!: (catalog: ReturnType<typeof createDemoForms>) => void;
  const next = new Promise<ReturnType<typeof createDemoForms>>(resolve => { release = resolve; });
  const cache = new FormCatalogCache(async () => ++loads === 1 ? createDemoForms() : next, () => now);
  try {
    await cache.list();
    now = FORM_TTL_MS;
    const reads = await Promise.all(Array.from({ length: 8 }, () => cache.list()));
    assert.ok(reads.every(forms => forms.length === 2));
    assert.equal((await cache.get(CHAIR_FORM_ID))?.title, "Chair Application");
    assert.equal(loads, 2);
    const catalog = createDemoForms();
    delete catalog[CHAIR_FORM_ID];
    catalog[FORM_ONE_ID].title = "Updated form";
    release(catalog);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal((await cache.list()).length, 1);
    assert.equal(await cache.get(CHAIR_FORM_ID), null);
    assert.equal((await cache.get(FORM_ONE_ID))?.title, "Updated form");
    assert.equal(loads, 2);
  } finally { cache.dispose(); }
});

test("the periodic check refreshes the catalog while idle without clearing it", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0, loads = 0;
  const cache = new FormCatalogCache(async () => { loads++; return createDemoForms(); }, () => now);
  try {
    await cache.list();
    now = FORM_TTL_MS - 1;
    t.mock.timers.tick(FORM_SWEEP_MS);
    assert.equal(loads, 1);
    now++;
    t.mock.timers.tick(FORM_SWEEP_MS);
    assert.equal(loads, 2);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal((await cache.list()).length, 2);
  } finally { cache.dispose(); t.mock.timers.reset(); }
});

test("failed or invalid refreshes retain the catalog, log errors and retry after a minute", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  let now = 0, loads = 0;
  const cache = new FormCatalogCache(async () => {
    loads++;
    if (loads === 2) throw new Error("offline");
    if (loads === 3) return { invalid: {} };
    return loads === 4 ? {} : createDemoForms();
  }, () => now);
  try {
    await cache.list();
    now = FORM_TTL_MS;
    for (let attempt = 0; attempt < 2; attempt++) {
      cache.sweep();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal((await cache.list()).length, 2);
      assert.equal(loads, attempt + 2);
      assert.equal(log.mock.callCount(), attempt + 1);
      assert.equal(JSON.parse(log.mock.calls[attempt].arguments[0]).errorCode, "forms_refresh_failed");
      now += FORM_SWEEP_MS;
    }
    cache.sweep();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(await cache.list(), []);
    assert.equal(loads, 4);
  } finally { cache.dispose(); }
});

test("empty catalogs remain cached rather than repeatedly fetching", async () => {
  let loads = 0;
  const cache = new FormCatalogCache(async () => { loads++; return {}; });
  try { assert.deepEqual(await cache.list(), []); assert.deepEqual(await cache.list(), []); assert.equal(loads, 1); }
  finally { cache.dispose(); }
});

test("availability uses Unix seconds, includes opening time and excludes closing time", () => {
  const forms = applications();
  const form = forms[0];
  assert.equal(availableApplications([form], settings, form.open * 1000 - 1).length, 0);
  assert.equal(availableApplications([form], settings, form.open * 1000).length, 1);
  assert.equal(availableApplications([form], settings, form.close * 1000 - 1).length, 1);
  assert.equal(availableApplications([form], settings, form.close * 1000).length, 0);
  assert.deepEqual(availableApplications(forms.reverse(), settings, Date.parse("2026-11-30T00:00:00+08:00")).map(f => f.id), [CHAIR_FORM_ID, FORM_ONE_ID]);
  assert.throws(() => availableApplications([{ ...form, type: "unknown" as never }], settings), /Unknown form type/);
});

test("form tabs separate registration and application without changing deadline ordering", () => {
  const forms = applications();
  const now = Date.parse("2026-11-30T00:00:00+08:00");
  assert.deepEqual(availableApplications(forms, settings, now, "registration").map(form => form.id), [FORM_ONE_ID]);
  assert.deepEqual(availableApplications(forms, settings, now, "application").map(form => form.id), [CHAIR_FORM_ID]);
  for (const type of [1, 2, "unknown"]) {
    assert.equal(formCatalogSchema.safeParse({ [FORM_ONE_ID]: { ...forms[0], type } }).success, false);
  }
});

test("local demos work without a form asset URL and do not depend on settings sync mode", async () => {
  const original = { ...process.env };
  process.env.FORMS_SYNC = "local";
  process.env.SETTINGS_SYNC = "remote";
  delete process.env.JSON_SOURCE_FORMS;
  try { assert.equal((await getApplication(CHAIR_FORM_ID))?.title, "Chair Application"); }
  finally {
    for (const key of ["FORMS_SYNC", "SETTINGS_SYNC", "JSON_SOURCE_FORMS"]) {
      if (original[key] === undefined) delete process.env[key]; else process.env[key] = original[key];
    }
  }
});

test("development loads remote forms every time and does not reuse local definitions", async () => {
  const original = { NODE_ENV: process.env.NODE_ENV, FORMS_SYNC: process.env.FORMS_SYNC, JSON_SOURCE_FORMS: process.env.JSON_SOURCE_FORMS };
  const fetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    const catalog = createDemoForms();
    catalog[FORM_ONE_ID].title = `Remote ${requests}`;
    return Response.json(catalog);
  };
  Object.assign(process.env, { NODE_ENV: "production", FORMS_SYNC: "remote", JSON_SOURCE_FORMS: "https://assets.bisz.dev/dev-cache-test.json" });
  try {
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Remote 1");
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Remote 1");
    Object.assign(process.env, { NODE_ENV: "development" });
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Remote 2");
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Remote 3");
    await Promise.all([getApplication(FORM_ONE_ID), getApplication(FORM_ONE_ID)]);
    assert.equal(requests, 5);
    process.env.FORMS_SYNC = "local";
    const first = await getApplication(FORM_ONE_ID);
    first!.questions[0].title = "Changed copy";
    assert.equal((await getApplication(FORM_ONE_ID))?.questions[0].title, "School Name");
    assert.equal(requests, 5);
  } finally {
    globalThis.fetch = fetch;
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("remote form catalogs can take longer than three seconds to load", async (t) => {
  const original = { NODE_ENV: process.env.NODE_ENV, FORMS_SYNC: process.env.FORMS_SYNC, JSON_SOURCE_FORMS: process.env.JSON_SOURCE_FORMS };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(AbortSignal, "timeout", (milliseconds: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("The operation was aborted due to timeout", "TimeoutError")), milliseconds);
    return controller.signal;
  });
  t.mock.method(globalThis, "fetch", async (_input: unknown, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
    setTimeout(() => resolve(Response.json(createDemoForms())), 4000);
  }));
  Object.assign(process.env, { NODE_ENV: "production", FORMS_SYNC: "remote", JSON_SOURCE_FORMS: "https://assets.bisz.dev/slow-forms.json" });
  try {
    const result = getApplication(FORM_ONE_ID);
    t.mock.timers.tick(4000);
    assert.equal((await result)?.title, "Form 1");
  } finally {
    t.mock.timers.reset();
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("remote catalog timeouts and body failures identify the source, retain the cause and allow retries", async (t) => {
  const original = { NODE_ENV: process.env.NODE_ENV, FORMS_SYNC: process.env.FORMS_SYNC, JSON_SOURCE_FORMS: process.env.JSON_SOURCE_FORMS };
  const source = "https://assets.bisz.dev/timing-out-forms.json?private=query-token";
  const failure = new DOMException("The operation was aborted due to timeout", "TimeoutError");
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw failure; });
  Object.assign(process.env, { NODE_ENV: "production", FORMS_SYNC: "remote", JSON_SOURCE_FORMS: source });
  const verifyFailure = (error: unknown) => {
    assert.ok(error instanceof APIError);
    assert.equal(error.status, 503);
    assert.equal(error.error, "forms_unavailable");
    assert.ok(error.cause instanceof Error);
    assert.match(error.cause.message, /https:\/\/assets\.bisz\.dev\/timing-out-forms\.json/);
    assert.ok(!error.cause.message.includes("query-token"));
    assert.equal(error.cause.cause, failure);
    return true;
  };
  try {
    await assert.rejects(getApplication(FORM_ONE_ID), verifyFailure);
    fetch.mock.mockImplementation(async () => new Response(new ReadableStream({
      start(controller) { controller.error(failure); },
    })));
    await assert.rejects(getApplication(FORM_ONE_ID), verifyFailure);
    fetch.mock.mockImplementation(async () => Response.json(createDemoForms()));
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Form 1");
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("development rereads edits to the local JSON catalog without module reloads", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mun-local-forms-"));
  const cwd = process.cwd();
  const original = { NODE_ENV: process.env.NODE_ENV, FORMS_SYNC: process.env.FORMS_SYNC };
  try {
    await mkdir(path.join(root, "apps/platform"), { recursive: true });
    const file = path.join(root, "forms.snapshot.json");
    const forms = createDemoForms();
    await writeFile(file, JSON.stringify(forms));
    process.chdir(path.join(root, "apps/platform"));
    Object.assign(process.env, { NODE_ENV: "development", FORMS_SYNC: "local" });
    assert.equal((await getApplication(FORM_ONE_ID))?.title, forms[FORM_ONE_ID].title);
    forms[FORM_ONE_ID].title = "Updated from JSON";
    await writeFile(file, JSON.stringify(forms));
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Updated from JSON");
    assert.equal((await getApplication(FORM_ONE_ID))?.questions.find(question => question.id === "school-director-email")?.type, "multiple");
  } finally {
    process.chdir(cwd);
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await rm(root, { recursive: true, force: true });
  }
});

test("changing form sources invalidates the process cache", async () => {
  const original = { ...process.env };
  const fetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; return Response.json({ ...createDemoForms(), [FORM_ONE_ID]: { ...createDemoForms()[FORM_ONE_ID], title: `Remote ${requests}` } }); };
  process.env.FORMS_SYNC = "remote";
  process.env.JSON_SOURCE_FORMS = "https://assets.bisz.dev/first.json";
  try {
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Remote 1");
    await getApplication(FORM_ONE_ID);
    process.env.JSON_SOURCE_FORMS = "https://assets.bisz.dev/second.json";
    assert.equal((await getApplication(FORM_ONE_ID))?.title, "Remote 2");
    assert.equal(requests, 2);
  } finally {
    globalThis.fetch = fetch;
    for (const key of ["FORMS_SYNC", "JSON_SOURCE_FORMS"]) {
      if (original[key] === undefined) delete process.env[key]; else process.env[key] = original[key];
    }
  }
});

test("deadlines keep English formatting and use the local timezone, including date rollover", () => {
  const original = process.env.TZ;
  const forms = createDemoForms();
  const cases = [
    ["UTC", forms[FORM_ONE_ID].close, "December 27, 2026", "3:59 PM", "UTC"],
    ["Asia/Shanghai", forms[FORM_ONE_ID].close, "December 27, 2026", "11:59 PM", "GMT+8"],
    ["America/New_York", forms[FORM_ONE_ID].close, "December 27, 2026", "10:59 AM", "EST"],
    ["Pacific/Kiritimati", forms[CHAIR_FORM_ID].close, "December 28, 2026", "5:59 AM", "GMT+14"],
    ["America/New_York", Date.parse("2026-07-01T00:00:00Z") / 1000, "June 30, 2026", "8:00 PM", "EDT"],
  ] as const;
  try {
    for (const [timeZone, seconds, date, time, zone] of cases) {
      process.env.TZ = timeZone;
      const label = formatDeadline(seconds);
      assert.equal(label, `${date} at ${time}`, timeZone);
      assert.ok(!label.includes(zone), `${timeZone}: redundant timezone suffix`);
    }
  } finally {
    if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  }
});

test("time differences show every unit, count down across unit boundaries, and handle elapsed times", () => {
  const target = Date.parse("2026-12-15T15:59:00Z");
  const seconds = target / 1000;
  assert.equal(formatTimeDelta(seconds, target - 90061000), "In 1 day, 1 hr, 1 minute, 1 second");
  assert.equal(formatTimeDelta(seconds, target - 90062000), "In 1 day, 1 hr, 1 minute, 2 seconds");
  assert.equal(formatTimeDelta(seconds, target - 86400000), "In 1 day, 0 hrs, 0 minutes, 0 seconds");
  assert.equal(formatTimeDelta(seconds, target - 86399000), "In 0 days, 23 hrs, 59 minutes, 59 seconds");
  assert.equal(formatTimeDelta(seconds, target), "In 0 days, 0 hrs, 0 minutes, 0 seconds");
  assert.equal(formatTimeDelta(seconds, target + 1000), "0 days, 0 hrs, 0 minutes, 1 second ago");
});


test("question IDs are unique and unknown input types are rejected", () => {
  const catalog = createDemoForms();
  catalog[FORM_ONE_ID].questions.push({ ...catalog[FORM_ONE_ID].questions[0] });
  assert.equal(formCatalogSchema.safeParse(catalog).success, false);
  const invalid = { ...createDemoForms()[FORM_ONE_ID], questions: [{ id: "choice", title: "Choice", type: "select" }] };
  assert.equal(formCatalogSchema.safeParse({ [FORM_ONE_ID]: invalid }).success, false);
});

test("chair application defines ten required questions with radio and capped multiselect choices", () => {
  const chair = formCatalogSchema.parse(createDemoForms())[CHAIR_FORM_ID];
  assert.equal(chair.questions.length, 10);
  assert.ok(chair.questions.every(question => question.required));
  assert.deepEqual(chair.questions.find(question => question.id === "grade-level")?.options, ["G9", "G10", "G11", "G12"]);
  assert.equal(chair.questions.find(question => question.id === "experience")?.type, "multiple");
  const committees = chair.questions.find(question => question.id === "committee-preferences")!;
  assert.deepEqual(committees.options, ["GA", "HRC", "ECOSOC", "DIS", "SC"]);
  assert.equal(committees.maxSelections, 3);
  assert.equal(chair.questions.filter(question => question.component === "Textarea").length, 4);
  for (const maxLength of [0, -1, 1.5]) {
    assert.equal(formCatalogSchema.safeParse({ [CHAIR_FORM_ID]: { ...chair, questions: [{ id: "test", title: "Test", type: "text", maxLength }] } }).success, false);
  }
});


test("startup waits for the catalog, warms the request cache, skips builds and reports failures", async (t) => {
  const keys = ["NODE_ENV", "NEXT_RUNTIME", "NEXT_PHASE", "FORMS_SYNC", "JSON_SOURCE_FORMS"];
  const original = keys.map(key => [key, process.env[key]] as const);
  t.after(() => {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  let release!: (response: Response) => void;
  const response = new Promise<Response>(resolve => { release = resolve; });
  const fetch = t.mock.method(globalThis, "fetch", async () => response);
  const log = t.mock.method(console, "error", () => {});
  Object.assign(process.env, {
    NODE_ENV: "production", NEXT_RUNTIME: "nodejs", NEXT_PHASE: "phase-production-build",
    FORMS_SYNC: "remote", JSON_SOURCE_FORMS: "https://assets.bisz.dev/startup.json",
  });
  await register();
  process.env.NEXT_RUNTIME = "edge";
  process.env.NEXT_PHASE = "phase-production-server";
  await register();
  assert.equal(fetch.mock.callCount(), 0);
  process.env.NEXT_RUNTIME = "nodejs";
  let ready = false;
  const startup = register().then(() => { ready = true; });
  while (!fetch.mock.callCount()) await new Promise(resolve => setImmediate(resolve));
  assert.equal(ready, false);
  release(Response.json(createDemoForms()));
  await startup;
  assert.equal(ready, true);
  assert.equal((await getApplication(FORM_ONE_ID))?.title, "Form 1");
  assert.equal(fetch.mock.callCount(), 1);
  process.env.JSON_SOURCE_FORMS = "https://assets.bisz.dev/failed-startup.json";
  fetch.mock.mockImplementation(async () => { throw new Error("offline"); });
  await assert.rejects(register(), { error: "forms_unavailable", status: 503 });
  assert.equal(log.mock.callCount(), 1);
  assert.equal(JSON.parse(log.mock.calls[0].arguments[0]).errorCode, "forms_startup_failed");
});
