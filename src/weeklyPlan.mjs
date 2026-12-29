// Weekly plan (gym + dabke + rest), adapted to mastery, with completion
// marked automatically from the account's real sessions.
const DAY_MS = 86400000;
const NAMES = {
  squat: "سكوات", pushup: "ضغط", plank: "بلانك", lunge: "لانج",
  "dabke-basic": "المرحلة ١ · الشمالية الأساسية",
  "dabke-stomp": "المرحلة ٢ · الشعراوية",
  "dabke-pro": "المرحلة ٣ · الغزل",
  "dabke-farah": "المرحلة ٤ · الفره",
};
const UNITS = { plank: "ثانية ثبات" };
const DABKE_ORDER = ["dabke-basic", "dabke-stomp", "dabke-pro", "dabke-farah"];

export function planLevel(bestByExercise = {}) {
  const values = Object.values(bestByExercise).filter((v) => typeof v === "number");
  const best = values.length ? Math.max(...values) : 0;
  if (best >= 80) return { id: "advanced", label: "متقدم", factor: 2, best };
  if (best >= 60) return { id: "intermediate", label: "متوسط", factor: 1.5, best };
  return { id: "beginner", label: "مبتدئ", factor: 1, best };
}

export function currentDabkeStage(bestByExercise = {}) {
  let stage = DABKE_ORDER[0];
  for (let i = 1; i < DABKE_ORDER.length; i++) {
    if ((bestByExercise[DABKE_ORDER[i - 1]] ?? 0) >= 70) stage = DABKE_ORDER[i];
    else break;
  }
  return stage;
}

function startOfLocalDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function buildWeeklyPlan(sessions, bestByExercise = {}, now = new Date()) {
  const level = planLevel(bestByExercise);
  const dabke = currentDabkeStage(bestByExercise);
  const t = (base) => Math.round(base * level.factor);
  // Week runs Saturday..Friday.
  const today = startOfLocalDay(now);
  const sinceSaturday = (today.getDay() + 1) % 7;
  const saturday = new Date(today.getTime() - sinceSaturday * DAY_MS);
  const templates = [
    { kind: "gym", title: "جيم · رجلين وصدر", items: [["squat", t(12)], ["pushup", t(10)]] },
    { kind: "dabke", title: "دبكة · إيقاع وخطوات", items: [[dabke, t(24)]] },
    { kind: "rest", title: "راحة واستشفاء", items: [] },
    { kind: "gym", title: "جيم · توازن وبطن", items: [["lunge", t(10)], ["plank", t(30)]] },
    { kind: "dabke", title: "دبكة · تثبيت المرحلة", items: [[dabke, t(30)], ["squat", t(8)]] },
    { kind: "gym", title: "جيم · جسم كامل", items: [["squat", t(12)], ["pushup", t(10)], ["plank", t(30)]] },
    { kind: "rest", title: "راحة واستشفاء", items: [] },
  ];
  const repsByDayExercise = new Map();
  for (const s of sessions ?? []) {
    const at = new Date(s.createdAt);
    if (Number.isNaN(at.getTime())) continue;
    const k = `${keyOf(at)}|${s.exerciseId}`;
    repsByDayExercise.set(k, (repsByDayExercise.get(k) ?? 0) + Math.max(0, Number(s.reps) || 0));
  }
  const days = templates.map((tpl, i) => {
    const date = new Date(saturday.getTime() + i * DAY_MS);
    const isToday = keyOf(date) === keyOf(today);
    const isPast = date.getTime() < today.getTime();
    const items = tpl.items.map(([exerciseId, target]) => {
      const done = repsByDayExercise.get(`${keyOf(date)}|${exerciseId}`) ?? 0;
      return {
        exerciseId, name: NAMES[exerciseId] ?? exerciseId, target, done,
        unit: UNITS[exerciseId] ?? (exerciseId.startsWith("dabke") ? "خطوة صح" : "تكرار"),
        percent: Math.min(100, Math.round((done / target) * 100)),
        complete: done >= target,
      };
    });
    const percent = tpl.kind === "rest"
      ? (isPast || isToday ? 100 : 0)
      : Math.round(items.reduce((a, x) => a + x.percent, 0) / items.length);
    return { date, key: keyOf(date), isToday, isPast, kind: tpl.kind, title: tpl.title, items, percent };
  });
  const elapsed = days.filter((d) => d.isPast || d.isToday);
  const weekPercent = elapsed.length
    ? Math.round(elapsed.reduce((a, d) => a + d.percent, 0) / elapsed.length) : 0;
  const todayPlan = days.find((d) => d.isToday) ?? null;
  return { level, dabkeStage: dabke, days, weekPercent, todayPercent: todayPlan?.percent ?? 0, todayPlan };
}
