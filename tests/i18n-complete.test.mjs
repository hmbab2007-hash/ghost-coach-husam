import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const i18n = await readFile(new URL("../src/i18n.ts", import.meta.url), "utf8");
const theme = await readFile(new URL("../src/theme.css", import.meta.url), "utf8");
const manifest = JSON.parse(await readFile(new URL("../src/voice-manifest.json", import.meta.url), "utf8"));

// Internal-only Arabic: microphone speech-normalization synonyms that are
// never displayed. Everything else Arabic in the UI must translate.
const INTERNAL_ONLY = new Set([
  "الآن", "هكذا", "حتى", "لا", "تريد", "هيا", "قليلًا", "كثيرًا",
  "جيد", "قدميك", "قدمك", "يديك", "انظر إلى",
]);

function enKeys() {
  const keys = new Set();
  for (const m of i18n.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g)) {
    try { keys.add(JSON.parse(`"${m[1]}"`)); } catch { keys.add(m[1]); }
  }
  return keys;
}

function uiArabicStrings() {
  const lits = new Set();
  for (const m of app.matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
    let s = m[1] ?? m[2];
    if (!s || s.includes("${")) continue;
    try { s = JSON.parse(`"${s.replace(/"/g, '\\"')}"`); } catch { /* keep raw */ }
    if (/[\u0600-\u06FF]/.test(s)) lits.add(s.trim());
  }
  for (const m of app.matchAll(/>([^<>{}]+)</g)) {
    const s = m[1].trim().replace(/\s+/g, " ");
    if (/[\u0600-\u06FF]/.test(s) && s.length < 300 && !s.includes("return (")) lits.add(s);
  }
  return lits;
}

test("every displayed Arabic string has an English translation", () => {
  const en = enKeys();
  const voice = new Set(Object.keys(manifest.en));
  const missing = [...uiArabicStrings()].filter(
    (s) => s && !en.has(s) && !voice.has(s) && !INTERNAL_ONLY.has(s) && !/^[٠-٩]+$/.test(s),
  );
  assert.deepEqual(missing, [], `untranslated UI strings: ${missing.join(" | ")}`);
});

test("install-app and sports content translate to English", () => {
  for (const s of ["ثبّت التطبيق", "📲 ثبّت تطبيق نيفاليا على جوالك", "أو نزّل ملف APK للأندرويد مباشرة"]) {
    assert.ok(enKeys().has(s), s);
  }
});

test("bottom menus stay on screen in English (LTR) and Arabic (RTL)", () => {
  const nav = theme.match(/\.platform-bottom-nav \{([\s\S]*?)\}/)?.[1] ?? "";
  assert.match(nav, /left:50%; transform:translateX\(-50%\);/);
  assert.doesNotMatch(nav, /inset-inline:50%/);
});

test("switching back to Arabic restores originals", () => {
  assert.match(i18n, /function restoreOriginals\(\)/);
  assert.match(i18n, /if \(prefs\.lang !== "en"\) \{\s+restoreOriginals\(\);/);
});
