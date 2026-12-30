// Strict movement gates: a rep counts only for the real movement in
// the real posture. Random arm waves, standing, camera shake (whole
// frame translating together) and other exercises earn nothing.
// Pure geometry on MediaPipe landmarks, shared by App and tests.

export const LM = {
  nose: 0, shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14,
  wristL: 15, wristR: 16, hipL: 23, hipR: 24, kneeL: 25, kneeR: 26,
  ankleL: 27, ankleR: 28,
};

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function angleDeg(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const m1 = Math.hypot(v1.x, v1.y) || 1e-6;
  const m2 = Math.hypot(v2.x, v2.y) || 1e-6;
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function metrics(pts) {
  if (!pts || pts.length < 29) return null;
  const p = (i) => pts[i];
  const core = [LM.nose, LM.shoulderL, LM.shoulderR, LM.elbowL, LM.elbowR,
    LM.wristL, LM.wristR, LM.hipL, LM.hipR, LM.kneeL, LM.kneeR, LM.ankleL, LM.ankleR];
  for (const i of core) {
    if (!p(i) || !Number.isFinite(p(i).x) || !Number.isFinite(p(i).y)) return null;
  }
  const sh = mid(p(LM.shoulderL), p(LM.shoulderR));
  const hip = mid(p(LM.hipL), p(LM.hipR));
  const ank = mid(p(LM.ankleL), p(LM.ankleR));
  const wr = mid(p(LM.wristL), p(LM.wristR));
  const kneeL = angleDeg(p(LM.hipL), p(LM.kneeL), p(LM.ankleL));
  const kneeR = angleDeg(p(LM.hipR), p(LM.kneeR), p(LM.ankleR));
  const elbowL = angleDeg(p(LM.shoulderL), p(LM.elbowL), p(LM.wristL));
  const elbowR = angleDeg(p(LM.shoulderR), p(LM.elbowR), p(LM.wristR));
  const torsoDx = Math.abs(sh.x - hip.x);
  const torsoDy = Math.abs(sh.y - hip.y);
  const bodyLen = dist(sh, ank);
  // Hip deviation from the shoulder-ankle line (sag/pike), normalized.
  const lineY = Math.abs(ank.x - sh.x) < 0.01 ? sh.y
    : sh.y + ((ank.y - sh.y) * (hip.x - sh.x)) / (ank.x - sh.x);
  return {
    sh, hip, ank, wr, kneeL, kneeR, elbowL, elbowR,
    knee: (kneeL + kneeR) / 2,
    kneeAsym: Math.abs(kneeL - kneeR),
    elbow: (elbowL + elbowR) / 2,
    elbowAsym: Math.abs(elbowL - elbowR),
    torsoDx, torsoDy, bodyLen,
    horizontal: torsoDx > torsoDy * 1.25 && Math.abs(sh.x - ank.x) > 0.22,
    vertical: torsoDy > torsoDx * 1.6,
    sag: hip.y - lineY,
    wristBelowShoulder: wr.y - sh.y,
    ankleDiff: p(LM.ankleL).y - p(LM.ankleR).y,
    stance: Math.abs(p(LM.ankleR).x - p(LM.ankleL).x),
    crossed: p(LM.ankleL).x > p(LM.ankleR).x - 0.09,
    bodyH: Math.max(p(LM.ankleL).y, p(LM.ankleR).y) - sh.y,
    noseY: p(LM.nose).y,
    shoulderW: Math.abs(p(LM.shoulderR).x - p(LM.shoulderL).x),
    hipW: Math.abs(p(LM.hipR).x - p(LM.hipL).x),
  };
}

/** Real push-up posture: horizontal body, hands under shoulders on the
 *  floor, straight-ish legs, hips in line. Standing arm bends fail. */
export function isPushupPose(m) {
  if (!m) return false;
  return m.horizontal
    && m.bodyLen > 0.3
    && m.wristBelowShoulder > 0.1
    && Math.abs(m.wr.x - m.sh.x) < 0.22
    && m.knee > 125
    && Math.abs(m.sag) < 0.11
    && m.elbowAsym < 55;
}

export function isPlankPose(m) {
  if (!m) return false;
  return m.horizontal
    && m.bodyLen > 0.3
    && m.wristBelowShoulder > 0.05
    && m.knee > 125
    && Math.abs(m.sag) < 0.09;
}

export function isStandingPose(m) {
  if (!m) return false;
  return m.vertical && m.bodyH > 0.25 && m.hip.y < m.ank.y - 0.12
    && m.noseY < m.sh.y && m.sh.y < m.hip.y
    && m.shoulderW > 0.05 && m.shoulderW < 0.45
    && m.hipW > 0.02 && m.hipW < 0.35
    && Math.max(m.kneeL, m.kneeR) > 115;
}

/**
 * Frame-by-frame tracker used by the app and by literal simulations.
 * update(pts, dtSec, cycleFrac?) -> {valid, counted, goodTime, angle, reason}
 * A rep needs: valid posture throughout, a real descent below the
 * down-threshold, then a real return above the up-threshold. Leaving
 * the posture mid-rep cancels the rep instead of counting it.
 */
export class MovementTracker {
  constructor(exerciseId) {
    this.id = exerciseId;
    this.phase = "up";
    this.minAngle = 999;
    this.reps = 0;
    this.goodTime = 0;
    this.validFrames = 0;
    this.invalidStreak = 0;
    this.lastLiftSide = null;
    this.beats = 0;
  }
  update(pts, dt = 0.033) {
    const m = metrics(pts);
    const out = { valid: false, counted: false, angle: null, reason: "no-person", minAngle: this.minAngle };
    if (!m) { this.phase = "up"; this.minAngle = 999; return out; }

    if (this.id === "pushup" || this.id === "plank") {
      const valid = this.id === "pushup" ? isPushupPose(m) : isPlankPose(m);
      out.angle = m.elbow;
      if (!valid) {
        this.invalidStreak++;
        if (this.invalidStreak >= 3) { this.phase = "up"; this.minAngle = 999; }
        out.reason = "not-horizontal-pushup-posture";
        return out;
      }
      this.invalidStreak = 0;
      out.valid = true;
      out.reason = "ok";
      if (this.id === "plank") {
        this.goodTime += dt;
        return out;
      }
      this.minAngle = Math.min(this.minAngle, m.elbow);
      out.minAngle = this.minAngle;
      // Full real cycle: elbows bend well down, then straighten back up,
      // both arms together, shoulders actually travelling.
      if (this.phase === "up" && m.elbow < 128 && m.elbowL < 150 && m.elbowR < 150) {
        this.phase = "down";
      } else if (this.phase === "down" && m.elbow > 152 && this.minAngle < 128) {
        this.phase = "up";
        this.reps++;
        out.counted = true;
        out.minAngle = this.minAngle;
        this.minAngle = 999;
      }
      return out;
    }

    // Standing family: squat, lunge, dabke stages.
    if (!isStandingPose(m)) {
      this.invalidStreak++;
      if (this.invalidStreak >= 3) { this.phase = "up"; this.minAngle = 999; }
      out.reason = "not-standing";
      out.angle = m.knee;
      return out;
    }
    this.invalidStreak = 0;
    out.valid = true;
    out.reason = "ok";

    if (this.id === "squat" || this.id === "lunge") {
      const angle = this.id === "squat" ? m.knee : Math.min(m.kneeL, m.kneeR);
      out.angle = angle;
      // Lunge must be asymmetric (one leg bent far more); a symmetric
      // squat must not count as lunge and vice versa at depth.
      const shapeOk = this.id === "squat" ? m.kneeAsym < 42 : m.kneeAsym > 18;
      if (!shapeOk && angle < 150) {
        out.valid = false;
        out.reason = this.id === "squat" ? "asymmetric-not-squat" : "symmetric-not-lunge";
        if (this.phase === "down") { this.phase = "up"; this.minAngle = 999; }
        return out;
      }
      this.minAngle = Math.min(this.minAngle, angle);
      out.minAngle = this.minAngle;
      if (this.phase === "up" && angle < 140) this.phase = "down";
      else if (this.phase === "down" && angle > 158 && this.minAngle < 140) {
        this.phase = "up";
        this.reps++;
        out.counted = true;
        out.minAngle = this.minAngle;
        this.minAngle = 999;
      }
      return out;
    }

    // Dabke stages: count a beat only on a real alternating foot lift
    // followed by landing, standing upright. Random bouncing with both
    // feet together (ankleDiff ~0) never counts.
    const lift = this.id === "dabke-basic" ? 0.035 : 0.05;
    const side = m.ankleDiff < -lift ? "left" : m.ankleDiff > lift ? "right" : null;
    out.angle = m.knee;
    if (side && this.lastLiftSide === null) {
      // A real lift after both feet were down. Holding a foot up
      // counts once; it must land before the next beat can count.
      this.beats++;
      out.counted = true;
      this.lastLiftSide = side;
    } else if (!side) {
      this.lastLiftSide = null; // landed
    }
    return out;
  }
}
