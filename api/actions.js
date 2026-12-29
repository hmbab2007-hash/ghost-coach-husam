// Separate backend for NIVALIA «نيفاليا — حمّل مهارة بجسمك» only.
// Requires DATABASE_URL for its OWN Postgres database (never Madar's).
import { neon } from "@neondatabase/serverless";
import nodemailer from "nodemailer";
import { randomBytes, randomInt, pbkdf2Sync, createHash, timingSafeEqual, createPublicKey, verify as cryptoVerify } from "node:crypto";

const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
let ready = null;
async function db() {
  if (!sql) throw new Error("DATABASE_URL missing");
  if (!ready) ready = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS ghost_users(id SERIAL PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,birthdate TEXT NOT NULL,password_hash TEXT NOT NULL,salt TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_tokens(token_hash TEXT PRIMARY KEY,user_id INT NOT NULL REFERENCES ghost_users(id) ON DELETE CASCADE,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_sessions(id SERIAL PRIMARY KEY,exercise_id TEXT NOT NULL,exercise_name TEXT NOT NULL,mode TEXT NOT NULL,reps INT NOT NULL,score INT NOT NULL,errors_json TEXT NOT NULL DEFAULT '[]',duration_sec INT NOT NULL DEFAULT 0,user_email TEXT,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)`;
    await sql`ALTER TABLE ghost_users ADD COLUMN IF NOT EXISTS google_sub TEXT`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS ghost_users_google_sub_key ON ghost_users(google_sub) WHERE google_sub IS NOT NULL`;
    await sql`ALTER TABLE ghost_users ALTER COLUMN birthdate DROP NOT NULL`;
    await sql`ALTER TABLE ghost_users ALTER COLUMN password_hash DROP NOT NULL`;
    await sql`ALTER TABLE ghost_users ALTER COLUMN salt DROP NOT NULL`;
    await sql`ALTER TABLE ghost_users ADD COLUMN IF NOT EXISTS phone TEXT`;
    await sql`CREATE TABLE IF NOT EXISTS ghost_password_resets(id SERIAL PRIMARY KEY,user_id INT NOT NULL REFERENCES ghost_users(id) ON DELETE CASCADE,code_hash TEXT NOT NULL,code_salt TEXT NOT NULL,token_hash TEXT UNIQUE NOT NULL,attempts INT NOT NULL DEFAULT 0,expires_at TIMESTAMPTZ NOT NULL,used_at TIMESTAMPTZ,created_at TIMESTAMPTZ DEFAULT now())`;
    await sql`CREATE INDEX IF NOT EXISTS ghost_password_resets_user_idx ON ghost_password_resets(user_id,created_at DESC)`;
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

// ---- account details + password recovery -------------------------------
export function validBirthdate(value) {
  const v = clean(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return false;
  const now = new Date();
  const age = now.getUTCFullYear() - d.getUTCFullYear();
  return d <= now && age >= 5 && age <= 120;
}
export function cleanPhone(value) {
  const raw = clean(value, 24);
  if (raw === "") return "";
  const v = raw.replace(/[^\d+]/g, "");
  return /^\+?\d{7,15}$/.test(v) ? v : null;
}
export const RESET_CODE_TTL_MIN = 15;
export const RESET_MAX_ATTEMPTS = 5;
export const RESET_GENERIC_MESSAGE =
  "إذا هاد الجيميل مسجل في نيفاليا، وصلته رسالة فيها رمز الاسترجاع ورابط إعادة تعيين كلمة المرور. شيّك على بريدك (والمزعج/Spam كمان).";
export function hashResetCode(userId, code, salt) {
  return sha(`nivalia-reset:${userId}:${salt}:${String(code).trim()}`);
}
export function resetCodeMatches(row, code) {
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) return false;
  if ((row.attempts || 0) >= RESET_MAX_ATTEMPTS) return false;
  return eq(hashResetCode(row.user_id, code, row.code_salt), row.code_hash);
}
export function mailerConfigured(env = process.env) {
  return Boolean(
    env.RESEND_API_KEY || env.BREVO_API_KEY ||
    (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS),
  );
}
const escHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function resetEmailHtml({ name, code, link }) {
  return `<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;background:#0b1026;font-family:Arial,Tahoma,sans-serif;color:#f4f6ff">
<div style="max-width:560px;margin:0 auto;padding:28px 18px">
<div style="background:linear-gradient(145deg,#141a3d,#2a1b5e);border:1px solid rgba(34,211,238,.45);border-radius:28px;padding:34px 28px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.45)">
<div style="font-size:15px;font-weight:900;letter-spacing:2px;color:#22d3ee">✦ NIVALIA · نيفاليا ✦</div>
<div style="font-size:13px;font-weight:700;color:#e3b341;margin-top:4px">حمّل مهارة بجسمك</div>
<h1 style="font-size:26px;margin:24px 0 10px">استرجاع كلمة مرور حسابك</h1>
<p style="font-size:16px;line-height:1.9;color:#dbe4ff">أهلًا ${escHtml(name || "بطل نيفاليا")}، وصلنا طلب إعادة تعيين كلمة مرور حسابك في نيفاليا. حط هاد الرمز في المنصة:</p>
<div dir="ltr" style="font-size:40px;font-weight:900;letter-spacing:10px;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.22);border-radius:20px;padding:18px 10px;margin:20px 0">${escHtml(code)}</div>
<p style="font-size:15px;line-height:1.9;color:#dbe4ff">أو ادعس الزر وغيّر كلمة مرورك مباشرة:</p>
<a href="${escHtml(link)}" style="display:inline-block;background:linear-gradient(135deg,#22d3ee,#6d4bd8);color:#fff;text-decoration:none;font-weight:900;font-size:17px;border-radius:999px;padding:15px 34px;margin:8px 0 18px">إعادة تعيين كلمة المرور</a>
<p style="font-size:13px;line-height:1.9;color:#aeb9dd">الرمز والرابط بيشتغلوا مرة وحدة بس وبيخلصوا بعد ${RESET_CODE_TTL_MIN} دقيقة. إذا إنت ما طلبت الاسترجاع، تجاهل الرسالة وكلمة مرورك بتضل مثل ما هي. لا تشارك الرمز مع أي حدا، فريق نيفاليا ما بيطلب كلمة مرورك أبدًا.</p>
<hr style="border:none;border-top:1px solid rgba(255,255,255,.16);margin:22px 0">
<p dir="ltr" style="font-size:13px;line-height:1.8;color:#aeb9dd">NIVALIA password recovery. Your one-time code expires in ${RESET_CODE_TTL_MIN} minutes. If you did not request this, ignore this email.</p>
</div></div></body></html>`;
}
async function sendResetEmail({ to, name, code, link }) {
  const from = process.env.MAIL_FROM || "NIVALIA نيفاليا <onboarding@resend.dev>";
  const subject = "رمز استرجاع كلمة مرور نيفاليا NIVALIA";
  const html = resetEmailHtml({ name, code, link });
  const text = `أهلًا ${name || ""}، رمز استرجاع كلمة مرور حسابك في نيفاليا هو ${code}. أو افتح الرابط: ${link} — الرمز والرابط لمرة واحدة وينتهيان بعد ${RESET_CODE_TTL_MIN} دقيقة. إذا لم تطلب الاسترجاع تجاهل الرسالة.`;
  if (process.env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    });
    if (!r.ok) throw new Error(`resend ${r.status}`);
    return;
  }
  if (process.env.BREVO_API_KEY) {
    const senderEmail = (from.match(/<([^>]+)>/) || [])[1] || process.env.SMTP_USER || "no-reply@nivalia.app";
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ sender: { name: "NIVALIA نيفاليا", email: senderEmail }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    });
    if (!r.ok) throw new Error(`brevo ${r.status}`);
    return;
  }
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: String(process.env.SMTP_SECURE || "true") !== "false",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transport.sendMail({ from: process.env.MAIL_FROM || `NIVALIA نيفاليا <${process.env.SMTP_USER}>`, to, subject, html, text });
    return;
  }
  throw new Error("mailer not configured");
}

let googleCertsCache = { expiresAt: 0, keys: [] };
const b64urlJson = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
export async function verifyGoogleIdToken(credential, clientId = process.env.GOOGLE_CLIENT_ID) {
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID missing");
  const parts = String(credential || "").split(".");
  if (parts.length !== 3) throw new Error("invalid google credential");
  const header = b64urlJson(parts[0]);
  const payload = b64urlJson(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("invalid google credential header");
  const now = Math.floor(Date.now() / 1000);
  const allowedAudiences = String(clientId).split(",").map((v) => v.trim()).filter(Boolean);
  if (!["accounts.google.com", "https://accounts.google.com"].includes(payload.iss)) throw new Error("invalid google issuer");
  if (!allowedAudiences.includes(payload.aud)) throw new Error("invalid google audience");
  if (!payload.exp || payload.exp <= now) throw new Error("expired google credential");
  if (payload.iat && payload.iat > now + 300) throw new Error("invalid google issued-at");
  if (!payload.sub || !payload.email || payload.email_verified !== true) throw new Error("google email not verified");
  if (Date.now() > googleCertsCache.expiresAt || !googleCertsCache.keys.length) {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");
    if (!response.ok) throw new Error("google certs unavailable");
    const data = await response.json();
    const maxAge = Number((response.headers.get("cache-control") || "").match(/max-age=(\d+)/)?.[1] || 3600);
    googleCertsCache = { expiresAt: Date.now() + maxAge * 1000, keys: data.keys || [] };
  }
  const jwk = googleCertsCache.keys.find((key) => key.kid === header.kid);
  if (!jwk) throw new Error("google signing key not found");
  const valid = cryptoVerify(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    createPublicKey({ key: jwk, format: "jwk" }),
    Buffer.from(parts[2], "base64url"),
  );
  if (!valid) throw new Error("invalid google signature");
  return payload;
}
async function issueAuthToken(q, user) {
  const token = randomBytes(32).toString("hex");
  await q`INSERT INTO ghost_tokens(token_hash,user_id) VALUES(${sha(token)},${user.id})`;
  return { ok: true, error: null, token, user: { email: user.email, name: user.name, birthdate: user.birthdate || "" } };
}

export const GOOGLE_NOT_REGISTERED = "ما عندك حساب مسجل في نيفاليا بعد. اعمل حسابك أولًا من تسجيل حساب جديد، وبعدها سجل دخولك.";
export function googleAccountDecision({ bySub, byEmail, mode, sub }) {
  const existing = bySub || byEmail || null;
  if (mode === "register") {
    if (existing) return { kind: "reject", error: "هاد الجيميل مسجل في نيفاليا من قبل. سجّل دخولك فيه من تبويب تسجيل الدخول." };
    return { kind: "create" };
  }
  // login: never create an account here
  if (!existing) return { kind: "reject", error: GOOGLE_NOT_REGISTERED };
  if (existing.google_sub && existing.google_sub !== sub)
    return { kind: "reject", error: "هاد الجيميل مربوط بحساب Google ثاني" };
  return { kind: existing.google_sub ? "login" : "link-login", user: existing };
}
export default async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || "https://hmbab2007-hash.github.io").split(",").map((v) => v.trim()).filter(Boolean);
  if (allowedOrigins.includes(req.headers.origin)) {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const { action, args = {} } = req.body || {};
  // Full gate: nothing on the platform works without an official,
  // server-verified account session. Only signing in/up is public.
  const PUBLIC_ACTIONS = ["googleLogin", "googleRegister", "register", "login", "me", "logout", "requestPasswordReset", "resetPassword"];
  if (!PUBLIC_ACTIONS.includes(action) && !args.token)
    return res.status(401).json({ ok: false, error: "سجّل دخولك بحسابك الرسمي أولًا عشان تستخدم المنصة" });
  if (action === "me" && !args.token) return res.json({ user: null });
  if (!sql) return res.status(503).json({ error: "database not configured" });
  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0];
  if (!rateLimit(ip)) return res.status(429).json({ error: "too many requests" });
  try {
    const q = await db();
    if (action === "googleLogin" || action === "googleRegister") {
      if (!process.env.GOOGLE_CLIENT_ID)
        return res.json({ ok: false, error: "الدخول بجيميل لسه بده ربط حساب Google من الإدارة، جرّب التسجيل اليدوي هسا", token: null, user: null });
      let profile;
      try { profile = await verifyGoogleIdToken(args.credential); }
      catch { return res.json({ ok: false, error: "ما قدرنا نتحقق من حساب جيميل، جرّب مرة ثانية", token: null, user: null }); }
      const email = clean(profile.email, 120).toLowerCase();
      const name = clean(profile.name || email.split("@")[0], 60);
      const bySub = (await q`SELECT * FROM ghost_users WHERE google_sub=${profile.sub}`)[0] || null;
      const byEmail = bySub ? null : (await q`SELECT * FROM ghost_users WHERE email=${email}`)[0] || null;
      const decision = googleAccountDecision({ bySub, byEmail, mode: action === "googleRegister" ? "register" : "login", sub: profile.sub });
      if (decision.kind === "reject")
        return res.json({ ok: false, error: decision.error, token: null, user: null });
      if (decision.kind === "create") {
        // Husam: creating with Gmail must also set a platform password.
        // No account exists until the password is set; the Google
        // credential is re-verified on the second submit.
        const password = String(args.password || "");
        const confirm = String(args.confirmPassword || "");
        if (!password)
          return res.json({ ok: false, needPassword: true, error: null, token: null, user: null, email, name });
        if (password.length < 6 || password.length > 200)
          return res.json({ ok: false, needPassword: true, error: "كلمة المرور لازم تكون 6 حروف على الأقل", token: null, user: null, email, name });
        if (password !== confirm)
          return res.json({ ok: false, needPassword: true, error: "كلمة المرور وتأكيدها مش متطابقين", token: null, user: null, email, name });
        // Husam: account details (birthdate + basic details) are set at
        // creation so the account can be recovered later.
        const birthdate = clean(args.birthdate, 10);
        const phone = cleanPhone(args.phone);
        const fullName = clean(args.name, 60) || name;
        if (!validBirthdate(birthdate))
          return res.json({ ok: false, needPassword: true, error: "حط تاريخ ميلادك الصحيح عشان تقدر تسترجع حسابك بعدين", token: null, user: null, email, name });
        if (phone === null)
          return res.json({ ok: false, needPassword: true, error: "رقم الجوال مش صحيح، تأكد منه أو اتركه فاضي", token: null, user: null, email, name });
        if (fullName.length < 2)
          return res.json({ ok: false, needPassword: true, error: "حط اسمك الكامل", token: null, user: null, email, name });
        const salt = randomBytes(16).toString("hex");
        await q`INSERT INTO ghost_users(email,name,birthdate,phone,password_hash,salt,google_sub) VALUES(${email},${fullName},${birthdate},${phone || null},${hashPw(password, salt)},${salt},${profile.sub})`;
        return res.json({ ok: true, error: null, token: null, user: null, message: "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك بجيميل أو بجيميلك وكلمة المرور من تبويب تسجيل الدخول." });
      }
      let user = decision.user;
      if (decision.kind === "link-login") {
        user = (await q`UPDATE ghost_users SET google_sub=${profile.sub} WHERE id=${user.id} RETURNING *`)[0];
      } else if (user.email !== email || user.name !== name) {
        user = (await q`UPDATE ghost_users SET email=${email},name=${name} WHERE id=${user.id} RETURNING *`)[0];
      }
      return res.json(await issueAuthToken(q, user));
    }
    if (action === "register" || action === "login") {
      const email = clean(args.email, 120).toLowerCase(), password = String(args.password || "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 6 || password.length > 200)
        return res.json({ ok: false, error: "تأكد من الجيميل وكلمة المرور (6 أحرف على الأقل)", token: null, user: null });
      let user;
      if (action === "register") {
        const name = clean(args.name, 60), birthdate = clean(args.birthdate, 10);
        const phone = cleanPhone(args.phone);
        if (name.length < 2 || !validBirthdate(birthdate))
          return res.json({ ok: false, error: "تأكد من الاسم وتاريخ الميلاد الصحيح", token: null, user: null });
        if (args.confirmPassword !== undefined && password !== String(args.confirmPassword || ""))
          return res.json({ ok: false, error: "كلمة المرور وتأكيدها مش متطابقين", token: null, user: null });
        if (phone === null)
          return res.json({ ok: false, error: "رقم الجوال مش صحيح، تأكد منه أو اتركه فاضي", token: null, user: null });
        const existing = await q`SELECT id FROM ghost_users WHERE email=${email}`;
        if (existing.length) return res.json({ ok: false, error: "هاد الجيميل مسجل من قبل، سجّل دخولك فيه", token: null, user: null });
        const salt = randomBytes(16).toString("hex");
        await q`INSERT INTO ghost_users(email,name,birthdate,phone,password_hash,salt) VALUES(${email},${name},${birthdate},${phone || null},${hashPw(password, salt)},${salt})`;
        return res.json({ ok: true, error: null, token: null, user: null, message: "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك بجيميلك وكلمة المرور." });
      } else {
        const rows = await q`SELECT * FROM ghost_users WHERE email=${email}`;
        user = rows[0];
        if (!user) return res.json({ ok: false, error: "ما في حساب بهاد الجيميل، اعمل حساب جديد", token: null, user: null });
        if (!user.password_hash || !user.salt) return res.json({ ok: false, error: "هاد الحساب معمول بالدخول بجيميل، ادعس زر جيميل فوق", token: null, user: null });
        if (!eq(hashPw(password, user.salt), user.password_hash))
          return res.json({ ok: false, error: "كلمة المرور غلط، تأكد منها وجرّب مرة ثانية", token: null, user: null });
      }
      return res.json(await issueAuthToken(q, user));
    }
    if (action === "requestPasswordReset") {
      // Never reveal whether the account exists: same answer either way.
      const email = clean(args.email, 120).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        return res.json({ ok: false, error: "حط جيميل صحيح عشان نبعتلك رمز الاسترجاع" });
      if (!mailerConfigured())
        return res.status(503).json({ ok: false, error: "خدمة استرجاع كلمة المرور بالبريد لسه مش مفعّلة من الإدارة. تواصل مع الدعم الفني من المنصة." });
      const user = (await q`SELECT * FROM ghost_users WHERE email=${email}`)[0] || null;
      if (user) {
        const recent = await q`SELECT COUNT(*)::int AS n FROM ghost_password_resets WHERE user_id=${user.id} AND created_at > now() - interval '1 hour'`;
        if ((recent[0]?.n || 0) < 3) {
          const code = String(randomInt(0, 1000000)).padStart(6, "0");
          const token = randomBytes(32).toString("hex");
          const codeSalt = randomBytes(16).toString("hex");
          await q`UPDATE ghost_password_resets SET used_at=now() WHERE user_id=${user.id} AND used_at IS NULL`;
          const inserted = await q`INSERT INTO ghost_password_resets(user_id,code_hash,code_salt,token_hash,expires_at)
            VALUES(${user.id},${hashResetCode(user.id, code, codeSalt)},${codeSalt},${sha(token)},now() + interval '15 minutes') RETURNING id`;
          const base = (process.env.SITE_URL || "https://ghost-coach-husam.vercel.app").replace(/\/$/, "");
          try {
            await sendResetEmail({ to: user.email, name: user.name, code, link: `${base}/?reset=${token}` });
          } catch (e) {
            console.error("reset email failed", e?.message || e);
            await q`UPDATE ghost_password_resets SET used_at=now() WHERE id=${inserted[0].id}`;
          }
        }
      }
      return res.json({ ok: true, message: RESET_GENERIC_MESSAGE });
    }
    if (action === "resetPassword") {
      const password = String(args.password || "");
      const confirm = String(args.confirmPassword || "");
      if (password.length < 6 || password.length > 200)
        return res.json({ ok: false, error: "كلمة المرور الجديدة لازم تكون 6 حروف على الأقل" });
      if (password !== confirm)
        return res.json({ ok: false, error: "كلمة المرور الجديدة وتأكيدها مش متطابقين" });
      let row = null;
      if (args.token) {
        row = (await q`SELECT * FROM ghost_password_resets WHERE token_hash=${sha(String(args.token))}`)[0] || null;
        if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now())
          return res.json({ ok: false, error: "رابط إعادة التعيين خلصت صلاحيته أو انستعمل من قبل. اطلب رمز جديد من «نسيت كلمة المرور»." });
      } else {
        const email = clean(args.email, 120).toLowerCase();
        const code = clean(args.code, 12);
        const user = (await q`SELECT id FROM ghost_users WHERE email=${email}`)[0] || null;
        if (user) {
          row = (await q`SELECT * FROM ghost_password_resets WHERE user_id=${user.id} AND used_at IS NULL ORDER BY id DESC LIMIT 1`)[0] || null;
        }
        if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now() || (row.attempts || 0) >= RESET_MAX_ATTEMPTS)
          return res.json({ ok: false, error: "الرمز غلط أو خلصت صلاحيته. اطلب رمز جديد وحاول مرة ثانية." });
        if (!resetCodeMatches(row, code)) {
          await q`UPDATE ghost_password_resets SET attempts=attempts+1 WHERE id=${row.id}`;
          return res.json({ ok: false, error: "الرمز غلط أو خلصت صلاحيته. اطلب رمز جديد وحاول مرة ثانية." });
        }
      }
      const salt = randomBytes(16).toString("hex");
      await q`UPDATE ghost_users SET password_hash=${hashPw(password, salt)},salt=${salt} WHERE id=${row.user_id}`;
      await q`UPDATE ghost_password_resets SET used_at=now() WHERE user_id=${row.user_id} AND used_at IS NULL`;
      // Changing the password signs out every old session everywhere.
      await q`DELETE FROM ghost_tokens WHERE user_id=${row.user_id}`;
      return res.json({ ok: true, message: "انغيّرت كلمة مرورك بنجاح، وانسكرت كل الجلسات القديمة. هسا سجّل دخولك بكلمة المرور الجديدة." });
    }
    if (action === "me") {
      const u = await userForToken(q, args.token);
      return res.json({ user: u ? { email: u.email, name: u.name, birthdate: u.birthdate || "" } : null });
    }
    if (action === "logout") { await q`DELETE FROM ghost_tokens WHERE token_hash=${sha(String(args.token || ""))}`; return res.json({ ok: true }); }
    // Everything below requires a real account session verified here,
    // on the server — a forged or expired token gets nothing.
    const user = await userForToken(q, args.token);
    if (!user)
      return res.status(401).json({ ok: false, error: "سجّل دخولك بحسابك الرسمي أولًا عشان تستخدم المنصة" });
    const scopeEmail = user.email;
    if (action === "getSettings") {
      const key = `prefs:${user.id}`;
      const rows = await q`SELECT value FROM ghost_settings WHERE key=${key}`;
      let prefs = {};
      try { prefs = JSON.parse(rows[0]?.value || "{}"); } catch { prefs = {}; }
      if (!prefs.graphics) {
        const legacy = await q`SELECT value FROM ghost_settings WHERE key=${`graphics:${user.id}`}`;
        if (["smooth", "medium", "strong"].includes(legacy[0]?.value)) prefs.graphics = legacy[0].value;
      }
      return res.json({
        graphics: ["smooth", "medium", "strong"].includes(prefs.graphics) ? prefs.graphics : null,
        lang: ["ar", "en"].includes(prefs.lang) ? prefs.lang : null,
        theme: ["dark", "light"].includes(prefs.theme) ? prefs.theme : null,
        voice: ["man", "girl"].includes(prefs.voice) ? prefs.voice : null,
      });
    }
    if (action === "saveSettings") {
      const key = `prefs:${user.id}`;
      const rows = await q`SELECT value FROM ghost_settings WHERE key=${key}`;
      let prefs = {};
      try { prefs = JSON.parse(rows[0]?.value || "{}"); } catch { prefs = {}; }
      if (args.graphics !== undefined) {
        if (!["smooth", "medium", "strong"].includes(args.graphics)) return res.status(400).json({ error: "graphics" });
        prefs.graphics = args.graphics;
      }
      if (args.lang !== undefined) {
        if (!["ar", "en"].includes(args.lang)) return res.status(400).json({ error: "lang" });
        prefs.lang = args.lang;
      }
      if (args.theme !== undefined) {
        if (!["dark", "light"].includes(args.theme)) return res.status(400).json({ error: "theme" });
        prefs.theme = args.theme;
      }
      if (args.voice !== undefined) {
        if (!["man", "girl"].includes(args.voice)) return res.status(400).json({ error: "voice" });
        prefs.voice = args.voice;
      }
      await q`INSERT INTO ghost_settings(key,value) VALUES(${key},${JSON.stringify(prefs)}) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`;
      return res.json({ ok: true });
    }
    if (action === "listSessions") {
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 30));
      const rows = await q`SELECT * FROM ghost_sessions WHERE user_email=${scopeEmail} ORDER BY id DESC`;
      const bestByExercise = {};
      for (const r of rows) if (r.mode !== "demo") bestByExercise[r.exercise_id] = Math.max(bestByExercise[r.exercise_id] ?? 0, r.score);
      const mapRow = (r) => ({ id: r.id, exerciseId: r.exercise_id, exerciseName: r.exercise_name, mode: r.mode, reps: r.reps, score: r.score, errors: JSON.parse(r.errors_json || "[]"), durationSec: r.duration_sec, createdAt: new Date(r.created_at).toISOString() });
      // Weekly log needs every session of the last 7 local days, even if
      // there are more than the list limit; 8 days covers timezone edges.
      const weekAgo = Date.now() - 8 * 86400000;
      // Commitment streak from ALL sessions: any exercise on a day counts,
      // a day with none breaks it. Days are Asia/Jerusalem calendar days.
      const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
      const activeDates = [...new Set(rows.map((r) => dayKey(new Date(r.created_at))))];
      const activeSet = new Set(activeDates);
      let streakDays = 0;
      let cursor = Date.now();
      if (!activeSet.has(dayKey(new Date(cursor)))) cursor -= 86400000;
      while (activeSet.has(dayKey(new Date(cursor)))) { streakDays += 1; cursor -= 86400000; }
      return res.json({
        sessions: rows.slice(0, limit).map(mapRow),
        weeklySessions: rows.filter((r) => new Date(r.created_at).getTime() >= weekAgo).map(mapRow),
        streakDays,
        activeDates: activeDates.filter((d) => d >= dayKey(new Date(Date.now() - 14 * 86400000))),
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
      await q`DELETE FROM ghost_sessions WHERE id=${Number(args.id)} AND user_email=${scopeEmail}`;
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "unknown action" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "server error" });
  }
}
