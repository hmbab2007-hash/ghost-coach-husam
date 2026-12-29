// Weekly training log: last 7 local days from the account's real sessions.
const DAY_MS = 86400000;

function startOfLocalDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function buildWeeklyLog(sessions, now = new Date()) {
  const today = startOfLocalDay(now);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(today.getTime() - i * DAY_MS);
    days.push({
      date,
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
      sessions: [],
      exercises: [],
      reps: 0,
      durationSec: 0,
      mastery: null,
    });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const s of sessions ?? []) {
    const at = new Date(s.createdAt);
    if (Number.isNaN(at.getTime())) continue;
    const day = byKey.get(`${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`);
    if (!day) continue;
    day.sessions.push(s);
    day.reps += Math.max(0, Number(s.reps) || 0);
    day.durationSec += Math.max(0, Number(s.durationSec) || 0);
    const name = s.exerciseName || s.exerciseId || "";
    if (name && !day.exercises.includes(name)) day.exercises.push(name);
  }
  for (const day of days) {
    day.mastery = day.sessions.length
      ? Math.round(day.sessions.reduce((a, s) => a + (Number(s.score) || 0), 0) / day.sessions.length)
      : null;
  }
  const totals = {
    sessions: days.reduce((a, d) => a + d.sessions.length, 0),
    reps: days.reduce((a, d) => a + d.reps, 0),
    durationSec: days.reduce((a, d) => a + d.durationSec, 0),
    activeDays: days.filter((d) => d.sessions.length > 0).length,
  };
  totals.mastery = totals.sessions
    ? Math.round(days.reduce((a, d) => a + d.sessions.reduce((x, s) => x + (Number(s.score) || 0), 0), 0) / totals.sessions)
    : null;
  let bestDay = null;
  for (const day of days) {
    if (!day.sessions.length) continue;
    if (!bestDay || day.reps > bestDay.reps ||
        (day.reps === bestDay.reps && (day.mastery ?? 0) > (bestDay.mastery ?? 0))) bestDay = day;
  }
  // Commitment streak: consecutive active days ending today, or yesterday
  // if today has no session yet (the streak is not broken until day ends).
  let streak = 0;
  let idx = days.length - 1;
  if (!days[idx].sessions.length) idx -= 1;
  while (idx >= 0 && days[idx].sessions.length) { streak += 1; idx -= 1; }
  return { days, totals, bestDay, streak };
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s} ثانية`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m} دقيقة و${rest} ثانية` : `${m} دقيقة`;
}
