import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./engine-v4.original.html", import.meta.url), "utf8");

test("V4 baseline keeps its existing exam lifecycle entry points", () => {
  for (const marker of [
    "function build(",
    "function finish(",
    "function saveResult(",
    "function totals(",
    "function gradeName(",
    "function score(",
    "function draftSave(",
    "async function resumeDraft("
  ]) {
    assert.ok(source.includes(marker), `Missing V4 baseline marker: ${marker}`);
  }
});

test("V4 baseline draft and local-history keys are recorded", () => {
  assert.ok(source.includes("safwa_exam_draft_v1"));
  assert.ok(source.includes("safwa_students"));
});

test("V4 baseline scoring and grading thresholds remain present", () => {
  assert.match(source, /10-\(d\.dot\*\.25\+d\.circle\*\.5\+d\.slash\*1\+d\.x\*2\)/);
  assert.match(source, /function gradeName\(p\)/);
  assert.match(source, /function totals\(\)/);
});

test("external Quran dependencies are explicitly visible to the host-integration gate", () => {
  for (const marker of [
    "api.quran.com/api/v4/verses/by_page/",
    "https://quran.com/page/",
    "https://www.alim.org/quran/read-mushaf/",
    "https://cdn.jsdelivr.net/gh/"
  ]) {
    assert.ok(source.includes(marker), `Expected dependency marker not found: ${marker}`);
  }
});
