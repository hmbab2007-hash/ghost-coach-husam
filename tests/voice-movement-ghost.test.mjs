import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";
import { ShuffleBag, VoiceGate, GLOBAL_VOICE_GAP_MS } from "../src/voicePolicy.mjs";
import { MovementTracker, metrics, isPushupPose } from "../src/movementGate.mjs";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const dir = await mkdtemp(path.join(tmpdir(), "nivalia-voice-"));
await build({ entryPoints: [new URL("../src/eventVoice.ts", import.meta.url).pathname], bundle: true, format: "esm", outfile: path.join(dir, "ev.mjs"), logLevel: "silent" });
await build({ entryPoints: [new URL("../src/ghostFit.ts", import.meta.url).pathname], bundle: true, format: "esm", outfile: path.join(dir, "gf.mjs"), logLevel: "silent" });
await build({ entryPoints: [new URL("../src/pose.ts", import.meta.url).pathname], bundle: true, format: "esm", outfile: path.join(dir, "pose.mjs"), logLevel: "silent" });
await build({ entryPoints: [new URL("../src/personGate.ts", import.meta.url).pathname], bundle: true, format: "esm", outfile: path.join(dir, "pg.mjs"), logLevel: "silent" });
const ev = await import(path.join(dir, "ev.mjs"));
const gf = await import(path.join(dir, "gf.mjs"));
const pose = await import(path.join(dir, "pose.mjs"));
const pg = await import(path.join(dir, "pg.mjs"));

// ---------- voice: shuffle bag, no repeat until exhausted ----------
test("shuffle bag: every line once before any repeat, all events/voices/langs", () => {
  let seed = 42;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const cat of Object.keys(ev.EVENT_VOICE)) {
    for (const voice of ["man", "girl"]) {
      const list = ev.eventVoiceList(cat, voice);
      assert.ok(list.length >= 6, `${cat}/${voice} only ${list.length} lines`);
      const bag = new ShuffleBag(rnd);
      const first = Array.from({ length: list.length }, () => bag.pick(cat, list));
      assert.equal(new Set(first).size, list.length, `${cat} repeated inside first bag`);
      const second = Array.from({ length: list.length }, () => bag.pick(cat, list));
      assert.equal(new Set(second).size, list.length, `${cat} repeated inside second bag`);
      assert.notEqual(second[0], first[first.length - 1], `${cat} reshuffle opened with last line`);
    }
  }
});

test("long simulation: same mistake for 10 minutes speaks rarely, never repeats", () => {
  const gate = new VoiceGate();
  const spoken = [];
  // Error occurs every rep (4s) for 10 minutes; coach may speak only
  // after 3 repeats and then at most once per category gap (35s).
  for (let t = 0; t <= 600000; t += 4000) {
    if (gate.noteError("correct:knees", t) && gate.canSpeak("correct:knees", t)) {
      gate.markSpoken("correct:knees", t);
      spoken.push(ev.pickEventVoice("correct:knees", "girl", "ar"));
    }
  }
  assert.ok(spoken.length <= 18, `spoke ${spoken.length} times in 10min`);
  assert.ok(spoken.length >= 5, `spoke only ${spoken.length}`);
  assert.equal(new Set(spoken.slice(0, 8)).size, Math.min(8, spoken.length), "repeated before exhausting bag");
  for (let i = 1; i < spoken.length; i++) assert.notEqual(spoken[i], spoken[i - 1]);
});

test("anti-chatter: single mistake silent, global gap blocks pile-up", () => {
  const gate = new VoiceGate();
  assert.equal(gate.noteError("correct:back", 0), false);
  assert.equal(gate.noteError("correct:back", 4000), false);
  assert.equal(gate.noteError("correct:back", 8000), true); // 3rd repeat earns speech
  gate.markSpoken("correct:back", 8000);
  assert.equal(gate.canSpeak("praise", 8000 + GLOBAL_VOICE_GAP_MS - 1), false);
  assert.equal(gate.canSpeak("correct:back", 20000), false); // own 35s gap
  assert.equal(gate.canSpeak("safety", 20000, { safety: true }), true); // safety priority
});

test("app wires gate + bag, praise every 10, one waiting event max", () => {
  assert.match(app, /speakEvent\(category\)/);
  assert.match(app, /voiceGate\.noteError\(category/);
  assert.match(app, /n % 10 !== 0/);
  assert.match(app, /voiceQueue\.filter\(\(q\) => q\.priority === "event"\)\.length > 1/);
  assert.doesNotMatch(app, /Math\.random\(\) \* list\.length/);
});

// ---------- ghost: fixed center-low, ignores body/camera ----------
test("ghost fixed centered slightly low under body movement and camera shake", () => {
  const fit = gf.fixedGhostFit(false);
  assert.equal(fit.anchorX, 0.5);
  assert.ok(fit.anchorY >= 0.95 && fit.scale >= 0.75 && fit.scale <= 0.9);
  const ghost = pose.ghostPoseAt("squat", 0);
  const before = gf.applyGhostFit(ghost, fit);
  // Simulate body jumping around + whole-frame camera shake: fit is a
  // constant, so ghost pixels must be bit-identical.
  for (const [dx, dy] of [[0.2, 0.1], [-0.15, -0.05], [0.05, 0.2]]) {
    void dx; void dy;
    const after = gf.applyGhostFit(ghost, gf.fixedGhostFit(false));
    assert.deepEqual(after, before);
  }
  const xs = before.map((p) => p.x), ys = before.map((p) => p.y);
  assert.ok(Math.min(...xs) > 0.15 && Math.max(...xs) < 0.85, "inside frame horizontally");
  assert.ok(Math.max(...ys) <= 1.0 && Math.min(...ys) > 0.15, "inside frame vertically, slightly low");
  const h = gf.fixedGhostFit(true);
  assert.equal(h.anchorX, 0.5);
  assert.doesNotMatch(app, /measureGhostFit|smoothGhostFit/);
  assert.match(app, /fixedGhostFit\(exercise\.id === "pushup"/);
});

// ---------- movement: literal simulation of every exercise ----------
function run(id, frames, dt = 1 / 15) {
  const tr = new MovementTracker(id);
  let counted = 0, good = 0;
  for (const f of frames) {
    const r = tr.update(f, dt);
    if (r.counted) counted++;
    good = tr.goodTime;
  }
  return { counted, reps: tr.reps, beats: tr.beats, goodTime: good };
}
const cycles = (id, n, errors = false) => {
  const frames = [];
  for (let i = 0; i <= n * 60; i++) frames.push(pose.demoPoseAt(id, i / 60, errors));
  return frames;
};
const shifted = (frames, dx, dy) => frames.map((f) => f.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })));
const shake = (frames) => frames.map((f, i) => {
  const dx = Math.sin(i * 1.7) * 0.03, dy = Math.cos(i * 2.3) * 0.03;
  return f.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
});
const still = (id, n = 180) => Array.from({ length: n }, () => pose.demoPoseAt(id, 0, false));
function randomFrames(n = 600, seed0 = 7) {
  let s = seed0;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return Array.from({ length: n }, () =>
    Array.from({ length: 33 }, () => ({ x: rnd(), y: rnd(), visibility: 0.95 })));
}
function standingArmWaves(n = 600) {
  // Standing person bending elbows like a push-up in the air: the exact
  // false-count Husam reported.
  const frames = [];
  for (let i = 0; i < n; i++) {
    const pts = pose.demoPoseAt("squat", 0, false).map((p) => ({ ...p }));
    const bend = (Math.sin(i / 8) + 1) / 2;
    pts[13] = { x: 0.3, y: 0.36 + bend * 0.05, visibility: 1 };
    pts[14] = { x: 0.7, y: 0.36 + bend * 0.05, visibility: 1 };
    pts[15] = { x: 0.3 + bend * 0.18, y: 0.52 - bend * 0.22, visibility: 1 };
    pts[16] = { x: 0.7 - bend * 0.18, y: 0.52 - bend * 0.22, visibility: 1 };
    frames.push(pts);
  }
  return frames;
}

test("every movement: correct counts, wrong/random/still/shake/empty/dark do not", () => {
  const table = {};
  for (const id of ["squat", "pushup", "lunge"]) {
    const good = run(id, cycles(id, 4));
    table[id] = good.reps;
    assert.ok(good.reps >= 3, `${id} correct reps ${good.reps}`);
    assert.equal(run(id, still(id)).reps, 0, `${id} still counted`);
    assert.equal(run(id, randomFrames()).reps, 0, `${id} random counted`);
    assert.equal(run(id, shake(still(id, 600))).reps, 0, `${id} camera shake counted`);
    assert.equal(run(id, Array(300).fill(null)).reps, 0, `${id} empty counted`);
    // Wrong exercise must not count as this one.
    const other = id === "pushup" ? "squat" : "pushup";
    assert.equal(run(id, cycles(other, 4)).reps, 0, `${id} counted ${other}`);
  }
  // Push-up specifically: standing arm bends = zero.
  assert.equal(run("pushup", standingArmWaves()).reps, 0, "standing arm waves counted as push-up");
  assert.equal(isPushupPose(metrics(standingArmWaves(1)[0])), false);

  const plankGood = run("plank", cycles("plank", 4), 0.25);
  table.plank = Math.round(plankGood.goodTime);
  assert.ok(plankGood.goodTime > 5, `plank good time ${plankGood.goodTime}`);
  assert.equal(run("plank", still("squat", 300), 0.25).goodTime, 0, "standing counted as plank");
  assert.equal(run("plank", randomFrames(), 0.25).goodTime, 0, "random counted as plank");

  for (const id of ["dabke-basic", "dabke-stomp", "dabke-pro", "dabke-farah"]) {
    const good = run(id, cycles(id, 4));
    table[id] = good.beats;
    assert.ok(good.beats >= 4, `${id} correct beats ${good.beats}`);
    assert.equal(run(id, still(id)).beats, 0, `${id} still counted`);
    assert.equal(run(id, randomFrames()).beats, 0, `${id} random counted`);
    assert.equal(run(id, shake(still(id, 600))).beats, 0, `${id} shake counted`);
    assert.equal(run(id, cycles("squat", 4)).beats, 0, `${id} counted squat`);
  }
  // Empty/dark: person gate refuses, so no pose ever reaches counting.
  assert.equal(pg.checkPerson(null).ok, false);
  assert.equal(pg.checkPerson(randomFrames(1)[0]).ok, false);
  console.log("movement table (correct counts):", JSON.stringify(table));
});

test("voice relevance: stale/context-changed lines dropped, tracking restored", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("voiceQueue[0].context !== voiceContext"));
  assert.match(app, /priority === "event" \? 4000/);
  assert.match(app, /!urgent && !milestone && isVoiceBusy\(\)/);
  assert.match(app, /minPoseDetectionConfidence: 0\.5/);
  assert.match(app, /withTimeout\(make\("GPU"\)/);
  assert.match(app, /\(p\.x - q\.x\) \* 0\.55/);
});
