// Separate backend for «حمّل مهارة بجسمك» only.
// Requires DATABASE_URL for its OWN Postgres database (never Madar's).
import { neon } from "@neondatabase/serverless";
import { randomBytes, pbkdf2Sync, createHash, timingSafeEqual } from "node:crypto";

const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
let ready = null;
async function db() {
  if (!sql) throw new Error("DATABASE_URL missing");
  if (!ready) ready = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS ghost_users(id SERIAL PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,birthdate TEXT NOT NULL,password_hash TEXT NOT NULL,salt TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_tokens(token_hash TEXT PRIMARY KEY,user_id INT NOT NULL REFERENCES ghost_users(id) ON DELETE CASCADE,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_sessions(id SERIAL PRIMARY KEY,exercise_id TEXT NOT NULL,exercise_name TEXT NOT NULL,mode TEXT NOT NULL,reps INT NOT NULL,score INT NOT NULL,errors_json TEXT NOT NULL DEFAULT '[]',duration_sec INT NOT NULL DEFAULT 0,user_email TEXT,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)`;
  })();
  await ready;
  return sql;
}
const sha = (t) => createHash("sha256").update(t).digest("hex");
const hashPw = (p, salt) => pbkdf2Sync(p, Buffer.from(salt, "hex"), 120000, 32, "sha256").toString("hex");
const eq = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const attempts = new Map();
function rateLimit(ip) {
  const now = Date.now(), list = (attempts.get(ip) || []).filter((t) => now - t < 600000);
  list.push(now); attempts.set(ip, list);
  return list.length <= 30;
}
async function userForToken(q, token) {
  if (!token) return null;
  const rows = await q`SELECT u.* FROM ghost_tokens t JOIN ghost_users u ON u.id=t.user_id WHERE t.token_hash=${sha(String(token))}`;
  return rows[0] || null;
}
export default async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!sql) return res.status(503).json({ error: "database not configured" });
  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0];
  if (!rateLimit(ip)) return res.status(429).json({ error: "too many requests" });
  try {
    const q = await db();
    const { action, args = {} } = req.body || {};
    if (action === "register" || action === "login") {
      const email = clean(args.email, 120).toLowerCase(), password = String(args.password || "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 6 || password.length > 200)
        return res.json({ ok: false, error: "تأكد من الجيميل وكلمة المرور (6 أحرف على الأقل)", token: null, user: null });
      let user;
      if (action === "register") {
        const name = clean(args.name, 60), birthdate = clean(args.birthdate, 10);
        if (name.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate))
          return res.json({ ok: false, error: "تأكد من الاسم وتاريخ الميلاد", token: null, user: null });
        const existing = await q`SELECT id FROM ghost_users WHERE email=${email}`;
        if (existing.length) return res.json({ ok: false, error: "هاد الجيميل مسجل من قبل، سجّل دخولك فيه", token: null, user: null });
        const salt = randomBytes(16).toString("hex");
        const rows = await q`INSERT INTO ghost_users(email,name,birthdate,password_hash,salt) VALUES(${email},${name},${birthdate},${hashPw(password, salt)},${salt}) RETURNING *`;
        user = rows[0];
      } else {
        const rows = await q`SELECT * FROM ghost_users WHERE email=${email}`;
        user = rows[0];
        if (!user) return res.json({ ok: false, error: "ما في حساب بهاد الجيميل، اعمل حساب جديد", token: null, user: null });
        if (!eq(hashPw(password, user.salt), user.password_hash))
          return res.json({ ok: false, error: "كلمة المرور غلط، تأكد منها وجرّب مرة ثانية", token: null, user: null });
      }
      const token = randomBytes(32).toString("hex");
      await q`INSERT INTO ghost_tokens(token_hash,user_id) VALUES(${sha(token)},${user.id})`;
      return res.json({ ok: true, error: null, token, user: { email: user.email, name: user.name, birthdate: user.birthdate } });
    }
    if (action === "me") {
      const u = await userForToken(q, args.token);
      return res.json({ user: u ? { email: u.email, name: u.name, birthdate: u.birthdate } : null });
    }
    if (action === "logout") { await q`DELETE FROM ghost_tokens WHERE token_hash=${sha(String(args.token || ""))}`; return res.json({ ok: true }); }
    if (action === "getSettings") {
      const rows = await q`SELECT value FROM ghost_settings WHERE key='graphics'`;
      const v = rows[0]?.value;
      return res.json({ graphics: ["smooth", "medium", "strong"].includes(v) ? v : null });
    }
    if (action === "saveSettings") {
      if (!["smooth", "medium", "strong"].includes(args.graphics)) return res.status(400).json({ error: "graphics" });
      await q`INSERT INTO ghost_settings(key,value) VALUES('graphics',${args.graphics}) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`;
      return res.json({ ok: true });
    }
    const user = await userForToken(q, args.token);
    const scopeEmail = user?.email ?? null;
    if (action === "listSessions") {
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 30));
      const rows = scopeEmail
        ? await q`SELECT * FROM ghost_sessions WHERE user_email=${scopeEmail} ORDER BY id DESC`
        : await q`SELECT * FROM ghost_sessions WHERE user_email IS NULL ORDER BY id DESC`;
      const bestByExercise = {};
      for (const r of rows) if (r.mode !== "demo") bestByExercise[r.exercise_id] = Math.max(bestByExercise[r.exercise_id] ?? 0, r.score);
      return res.json({
        sessions: rows.slice(0, limit).map((r) => ({ id: r.id, exerciseId: r.exercise_id, exerciseName: r.exercise_name, mode: r.mode, reps: r.reps, score: r.score, errors: JSON.parse(r.errors_json || "[]"), durationSec: r.duration_sec, createdAt: new Date(r.created_at).toISOString() })),
        bestByExercise, totalSessions: rows.length, totalReps: rows.reduce((n, r) => n + r.reps, 0),
      });
    }
    if (action === "saveSession") {
      const mode = ["camera", "demo", "test"].includes(args.mode) ? args.mode : "camera";
      const rows = await q`INSERT INTO ghost_sessions(exercise_id,exercise_name,mode,reps,score,errors_json,duration_sec,user_email)
        VALUES(${clean(args.exerciseId,40)},${clean(args.exerciseName,60)},${mode},${Math.max(0,Math.min(10000,Number(args.reps)||0))},${Math.max(0,Math.min(100,Number(args.score)||0))},${JSON.stringify((args.errors||[]).slice(0,6).map(e=>clean(e,120)))},${Math.max(0,Math.min(86400,Number(args.durationSec)||0))},${scopeEmail}) RETURNING id`;
      return res.json({ id: rows[0].id });
    }
    if (action === "deleteSession") {
      if (scopeEmail) await q`DELETE FROM ghost_sessions WHERE id=${Number(args.id)} AND user_email=${scopeEmail}`;
      else await q`DELETE FROM ghost_sessions WHERE id=${Number(args.id)} AND user_email IS NULL`;
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "unknown action" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "server error" });
  }
}
