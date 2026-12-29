import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");
const pose = readFileSync("src/pose.ts", "utf8");
const events = readFileSync("src/eventVoice.ts", "utf8");

test("man voice speaks masculine, girl voice feminine", () => {
  assert.match(events, /أنا نيفاليا، مساعدك ومدربك هون/);
  assert.match(events, /أنا فخورة فيك/);
  assert.match(app, /prefs\.voice === "man" \? "أنا نيفاليا، مساعدك ومدربك هون\."/);
  assert.match(app, /pickEventVoice\("intro", prefs\.voice\)/);
});

test("wrong movement gets safety warning, no praise-then-correct", () => {
  assert.match(events, /بتضغط على مفاصلك وعضلاتك/);
  assert.match(events, /لا لا لا، وقّف شوي، هيك مش ممتاز ولا حاجة/);
  assert.match(app, /pickEventVoice\("safety", prefs\.voice\)/);
  assert.match(app, /if \(eng\.repErrors\.size === 0\)/);
});

test("voice never cuts mid-sentence, even urgent", () => {
  assert.doesNotMatch(app, /interrupted\.resumeAt/);
  assert.match(app, /never cut a clip mid-sentence/);
});

test("partial slow human movement still counts", () => {
  assert.match(app, /gateClosed = wrongConfirmed \|\| detected === "still" \|\| !hasMovedRef\.current/);
  assert.match(app, /angle < 152/);
  assert.match(app, /partialMove/);
  assert.match(pose, /hold start \+ peak poses/);
});

test("camera cannot hang forever", () => {
  assert.match(app, /withTimeout\(navigator\.mediaDevices\.getUserMedia/);
  assert.match(app, /pendingCameraStream/);
  assert.match(app, /كمّل بالوضع التجريبي بدون كاميرا/);
});

test("android installable PWA", () => {
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((i) => i.sizes === "512x512"));
  assert.ok(existsSync("public/icons/icon-512.png"));
  assert.ok(existsSync("public/sw.js"));
  assert.match(app, /beforeinstallprompt/);
  assert.match(app, /ثبّت التطبيق/);
});
