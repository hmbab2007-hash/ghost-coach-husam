import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

test("visitor sees homepage and informational platform sections", () => {
  for (const label of ["الرئيسية", "الرياضات", "كيف تعمل", "الدعم الفني", "الأسئلة الشائعة", "سياسة الخصوصية"]) {
    assert.match(app, new RegExp(label));
  }
  assert.doesNotMatch(app, /if \(!signedIn\) \{\s*return/);
});

test("actual use is locked for visitors", () => {
  assert.match(app, /if \(!signedIn\) requireAccount\(`بدء تدريب/);
  assert.match(app, /page === "sessions" \|\| page === "account"\) && !signedIn/);
  assert.match(app, /تقدر تتصفح نيفاليا وتتعرف عليها بدون حساب/);
});

test("support uses a real email route", () => {
  assert.match(app, /mailto:forhusam829@gmail\.com/);
});

test("menus are separate screens, home is presentation only", () => {
  assert.match(app, /قوائم المنصة/);
  assert.match(app, /رجوع للرئيسية/);
  assert.match(app, /page === "sports" &&/);
  assert.match(app, /page === "how" && howSection/);
  assert.match(app, /page === "settings"/);
  assert.doesNotMatch(app, /page === "home" \|\| page === "sports"/);
  assert.doesNotMatch(app, /page === "home" \|\| page === "how"/);
  assert.doesNotMatch(app, /page === "home" \|\| page === "account"/);
});
