import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { database } from "@biszmun/storage";
import { getSettings } from "../app/lib/settings";
import { parseSettings } from "../app/lib/settings/schema";

const url = process.env.TEST_DATABASE_URL || "postgresql://mun:mun@localhost:5432/mun";
const schema = `mun_settings_test_${randomBytes(8).toString("hex")}`;
const admin = new Pool({ connectionString: url });
const originalFetch = globalThis.fetch;
const remoteUrl = "https://assets.bisz.dev/settings.yml";
const source = 'application:\n  "1": {label: Remote academic, icon: form}\n  "2": {label: Remote other, icon: star}';

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  process.env.DATABASE_URL = url;
  process.env.DATABASE_SCHEMA = schema;
  await database().query(await readFile(new URL("../../../packages/storage/schema.sql", import.meta.url), "utf8"));
});
after(async () => {
  globalThis.fetch = originalFetch;
  await database().end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

test("local settings expose both categories and ignore remote source configuration", async () => {
  process.env.SETTINGS_SYNC = "local";
  process.env.YAML_SOURCE_SETTINGS = "not-a-url";
  process.env.FORMS_SYNC = "remote";
  const settings = await getSettings();
  assert.equal(settings.application["1"].label, "Academic application");
  assert.equal(settings.application["1"].icon, "form");
  assert.equal(settings.application["2"].icon, "star");
});

test("settings reject unsupported icons and malformed categories", () => {
  assert.throws(() => parseSettings('application: {"1": {label: Invalid, icon: executable}}'));
  assert.throws(() => parseSettings('application: {"bad": {label: Invalid, icon: form}}'));
});

test("remote settings reuse five-minute stored data and send conditional refresh headers", async () => {
  process.env.SETTINGS_SYNC = "remote";
  process.env.YAML_SOURCE_SETTINGS = remoteUrl;
  let requests = 0;
  globalThis.fetch = async (_input, init) => {
    requests++;
    if (requests === 1) return new Response(source, { headers: { etag: '"settings-v1"', "last-modified": "Mon, 30 Nov 2026 00:00:00 GMT" } });
    assert.equal(new Headers(init?.headers).get("if-none-match"), '"settings-v1"');
    assert.equal(new Headers(init?.headers).get("if-modified-since"), "Mon, 30 Nov 2026 00:00:00 GMT");
    return new Response(null, { status: 304 });
  };
  assert.equal((await getSettings()).application["1"].label, "Remote academic");
  await getSettings();
  assert.equal(requests, 1);
  await database().query("UPDATE remote_documents SET checked_at=now()-interval '6 minutes'");
  assert.equal((await getSettings()).application["1"].label, "Remote academic");
  assert.equal(requests, 2);
});

test("bad remote data preserves last-good settings and falls back locally when none exist", async () => {
  await database().query("UPDATE remote_documents SET checked_at=now()-interval '6 minutes'");
  globalThis.fetch = async () => new Response("invalid: true");
  const warn = console.error;
  console.error = () => {};
  try {
    assert.equal((await getSettings()).application["1"].label, "Remote academic");
    await database().query("DELETE FROM remote_documents");
    assert.equal((await getSettings()).application["1"].label, "Academic application");
    globalThis.fetch = async () => { throw new Error("offline"); };
    assert.equal((await getSettings()).application["1"].label, "Academic application");
  } finally { console.error = warn; }
});

test("the migration retires the application registry without touching authentication data", async () => {
  assert.equal((await database().query("SELECT to_regclass('applications') AS registry")).rows[0].registry, null);
  assert.equal((await database().query("SELECT to_regclass('auth_sessions') AS sessions")).rows[0].sessions, "auth_sessions");
});
