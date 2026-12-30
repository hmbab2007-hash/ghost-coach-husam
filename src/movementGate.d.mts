import type { Pt } from "./pose";
export interface MovementMetrics {
  knee: number; kneeL: number; kneeR: number; kneeAsym: number;
  elbow: number; elbowL: number; elbowR: number; elbowAsym: number;
  horizontal: boolean; vertical: boolean; sag: number;
  wristBelowShoulder: number; ankleDiff: number; stance: number;
  crossed: boolean; bodyH: number; bodyLen: number;
  sh: Pt; hip: Pt; ank: Pt; wr: Pt; torsoDx: number; torsoDy: number;
}
export function metrics(pts: Pt[] | null | undefined): MovementMetrics | null;
export function isPushupPose(m: MovementMetrics | null): boolean;
export function isPlankPose(m: MovementMetrics | null): boolean;
export function isStandingPose(m: MovementMetrics | null): boolean;
export class MovementTracker {
  constructor(exerciseId: string);
  reps: number; goodTime: number; beats: number; phase: string; minAngle: number;
  update(pts: Pt[] | null | undefined, dt?: number): {
    valid: boolean; counted: boolean; angle: number | null; reason: string; minAngle: number;
  };
}
