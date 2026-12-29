// Daily commitment streak: ANY exercise session on a day renews the
// streak for that day; a full day with no exercise breaks it.
const DAY_MS = 86400000;
const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function startOfLocalDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

export function buildStreak(sessions, now = new Date(), lineDays = 14) {
  const active = new Set();
  for (const s of sessions ?? []) {
    const at = new Date(s.createdAt);
    if (!Number.isNaN(at.getTime())) active.add(keyOf(at));
  }
  const today = startOfLocalDay(now);
  let streak = 0;
  let cursor = new Date(today);
  if (!active.has(keyOf(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);
  while (active.has(keyOf(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }
  const line = [];
  for (let i = lineDays - 1; i >= 0; i--) {
    const date = new Date(today.getTime() - i * DAY_MS);
    line.push({ date, key: keyOf(date), active: active.has(keyOf(date)), isToday: i === 0 });
  }
  return { streak, activeToday: active.has(keyOf(today)), line };
}
