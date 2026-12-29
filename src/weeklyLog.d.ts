import type { SessionRow } from "./api";

export interface WeeklyDay {
  date: Date;
  key: string;
  sessions: SessionRow[];
  exercises: string[];
  reps: number;
  durationSec: number;
  mastery: number | null;
}

export interface WeeklyLog {
  days: WeeklyDay[];
  totals: { sessions: number; reps: number; durationSec: number; activeDays: number; mastery: number | null };
  bestDay: WeeklyDay | null;
  streak: number;
}

export function buildWeeklyLog(sessions: SessionRow[] | undefined, now?: Date): WeeklyLog;
export function formatDuration(sec: number): string;
