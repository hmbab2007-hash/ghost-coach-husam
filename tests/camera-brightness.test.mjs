import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.tsx", import.meta.url), "utf8");

test("camera video renders at natural brightness, no dimming overlay", () => {
  // Video element itself: full opacity, no filter/brightness reduction.
  assert.match(app, /object-contain opacity-100/);
  assert.doesNotMatch(app, /object-contain opacity-(?!100)\d+/);
  assert.doesNotMatch(app, /brightness-\d|brightness\(/);
  // Loading AND error are compact bottom cards, never a full-stage black
  // veil (the error overlay darkened the live video in Husam's screenshot).
  assert.doesNotMatch(app, /camState === "(loading|error)"[\s\S]{0,400}absolute inset-0[^"]*bg-black/);
  assert.match(app, /camState === "loading"[\s\S]{0,600}inset-x-3 bottom-3/);
  assert.match(app, /camState === "error"[\s\S]{0,600}inset-x-3 bottom-3/);
});

test("camera asks for HD frame and continuous exposure", () => {
  assert.match(app, /width: \{ ideal: 1280 \}, height: \{ ideal: 720 \}/);
  assert.match(app, /exposureMode: "continuous"/);
});

test("pose model preloads from home/sports with real progress, lite model", () => {
  // Preload triggers before entering an exercise.
  assert.match(app, /screen\.page === "home"/);
  assert.match(app, /screen\.page === "sports"/);
  assert.match(app, /preloadPoseModel/);
  assert.match(app, /poseLoader\.preload\(\)/);
  // Real byte progress is shown, not a fake shimmer width.
  assert.match(app, /poseState\.percent/);
  assert.match(app, /poseState\.loadedBytes \/ 1048576/);
  assert.doesNotMatch(app, /progress-shimmer h-full w-2\/3/);
  // Long timeout; retry reattaches / reuses cache instead of re-downloading.
  assert.match(app, /createTimeoutMs: 150000/);
  assert.match(app, /downloadPoseAssets/);
  assert.match(app, /modelAssetBuffer/);
  // iOS: CPU delegate only, no GPU hang attempt.
  assert.match(app, /withTimeout\(make\("GPU"\), isIOS \? 20000/);
  // Shared singleton is never closed by a stage unmount/retry.
  assert.doesNotMatch(app, /landmarkerRef\.current\?\.close\(\)/);
});

test("pause pill never overlays loading/error buttons", () => {
  // No full-stage pause overlay anymore.
  assert.doesNotMatch(app, /paused && \([\s\S]{0,200}absolute inset-0 grid place-items-center bg-black\/60/);
  assert.match(app, /paused && \(mode === "demo" \|\| camState === "ready"\)/);
  assert.match(app, /pointer-events-none absolute inset-x-0 top-\[7rem\]/);
  // Pause button disabled until ready; pause cleared on error/retry.
  assert.match(app, /disabled=\{mode !== "demo" && camState !== "ready"\}/);
});

test("service worker keeps pose cache across shell updates", () => {
  assert.match(sw, /nivalia-v3/);
  assert.match(sw, /nivalia-pose-v1/);
  assert.match(sw, /k !== CACHE && k !== POSE_CACHE/);
  assert.match(sw, /isModelAsset/);
  // Registered immediately so first-visit preload lands in pose cache.
  assert.doesNotMatch(main, /addEventListener\("load"/);
  assert.match(main, /serviceWorker\.register/);
});
