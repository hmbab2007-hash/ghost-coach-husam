import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const voice = await readFile(new URL("../src/eventVoice.ts", import.meta.url), "utf8");

const dir = await mkdtemp(path.join(tmpdir(), "sensitivity-"));
const outfile = path.join(dir, "gate.mjs");
await build({
  entryPoints: [new URL("../src/personGate.ts", import.meta.url).pathname],
  bundle: true, format: "esm", outfile, logLevel: "silent",
});
const { checkPerson, PersonStability } = await import(outfile);

function person(vis = 0.92) {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: vis }));
  const set = (i, x, y) => { pts[i] = { x, y, visibility: vis }; };
  set(0, 0.5, 0.08);
  set(11, 0.4, 0.2); set(12, 0.6, 0.2);
  set(13, 0.34, 0.38); set(14, 0.66, 0.38);
  set(15, 0.32, 0.55); set(16, 0.68, 0.55);
  set(23, 0.44, 0.48); set(24, 0.56, 0.48);
  set(25, 0.43, 0.7); set(26, 0.57, 0.7);
  set(27, 0.42, 0.92); set(28, 0.58, 0.92);
  return pts;
}

test("sensitivity: ordinary-room body with moderate confidence passes, noise still fails", () => {
  assert.equal(checkPerson(person(0.65)).ok, true); // was rejected at 0.68 gate
  assert.equal(checkPerson(person(0.45)).ok, false);
  let s = 7;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let k = 0; k < 40; k++) {
    const noise = Array.from({ length: 33 }, () => ({ x: rnd(), y: rnd(), visibility: 0.95 }));
    assert.equal(checkPerson(noise).ok, false);
  }
});

test("stability: one dropped frame does not wipe track, two do; nothing counts unseen", () => {
  const st = new PersonStability();
  let stable = false;
  for (let i = 0; i < 12; i++) stable = st.update(checkPerson(person()), person(), i * 66);
  assert.equal(stable, true);
  assert.equal(st.update(checkPerson(null), null, 900), false); // grace: not counting
  assert.equal(st.update(checkPerson(person()), person(), 966), true); // resumes
  st.update(checkPerson(null), null, 1032);
  assert.equal(st.update(checkPerson(null), null, 1098), false);
  assert.equal(st.update(checkPerson(person()), person(), 1164), false); // must re-stabilize
});

test("first-version detector thresholds and fixed smoothing restored", () => {
  assert.match(app, /minPoseDetectionConfidence: 0\.5/);
  assert.match(app, /minTrackingConfidence: 0\.5/);
  assert.match(app, /\(p\.x - q\.x\) \* 0\.55/);
});

test("voice reactions expanded: many variants per event", () => {
  const count = (cat) => voice.split(`"${cat}": [`).slice(1)
    .reduce((n, block) => n + (block.split("],")[0].match(/"[^"]{40,}"/g) ?? []).length, 0);
  assert.ok(count("praise") >= 10, `praise ${count("praise")}`);
  assert.ok(count("waiting") >= 6);
  assert.ok(count("start") >= 6);
  assert.ok(count("safety") >= 2);
  const total = [...voice.matchAll(/"([^"]{40,})"/g)].length;
  assert.ok(total >= 140, `total paragraphs ${total}`);
});
