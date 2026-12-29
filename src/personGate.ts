// Real-person gate: no counting, correction, or praise unless a real,
// clearly visible person is present with high landmark confidence and
// stable tracking. Empty rooms, darkness, and landmark noise must never
// be imagined into a trainee (Husam caught exactly that: two reps were
// counted with nobody there in a dark place).

import { LM, type Pt } from "./pose";

export interface PersonCheck {
  ok: boolean;
  confidence: number; // 0..1 average core-joint visibility
  reason: "ok" | "no-pose" | "low-visibility" | "implausible-body" | "out-of-frame";
}

const CORE = [
  LM.nose, LM.shoulderL, LM.shoulderR, LM.elbowL, LM.elbowR,
  LM.wristL, LM.wristR, LM.hipL, LM.hipR, LM.kneeL, LM.kneeR,
  LM.ankleL, LM.ankleR,
];
const MUST = [LM.shoulderL, LM.shoulderR, LM.hipL, LM.hipR];

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * Judge one raw landmark frame. `horizontal` is for push-up/plank where
 * the body lies sideways. Missing visibility counts as ZERO confidence,
 * never as 1 — that default was part of the phantom-person bug.
 */
export function checkPerson(pts: Pt[] | null | undefined, horizontal = false): PersonCheck {
  if (!pts || pts.length < 29) return { ok: false, confidence: 0, reason: "no-pose" };
  const core = CORE.map((i) => pts[i]).filter(Boolean) as Pt[];
  if (core.length < CORE.length) return { ok: false, confidence: 0, reason: "no-pose" };
  for (const p of core) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return { ok: false, confidence: 0, reason: "implausible-body" };
    }
    if (p.x < -0.08 || p.x > 1.08 || p.y < -0.08 || p.y > 1.08) {
      return { ok: false, confidence: 0, reason: "out-of-frame" };
    }
  }
  const vis = core.map((p) => p.visibility ?? 0);
  const confidence = vis.reduce((a, b) => a + b, 0) / vis.length;
  const strongCount = vis.filter((v) => v >= 0.55).length;
  const mustOk = MUST.every((i) => (pts[i]?.visibility ?? 0) >= 0.6);
  if (!mustOk || strongCount < 11 || confidence < 0.68) {
    return { ok: false, confidence, reason: "low-visibility" };
  }

  const shL = pts[LM.shoulderL]!, shR = pts[LM.shoulderR]!;
  const hipL = pts[LM.hipL]!, hipR = pts[LM.hipR]!;
  const ankL = pts[LM.ankleL]!, ankR = pts[LM.ankleR]!;
  const shoulderW = dist(shL, shR);
  const hipW = dist(hipL, hipR);
  const torso = dist(mid(shL, shR), mid(hipL, hipR));
  const legL = dist(hipL, pts[LM.kneeL]!) + dist(pts[LM.kneeL]!, ankL);
  const legR = dist(hipR, pts[LM.kneeR]!) + dist(pts[LM.kneeR]!, ankR);
  const ys = core.map((p) => p.y);
  const xs = core.map((p) => p.x);
  const bodyH = Math.max(...ys) - Math.min(...ys);
  const bodyW = Math.max(...xs) - Math.min(...xs);

  // Anatomy: segment lengths and left/right symmetry. Random landmark
  // noise with high visibility fails here even if its bounding box fits.
  const seg = (a: number, b: number) => dist(pts[a]!, pts[b]!);
  const segments: Array<[number, number]> = [
    [LM.shoulderL, LM.elbowL], [LM.elbowL, LM.wristL],
    [LM.shoulderR, LM.elbowR], [LM.elbowR, LM.wristR],
    [LM.hipL, LM.kneeL], [LM.kneeL, LM.ankleL],
    [LM.hipR, LM.kneeR], [LM.kneeR, LM.ankleR],
  ];
  const segLens = segments.map(([a, b]) => seg(a, b));
  const symmetric = [0, 1, 2, 3].every((i) => {
    const l = segLens[i * 2] ?? 0;
    const r = segLens[i * 2 + 1] ?? 0;
    // Compare upper-vs-lower segment on the same side loosely, and the
    // mirrored pair across sides.
    return l >= 0.035 && l <= 0.5 && r >= 0.035 && r <= 0.5;
  });
  const pairRatio = (a: number, b: number) => {
    const x = segLens[a] ?? 0;
    const y = segLens[b] ?? 0;
    return x > 0 && y > 0 && Math.max(x, y) / Math.min(x, y) <= 2.4;
  };
  const mirrored = pairRatio(0, 2) && pairRatio(1, 3) && pairRatio(4, 6) && pairRatio(5, 7);

  const shoulderMid = mid(shL, shR);
  const hipMid = mid(hipL, hipR);
  const kneeMid = mid(pts[LM.kneeL]!, pts[LM.kneeR]!);
  const ankleMid = mid(ankL, ankR);
  const ordered = horizontal
    ? true
    : pts[LM.nose]!.y < shoulderMid.y + 0.03 &&
      shoulderMid.y < hipMid.y - 0.03 &&
      hipMid.y < kneeMid.y + 0.07 &&
      kneeMid.y < ankleMid.y - 0.02;

  const plausible =
    shoulderW >= 0.05 && shoulderW <= 0.7 &&
    hipW >= 0.03 && hipW <= 0.6 &&
    torso >= 0.07 && torso <= 0.6 &&
    legL >= 0.16 && legR >= 0.16 &&
    symmetric && mirrored && ordered &&
    (horizontal
      ? bodyW >= 0.32 && bodyH >= 0.1
      : bodyH >= 0.34 && bodyH <= 1.05 && bodyW >= 0.08);
  if (!plausible) return { ok: false, confidence, reason: "implausible-body" };
  return { ok: true, confidence, reason: "ok" };
}

export interface LightStats {
  avg: number;
  p50: number;
  p75: number;
  p90: number;
  /** Fraction of pixels brighter than 90 (a lit body / lit area). */
  litFrac: number;
}

/** Brightness distribution of a grayscale sample (histogram percentiles). */
export function analyzeLight(values: ArrayLike<number>): LightStats | null {
  if (!values || values.length === 0) return null;
  const hist = new Float64Array(256);
  let sum = 0;
  let lit = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] ?? 0)));
    hist[v] = (hist[v] ?? 0) + 1;
    sum += v;
    if (v > 90) lit++;
  }
  const pct = (q: number) => {
    const target = values.length * q;
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v] ?? 0;
      if (acc >= target) return v;
    }
    return 255;
  };
  return {
    avg: sum / values.length,
    p50: pct(0.5),
    p75: pct(0.75),
    p90: pct(0.9),
    litFrac: lit / values.length,
  };
}

export interface LightAssessment {
  /** May counting proceed (light-wise)? */
  ok: boolean;
  state: "ok" | "dark" | "bright" | "unknown";
}

/**
 * Lighting judgement calibrated for a normal room on a phone front
 * camera. The old rule (whole-frame mean >= 58) called ordinary lit
 * rooms "dark" — dark walls/clothing drag the mean down even when the
 * person is perfectly visible. So: judge by the brightness
 * DISTRIBUTION, and treat a clearly tracked body (high landmark
 * confidence, already anatomy- and stability-checked) as the primary
 * evidence that the light is sufficient. A dark background must never
 * block counting a clear body. Only true darkness (no lit area at
 * all) or a covered lens blocks, and empty-room safety still comes
 * from the person gate itself.
 */
export function assessLight(
  stats: LightStats | null,
  personConfidence = 0,
): LightAssessment {
  const clearBody = personConfidence >= 0.68;
  if (!stats) return { ok: clearBody, state: "unknown" };
  // Lens covered / pitch black: nothing can be seen, whatever the
  // landmarks claim.
  if (stats.avg < 6 && stats.p90 < 20) return { ok: false, state: "dark" };
  const blown = stats.avg > 240 && stats.p50 > 238;
  if (blown) return { ok: clearBody, state: "bright" };
  // Usable light: a modest mean, OR a decently lit upper quartile, OR
  // a real lit area (the body) against a dark background.
  const usable =
    stats.avg >= 30 || stats.p75 >= 42 || stats.p90 >= 75 || stats.litFrac >= 0.08;
  if (usable || clearBody) return { ok: true, state: "ok" };
  return { ok: false, state: "dark" };
}

/** Back-compat mean-only check, recalibrated to normal-room light. */
export function lightAllowsCounting(avgLum: number | null, personConfidence = 0): boolean {
  if (avgLum === null) return personConfidence >= 0.68;
  return assessLight(
    { avg: avgLum, p50: avgLum, p75: avgLum, p90: avgLum, litFrac: avgLum > 90 ? 1 : 0 },
    personConfidence,
  ).ok;
}

/**
 * Stability tracker: a person must be confidently present across several
 * consecutive detections spanning real time before anything counts, and
 * one bad frame (or a teleporting centroid = noise) resets it instantly.
 */
export class PersonStability {
  private goodSince = 0;
  private goodFrames = 0;
  private lastCentroid: Pt | null = null;
  stable = false;

  update(check: PersonCheck, pts: Pt[] | null, now: number): boolean {
    if (!check.ok || !pts) {
      this.reset();
      return false;
    }
    const centroid = mid(pts[LM.shoulderL]!, pts[LM.hipR]!);
    if (this.lastCentroid && dist(centroid, this.lastCentroid) > 0.2) {
      // Teleporting body = landmark noise, not a person moving.
      this.goodSince = now;
      this.goodFrames = 1;
      this.stable = false;
    } else {
      if (this.goodFrames === 0) this.goodSince = now;
      this.goodFrames++;
      this.stable = this.goodFrames >= 8 && now - this.goodSince >= 500;
    }
    this.lastCentroid = centroid;
    return this.stable;
  }

  reset() {
    this.goodSince = 0;
    this.goodFrames = 0;
    this.lastCentroid = null;
    this.stable = false;
  }
}
