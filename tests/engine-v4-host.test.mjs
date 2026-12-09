import test from "node:test";
import assert from "node:assert/strict";\nimport vm from "node:vm";
import { readFileSync } from "node:fs";

const host = readFileSync(new URL("./engine-v4.host.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

test("V4 host waits for the original engine before installing hooks", () => {
  assert.match(host, /readyState==="complete"/);
  assert.match(host, /frame\.addEventListener\("load",inject/);
});

test("engine completion waits for server acknowledgement before original finish", () => {
  assert.match(host, /await ask\("SAFWA_V4_COMPLETE"/);
  assert.match(host, /return originalFinish\.apply\(this,arguments\)/);
  assert.ok(host.indexOf('await ask("SAFWA_V4_COMPLETE"') < host.indexOf("return originalFinish.apply(this,arguments)"));
});

test("draft autosaves are synchronized and versioned through the admin bridge", () => {
  assert.match(host, /SAFWA_V4_DRAFT/);
  assert.match(host, /draftVersion:cfg\.draftVersion/);
  assert.match(app, /SafwaIndependentTests\.saveDraft/);
});

test("admin launches the engine with a selected student and a separate draft", () => {
  assert.match(app, /SafwaIndependentTests\.createDraft/);
  assert.match(app, /studentCode:activeIndependentDraft\.student_code/);
  assert.match(app, /tests\/engine-v4\.host\.html/);
});

test("completed independent results are saved through the isolated table bridge", () => {
  assert.match(app, /SafwaIndependentTests\.complete/);
  assert.match(app, /SAFWA_V4_COMPLETE/);
  assert.match(app, /SAFWA_V4_ADMIN_ACK/);
});

test("both host shell and injected V4 hooks are valid JavaScript", () => {
  const outer = host.match(/<script>([\\s\\S]*?)<\\/script>/)?.[1];
  assert.ok(outer, "host script exists");
  assert.doesNotThrow(() => new vm.Script(outer));
  const inner = outer.match(/script\\.textContent=\`([\\s\\S]*?)\`;/)?.[1];
  assert.ok(inner, "engine hook script exists");
  const hydrated = inner.replace('${JSON.stringify(config)}', "{}");
  assert.doesNotThrow(() => new vm.Script(hydrated));
});
