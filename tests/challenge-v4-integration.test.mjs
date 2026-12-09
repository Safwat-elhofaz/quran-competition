import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const integration = readFileSync(new URL("./challenge-v4-integration.js", import.meta.url), "utf8");
const host = readFileSync(new URL("./engine-v4.host.html", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261209160000_add_v4_challenge_attempt_results.sql", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("challenge test cards launch V4 against the exact assignment and attempt", () => {
  assert.match(integration, /data-challenge-v4-test=/);
  assert.match(integration, /testId:active\.test\.id/);
  assert.match(integration, /attemptNumber:active\.attemptNumber/);
  assert.match(integration, /payload\.testId!==active\.test\.id/);
  assert.match(integration, /test_type===\"hifz\"/);
});

test("challenge completion saves full V4 result through the dedicated challenge RPC", () => {
  assert.match(integration, /admin_complete_v4_challenge_test/);
  assert.match(integration, /p_result_data:record/);
  assert.match(migration, /result_data jsonb/);
  assert.match(migration, /engine_version text not null default 'manual'/);
  assert.match(migration, /approved_at=null,approved_by=null/);
  assert.match(migration, /admin_list_student_tests/);
  assert.match(migration, /admin_save_v4_challenge_test_draft/);
  assert.match(integration, /SAFWA_V4_DRAFT/);
});

test("host forwards challenge context and independent message handler is isolated", () => {
  assert.match(host, /testId:cfg\.testId/);
  assert.match(host, /attemptNumber:cfg\.attemptNumber/);
  assert.match(host, /cfg\.mode===\"challenge\"\)typeField\.disabled=true/);
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /if\(window\.__safwaChallengeV4Active\)return/);
  assert.match(app, /ensureIndependentTestRunner\(\)/);
  assert.match(app, /independentTestRunnerFrame/);
});

test("challenge V4 integration is loaded after the challenge test module", () => {
  assert.ok(index.indexOf('src="tests.js') < index.indexOf('src="tests/challenge-v4-integration.js'));
});

test("challenge V4 integration file is syntactically valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(integration));
});

test("completed challenge attempts cannot be relaunched or overwritten", () => {
  assert.match(integration, /const savedAttempt=\(test\.attempts\|\|\[\]\)\.find/);
  assert.match(integration, /if\(savedAttempt&&!\(savedDraft\?\.state/);
  assert.match(integration, /تم تسجيل نتيجة هذه المحاولة بالفعل/);
  assert.match(migration, /v_existing\.engine_version='v4'/);
  assert.match(migration, /and v_existing\.result_data=p_result_data/);
  assert.match(migration, /لا يمكن فتح مسودة جديدة لها/);
  assert.doesNotMatch(migration, /on conflict\(test_id,attempt_number\) do update/);
});
