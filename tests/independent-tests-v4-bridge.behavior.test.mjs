import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./independent-tests-v4-bridge.js", import.meta.url), "utf8");

function loadBridge() {
  const window = {};
  vm.runInNewContext(source, { window, Date, Number, String, Array, Object, Error });
  return window.SafwaIndependentTests;
}

function fakeDb({ profile = { user_id: "admin-1", display_name: "مشرف", is_active: true }, response = null } = {}) {
  const calls = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "admin-1", email: "admin@example.test" } }, error: null }) },
    from(table) {
      const call = { table, operation: null, payload: null, filters: [] };
      calls.push(call);
      const builder = {
        select(value) { call.selection = value; return this; },
        eq(column, value) { call.filters.push([column, value]); return this; },
        order(column, options) { call.order = [column, options]; return this; },
        or(value) { call.or = value; return this; },
        insert(value) { call.operation = "insert"; call.payload = value; return this; },
        update(value) { call.operation = "update"; call.payload = value; return this; },
        maybeSingle: async () => ({
          data: table === "admin_profiles" ? profile : (call.operation === null ? { id: "record-1", status: "draft", draft_version: 3 } : (response ?? { ...call.payload, id: "record-1" })),
          error: null
        }),
        single: async () => ({
          data: response ?? { ...call.payload, id: "record-1" },
          error: null
        }),
        then(resolve, reject) {
          return Promise.resolve({ data: response ?? [], error: null }).then(resolve, reject);
        }
      };
      return builder;
    }
  };
  return { db, calls };
}

test("createDraft stores the authenticated admin and a resumable draft", async () => {
  const api = loadBridge();
  const { db, calls } = fakeDb();
  const result = await api.createDraft(db, {
    studentId: "student-1",
    studentName: "طالب",
    studentCode: "12345",
    studentGroup: "الذهبي",
    testType: "سرد",
    scopeLabel: "البقرة"
  });
  const insert = calls.find(call => call.table === "independent_tests" && call.operation === "insert");
  assert.ok(insert);
  assert.equal(insert.payload.created_by, "admin-1");
  assert.equal(insert.payload.created_by_name, "مشرف");
  assert.equal(insert.payload.student_group, "الذهبي");
  assert.equal(insert.payload.status, "draft");
  assert.equal(Object.keys(insert.payload.draft_state).length, 0);
  assert.equal(result.id, "record-1");
});

test("saveDraft performs compare-and-swap and increments the shared version", async () => {
  const api = loadBridge();
  const { db, calls } = fakeDb();
  await api.saveDraft(db, "record-1", 4, { questions: [1, 2] });
  const update = calls.find(call => call.table === "independent_tests" && call.operation === "update");
  assert.equal(update.payload.draft_version, 5);
  assert.deepEqual(update.filters, [["id", "record-1"], ["status", "draft"], ["draft_version", 4]]);
});

test("complete persists the final V4 result and clears only the draft payload", async () => {
  const api = loadBridge();
  const { db, calls } = fakeDb();
  const record = { percentage: 92.5, earned_score: 37, total_score: 40, grade: "ممتاز" };
  await api.complete(db, "record-1", 2, record);
  const update = calls.find(call => call.table === "independent_tests" && call.operation === "update");
  assert.equal(update.payload.status, "completed");
  assert.equal(update.payload.draft_state, null);
  assert.equal(update.payload.result_data, record);
  assert.equal(update.payload.percentage, 92.5);
  assert.equal(update.payload.completed_by, "admin-1");
  assert.deepEqual(update.filters, [["id", "record-1"], ["status", "draft"], ["draft_version", 3]]);
});

test("inactive administrators cannot create independent tests", async () => {
  const api = loadBridge();
  const { db, calls } = fakeDb({ profile: { user_id: "admin-1", display_name: "مشرف", is_active: false } });
  await assert.rejects(
    api.createDraft(db, { studentId: "student-1", studentName: "طالب", studentCode: "12345" }),
    /غير مصرح/
  );
  assert.equal(calls.some(call => call.table === "independent_tests"), false);
});
