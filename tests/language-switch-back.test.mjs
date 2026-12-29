import { test } from "node:test";
import assert from "node:assert/strict";

// Minimal DOM fake: just enough for i18n's DOM translation + restore.
class FakeText {
  constructor(data) { this.data = data; this.isConnected = true; }
}
class FakeElement {
  constructor(texts, attrs = {}) {
    this.texts = texts;
    this.attrs = new Map(Object.entries(attrs));
    this.isConnected = true;
  }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  setAttribute(name, value) { this.attrs.set(name, value); }
  querySelectorAll() { return []; }
}

const heading = new FakeText("الرئيسية");
const button = new FakeText("ابدأ التدريب");
const body = new FakeElement([heading, button], { "aria-label": "أقسام منصة نيفاليا" });

globalThis.Element = FakeElement;
globalThis.NodeFilter = { SHOW_TEXT: 4 };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.document = {
  body,
  documentElement: { dataset: {}, style: {} },
  createTreeWalker(root) {
    const nodes = root instanceof FakeText ? [root] : root.texts;
    let i = 0;
    return { nextNode: () => nodes[i++] ?? null };
  },
};
globalThis.localStorage = {
  store: new Map(),
  getItem(k) { return this.store.get(k) ?? null; },
  setItem(k, v) { this.store.set(k, v); },
};

const { prefs, startDomTranslation, saveLocalPrefs, loadLocalPrefs } =
  await import("../src/i18n.ts");

test("language switches Arabic -> English -> Arabic repeatedly", () => {
  for (let round = 0; round < 3; round++) {
    prefs.lang = "en";
    saveLocalPrefs();
    startDomTranslation();
    assert.equal(heading.data, "Home", `round ${round}: heading in English`);
    assert.equal(button.data, "Start training", `round ${round}: button in English`);
    assert.equal(body.getAttribute("aria-label"), "Nivalia sections");

    prefs.lang = "ar";
    saveLocalPrefs();
    startDomTranslation();
    assert.equal(heading.data, "الرئيسية", `round ${round}: heading back in Arabic`);
    assert.equal(button.data, "ابدأ التدريب", `round ${round}: button back in Arabic`);
    assert.equal(body.getAttribute("aria-label"), "أقسام منصة نيفاليا");
  }
  // Saved choice survives reload in both directions.
  prefs.lang = "en"; saveLocalPrefs();
  prefs.lang = "ar"; loadLocalPrefs();
  assert.equal(prefs.lang, "en");
  prefs.lang = "ar"; saveLocalPrefs();
  prefs.lang = "en"; loadLocalPrefs();
  assert.equal(prefs.lang, "ar");
});
