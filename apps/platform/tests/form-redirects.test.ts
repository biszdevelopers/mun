import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET as index } from "../app/(dashboard)/applications/route";
import { GET as legacy, POST as legacyPost } from "../app/(dashboard)/applications/[...path]/route";
import { FORM_ONE_ID } from "../app/lib/applications/demo";

test("legacy form redirects use relative locations regardless of the internal host", async () => {
  const originalMode = process.env.FORMS_SYNC;
  process.env.FORMS_SYNC = "local";
  try {
    for (const host of ["http://localhost:3373", "https://my.biszmun.org"]) {
      const request = new NextRequest(`${host}/applications?from=old`, {
        headers: { "x-forwarded-host": "public.example", "x-forwarded-proto": "https" },
      });
      const response = index(request);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), "/forms/registration?from=old");
      const context = { params: Promise.resolve({ path: [FORM_ONE_ID, "fill"] }) };
      const detail = await legacy(request, context);
      assert.equal(detail.status, 301);
      assert.equal(detail.headers.get("location"), `/forms/${FORM_ONE_ID}/fill?from=old`);
      const post = await legacyPost(request, context);
      assert.equal(post.status, 308);
      assert.equal(post.headers.get("location"), `/forms/${FORM_ONE_ID}/fill?from=old`);
    }
  } finally {
    if (originalMode === undefined) delete process.env.FORMS_SYNC;
    else process.env.FORMS_SYNC = originalMode;
  }
});
