// Adaptive ghost fitting: the ghost coach scales and moves to match the
// learner's real body inside the camera frame, so imitation is easy
// whether they stand close (big in frame) or far (small in frame) and
// wherever they stand. Husam: matching a full-frame ghost was very hard
// once his body shrank in the video by stepping back.
//
// The fit is anchored to stable body references, NOT the bounding box:
//  - standing exercises: feet (ankle midpoint) anchor the ghost to the
//    floor where the learner stands; scale comes mainly from shoulder
//    width, which barely changes while squatting/stepping, so the ghost
//    does not shrink along with the learner's crouch.
//  - push-up/plank: wrists anchor it; scale from shoulder-to-ankle body
//    length.
// The transform is smoothed over time (slow scale, steadier anchor) so
// landmark jitter never makes the ghost swim, and it holds its last fit
// when the person briefly disappears instead of jumping back to full
// frame.

import { LM, mid, type Pt } from "./pose";

export interface GhostFit {
  /** uniform scale applied to the canonical ghost pose */
  scale: number;
  /** where the ghost's anchor lands, normalized frame coords */
  anchorX: number;
  anchorY: number;
  /** canonical ghost anchor that maps onto (anchorX, anchorY) */
  ghostAnchorX: number;
  ghostAnchorY: number;
  /** true once fitted to a real body (false = default full frame) */
  fitted: boolean;
}

// Husam (2026-12-30): the ghost must NOT chase his body or shake with
// the camera. It stands fixed, centered and slightly low on screen,
// at a suitable size, so he can simply watch and imitate it.
export const DEFAULT_FIT: GhostFit = {
  scale: 0.82,
  anchorX: 0.5,
  anchorY: 0.97,
  ghostAnchorX: 0.5,
  ghostAnchorY: 0.93,
  fitted: true,
};
export const FIXED_FIT: GhostFit = { ...DEFAULT_FIT };
export const FIXED_FIT_HORIZONTAL: GhostFit = {
  scale: 0.88,
  anchorX: 0.5,
  anchorY: 0.9,
  ghostAnchorX: 0.62,
  ghostAnchorY: 0.75,
  fitted: true,
};
export function fixedGhostFit(horizontal = false): GhostFit {
  return horizontal ? FIXED_FIT_HORIZONTAL : FIXED_FIT;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

// Canonical ghost references (see pose.ts STAND / pushup / plank poses).
const GHOST_SHOULDER_W = 0.2; // shoulderL 0.4 -> shoulderR 0.6
const GHOST_BODY_H = 0.83; // nose 0.1 -> ankle 0.93
const GHOST_HORIZONTAL_LEN = 0.69; // shoulder mid -> ankle mid, push-up pose
const GHOST_WRIST_ANCHOR = { x: 0.36, y: 0.75 };

/**
 * Measure the target fit for one user pose frame. Returns null when the
 * landmarks needed are missing/implausible, so the caller keeps the
 * previous fit instead of snapping to noise.
 */
export function measureGhostFit(pts: Pt[] | null | undefined, horizontal = false): GhostFit | null {
  if (!pts || pts.length < 29) return null;
  const shL = pts[LM.shoulderL];
  const shR = pts[LM.shoulderR];
  const hipL = pts[LM.hipL];
  const hipR = pts[LM.hipR];
  const ankL = pts[LM.ankleL];
  const ankR = pts[LM.ankleR];
  const nose = pts[LM.nose];
  const wrL = pts[LM.wristL];
  const wrR = pts[LM.wristR];
  if (!shL || !shR || !hipL || !hipR || !ankL || !ankR || !nose) return null;
  for (const p of [shL, shR, hipL, hipR, ankL, ankR, nose]) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  }

  if (horizontal) {
    if (!wrL || !wrR || !Number.isFinite(wrL.x) || !Number.isFinite(wrR.x)) return null;
    const bodyLen = dist(mid(shL, shR), mid(ankL, ankR));
    if (bodyLen < 0.12) return null;
    const wristMid = mid(wrL, wrR);
    return {
      scale: clamp(bodyLen / GHOST_HORIZONTAL_LEN, 0.35, 1.15),
      anchorX: clamp(wristMid.x, 0.08, 0.92),
      anchorY: clamp(wristMid.y, 0.3, 0.98),
      ghostAnchorX: GHOST_WRIST_ANCHOR.x,
      ghostAnchorY: GHOST_WRIST_ANCHOR.y,
      fitted: true,
    };
  }

  const shoulderW = Math.abs(shR.x - shL.x);
  const bodyH = Math.max(ankL.y, ankR.y) - nose.y;
  if (shoulderW < 0.03 || bodyH < 0.15) return null;
  // Shoulder width is the stable size signal; body height only nudges it
  // (height shrinks mid-squat, shoulders do not).
  const scale = clamp(
    0.75 * (shoulderW / GHOST_SHOULDER_W) + 0.25 * (bodyH / GHOST_BODY_H),
    0.32,
    1.15,
  );
  const ankleMid = mid(ankL, ankR);
  const hipMid = mid(hipL, hipR);
  return {
    // Feet plant the ghost on the learner's floor spot; the x center
    // blends ankles and hips so a lifted dabke foot does not drag it.
    scale,
    anchorX: clamp(ankleMid.x * 0.55 + hipMid.x * 0.45, 0.12, 0.88),
    anchorY: clamp(Math.max(ankL.y, ankR.y), 0.45, 0.99),
    ghostAnchorX: 0.5,
    ghostAnchorY: 0.93,
    fitted: true,
  };
}

/**
 * Smooth one fit toward a measured target. `dt` seconds. Scale moves
 * slowly (the learner stepping back shrinks the ghost over ~1s, a squat
 * never does), the anchor a bit faster so it tracks where they stand.
 */
export function smoothGhostFit(current: GhostFit, target: GhostFit, dt: number): GhostFit {
  const step = clamp(dt, 0, 0.1);
  const kScale = 1 - Math.exp(-step / 0.55);
  const kAnchor = 1 - Math.exp(-step / 0.3);
  return {
    scale: current.scale + (target.scale - current.scale) * kScale,
    anchorX: current.anchorX + (target.anchorX - current.anchorX) * kAnchor,
    anchorY: current.anchorY + (target.anchorY - current.anchorY) * kAnchor,
    ghostAnchorX: target.ghostAnchorX,
    ghostAnchorY: target.ghostAnchorY,
    fitted: true,
  };
}

/** Apply a fit transform to a canonical ghost pose. */
export function applyGhostFit(ghost: Pt[], fit: GhostFit): Pt[] {
  if (!fit.fitted && fit.scale === 1 && fit.anchorX === fit.ghostAnchorX && fit.anchorY === fit.ghostAnchorY) {
    return ghost;
  }
  return ghost.map((p) => ({
    x: fit.anchorX + (p.x - fit.ghostAnchorX) * fit.scale,
    y: fit.anchorY + (p.y - fit.ghostAnchorY) * fit.scale,
    visibility: p.visibility,
  }));
}

/**
 * Distance guidance that matches the adaptive ghost: being far is fine
 * now (the ghost shrinks with you) until the body is too small to track
 * reliably; being close is fine until head/feet leave the frame.
 */
export function distanceGuidance(
  pts: Pt[] | null | undefined,
  horizontal = false,
): "ok" | "far" | "close" | "cut" {
  if (!pts || pts.length < 29) return "ok";
  const core = [
    LM.nose, LM.shoulderL, LM.shoulderR, LM.hipL, LM.hipR,
    LM.kneeL, LM.kneeR, LM.ankleL, LM.ankleR,
  ].map((i) => pts[i]).filter(Boolean) as Pt[];
  if (core.length < 9) return "ok";
  const ys = core.map((p) => p.y);
  const xs = core.map((p) => p.x);
  const bodyH = Math.max(...ys) - Math.min(...ys);
  const bodyW = Math.max(...xs) - Math.min(...xs);
  if (!horizontal && (Math.min(...ys) < 0.02 || Math.max(...ys) > 0.995)) return "cut";
  if (horizontal ? bodyW > 0.98 : bodyH > 0.96 || bodyW > 0.96) return "close";
  // With the ghost adapting, only a really small body needs to come
  // closer (tracking itself gets unreliable), not a merely distant one.
  if (horizontal ? bodyW < 0.34 : bodyH < 0.3) return "far";
  return "ok";
}
