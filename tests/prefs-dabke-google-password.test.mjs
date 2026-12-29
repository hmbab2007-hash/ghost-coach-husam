import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const i18n = await readFile(new URL("../src/i18n.ts", import.meta.url), "utf8");
const theme = await readFile(new URL("../src/theme.css", import.meta.url), "utf8");
const actions = await readFile(new URL("../api/actions.js", import.meta.url), "utf8");

test("man/girl voice only: four recorded sets, no woman option", async () => {
  for (const set of ["ar-man", "ar-girl", "en-man", "en-girl"]) {
    const files = (await readdir(new URL(`../public/voice/${set}/`, import.meta.url)))
      .filter((f) => f.endsWith(".mp3"));
    assert.ok(files.length >= 210, `${set} has ${files.length} clips`);
  }
  assert.doesNotMatch(app, /assets\/voice\/v\d+\.mp3/);
  assert.match(app, /صوت رجل/);
  assert.doesNotMatch(app, /صوت امرأة/);
  assert.match(app, /صوت بنت/);
});

test("language and theme settings saved to account and locally", () => {
  assert.match(app, /لغة المنصة/);
  assert.match(app, /مظهر المنصة/);
  assert.match(actions, /prefs:\$\{user\.id\}/);
  assert.match(actions, /\["ar", "en"\]\.includes\(args\.lang\)/);
  assert.match(actions, /\["dark", "light"\]\.includes\(args\.theme\)/);
  assert.match(actions, /\["man", "girl"\]\.includes\(args\.voice\)/);
  assert.match(i18n, /root\.dir = prefs\.lang === "ar" \? "rtl" : "ltr"/);
  assert.match(theme, /\[data-theme="light"\]/);
  assert.match(theme, /backdrop-filter: blur\(18px\) saturate\(1\.7\)/);
});

test("google registration requires setting a platform password", () => {
  assert.match(actions, /needPassword: true/);
  assert.match(actions, /password !== confirm/);
  assert.match(app, /حط كلمة مرور لحسابك بنيفاليا/);
  assert.match(app, /googleRegister\(\{ credential: pendingGoogle\.credential, password: googlePassword/);
});

test("dabke stages: named types, unlock by mastery, ghazal nine counts", () => {
  for (const name of ["الشمالية الأساسية", "الشعراوية", "الغزل", "الفره"]) {
    assert.match(app, new RegExp(name));
  }
  assert.match(app, /prevBest < 70/);
  assert.match(app, /dabke-pro" \? 9 : 6/);
  assert.match(app, /ثلاث دقّات قوية بالرجل اليمين/);
});
