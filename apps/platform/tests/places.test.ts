import { test } from "node:test";
import assert from "node:assert/strict";
import { searchPlaces } from "../app/lib/applications/places";
import { formCatalogSchema } from "../app/lib/applications/schema";
import { createDemoForms, FORM_ONE_ID } from "../app/lib/applications/demo";

test("mapped school questions are text fields with explicit school filters", () => {
  const forms = createDemoForms();
  const question = formCatalogSchema.parse(forms)[FORM_ONE_ID].questions[0];
  assert.equal(question.component, "MappedInput");
  assert.deepEqual(question.placeTypes, ["school", "primary_school", "secondary_school"]);
  forms[FORM_ONE_ID].questions[0].type = "number";
  assert.equal(formCatalogSchema.safeParse(forms).success, false);
});

test("Places requests keep the key server-side and forward school filters without caching", async () => {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  const fetch = globalThis.fetch;
  try {
    delete process.env.GOOGLE_PLACES_API_KEY;
    await assert.rejects(searchPlaces("Basis"), { error: "places_not_configured", status: 503 });
    process.env.GOOGLE_PLACES_API_KEY = "test-only-key";
    let calls = 0;
    globalThis.fetch = async (url, init) => {
      calls++;
      assert.equal(url, "https://places.googleapis.com/v1/places:autocomplete");
      assert.equal(init?.cache, "no-store");
      assert.equal(new Headers(init?.headers).get("X-Goog-Api-Key"), "test-only-key");
      assert.deepEqual(JSON.parse(String(init?.body)), { input: "Basis", includedPrimaryTypes: ["school"] });
      return Response.json({ suggestions: [{ placePrediction: {
        placeId: "school-id", text: { text: "BASIS School, Shenzhen" },
        structuredFormat: { mainText: { text: "BASIS School" }, secondaryText: { text: "Shenzhen" } },
      } }] });
    };
    assert.deepEqual(await searchPlaces("Basis", ["school"]), [{ id: "school-id", label: "BASIS School, Shenzhen", name: "BASIS School", address: "Shenzhen" }]);
    await searchPlaces("Basis", ["school"]);
    assert.equal(calls, 2);
    globalThis.fetch = async () => new Response("upstream secret error", { status: 403 });
    await assert.rejects(searchPlaces("Basis"), { error: "places_unavailable", status: 503, cause: new Error("Places request failed (HTTP 403)") });
    const failure = new Error("timeout");
    globalThis.fetch = async () => { throw failure; };
    await assert.rejects(searchPlaces("Basis"), { status: 503, cause: failure });
  } finally {
    globalThis.fetch = fetch;
    if (key === undefined) delete process.env.GOOGLE_PLACES_API_KEY; else process.env.GOOGLE_PLACES_API_KEY = key;
  }
});
