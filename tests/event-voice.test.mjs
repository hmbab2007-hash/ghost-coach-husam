import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const manifest = JSON.parse(readFileSync("public/voice/manifest.json", "utf8"));
const src = readFileSync("src/eventVoice.ts", "utf8");
const paragraphs = [...src.matchAll(/"([^"]{40,})"/g)].map((m) => m[1]).filter((t) => /[.!؟]/.test(t));

test("event paragraphs are 3-5 sentences with recorded female clips in both languages", () => {
  assert.ok(paragraphs.length >= 80, `expected >=80 paragraphs, got ${paragraphs.length}`);
  for (const p of paragraphs) {
    const sentences = p.split(/[.!؟]+/).map((x) => x.trim()).filter(Boolean);
    assert.ok(sentences.length >= 3 && sentences.length <= 5, `${sentences.length} sentences: ${p}`);
    const file = manifest.ar[p];
    assert.ok(file, `no Arabic clip for: ${p}`);
    assert.ok(manifest.en[p]?.text, `no English text for: ${p}`);
    for (const set of ["ar-woman", "ar-girl", "en-woman", "en-girl"]) {
      assert.ok(existsSync(`public/voice/${set}/${file}`), `missing ${set}/${file}`);
    }
  }
});

test("Nivalia introduces herself in opening phrases", () => {
  const intros = paragraphs.filter((p) => p.includes("أنا نيفاليا"));
  assert.ok(intros.length >= 4);
});
