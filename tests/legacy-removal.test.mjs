import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const challengeTests = readFileSync(new URL("../tests.js", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261230230000_remove_legacy_v4_and_independent_tests.sql", import.meta.url), "utf8");

test("legacy V4 and independent test entry points are removed from the portal", () => {
  for (const source of [html, app]) {
    assert.doesNotMatch(source, /independentTest|SafwaIndependentTests|independent-student-file|challenge-v4-integration|engine-v4|SAFWA_V4/i);
  }
});

test("challenge test management remains connected to its existing database flow", () => {
  assert.match(challengeTests, /admin_list_student_tests/);
  assert.match(challengeTests, /student_tests/);
  assert.match(html, /أرشيف اختبارات التحديات السابقة/);
  assert.match(html, /إدارة الاختبارات/);
});

test("cleanup migration removes only legacy V4 storage and keeps challenge test tables", () => {
  assert.match(migration, /drop table if exists public\.independent_tests/i);
  assert.match(migration, /drop function if exists public\.admin_complete_v4_challenge_test/i);
  assert.match(migration, /drop function if exists public\.admin_save_v4_challenge_test_draft/i);
  assert.match(migration, /create or replace function public\.admin_list_student_tests/i);
  assert.doesNotMatch(migration, /drop table if exists public\.student_tests/i);
  assert.doesNotMatch(migration, /drop table if exists public\.student_test_attempts/i);
});
