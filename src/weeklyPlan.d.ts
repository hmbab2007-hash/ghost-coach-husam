import type { SessionRow } from "./api";

export interface PlanItem {
  exerciseId: string; name: string; target: number; done: number;
  unit: string; percent: number; complete: boolean;
}
export interface PlanDay {
  date: Date; key: string; isToday: boolean; isPast: boolean;
  kind: "gym" | "dabke" | "rest"; title: string; items: PlanItem[]; percent: number;
}
export interface WeeklyPlan {
  level: { id: string; label: string; factor: number; best: number };
  dabkeStage: string;
  days: PlanDay[];
  weekPercent: number;
  todayPercent: number;
  todayPlan: PlanDay | null;
}
export function planLevel(bestByExercise?: Record<string, number>): WeeklyPlan["level"];
export function currentDabkeStage(bestByExercise?: Record<string, number>): string;
export function buildWeeklyPlan(sessions: SessionRow[] | undefined, bestByExercise?: Record<string, number>, now?: Date): WeeklyPlan;
