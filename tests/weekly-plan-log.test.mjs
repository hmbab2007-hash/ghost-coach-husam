import test from "node:test";
import assert from "node:assert/strict";
import { buildWeeklyLog, formatDuration } from "../src/weeklyLog.mjs";
import { buildWeeklyPlan, planLevel, currentDabkeStage } from "../src/weeklyPlan.mjs";
import { buildStreak } from "../src/streak.mjs";

// Tuesday 2026-12-29 local noon; week starts Saturday 2026-12-26.
const now = new Date(2026, 11, 29, 12, 0, 0);
const s = (dayOffset, exerciseId, exerciseName, reps, score, durationSec) => {
  const d = new Date(now.getTime() - dayOffset * 86400000);
  return { id: Math.random(), exerciseId, exerciseName, mode: "camera", reps, score, errors: [], durationSec, createdAt: d.toISOString() };
};
const sessions = [
  s(0, "lunge", "لانج", 10, 85, 180),       // today (Tue): lunge goal met
  s(0, "plank", "بلانك", 15, 70, 60),       // today: plank half
  s(1, "dabke-basic", "المرحلة ١ · الشمالية الأساسية", 24, 88, 300), // Mon dabke
  s(3, "squat", "سكوات", 12, 80, 240),      // Sat squat
  s(3, "pushup", "ضغط", 10, 75, 200),       // Sat pushup
  s(9, "squat", "سكوات", 99, 99, 999),      // outside week/log: ignored
];

test("weekly log: last 7 days, totals, best day, streak", () => {
  const log = buildWeeklyLog(sessions, now);
  assert.equal(log.days.length, 7);
  assert.equal(log.totals.sessions, 5);
  assert.equal(log.totals.reps, 10 + 15 + 24 + 12 + 10);
  assert.equal(log.totals.activeDays, 3);
  assert.equal(log.bestDay.reps, 25);
  assert.equal(log.streak, 2); // today + yesterday, Sunday empty breaks it
  assert.equal(formatDuration(90), "1 دقيقة و30 ثانية");
});

test("weekly plan: gym+dabke+rest, auto completion, today/week percent", () => {
  const plan = buildWeeklyPlan(sessions, { squat: 80, "dabke-basic": 88 }, now);
  assert.equal(plan.days.length, 7);
  assert.deepEqual(plan.days.map((d) => d.kind), ["gym", "dabke", "rest", "gym", "dabke", "gym", "rest"]);
  assert.equal(plan.level.id, "advanced"); // best 88 -> targets doubled
  assert.equal(plan.dabkeStage, "dabke-stomp"); // basic >=70 unlocks stage 2
  const today = plan.todayPlan;
  assert.equal(today.title, "جيم · توازن وبطن");
  // advanced targets: lunge 20 (did 10 = 50%), plank 60 (did 15 = 25%)
  assert.equal(plan.todayPercent, 38);
  assert.ok(plan.weekPercent > 0 && plan.weekPercent <= 100);
  const saturday = plan.days[0];
  assert.ok(saturday.items.every((i) => i.done > 0));
});

test("plan adapts: beginner targets and dabke stage 1 without mastery", () => {
  assert.equal(planLevel({}).id, "beginner");
  assert.equal(planLevel({ squat: 65 }).id, "intermediate");
  assert.equal(currentDabkeStage({}), "dabke-basic");
  const plan = buildWeeklyPlan([], {}, now);
  assert.equal(plan.days[0].items[0].target, 12);
  assert.equal(plan.todayPercent, 0);
});

test("streak: any exercise renews the day, an empty day breaks it", () => {
  const anyToday = buildStreak([s(0, "plank", "بلانك", 5, 50, 30), s(1, "dabke-basic", "دبكة", 6, 60, 60), s(2, "squat", "سكوات", 3, 40, 30), s(4, "squat", "سكوات", 9, 90, 90)], now);
  assert.equal(anyToday.streak, 3);
  assert.equal(anyToday.activeToday, true);
  assert.equal(anyToday.line.length, 14);
  assert.equal(anyToday.line.at(-1).active, true);
  assert.equal(anyToday.line.at(-4).active, false); // empty day that broke it
  const broken = buildStreak([s(2, "squat", "سكوات", 9, 90, 90), s(3, "squat", "سكوات", 9, 90, 90)], now);
  assert.equal(broken.streak, 0); // yesterday empty too
  const alive = buildStreak([s(1, "pushup", "ضغط", 5, 50, 30), s(2, "pushup", "ضغط", 5, 50, 30)], now);
  assert.equal(alive.streak, 2); // today not done yet, streak still alive
  assert.equal(alive.activeToday, false);
});
