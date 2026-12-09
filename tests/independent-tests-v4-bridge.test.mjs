import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bridge = readFileSync(new URL("./independent-tests-v4-bridge.js", import.meta.url), "utf8");

test("independent persistence stays isolated from challenge test tables", () => {
  assert.match(bridge, /const TABLE = "independent_tests"/);
  assert.doesNotMatch(bridge, /student_test_attempts|challenge_test/i);
});

test("shared drafts use optimistic version checks", () => {
  assert.match(bridge, /eq\("draft_version", expectedVersion\)/);
  assert.match(bridge, /draft_version: expectedVersion \+ 1/);
});

test("a final result is persisted before the caller can clear a draft", () => {
  assert.match(bridge, /async function complete\(/);
  assert.match(bridge, /status: "completed"/);
  assert.match(bridge, /result_data: finalRecord/);
  assert.match(bridge, /لم نحذف نسخة المسودة المحلية/);
});

test("retests create a new draft linked to the completed source record", () => {
  assert.match(bridge, /async function createRetest\(/);
  assert.match(bridge, /retestOf: oldRecord\.id/);
});

test("all operations verify the active administrator", () => {
  assert.match(bridge, /async function requireAdmin\(/);
  assert.match(bridge, /is_active/);
});

test("result edits validate the record shape and refresh its update timestamp", () => {
  assert.match(bridge, /typeof finalRecord !== "object" \|\| Array\.isArray\(finalRecord\)/);
  assert.match(bridge, /updated_at: new Date\(\)\.toISOString\(\)/);
});

test("search neutralizes PostgREST filter syntax characters", () => {
  assert.ok(bridge.includes('replace(/[,%()_*]/g, " ")'));
});

test("editing earned and total score recalculates the stored percentage consistently", () => {
  assert.match(bridge, /const normalized = \{ \.\.\.resultData, earned_score: earned, total_score: total, percentage \}/);
  assert.match(bridge, /percentage = Number\(\(earned \/ total \* 100\)\.toFixed\(2\)\)/);
  assert.match(bridge, /earned > total/);
  assert.match(bridge, /result_data: normalized/);
});
