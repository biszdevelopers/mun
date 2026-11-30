import { test } from "node:test";
import assert from "node:assert/strict";
import { formSubmissionSchema, questionValueSchema } from "../app/lib/applications/validation";
import type { Question } from "../app/lib/applications/schema";

const questions: Question[] = [
  { id: "name", type: "text", title: "Name", required: true, maxLength: 5 },
  { id: "count", type: "number", title: "Count", required: true },
  { id: "entries", type: "multiple", title: "Entries", required: true, maxLength: 10 },
  { id: "grade", type: "radio", title: "Grade", required: true, options: ["G9", "G10"] },
  { id: "committees", type: "multiselect", title: "Committees", required: true, options: ["GA", "HRC", "SC"], maxSelections: 2 },
];
const valid = { "text:name": "Casey", "number:count": "0", "multiple:entries": ["Chair"], "radio:grade": "G10", "multiselect:committees": ["GA", "SC"] };

test("submission validation targets each required field and accepts zero and valid arrays", () => {
  const schema = formSubmissionSchema(questions);
  const empty = schema.safeParse({});
  assert.equal(empty.success, false);
  if (!empty.success) assert.deepEqual(empty.error.issues.map(issue => issue.path[0]), ["text:name", "number:count", "multiple:entries", "radio:grade", "multiselect:committees"]);
  assert.equal(schema.safeParse(valid).success, true);
  for (const [key, value] of [["text:name", " "], ["number:count", "NaN"], ["multiple:entries", [" "]], ["radio:grade", "G12"], ["multiselect:committees", ["GA", "SC", "HRC"]], ["multiselect:committees", ["GA", "GA"]], ["text:name", "Too long"], ["multiple:entries", ["x".repeat(11)]]]) {
    const result = schema.safeParse({ ...valid, [key as string]: value });
    assert.equal(result.success, false, String(key));
    if (!result.success) assert.equal(result.error.issues[0].path[0], key);
  }
});

test("drafts can remain incomplete while submission requires completion", () => {
  for (const question of questions) assert.equal(questionValueSchema(question).safeParse(undefined).success, true);
  assert.equal(formSubmissionSchema([{ id: "optional", title: "Optional", type: "text" }]).safeParse({}).success, true);
  assert.equal(questionValueSchema(questions[0]).safeParse(" ".repeat(6)).success, false);
});
