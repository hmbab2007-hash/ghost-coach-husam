import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const theme = await readFile(new URL("../src/theme.css", import.meta.url), "utf8");

test("graphics default is always medium, even without an account", () => {
  assert.match(app, /const DEFAULT_GRAPHICS: GraphicsLevel = "medium";/);
  assert.match(app, /return DEFAULT_GRAPHICS;/);
  assert.doesNotMatch(app, /autoGraphics/);
  assert.match(index, /data-graphics="medium"/);
});

test("only an explicit user choice overrides the medium default", () => {
  // A legacy auto-saved value without the chosen flag is ignored.
  assert.match(app, /localStorage\.getItem\("ghost-graphics-chosen"\) === "1"/);
  assert.match(app, /if \(chosen && \(saved === "smooth"/);
  // Changing the setting flags it as the user's own choice and saves it.
  assert.match(app, /const changeGraphics = \(g: GraphicsLevel\) => \{\s+try \{ localStorage\.setItem\("ghost-graphics-chosen", "1"\); \}/);
  assert.match(app, /if \(signedIn\) saveSettings\.mutate\(\{ graphics: g \}\);/);
  // A level saved on the account counts as the user's choice too.
  assert.match(app, /if \(d\.graphics\) \{[\s\S]*?ghost-graphics-chosen[\s\S]*?setGraphics\(d\.graphics\);/);
});

test("living hall: falling spotlights glow and wink, smooth calms them", () => {
  assert.match(app, /hero-live-lights/);
  assert.equal((app.match(/hero-beam hero-beam-/g) ?? []).length, 4);
  assert.match(theme, /@keyframes hero-beam-wink/);
  assert.match(theme, /@keyframes hero-spark-twinkle/);
  assert.match(theme, /@keyframes hero-hall-drift/);
  // Transform/opacity only inside the beam keyframes: no layout thrash.
  const wink = theme.match(/@keyframes hero-beam-wink \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(wink, /opacity/);
  assert.doesNotMatch(wink, /width|height|top|left|margin|padding/);
  // Smooth graphics calms the hall right down.
  assert.match(theme, /\[data-graphics="smooth"\] \.hero-beam \{ opacity: \.14; \}/);
  // Wow layer: halo around ghost, light pools, sheen, six sparks.
  assert.match(app, /hero-halo/);
  assert.equal((app.match(/hero-pool hero-pool-/g) ?? []).length, 4);
  assert.equal((app.match(/hero-spark hero-spark-/g) ?? []).length, 6);
  assert.match(app, /hero-sheen/);
  assert.match(theme, /@keyframes hero-halo-breathe/);
  assert.match(theme, /@keyframes hero-pool-breathe/);
  assert.match(theme, /@keyframes hero-sheen-sweep/);
  assert.match(theme, /\[data-graphics="smooth"\] \.hero-sheen \{ display: none; \}/);
  assert.match(theme, /prefers-reduced-motion/);
});
