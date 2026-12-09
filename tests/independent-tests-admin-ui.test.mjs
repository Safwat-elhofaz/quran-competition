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
});

test("independent test UI is not inserted into challenge test management", () => {
  const challengePanel = html.slice(html.indexOf('class="admin-accordion test-management-accordion"'), html.indexOf('class="admin-accordion independent-test-management-accordion"'));
  assert.ok(challengePanel.length > 0);
  assert.doesNotMatch(challengePanel, /independentTestManagementList/);
});
