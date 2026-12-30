import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const manifest = JSON.parse(readFileSync("public/voice/manifest.json", "utf8"));
const src = readFileSync("src/eventVoice.ts", "utf8");
const paragraphs = [...src.matchAll(/"([^"]{40,})"/g)].map((m) => m[1]).filter((t) => /[.!؟]/.test(t) && /[\u0600-\u06FF]/.test(t) && !t.includes("EVENT_VOICE") && !t.includes("\n") && !t.includes("filter"));

test("event paragraphs are 1-5 sentences with recorded female clips in both languages", () => {
  assert.ok(paragraphs.length >= 300, `expected >=80 paragraphs, got ${paragraphs.length}`);
  for (const p of paragraphs) {
    const sentences = p.split(/[.!؟]+/).map((x) => x.trim()).filter(Boolean);
    assert.ok(sentences.length >= 1 && sentences.length <= 5, `${sentences.length} sentences: ${p}`);
    const file = manifest.ar[p];
    assert.ok(file, `no Arabic clip for: ${p}`);
    assert.ok(manifest.en[p]?.text, `no English text for: ${p}`);
    for (const set of ["ar-man", "ar-girl", "en-man", "en-girl"]) {
      assert.ok(existsSync(`public/voice/${set}/${file}`), `missing ${set}/${file}`);
    }
  }
});

test("Nivalia introduces herself in opening phrases", () => {
  const intros = paragraphs.filter((p) => p.includes("أنا نيفاليا"));
  assert.ok(intros.length >= 4);
});
