// Pose geometry, the procedural ghost coach, and skeleton drawing.
// Coordinates are normalized 0..1 in a mirrored (selfie) view.

export interface Pt {
  x: number;
  y: number;
  visibility?: number;
}

// MediaPipe Pose landmark indices we use.
export const LM = {
  nose: 0,
  shoulderL: 11,
  shoulderR: 12,
  elbowL: 13,
  elbowR: 14,
  wristL: 15,
  wristR: 16,
  hipL: 23,
  hipR: 24,
  kneeL: 25,
  kneeR: 26,
  ankleL: 27,
  ankleR: 28,
} as const;

export const BONES: Array<[number, number]> = [
  [LM.shoulderL, LM.shoulderR],
  [LM.shoulderL, LM.elbowL],
  [LM.elbowL, LM.wristL],
  [LM.shoulderR, LM.elbowR],
  [LM.elbowR, LM.wristR],
  [LM.shoulderL, LM.hipL],
  [LM.shoulderR, LM.hipR],
  [LM.hipL, LM.hipR],
  [LM.hipL, LM.kneeL],
  [LM.kneeL, LM.ankleL],
  [LM.hipR, LM.kneeR],
  [LM.kneeR, LM.ankleR],
];

export function angleDeg(a: Pt, b: Pt, c: Pt): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const m1 = Math.hypot(v1.x, v1.y) || 1e-6;
  const m2 = Math.hypot(v2.x, v2.y) || 1e-6;
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function mid(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// ---- Ghost coach keyframes -------------------------------------------------
// A ghost pose is a full 33-landmark array; only the joints we draw matter.

type JointMap = Partial<Record<number, [number, number]>>;

function poseFrom(map: JointMap): Pt[] {
  const pts: Pt[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  for (const [idx, xy] of Object.entries(map)) {
    if (xy) pts[Number(idx)] = { x: xy[0], y: xy[1], visibility: 1 };
  }
  return pts;
}

const STAND: JointMap = {
  [LM.nose]: [0.5, 0.1],
  [LM.shoulderL]: [0.4, 0.2],
  [LM.shoulderR]: [0.6, 0.2],
  [LM.elbowL]: [0.35, 0.36],
  [LM.elbowR]: [0.65, 0.36],
  [LM.wristL]: [0.34, 0.52],
  [LM.wristR]: [0.66, 0.52],
  [LM.hipL]: [0.43, 0.48],
  [LM.hipR]: [0.57, 0.48],
  [LM.kneeL]: [0.4, 0.7],
  [LM.kneeR]: [0.6, 0.7],
  [LM.ankleL]: [0.38, 0.93],
  [LM.ankleR]: [0.62, 0.93],
};

export interface GhostMove {
  /** pose at phase 0 (start / top) */
  a: Pt[];
  /** pose at phase 1 (peak / bottom) */
  b: Pt[];
  /** dabke alternates sides every half cycle */
  alternate?: boolean;
}

export const GHOST_MOVES: Record<string, GhostMove> = {
  squat: {
    a: poseFrom(STAND),
    b: poseFrom({
      [LM.nose]: [0.5, 0.32],
      [LM.shoulderL]: [0.4, 0.42],
      [LM.shoulderR]: [0.6, 0.42],
      [LM.elbowL]: [0.34, 0.52],
      [LM.elbowR]: [0.66, 0.52],
      [LM.wristL]: [0.33, 0.64],
      [LM.wristR]: [0.67, 0.64],
      [LM.hipL]: [0.44, 0.66],
      [LM.hipR]: [0.56, 0.66],
      [LM.kneeL]: [0.33, 0.75],
      [LM.kneeR]: [0.67, 0.75],
      [LM.ankleL]: [0.34, 0.93],
      [LM.ankleR]: [0.66, 0.93],
    }),
  },
  pushup: {
    a: poseFrom({
      [LM.nose]: [0.22, 0.3],
      [LM.shoulderL]: [0.3, 0.36],
      [LM.shoulderR]: [0.34, 0.38],
      [LM.elbowL]: [0.3, 0.56],
      [LM.elbowR]: [0.35, 0.58],
      [LM.wristL]: [0.29, 0.76],
      [LM.wristR]: [0.36, 0.77],
      [LM.hipL]: [0.56, 0.44],
      [LM.hipR]: [0.58, 0.47],
      [LM.kneeL]: [0.76, 0.54],
      [LM.kneeR]: [0.77, 0.57],
      [LM.ankleL]: [0.93, 0.66],
      [LM.ankleR]: [0.94, 0.69],
    }),
    b: poseFrom({
      [LM.nose]: [0.22, 0.44],
      [LM.shoulderL]: [0.3, 0.5],
      [LM.shoulderR]: [0.34, 0.52],
      [LM.elbowL]: [0.2, 0.62],
      [LM.elbowR]: [0.25, 0.65],
      [LM.wristL]: [0.29, 0.76],
      [LM.wristR]: [0.36, 0.77],
      [LM.hipL]: [0.56, 0.54],
      [LM.hipR]: [0.58, 0.57],
      [LM.kneeL]: [0.76, 0.61],
      [LM.kneeR]: [0.77, 0.64],
      [LM.ankleL]: [0.93, 0.66],
      [LM.ankleR]: [0.94, 0.69],
    }),
  },
  plank: {
    a: poseFrom({
      [LM.nose]: [0.22, 0.42],
      [LM.shoulderL]: [0.28, 0.48],
      [LM.shoulderR]: [0.32, 0.5],
      [LM.elbowL]: [0.28, 0.66],
      [LM.elbowR]: [0.33, 0.68],
      [LM.wristL]: [0.4, 0.7],
      [LM.wristR]: [0.44, 0.72],
      [LM.hipL]: [0.55, 0.5],
      [LM.hipR]: [0.57, 0.53],
      [LM.kneeL]: [0.75, 0.58],
      [LM.kneeR]: [0.76, 0.61],
      [LM.ankleL]: [0.92, 0.68],
      [LM.ankleR]: [0.93, 0.71],
    }),
    b: poseFrom({
      [LM.nose]: [0.22, 0.44],
      [LM.shoulderL]: [0.28, 0.5],
      [LM.shoulderR]: [0.32, 0.52],
      [LM.elbowL]: [0.28, 0.66],
      [LM.elbowR]: [0.33, 0.68],
      [LM.wristL]: [0.4, 0.7],
      [LM.wristR]: [0.44, 0.72],
      [LM.hipL]: [0.55, 0.52],
      [LM.hipR]: [0.57, 0.55],
      [LM.kneeL]: [0.75, 0.59],
      [LM.kneeR]: [0.76, 0.62],
      [LM.ankleL]: [0.92, 0.68],
      [LM.ankleR]: [0.93, 0.71],
    }),
  },
  lunge: {
    a: poseFrom(STAND),
    b: poseFrom({
      [LM.nose]: [0.5, 0.28],
      [LM.shoulderL]: [0.41, 0.38],
      [LM.shoulderR]: [0.59, 0.38],
      [LM.elbowL]: [0.35, 0.52],
      [LM.elbowR]: [0.65, 0.52],
      [LM.wristL]: [0.43, 0.62],
      [LM.wristR]: [0.57, 0.62],
      [LM.hipL]: [0.46, 0.68],
      [LM.hipR]: [0.56, 0.68],
      [LM.kneeL]: [0.3, 0.74],
      [LM.kneeR]: [0.64, 0.84],
      [LM.ankleL]: [0.33, 0.93],
      [LM.ankleR]: [0.74, 0.93],
    }),
  },
  "dabke-basic": {
    alternate: true,
    a: poseFrom({
      ...STAND,
      [LM.elbowL]: [0.3, 0.22],
      [LM.elbowR]: [0.7, 0.22],
      [LM.wristL]: [0.34, 0.08],
      [LM.wristR]: [0.66, 0.08],
    }),
    b: poseFrom({
      [LM.nose]: [0.5, 0.08],
      [LM.shoulderL]: [0.4, 0.18],
      [LM.shoulderR]: [0.6, 0.18],
      [LM.elbowL]: [0.3, 0.2],
      [LM.elbowR]: [0.7, 0.2],
      [LM.wristL]: [0.34, 0.06],
      [LM.wristR]: [0.66, 0.06],
      [LM.hipL]: [0.43, 0.46],
      [LM.hipR]: [0.57, 0.46],
      [LM.kneeL]: [0.42, 0.68],
      [LM.kneeR]: [0.68, 0.54],
      [LM.ankleL]: [0.41, 0.93],
      [LM.ankleR]: [0.63, 0.7],
    }),
  },
  "dabke-stomp": {
    alternate: true,
    a: poseFrom({
      ...STAND,
      [LM.elbowL]: [0.3, 0.22],
      [LM.elbowR]: [0.7, 0.22],
      [LM.wristL]: [0.34, 0.08],
      [LM.wristR]: [0.66, 0.08],
    }),
    b: poseFrom({
      [LM.nose]: [0.5, 0.12],
      [LM.shoulderL]: [0.4, 0.21],
      [LM.shoulderR]: [0.6, 0.21],
      [LM.elbowL]: [0.29, 0.23],
      [LM.elbowR]: [0.71, 0.23],
      [LM.wristL]: [0.33, 0.1],
      [LM.wristR]: [0.67, 0.1],
      [LM.hipL]: [0.43, 0.49],
      [LM.hipR]: [0.57, 0.49],
      [LM.kneeL]: [0.42, 0.71],
      [LM.kneeR]: [0.72, 0.47],
      [LM.ankleL]: [0.41, 0.93],
      [LM.ankleR]: [0.67, 0.6],
    }),
  },
};

GHOST_MOVES["dabke-pro"] = GHOST_MOVES["dabke-stomp"] as GhostMove;

function mirrorPose(pts: Pt[]): Pt[] {
  const swap: Record<number, number> = {
    [LM.shoulderL]: LM.shoulderR,
    [LM.shoulderR]: LM.shoulderL,
    [LM.elbowL]: LM.elbowR,
    [LM.elbowR]: LM.elbowL,
    [LM.wristL]: LM.wristR,
    [LM.wristR]: LM.wristL,
    [LM.hipL]: LM.hipR,
    [LM.hipR]: LM.hipL,
    [LM.kneeL]: LM.kneeR,
    [LM.kneeR]: LM.kneeL,
    [LM.ankleL]: LM.ankleR,
    [LM.ankleR]: LM.ankleL,
  };
  return pts.map((p, i) => {
    const src = pts[swap[i] ?? i] ?? p;
    return { x: 1 - src.x, y: src.y, visibility: 1 };
  });
}

function lerpPose(a: Pt[], b: Pt[], t: number): Pt[] {
  return a.map((p, i) => {
    const q = b[i] ?? p;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, visibility: 1 };
  });
}

// ---- Real dabke: the Levantine 6-count basic step ---------------------------
// 1 cross left in front of right · 2 step right to the side ·
// 3 cross left in front again · 4 step right to the side ·
// 5 lift the left knee and kick forward · 6 stomp the left foot down.
// Arms stay linked up holding the line; the body bounces on every count and
// travels sideways, then settles back during the kick and stomp.

function dabkePose(legs: Record<number, [number, number]>, dip = 0, sway = 0): Pt[] {
  return poseFrom({
    [LM.nose]: [0.5 + sway, 0.09 + dip],
    [LM.shoulderL]: [0.4 + sway, 0.19 + dip],
    [LM.shoulderR]: [0.6 + sway, 0.19 + dip],
    [LM.elbowL]: [0.27 + sway, 0.23 + dip],
    [LM.elbowR]: [0.73 + sway, 0.23 + dip],
    [LM.wristL]: [0.25 + sway, 0.11 + dip],
    [LM.wristR]: [0.75 + sway, 0.11 + dip],
    [LM.hipL]: [0.44 + sway, 0.47 + dip],
    [LM.hipR]: [0.56 + sway, 0.47 + dip],
    ...legs,
  });
}

const DABKE_KEYS: Pt[][] = [
  // 1 — cross left in front of right, weight transfers
  dabkePose({ [LM.kneeL]: [0.52, 0.7], [LM.ankleL]: [0.55, 0.93], [LM.kneeR]: [0.57, 0.71], [LM.ankleR]: [0.58, 0.93] }, 0.008, 0.008),
  // 2 — right steps out to the side, opening the stance
  dabkePose({ [LM.kneeL]: [0.47, 0.7], [LM.ankleL]: [0.46, 0.93], [LM.kneeR]: [0.66, 0.7], [LM.ankleR]: [0.7, 0.93] }, 0, 0.02),
  // 3 — cross left in front again
  dabkePose({ [LM.kneeL]: [0.54, 0.69], [LM.ankleL]: [0.58, 0.93], [LM.kneeR]: [0.6, 0.71], [LM.ankleR]: [0.61, 0.93] }, 0.008, 0.02),
  // 4 — right steps out again, traveling further
  dabkePose({ [LM.kneeL]: [0.5, 0.7], [LM.ankleL]: [0.5, 0.93], [LM.kneeR]: [0.68, 0.7], [LM.ankleR]: [0.72, 0.93] }, 0, 0.038),
  // 5 — lift the left knee high and kick forward
  dabkePose({ [LM.kneeL]: [0.42, 0.55], [LM.ankleL]: [0.4, 0.76], [LM.kneeR]: [0.6, 0.7], [LM.ankleR]: [0.62, 0.93] }, -0.012, 0.02),
  // 6 — stomp the left foot down hard, torso dips with the stamp
  dabkePose({ [LM.kneeL]: [0.44, 0.72], [LM.ankleL]: [0.42, 0.94], [LM.kneeR]: [0.58, 0.72], [LM.ankleR]: [0.6, 0.93] }, 0.02, 0.008),
];

// Ghazal: 6 basic counts + 3 strong right stomps (lift right, stomp right x3)
const GHAZAL_KEYS: Pt[][] = [
  ...DABKE_KEYS,
  dabkePose({ [LM.kneeL]: [0.44, 0.7], [LM.ankleL]: [0.42, 0.93], [LM.kneeR]: [0.65, 0.58], [LM.ankleR]: [0.67, 0.79] }, -0.01, 0.01),
  dabkePose({ [LM.kneeL]: [0.44, 0.72], [LM.ankleL]: [0.42, 0.93], [LM.kneeR]: [0.64, 0.72], [LM.ankleR]: [0.66, 0.94] }, 0.02, 0.012),
  dabkePose({ [LM.kneeL]: [0.44, 0.7], [LM.ankleL]: [0.42, 0.93], [LM.kneeR]: [0.65, 0.57], [LM.ankleR]: [0.67, 0.78] }, -0.012, 0.01),
];

function dabkeGhostAt(cycle: number, intensity: number, ghazal = false): Pt[] {
  const keys = ghazal ? GHAZAL_KEYS : DABKE_KEYS;
  const counts = keys.length;
  const pos = ((cycle % 1) + 1) % 1;
  const seg = pos * counts;
  const i = Math.floor(seg) % counts;
  const frac = seg - Math.floor(seg);
  const raw = Math.min(1, Math.max(0, (frac - 0.18) / 0.64));
  const eased = raw * raw * (3 - 2 * raw);
  const a = keys[i] ?? keys[0];
  const b = keys[(i + 1) % counts] ?? keys[0];
  if (!a || !b) return poseFrom(STAND);
  const pose = lerpPose(a, b, eased);
  // Hop bounce on every count; arms pump holding the line.
  const hop = -0.008 * intensity * Math.sin(frac * Math.PI);
  const pump = 0.01 * intensity * Math.sin(frac * Math.PI * 2);
  for (const idx of [LM.nose, LM.shoulderL, LM.shoulderR, LM.hipL, LM.hipR, LM.elbowL, LM.elbowR]) {
    const pt = pose[idx];
    if (pt) pose[idx] = { x: pt.x, y: pt.y + hop, visibility: 1 };
  }
  for (const idx of [LM.wristL, LM.wristR]) {
    const pt = pose[idx];
    if (pt) pose[idx] = { x: pt.x, y: pt.y + hop + pump, visibility: 1 };
  }
  return pose;
}

/** Ghost pose at cycle position `cycle` (float; 1.0 = one full rep/step pair). */
export function ghostPoseAt(exerciseId: string, cycle: number): Pt[] {
  if (exerciseId.startsWith("dabke")) {
    const intensity = exerciseId === "dabke-basic" ? 0.8 : exerciseId === "dabke-stomp" ? 1.1 : exerciseId === "dabke-pro" ? 1.2 : 1.45;
    return dabkeGhostAt(cycle, intensity, exerciseId === "dabke-pro");
  }
  const move = GHOST_MOVES[exerciseId] ?? GHOST_MOVES.squat;
  if (!move) return poseFrom(STAND);
  const frac = cycle - Math.floor(cycle);
  const cyc = (1 - Math.cos(frac * Math.PI * 2)) / 2; // smooth down-up
  const t = Math.min(1, Math.max(0, (cyc - 0.14) / 0.72)); // hold start + peak poses
  return lerpPose(move.a, move.b, t * t * (3 - 2 * t));
}

// ---- Demo body -------------------------------------------------------------
// A synthetic learner following the ghost with realistic imperfections, so the
// whole coaching loop can be exercised and verified without a real body.
// Clearly labeled in the UI as a demo; never presented as a real person.

export function demoPoseAt(
  exerciseId: string,
  cycle: number,
  withErrors: boolean,
): Pt[] {
  // Slight lag behind the ghost.
  const base = ghostPoseAt(exerciseId, Math.max(0, cycle - 0.04));
  const pts = base.map((p) => ({ ...p }));
  const set = (idx: number, dx: number, dy: number) => {
    const p = pts[idx];
    if (p) pts[idx] = { x: p.x + dx, y: p.y + dy, visibility: 1 };
  };
  if (withErrors) {
    const rep = Math.floor(cycle);
    const frac = cycle - rep;
    if (exerciseId === "squat" && rep % 3 === 2 && frac > 0.25 && frac < 0.75) {
      // Knees cave inward + back leans on every third rep.
      set(LM.kneeL, 0.09, 0);
      set(LM.kneeR, -0.09, 0);
      set(LM.shoulderL, 0, 0.05);
      set(LM.shoulderR, 0, 0.05);
      set(LM.nose, 0, 0.07);
    }
    if (exerciseId === "pushup" && rep % 3 === 1 && frac > 0.2 && frac < 0.8) {
      set(LM.hipL, 0, 0.09);
      set(LM.hipR, 0, 0.09);
    }
    if (exerciseId === "plank" && Math.floor(cycle * 2) % 4 === 3) {
      set(LM.hipL, 0, 0.08);
      set(LM.hipR, 0, 0.08);
    }
    if (exerciseId === "lunge" && rep % 3 === 2 && frac > 0.25 && frac < 0.75) {
      set(LM.shoulderL, 0.05, 0.04);
      set(LM.shoulderR, 0.05, 0.04);
      set(LM.nose, 0.06, 0.05);
    }
    if (exerciseId.startsWith("dabke")) {
      // Occasionally lift the wrong foot / too low.
      const step = Math.floor(cycle * 2);
      if (step % 5 === 4) {
        const ankleL = pts[LM.ankleL];
        const ankleR = pts[LM.ankleR];
        const kneeL = pts[LM.kneeL];
        const kneeR = pts[LM.kneeR];
        if (ankleL && ankleR && kneeL && kneeR) {
          const liftedIsRight = ankleR.y < ankleL.y;
          if (liftedIsRight) {
            pts[LM.ankleR] = { x: ankleR.x, y: 0.9, visibility: 1 };
            pts[LM.kneeR] = { x: kneeR.x, y: 0.7, visibility: 1 };
            pts[LM.ankleL] = { x: ankleL.x, y: 0.78, visibility: 1 };
            pts[LM.kneeL] = { x: kneeL.x, y: 0.62, visibility: 1 };
          } else {
            pts[LM.ankleL] = { x: ankleL.x, y: 0.9, visibility: 1 };
            pts[LM.kneeL] = { x: kneeL.x, y: 0.7, visibility: 1 };
            pts[LM.ankleR] = { x: ankleR.x, y: 0.78, visibility: 1 };
            pts[LM.kneeR] = { x: kneeR.x, y: 0.62, visibility: 1 };
          }
        }
      }
    }
  }
  return pts;
}

// ---- Drawing ---------------------------------------------------------------

export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  w: number,
  h: number,
  opts: { color: string; alpha: number; lineWidth: number; glow?: boolean; jointColor?: string },
) {
  ctx.save();
  ctx.globalAlpha = opts.alpha;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (opts.glow) {
    ctx.shadowColor = opts.color;
    ctx.shadowBlur = 18;
  }
  ctx.strokeStyle = opts.color;
  ctx.lineWidth = opts.lineWidth;
  for (const [i, j] of BONES) {
    const a = pts[i];
    const b = pts[j];
    if (!a || !b) continue;
    if ((a.visibility ?? 1) < 0.4 || (b.visibility ?? 1) < 0.4) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  }
  // Head
  const nose = pts[LM.nose];
  const shL = pts[LM.shoulderL];
  const shR = pts[LM.shoulderR];
  if (nose && shL && shR) {
    const shoulderW = Math.abs(shR.x - shL.x) * w;
    const r = Math.max(10, shoulderW * 0.32);
    ctx.beginPath();
    ctx.arc(nose.x * w, nose.y * h, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Joints
  ctx.fillStyle = opts.jointColor ?? opts.color;
  ctx.shadowBlur = 0;
  for (const idx of [
    LM.shoulderL, LM.shoulderR, LM.elbowL, LM.elbowR, LM.wristL, LM.wristR,
    LM.hipL, LM.hipR, LM.kneeL, LM.kneeR, LM.ankleL, LM.ankleR,
  ]) {
    const p = pts[idx];
    if (!p || (p.visibility ?? 1) < 0.4) continue;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, opts.lineWidth * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- Volumetric ghost body -------------------------------------------------
// A segmented, shaded human hologram: tapered limbs with cylindrical
// gradient shading, chest/pelvis volumes, rim light and a floor shadow.
// Reads as a translucent 3D person, not a stick figure.

interface SegOpts {
  alpha: number;
  shade?: number; // 1 = near side, <1 = far side (darker)
}

function capsule(
  ctx: CanvasRenderingContext2D,
  ax: number, ay: number, bx: number, by: number,
  wa: number, wb: number,
  opts: SegOpts,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  const shade = opts.shade ?? 1;
  // Cylindrical shading across the limb: dark edge, bright core offset
  // toward the light, darker far edge.
  const grad = ctx.createLinearGradient(
    ax - px * wa, ay - py * wa,
    ax + px * wa, ay + py * wa,
  );
  const a = opts.alpha * shade;
  grad.addColorStop(0, `rgba(8, 90, 120, ${0.55 * a})`);
  grad.addColorStop(0.32, `rgba(34, 211, 238, ${0.5 * a})`);
  grad.addColorStop(0.52, `rgba(207, 250, 254, ${0.85 * a})`);
  grad.addColorStop(0.72, `rgba(34, 211, 238, ${0.45 * a})`);
  grad.addColorStop(1, `rgba(8, 70, 100, ${0.5 * a})`);
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const bulge = Math.max(wa, wb) * 1.38;
  ctx.beginPath();
  ctx.moveTo(ax + px * wa, ay + py * wa);
  ctx.quadraticCurveTo(mx + px * bulge, my + py * bulge, bx + px * wb, by + py * wb);
  ctx.arc(bx, by, wb, Math.atan2(py, px), Math.atan2(-py, -px), false);
  ctx.quadraticCurveTo(mx - px * bulge, my - py * bulge, ax - px * wa, ay - py * wa);
  ctx.arc(ax, ay, wa, Math.atan2(-py, -px), Math.atan2(py, px), false);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = `rgba(165, 243, 252, ${0.55 * a})`;
  ctx.lineWidth = Math.max(1, wa * 0.14);
  ctx.stroke();
  // Muscle highlight line along the limb
  ctx.beginPath();
  ctx.moveTo(ax + px * wa * 0.25, ay + py * wa * 0.25);
  ctx.lineTo(bx + px * wb * 0.25, by + py * wb * 0.25);
  ctx.strokeStyle = `rgba(236, 254, 255, ${0.35 * a})`;
  ctx.lineWidth = Math.max(1, wa * 0.22);
  ctx.lineCap = "round";
  ctx.stroke();
}

function volume(
  ctx: CanvasRenderingContext2D,
  corners: Array<[number, number]>,
  alpha: number,
) {
  const xs = corners.map((c) => c[0]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const grad = ctx.createLinearGradient(minX, 0, maxX, 0);
  grad.addColorStop(0, `rgba(8, 90, 120, ${0.5 * alpha})`);
  grad.addColorStop(0.35, `rgba(34, 211, 238, ${0.42 * alpha})`);
  grad.addColorStop(0.55, `rgba(207, 250, 254, ${0.7 * alpha})`);
  grad.addColorStop(0.78, `rgba(34, 211, 238, ${0.4 * alpha})`);
  grad.addColorStop(1, `rgba(8, 70, 100, ${0.48 * alpha})`);
  ctx.beginPath();
  corners.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = `rgba(165, 243, 252, ${0.5 * alpha})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawGhostBody(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  w: number,
  h: number,
  alpha: number,
  timeSec = 0,
) {
  if (alpha <= 0.01) return;
  const widen = Math.min(1.85, Math.max(1.12, (h / Math.max(1, w)) * 1.18));
  const P = (i: number): [number, number] => {
    const p = pts[i] ?? { x: 0.5, y: 0.5 };
    return [(0.5 + (p.x - 0.5) * widen) * w, p.y * h];
  };
  const nose = P(LM.nose);
  const shL = P(LM.shoulderL);
  const shR = P(LM.shoulderR);
  const elL = P(LM.elbowL);
  const elR = P(LM.elbowR);
  const wrL = P(LM.wristL);
  const wrR = P(LM.wristR);
  const hipL = P(LM.hipL);
  const hipR = P(LM.hipR);
  const kneeL = P(LM.kneeL);
  const kneeR = P(LM.kneeR);
  const ankL = P(LM.ankleL);
  const ankR = P(LM.ankleR);
  const shMid: [number, number] = [(shL[0] + shR[0]) / 2, (shL[1] + shR[1]) / 2];
  const hipMid: [number, number] = [(hipL[0] + hipR[0]) / 2, (hipL[1] + hipR[1]) / 2];
  const u = Math.max(14, Math.hypot(shR[0] - shL[0], shR[1] - shL[1])); // shoulder width unit

  ctx.save();

  // Floor shadow / light pool under the feet
  const footMid: [number, number] = [(ankL[0] + ankR[0]) / 2, Math.max(ankL[1], ankR[1]) + u * 0.12];
  const shadow = ctx.createRadialGradient(footMid[0], footMid[1], 0, footMid[0], footMid[1], u * 1.5);
  shadow.addColorStop(0, `rgba(34, 211, 238, ${0.28 * alpha})`);
  shadow.addColorStop(1, "rgba(34, 211, 238, 0)");
  ctx.save();
  ctx.translate(footMid[0], footMid[1]);
  ctx.scale(1, 0.24);
  ctx.translate(-footMid[0], -footMid[1]);
  ctx.beginPath();
  ctx.arc(footMid[0], footMid[1], u * 1.5, 0, Math.PI * 2);
  ctx.fillStyle = shadow;
  ctx.fill();
  ctx.restore();

  const limb = (
    a: [number, number], b: [number, number], wa: number, wb: number, shade: number,
  ) => capsule(ctx, a[0], a[1], b[0], b[1], wa, wb, { alpha, shade });

  // Far-side limbs first (darker), then torso, then near-side limbs.
  limb(hipL, kneeL, u * 0.23, u * 0.15, 0.62);
  limb(kneeL, ankL, u * 0.145, u * 0.08, 0.62);
  limb(shL, elL, u * 0.145, u * 0.105, 0.62);
  limb(elL, wrL, u * 0.1, u * 0.07, 0.62);

  // Pelvis volume
  const pelvisDrop = u * 0.34;
  volume(
    ctx,
    [
      [hipL[0] - u * 0.06, hipL[1] - u * 0.1],
      [hipR[0] + u * 0.06, hipR[1] - u * 0.1],
      [hipR[0] - u * 0.04, hipR[1] + pelvisDrop * 0.55],
      [hipMid[0], hipMid[1] + pelvisDrop],
      [hipL[0] + u * 0.04, hipL[1] + pelvisDrop * 0.55],
    ],
    alpha,
  );

  // Torso volume with waist taper
  const waistL: [number, number] = [
    shL[0] + (hipL[0] - shL[0]) * 0.72 + u * 0.05,
    shL[1] + (hipL[1] - shL[1]) * 0.72,
  ];
  const waistR: [number, number] = [
    shR[0] + (hipR[0] - shR[0]) * 0.72 - u * 0.05,
    shR[1] + (hipR[1] - shR[1]) * 0.72,
  ];
  {
    const minX = Math.min(shL[0], hipL[0]) - u * 0.15;
    const maxX = Math.max(shR[0], hipR[0]) + u * 0.15;
    const grad = ctx.createLinearGradient(minX, 0, maxX, 0);
    grad.addColorStop(0, `rgba(8, 90, 120, ${0.5 * alpha})`);
    grad.addColorStop(0.35, `rgba(34, 211, 238, ${0.42 * alpha})`);
    grad.addColorStop(0.55, `rgba(207, 250, 254, ${0.7 * alpha})`);
    grad.addColorStop(0.78, `rgba(34, 211, 238, ${0.4 * alpha})`);
    grad.addColorStop(1, `rgba(8, 70, 100, ${0.48 * alpha})`);
    ctx.beginPath();
    ctx.moveTo(shL[0] - u * 0.12, shL[1] + u * 0.02);
    ctx.quadraticCurveTo(shMid[0], shMid[1] - u * 0.22, shR[0] + u * 0.12, shR[1] + u * 0.02);
    ctx.quadraticCurveTo(waistR[0] + u * 0.1, waistR[1], hipR[0] + u * 0.05, hipR[1] + u * 0.08);
    ctx.quadraticCurveTo(hipMid[0], hipMid[1] + u * 0.2, hipL[0] - u * 0.05, hipL[1] + u * 0.08);
    ctx.quadraticCurveTo(waistL[0] - u * 0.1, waistL[1], shL[0] - u * 0.12, shL[1] + u * 0.02);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = `rgba(165, 243, 252, ${0.5 * alpha})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Pectoral shading arcs
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        shMid[0] + side * u * 0.24,
        shMid[1] + u * 0.3,
        u * 0.24,
        0.15 * Math.PI,
        0.85 * Math.PI,
      );
      ctx.strokeStyle = `rgba(8, 90, 120, ${0.35 * alpha})`;
      ctx.lineWidth = Math.max(1, u * 0.035);
      ctx.stroke();
    }
  }
  // Chest highlight
  const chest: [number, number] = [
    shMid[0] + (hipMid[0] - shMid[0]) * 0.22,
    shMid[1] + (hipMid[1] - shMid[1]) * 0.22,
  ];
  const chestGrad = ctx.createRadialGradient(
    chest[0] - u * 0.12, chest[1], 0, chest[0], chest[1], u * 0.62,
  );
  chestGrad.addColorStop(0, `rgba(236, 254, 255, ${0.4 * alpha})`);
  chestGrad.addColorStop(1, "rgba(236, 254, 255, 0)");
  ctx.beginPath();
  ctx.arc(chest[0], chest[1], u * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = chestGrad;
  ctx.fill();
  // Core line (abs seam)
  ctx.beginPath();
  ctx.moveTo(chest[0], chest[1] + u * 0.1);
  ctx.lineTo(hipMid[0], hipMid[1] - u * 0.05);
  ctx.strokeStyle = `rgba(165, 243, 252, ${0.3 * alpha})`;
  ctx.lineWidth = Math.max(1, u * 0.03);
  ctx.stroke();

  // Neck + head
  limb(shMid, [nose[0], nose[1] + u * 0.36], u * 0.14, u * 0.13, 0.9);
  const headR = u * 0.42;
  const headGrad = ctx.createRadialGradient(
    nose[0] - headR * 0.45, nose[1] - headR * 0.5, headR * 0.1,
    nose[0], nose[1], headR * 1.25,
  );
  headGrad.addColorStop(0, `rgba(236, 254, 255, ${0.9 * alpha})`);
  headGrad.addColorStop(0.45, `rgba(103, 232, 249, ${0.55 * alpha})`);
  headGrad.addColorStop(1, `rgba(8, 90, 120, ${0.5 * alpha})`);
  ctx.beginPath();
  ctx.ellipse(nose[0], nose[1], headR * 0.82, headR * 1.05, 0, 0, Math.PI * 2);
  ctx.fillStyle = headGrad;
  ctx.fill();
  ctx.strokeStyle = `rgba(207, 250, 254, ${0.7 * alpha})`;
  ctx.lineWidth = Math.max(1, u * 0.025);
  ctx.stroke();
  // Hair cap shading over the top of the head
  ctx.beginPath();
  ctx.ellipse(nose[0], nose[1] - headR * 0.34, headR * 0.8, headR * 0.68, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(nose[0], nose[1] - headR * 0.55, nose[0] - headR * 0.8, nose[1] - headR * 0.34);
  ctx.closePath();
  ctx.fillStyle = `rgba(8, 60, 90, ${0.55 * alpha})`;
  ctx.fill();
  // Soft eye shadow + jaw line (no facial features: it is a ghost)
  ctx.beginPath();
  ctx.ellipse(nose[0], nose[1] + headR * 0.02, headR * 0.55, headR * 0.16, 0, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.strokeStyle = `rgba(8, 90, 120, ${0.3 * alpha})`;
  ctx.lineWidth = headR * 0.16;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(nose[0], nose[1] + headR * 0.42, headR * 0.52, headR * 0.5, 0, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = `rgba(165, 243, 252, ${0.45 * alpha})`;
  ctx.lineWidth = Math.max(1, headR * 0.06);
  ctx.stroke();

  // Deltoid shoulder caps
  for (const sh of [shL, shR]) {
    const dg = ctx.createRadialGradient(sh[0] - u * 0.05, sh[1] - u * 0.06, 0, sh[0], sh[1], u * 0.2);
    dg.addColorStop(0, `rgba(236, 254, 255, ${0.8 * alpha})`);
    dg.addColorStop(1, `rgba(34, 211, 238, ${0.35 * alpha})`);
    ctx.beginPath();
    ctx.arc(sh[0], sh[1], u * 0.19, 0, Math.PI * 2);
    ctx.fillStyle = dg;
    ctx.fill();
  }

  // Near-side limbs
  limb(hipR, kneeR, u * 0.25, u * 0.165, 1);
  limb(kneeR, ankR, u * 0.155, u * 0.085, 1);
  limb(shR, elR, u * 0.155, u * 0.11, 1);
  limb(elR, wrR, u * 0.105, u * 0.075, 1);

  // Hands and feet
  for (const [wr, el] of [[wrL, elL], [wrR, elR]] as const) {
    const ang = Math.atan2(wr[1] - el[1], wr[0] - el[0]);
    ctx.save();
    ctx.translate(wr[0], wr[1]);
    ctx.rotate(ang);
    const hg = ctx.createRadialGradient(-u * 0.03, -u * 0.03, 0, 0, 0, u * 0.14);
    hg.addColorStop(0, `rgba(236, 254, 255, ${0.85 * alpha})`);
    hg.addColorStop(1, `rgba(34, 211, 238, ${0.45 * alpha})`);
    ctx.beginPath();
    ctx.ellipse(u * 0.05, 0, u * 0.13, u * 0.085, 0, 0, Math.PI * 2);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.restore();
  }
  for (const [ank, knee] of [[ankL, kneeL], [ankR, kneeR]] as const) {
    const dir = ank[0] >= knee[0] ? 1 : -1;
    volume(
      ctx,
      [
        [ank[0] - u * 0.07, ank[1] - u * 0.05],
        [ank[0] + u * 0.07, ank[1] - u * 0.05],
        [ank[0] + dir * u * 0.24, ank[1] + u * 0.1],
        [ank[0] - u * 0.09, ank[1] + u * 0.1],
      ],
      alpha * 0.95,
    );
  }

  // Rising light particles around the body
  if (timeSec > 0) {
    for (let i = 0; i < 22; i++) {
      const seed = (i * 137.5) % 1;
      const px = shMid[0] + (seed - 0.5) * u * 3.4 + Math.sin(timeSec * 0.9 + i) * u * 0.08;
      const rise = ((timeSec * 0.12 + seed * 1.7) % 1);
      const py = footMid[1] - rise * (footMid[1] - nose[1] + u);
      const r = 1 + ((i * 7) % 3);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(165, 243, 252, ${0.35 * alpha * (1 - rise)})`;
      ctx.fill();
    }
  }

  ctx.restore();
}
