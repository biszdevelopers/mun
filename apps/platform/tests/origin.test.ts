import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { appRequestOrigin, requireSameOrigin } from "../app/lib/auth/http";

test("development mutations accept the accessed host and reject other origins", () => {
  const previous = { NODE_ENV: process.env.NODE_ENV, APP_URL: process.env.APP_URL };
  try {
    Object.assign(process.env, { NODE_ENV: "development", APP_URL: "http://localhost:3373" });
    for (const host of ["localhost:3373", "127.0.0.1:3373", "192.168.0.23:3373"]) {
      const origin = `http://${host}`;
      const request = new NextRequest("http://localhost:3373/forms/demo/start", {
        method: "POST", headers: { host, origin },
      });
      assert.equal(requireSameOrigin(request), origin);
      assert.equal(appRequestOrigin(request), origin);
      for (const source of ["https://other.test", "http://localhost:3372", "null", ""]) {
        request.headers.set("origin", source);
        assert.throws(() => requireSameOrigin(request), { status: 403 });
      }
      request.headers.delete("origin");
      assert.throws(() => requireSameOrigin(request), { status: 403 });
    }
    Object.assign(process.env, { NODE_ENV: "production", APP_URL: "https://my.biszmun.org" });
    const request = new NextRequest("http://localhost:3373/applications/demo/start", {
      method: "POST", headers: { host: "other.test", origin: "https://other.test" },
    });
    assert.throws(() => requireSameOrigin(request), { status: 403 });
    request.headers.set("origin", "https://my.biszmun.org");
    assert.equal(requireSameOrigin(request), "https://my.biszmun.org");
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("development mutations behind an HTTPS proxy compare against the public origin", () => {
  const previous = { NODE_ENV: process.env.NODE_ENV, APP_URL: process.env.APP_URL };
  try {
    Object.assign(process.env, { NODE_ENV: "development", APP_URL: "http://localhost:3373" });
    for (const host of ["localhost:3373", "my.biszmun.org"]) {
      const request = new NextRequest("http://localhost:3373/forms/demo/start", {
        method: "POST",
        headers: {
          host,
          origin: "https://my.biszmun.org",
          "x-forwarded-host": "my.biszmun.org",
          "x-forwarded-proto": "https",
        },
      });
      assert.equal(requireSameOrigin(request), "https://my.biszmun.org");
      request.headers.set("origin", "https://other.test");
      assert.throws(() => requireSameOrigin(request), { status: 403 });
      request.headers.delete("origin");
      assert.throws(() => requireSameOrigin(request), { status: 403 });
      // Forwarded headers must never override the configured production origin.
      Object.assign(process.env, { NODE_ENV: "production", APP_URL: "https://my.biszmun.org" });
      request.headers.set("origin", "https://other.test");
      request.headers.set("x-forwarded-host", "other.test");
      assert.throws(() => requireSameOrigin(request), { status: 403 });
      Object.assign(process.env, { NODE_ENV: "development" });
    }
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
