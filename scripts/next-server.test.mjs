import { test } from "node:test";
import assert from "node:assert/strict";
import { serverHostname, warnIfNetworkHost } from "./next-server.mjs";
import { readFileSync } from "node:fs";

test("both apps bind development and production scripts to localhost", () => {
  for (const app of ["platform", "showcase"]) {
    const { scripts } = JSON.parse(readFileSync(new URL(`../apps/${app}/package.json`, import.meta.url)));
    for (const mode of ["dev", "start"]) {
      assert.match(scripts[mode], /next-server\.mjs/);
      assert.equal(serverHostname(scripts[mode].split(" ")), "localhost");
    }
  }
});

test("loopback bindings are quiet and network overrides produce a warning", () => {
  for (const hostname of ["localhost", "127.0.0.1", "127.2.3.4", "::1", "::ffff:127.0.0.1"]) {
    warnIfNetworkHost(["dev", "--hostname", hostname], () => assert.fail(hostname));
  }
  for (const args of [[], ["-H", "0.0.0.0"], ["--hostname=::"], ["--hostname", "192.168.0.23"], ["-Hmy.biszmun.org"]]) {
    const warnings = [];
    warnIfNetworkHost(args, message => warnings.push(message));
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /WARNING:.*network/);
  }
  const warnings = [];
  warnIfNetworkHost(["--hostname", "localhost", "--hostname", "0.0.0.0"], message => warnings.push(message));
  assert.equal(warnings.length, 1);
});
