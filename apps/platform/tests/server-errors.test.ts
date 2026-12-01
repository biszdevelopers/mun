import { test } from "node:test";
import assert from "node:assert/strict";
import { APIError } from "@basis/schema/api";
import { NextRequest } from "next/server";
import { logServerError } from "@biszmun/storage/logging";
import { onRequestError as platformRequestError } from "../instrumentation";
import { onRequestError as showcaseRequestError } from "../../showcase/instrumentation";
import { authError } from "../app/lib/auth/http";
import { draftError } from "../app/lib/drafts/http";

const request = new NextRequest("http://localhost:3373/api/auth/callback?code=private-code&state=private-state", {
  method: "POST", headers: { authorization: "Bearer private-token", cookie: "session=private-cookie" },
});

test("handled auth and draft failures log every 5XX status with request context and the original stack", (t) => {
  const log = t.mock.method(console, "error", () => {});
  for (const html of [undefined, false, true]) {
    for (let status = 500; status <= 599; status++) {
      const error = new APIError("test_failure", "A server operation failed", status);
      const response = html === undefined ? authError(error, request) : draftError(error, html, request);
      assert.equal(response.status, status);
      assert.equal(log.mock.callCount(), (html === undefined ? 0 : html ? 200 : 100) + status - 499);
      const entry = JSON.parse(log.mock.calls.at(-1)!.arguments[0]);
      assert.equal(entry.app, "platform");
      assert.equal(entry.status, status);
      assert.equal(entry.method, "POST");
      assert.equal(entry.path, "/api/auth/callback");
      assert.equal(entry.errorCode, "test_failure");
      assert.equal(entry.error.stack, error.stack);
    }
  }
  assert.equal(log.mock.callCount(), 300);
  const output = JSON.stringify(log.mock.calls);
  for (const secret of ["private-code", "private-state", "private-token", "private-cookie"]) {
    assert.ok(!output.includes(secret));
  }
});

test("unexpected errors retain their causes in logs while client responses stay generic", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const cause = Object.assign(new Error("Connection refused"), { code: "ECONNREFUSED" });
  const error = new Error("Database query failed", { cause });
  for (const html of [undefined, false, true]) {
    const response = html === undefined ? authError(error, request) : draftError(error, html, request);
    assert.equal(response.status, 500);
    const body = await response.text();
    assert.ok(!body.includes(error.message));
    assert.ok(!body.includes(cause.message));
    const entry = JSON.parse(log.mock.calls.at(-1)!.arguments[0]);
    assert.equal(entry.error.stack, error.stack);
    assert.equal(entry.error.cause.stack, cause.stack);
    assert.equal(entry.error.cause.code, "ECONNREFUSED");
  }
  assert.equal(log.mock.callCount(), 3);
});

test("client errors and invalid draft input do not produce server-error logs", (t) => {
  const log = t.mock.method(console, "error", () => {});
  for (const status of [400, 401, 403, 404, 409, 429]) {
    const error = new APIError("client_error", "Please check your request", status);
    assert.equal(authError(error, request).status, status);
    assert.equal(draftError(error, false, request).status, status);
    assert.equal(draftError(error, true, request).status, status);
  }
  assert.equal(draftError(new SyntaxError("Invalid JSON"), false, request).status, 400);
  assert.equal(log.mock.callCount(), 0);
});

test("both apps log uncaught rendering, route, action and proxy failures with Next.js context", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const error = Object.assign(new Error("Rendering failed"), { digest: "test-digest", access_token: "private-access-token" });
  for (const [app, report] of [["platform", platformRequestError], ["showcase", showcaseRequestError]] as const) {
    for (const routeType of ["render", "route", "action", "proxy"] as const) {
      await report(error, {
        path: "/applications/example?code=private-code", method: "GET",
        headers: { authorization: "Bearer private-token", cookie: "session=private-cookie" },
      }, { routerKind: "App Router", routePath: "/applications/[id]", routeType, revalidateReason: undefined });
      const entry = JSON.parse(log.mock.calls.at(-1)!.arguments[0]);
      assert.equal(entry.app, app);
      assert.equal(entry.status, 500);
      assert.equal(entry.method, "GET");
      assert.equal(entry.path, "/applications/example");
      assert.equal(entry.routePath, "/applications/[id]");
      assert.equal(entry.routeType, routeType);
      assert.equal(entry.error.digest, "test-digest");
      assert.equal(entry.error.stack, error.stack);
    }
  }
  assert.equal(log.mock.callCount(), 8);
  assert.ok(!JSON.stringify(log.mock.calls).includes("private-"));
});

test("logging supports non-Error throws, aggregate database errors and circular causes", (t) => {
  const log = t.mock.method(console, "error", () => {});
  authError("Unexpected failure", request);
  assert.equal(JSON.parse(log.mock.calls[0].arguments[0]).error.message, "Unexpected failure");
  const error = new AggregateError([Object.assign(new Error("Connection refused"), { code: "ECONNREFUSED" })], "Database unavailable");
  error.cause = error;
  logServerError(error, { app: "platform", status: 503 });
  const entry = JSON.parse(log.mock.calls[1].arguments[0]);
  assert.equal(entry.error.cause.message, "[Circular error cause]");
  assert.equal(entry.error.errors[0].code, "ECONNREFUSED");
  assert.equal(log.mock.callCount(), 2);
});
