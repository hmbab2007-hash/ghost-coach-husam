import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

// Bundle the real gate code and simulate landmark scenarios against it.
const dir = await mkdtemp(path.join(tmpdir(), "person-gate-"));
const outfile = path.join(dir, "gate.mjs");
await build({
  entryPoints: [new URL("../src/personGate.ts", import.meta.url).pathname],
  bundle: true, format: "esm", outfile, logLevel: "silent",
});
const { checkPerson, lightAllowsCounting, PersonStability } = await import(outfile);

// A plausible standing person, 33 landmarks, high visibility.
function person(vis = 0.92, jitter = 0) {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: vis }));
  const set = (i, x, y) => { pts[i] = { x: x + jitter, y, visibility: vis }; };
  set(0, 0.5, 0.08);            // nose
  set(11, 0.4, 0.2); set(12, 0.6, 0.2);   // shoulders
  set(13, 0.34, 0.38); set(14, 0.66, 0.38); // elbows
  set(15, 0.32, 0.55); set(16, 0.68, 0.55); // wrists
  set(23, 0.44, 0.48); set(24, 0.56, 0.48); // hips
  set(25, 0.43, 0.7); set(26, 0.57, 0.7);   // knees
  set(27, 0.42, 0.92); set(28, 0.58, 0.92); // ankles
  return pts;
}
// Deterministic pseudo-random noise landmarks (empty-room hallucination).
function noise(seed, vis) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return Array.from({ length: 33 }, () => ({ x: rnd(), y: rnd(), visibility: vis }));
}

test("empty room: no pose and noise poses never pass", () => {
  assert.equal(checkPerson(null).ok, false);
  assert.equal(checkPerson(undefined).ok, false);
  assert.equal(checkPerson([]).ok, false);
  for (let seed = 1; seed <= 40; seed++) {
    assert.equal(checkPerson(noise(seed, 0.3)).ok, false, `noise seed ${seed}`);
    assert.equal(checkPerson(noise(seed, 0.95)).ok, false, `confident noise seed ${seed}`);
  }
});

test("dark / unclear: low or missing visibility never passes", () => {
  assert.equal(checkPerson(person(0.4)).ok, false);
  assert.equal(checkPerson(person(0.6)).ok, false);
  const noVis = person().map(({ x, y }) => ({ x, y })); // visibility missing
  assert.equal(checkPerson(noVis).ok, false);
  assert.equal(lightAllowsCounting(null), false);
  assert.equal(lightAllowsCounting(10), false);  // dark room
  assert.equal(lightAllowsCounting(57), false);
  assert.equal(lightAllowsCounting(90), true);   // normal room light
  assert.equal(lightAllowsCounting(250), false); // blown out
});

test("real clear person passes; implausible bodies do not", () => {
  assert.equal(checkPerson(person(0.92)).ok, true);
  assert.equal(checkPerson(person(0.75)).ok, true);
  const tiny = person(0.95).map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * 0.1, y: 0.5 + (p.y - 0.5) * 0.1 }));
  assert.equal(checkPerson(tiny).ok, false);
  const collapsed = person(0.95).map((p) => ({ ...p, y: 0.5 }));
  assert.equal(checkPerson(collapsed).ok, false);
});

test("stability: needs sustained presence; one bad frame resets", () => {
  const st = new PersonStability();
  let stable = false;
  for (let i = 0; i < 20; i++) {
    stable = st.update(checkPerson(person(0.92, Math.sin(i) * 0.004)), person(0.92), i * 66);
  }
  assert.equal(stable, true);
  // Person leaves / lights go out: instantly not stable.
  assert.equal(st.update(checkPerson(null), null, 2000), false);
  // A single confident noise frame can never become stable.
  const st2 = new PersonStability();
  assert.equal(st2.update(checkPerson(person(0.95)), person(0.95), 0), false);
  // Teleporting centroid (noise) resets stability.
  const st3 = new PersonStability();
  for (let i = 0; i < 20; i++) st3.update(checkPerson(person(0.92)), person(0.92), i * 66);
  const shifted = person(0.92).map((p) => ({ ...p, x: Math.min(0.98, p.x + 0.35) }));
  assert.equal(st3.update(checkPerson(shifted), shifted, 2000), false);
});

test("app wiring: counting requires stable person and light; stale pose never kept", () => {
  assert.match(app, /personStableRef\.current && lightAllowsCounting\(envStateRef\.current\.avgLum\)/);
  assert.match(app, /if \(pts && running && personReady\)/);
  assert.match(app, /visibility: p\.visibility \?\? 0/);
  assert.doesNotMatch(app, /visibility: p\.visibility \?\? 1/);
  assert.doesNotMatch(app, /keep last pose/);
  assert.match(app, /مش شايفك! قرّب من الكاميرا وشغّل ضو/);
});
