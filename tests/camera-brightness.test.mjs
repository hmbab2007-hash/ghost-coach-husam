import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");

test("camera video renders at natural brightness, no dimming overlay", () => {
  // Video element itself: full opacity, no filter/brightness reduction.
  assert.match(app, /object-contain opacity-100/);
  assert.doesNotMatch(app, /object-contain opacity-(?!100)\d+/);
  assert.doesNotMatch(app, /brightness-\d|brightness\(/);
  // Loading state is a compact bottom card, never a full-stage black veil
  // (bg-black/70 over opacity-85 video showed ~25% of the real light).
  assert.doesNotMatch(app, /camState === "loading"[\s\S]{0,200}inset-0[^"]*bg-black\/70/);
  assert.match(app, /camState === "loading"[\s\S]{0,300}bottom-3 rounded-2xl bg-black\/55/);
});

test("camera asks for HD frame and continuous exposure", () => {
  assert.match(app, /width: \{ ideal: 1280 \}, height: \{ ideal: 720 \}/);
  assert.match(app, /exposureMode: "continuous"/);
});

test("pose model loads once, in parallel, CPU-first on iOS, retry is real", () => {
  assert.match(app, /let poseLandmarkerPromise/);
  assert.match(app, /if \(poseLandmarkerPromise\) return poseLandmarkerPromise;/);
  // Failed load clears the cache so retry really retries.
  assert.match(app, /poseLandmarkerPromise = load\.catch/);
  // Started before/alongside opening the camera.
  assert.match(app, /const modelPromise = loadPoseLandmarker/);
  assert.match(app, /isIOS \? \["CPU", "GPU"\] : \["GPU", "CPU"\]/);
  // Shared singleton is never closed by a stage unmount/retry.
  assert.doesNotMatch(app, /landmarkerRef\.current\?\.close\(\)/);
  // Visible elapsed seconds while preparing.
  assert.match(app, /camWaitSec >= 4/);
});

test("service worker caches pose model cache-first, shell network-first", () => {
  assert.match(sw, /nivalia-v2/);
  assert.match(sw, /isModelAsset/);
  assert.match(sw, /pose_landmarker/);
});
