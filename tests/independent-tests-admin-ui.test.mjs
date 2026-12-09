import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

test("independent tests are loaded as a separate dashboard page", () => {
  assert.match(html, /إدارة الاختبارات المستقلة/);
  assert.match(html, /tests\/independent-tests-v4-bridge\.js/);
  assert.match(app, /key:"independentTests"/);
  assert.match(app, /if\(key==="independentTests"\)loadIndependentTestManagement\(\)/);
});

test("independent test management supports search and type/status filters", () => {
  assert.match(html, /id="independentTestSearch"/);
  assert.match(html, /id="independentTestTypeFilter"/);
  assert.match(html, /id="independentTestStatusFilter"/);
  assert.match(app, /SafwaIndependentTests\.list\(db/);
  assert.match(app, /renderIndependentTestManagement/);
  assert.match(html, /id="independentTestStudentSearch"/);
  assert.doesNotMatch(html, /id="independentTestStudent"/);
  assert.match(app, /matchesStudentName\(s\.full_name,normalized\)/);
  assert.match(app, /normalizeIndependentCode\(s\.student_code\)/);
});

test("independent test UI is not inserted into challenge test management", () => {
  const challengePanel = html.slice(html.indexOf('class="admin-accordion test-management-accordion"'), html.indexOf('class="admin-accordion independent-test-management-accordion"'));
  assert.ok(challengePanel.length > 0);
  assert.doesNotMatch(challengePanel, /independentTestManagementList/);
});

test("student profile shows an isolated independent file with exactly three statistics", () => {
  assert.match(html, /tests\/independent-student-file\.js/);
  assert.match(app, /SafwaIndependentStudentFile\.render\(adminIndependentTests,student\.id\)/);
  const helper = readFileSync(new URL("./independent-student-file.js", import.meta.url), "utf8");
  assert.match(helper, /عدد الاختبارات المكتملة/);
  assert.match(helper, /عدد الاختبارات حسب النوع/);
  assert.match(helper, /آخر نتيجة/);
  assert.doesNotMatch(helper, /متوسط|المعدل العام/);
});

test("student independent history exposes details, edit, and retest actions", () => {
  const helper = readFileSync(new URL("./independent-student-file.js", import.meta.url), "utf8");
  assert.match(helper, /data-independent-detail/);
  assert.match(helper, /data-independent-edit/);
  assert.match(helper, /data-independent-retest/);
  assert.match(app, /SafwaIndependentTests\.updateResult/);
  assert.match(app, /SafwaIndependentTests\.createRetest/);
});

test("all-student independent test list searches by date and opens saved result details", () => {
  assert.match(app, /row\.created_at\?new Date\(row\.created_at\)\.toLocaleString/);
  assert.match(app, /date\.includes\(normalizedTerm\)/);
  assert.match(app, /data-independent-view/);
  assert.match(app, /independent-admin-detail-/);
  assert.match(app, /detail\.open=!detail\.open/);
});
