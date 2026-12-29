import type { SessionRow } from "./api";

export interface StreakLineDay { date: Date; key: string; active: boolean; isToday: boolean }
export interface StreakInfo { streak: number; activeToday: boolean; line: StreakLineDay[] }
export function buildStreak(sessions: SessionRow[] | undefined, now?: Date, lineDays?: number): StreakInfo;
