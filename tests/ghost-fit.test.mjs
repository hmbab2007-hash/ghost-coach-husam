import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const dir = await mkdtemp(path.join(tmpdir(), "ghost-fit-"));
const outfile = path.join(dir, "fit.mjs");
await build({
  entryPoints: [new URL("../src/ghostFit.ts", import.meta.url).pathname],
  bundle: true, format: "esm", outfile, logLevel: "silent",
});
const { measureGhostFit, smoothGhostFit, applyGhostFit, distanceGuidance, DEFAULT_FIT } =
  await import(outfile);

// Standing person at a given center/scale (scale 1 = full-frame ghost size).
function person(cx = 0.5, floorY = 0.93, scale = 1, crouch = 0) {
  const pts = Array.from({ length: 33 }, () => ({ x: cx, y: floorY, visibility: 0.95 }));
  const set = (i, dx, dy) => { pts[i] = { x: cx + dx * scale, y: floorY + dy * scale, visibility: 0.95 }; };
  set(0, 0, -0.83 + crouch * 0.2);            // nose
  set(11, -0.1, -0.73 + crouch * 0.18); set(12, 0.1, -0.73 + crouch * 0.18); // shoulders
  set(13, -0.15, -0.57 + crouch * 0.12); set(14, 0.15, -0.57 + crouch * 0.12);
  set(15, -0.16, -0.41 + crouch * 0.08); set(16, 0.16, -0.41 + crouch * 0.08);
  set(23, -0.07, -0.45 + crouch * 0.16); set(24, 0.07, -0.45 + crouch * 0.16); // hips
  set(25, -0.1, -0.23 + crouch * 0.05); set(26, 0.1, -0.23 + crouch * 0.05);
  set(27, -0.12, 0); set(28, 0.12, 0);        // ankles on the floor
  return pts;
}
// Canonical ghost standing pose (mirrors pose.ts STAND).
function ghost() {
  return person(0.5, 0.93, 1);
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("far body: ghost shrinks to the learner's size and floor spot", () => {
  const user = person(0.5, 0.8, 0.45); // stepped back: small in frame
  const fit = measureGhostFit(user);
  assert.ok(fit);
  near(fit.scale, 0.45, 0.03, "far scale");
  near(fit.anchorY, 0.8, 0.01, "far anchorY");
  const fitted = applyGhostFit(ghost(), fit);
  // Ghost shoulders/ankles land on the user's shoulders/ankles.
  near(fitted[11].x, user[11].x, 0.02, "ghost shoulderL x");
  near(fitted[12].x, user[12].x, 0.02, "ghost shoulderR x");
  near(fitted[27].y, user[27].y, 0.01, "ghost ankle y");
  near(fitted[0].y, user[0].y, 0.03, "ghost nose y");
});

test("near body: ghost grows with the learner, clamped inside frame", () => {
  const fit = measureGhostFit(person(0.5, 0.97, 1.1));
  near(fit.scale, 1.1, 0.04, "near scale");
  const huge = measureGhostFit(person(0.5, 0.99, 1.6));
  assert.ok(huge.scale <= 1.15, `clamp ${huge.scale}`);
});

test("shifted body: ghost moves sideways to where the learner stands", () => {
  for (const cx of [0.28, 0.72]) {
    const user = person(cx, 0.88, 0.7);
    const fit = measureGhostFit(user);
    near(fit.anchorX, cx, 0.02, `anchorX ${cx}`);
    const fitted = applyGhostFit(ghost(), fit);
    near((fitted[11].x + fitted[12].x) / 2, cx, 0.02, `ghost center ${cx}`);
  }
});

test("squatting does not shrink the ghost along with the crouch", () => {
  const standing = measureGhostFit(person(0.5, 0.9, 0.8, 0));
  const crouched = measureGhostFit(person(0.5, 0.9, 0.8, 1));
  assert.ok(
    Math.abs(crouched.scale - standing.scale) < 0.07,
    `crouch scale ${crouched.scale} vs standing ${standing.scale}`,
  );
});

test("smoothing: no swimming from jitter, converges when stepping back", () => {
  let fit = { ...DEFAULT_FIT };
  const far = measureGhostFit(person(0.5, 0.8, 0.45));
  for (let i = 0; i < 90; i++) fit = smoothGhostFit(fit, far, 1 / 30); // 3s
  near(fit.scale, 0.45, 0.02, "converged scale");
  // One jittery frame barely moves it.
  const jitter = measureGhostFit(person(0.56, 0.82, 0.55));
  const after = smoothGhostFit(fit, jitter, 1 / 30);
  assert.ok(Math.abs(after.scale - fit.scale) < 0.01, "jitter scale step");
  assert.ok(Math.abs(after.anchorX - fit.anchorX) < 0.01, "jitter anchor step");
});

test("horizontal (push-up/plank): anchored at wrists, scaled by body length", () => {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.95 }));
  const set = (i, x, y) => { pts[i] = { x, y, visibility: 0.95 }; };
  // Small push-up body, shifted left (far from camera).
  set(0, 0.3, 0.42); set(11, 0.35, 0.46); set(12, 0.37, 0.47);
  set(13, 0.35, 0.58); set(14, 0.38, 0.59); set(15, 0.34, 0.7); set(16, 0.38, 0.7);
  set(23, 0.5, 0.5); set(24, 0.51, 0.52); set(25, 0.62, 0.56); set(26, 0.63, 0.58);
  set(27, 0.72, 0.63); set(28, 0.73, 0.65);
  const fit = measureGhostFit(pts, true);
  assert.ok(fit && fit.scale < 0.75, `horizontal scale ${fit?.scale}`);
  near(fit.anchorX, 0.36, 0.02, "wrist anchor x");
  near(fit.anchorY, 0.7, 0.02, "wrist anchor y");
});

test("distance guidance: far is fine now, only too-small/too-close warn", () => {
  assert.equal(distanceGuidance(person(0.5, 0.85, 0.55)), "ok"); // distant but trackable
  assert.equal(distanceGuidance(person(0.5, 0.8, 0.32)), "far"); // too small to track
  assert.equal(distanceGuidance(person(0.5, 0.99, 1.16)), "close");
  assert.equal(distanceGuidance(person(0.5, 0.93, 1)), "ok");
  assert.equal(distanceGuidance(null), "ok");
  assert.equal(measureGhostFit(null), null);
});

test("stage wires the FIXED ghost (centered, slightly low, no chasing)", () => {
  assert.doesNotMatch(app, /measureGhostFit|smoothGhostFit/);
  assert.match(app, /fixedGhostFit\(exercise\.id === "pushup"/);
  assert.match(app, /applyGhostFit\(ghostPoseAt\(exercise\.id, eng\.cycle\), ghostFitRef\.current\)/);
  assert.match(app, /distanceGuidance\(pts/);
});
