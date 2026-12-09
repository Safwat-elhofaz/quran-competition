import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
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

test("hosted exams use the local Mushaf library and block remote Quran sources", () => {
  assert.match(host, /url\.origin!==location\.origin/);
  assert.match(host, /pageText=async function\(page\)/);
  assert.match(host, /safwa_v4_offline/);
  assert.match(host, /offlineWrite\("text",page,result\)/);
  assert.match(host, /offlineRead\("text",page\)/);
  assert.match(host, /offlineWrite\("lines",page,result\)/);
  assert.match(host, /offlineKeys=async store/);
  assert.match(host, /images\.length<604\|\|texts\.length<604\|\|lines\.length<604/);
  assert.match(host, /المكتبة مكتملة على هذا الجهاز/);
  assert.match(host, /getAyahLines=async function\(page\)/);
  assert.match(host, /libShow=async function\(page\)/);
  assert.match(host, /const examActive=\(\)=>/);
  assert.match(host, /if\(examActive\(\)&&url\.origin!==location\.origin\)/);
  assert.match(host, /if\(!examActive\(\)\)\{const result=await originalPageText\(page\)/);
  assert.match(host, /if\(!examActive\(\)\)return originalLibShow\(page\)/);
  assert.match(host, /if\(examActive\(\)\)\{site="lib"/);
  assert.match(host, /data-qsource/);
});

test("both host shell and injected V4 hooks are valid JavaScript", () => {
  const start = host.indexOf("<script>") + 8;
  const end = host.indexOf("</script>", start);
  assert.ok(start >= 8 && end > start, "host script exists");
  const outer = host.slice(start, end);
  assert.doesNotThrow(() => new vm.Script(outer));
  const marker = "script.textContent=`";
  const innerStart = outer.indexOf(marker) + marker.length;
  const innerEnd = outer.indexOf("`;", innerStart);
  assert.ok(innerStart >= marker.length && innerEnd > innerStart, "engine hook script exists");
  const hydrated = outer.slice(innerStart, innerEnd).replace("$" + "{JSON.stringify(config)}", "{}");
  assert.doesNotThrow(() => new vm.Script(hydrated));
});

test("library preparation caches all ayah-position maps before offline exams", () => {
  assert.match(host, /libGoButton\.onclick=async function\(event\)/);
  assert.match(host, /await getAyahLines\(page\)/);
  assert.match(host, /offlineWrite\("lines",page,result\)/);
  assert.match(host, /lines\.length<604/);
  assert.match(host, /خرائط مواضع الآيات/);
});

test("host can import and validate all 604 local KFGQPC page images", () => {
  assert.match(host, /function importMushafFolder\(files\)/);
  assert.match(host, /for\(let p=1;p<=604;p\+\+\)if\(!pages\.has\(p\)\)/);
  assert.match(host, /store\.put\(pages\.get\(p\),p\)/);
  assert.match(host, /webkitdirectory/);
  assert.match(host, /اختيار مجلد صفحات المصحف/);
});

test("resuming a draft warns when its audio attachment exists only on another device", () => {
  assert.match(host, /cfg\.draftState\.audio&&!attachedAudioFile/);
  assert.match(host, /ملف التسجيل الصوتي غير موجود على هذا الجهاز/);
  assert.match(host, /أعد إرفاقه قبل إنهاء الاختبار/);
});

test("offline Mushaf import UI retains KFGQPC attribution", () => {
  assert.match(host, /مجمع الملك فهد لطباعة المصحف الشريف/);
  assert.match(host, /dm\.qurancomplex\.gov\.sa/);
});
