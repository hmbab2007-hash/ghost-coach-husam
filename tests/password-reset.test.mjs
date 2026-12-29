import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  validBirthdate, cleanPhone, hashResetCode, resetCodeMatches,
  mailerConfigured, resetEmailHtml, RESET_GENERIC_MESSAGE,
} from "../api/actions.js";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const actions = await readFile(new URL("../api/actions.js", import.meta.url), "utf8");

test("birthdate and phone details validated at account creation", () => {
  assert.equal(validBirthdate("2000-05-17"), true);
  assert.equal(validBirthdate("2026-02-30"), false);
  assert.equal(validBirthdate("2999-01-01"), false);
  assert.equal(validBirthdate(""), false);
  assert.equal(cleanPhone("+970 59 123 4567"), "+970591234567");
  assert.equal(cleanPhone(""), "");
  assert.equal(cleanPhone("abc"), null);
  // Google creation now requires birthdate + details, not password only.
  assert.match(actions, /validBirthdate\(birthdate\)/);
  assert.match(app, /كمّل تفاصيل حسابك بنيفاليا/);
  assert.match(app, /googleBirthdate/);
});

test("reset code: hashed, one-time window, attempt cap", () => {
  const salt = "aabbcc";
  const row = {
    user_id: 7,
    code_salt: salt,
    code_hash: hashResetCode(7, "123456", salt),
    attempts: 0,
    used_at: null,
    expires_at: new Date(Date.now() + 10 * 60000).toISOString(),
  };
  assert.equal(resetCodeMatches(row, "123456"), true);
  assert.equal(resetCodeMatches(row, "000000"), false);
  assert.equal(resetCodeMatches({ ...row, used_at: new Date().toISOString() }, "123456"), false);
  assert.equal(resetCodeMatches({ ...row, expires_at: new Date(Date.now() - 1000).toISOString() }, "123456"), false);
  assert.equal(resetCodeMatches({ ...row, attempts: 5 }, "123456"), false);
  assert.doesNotMatch(row.code_hash, /123456/);
});

test("generic answer never reveals account existence; mailer honesty", () => {
  assert.match(RESET_GENERIC_MESSAGE, /إذا هاد الجيميل مسجل/);
  assert.match(actions, /requestPasswordReset/);
  assert.match(actions, /خدمة استرجاع كلمة المرور بالبريد لسه مش مفعّلة/);
  assert.equal(mailerConfigured({}), false);
  assert.equal(mailerConfigured({ RESEND_API_KEY: "x" }), true);
  assert.equal(mailerConfigured({ SMTP_HOST: "smtp.gmail.com", SMTP_USER: "a", SMTP_PASS: "b" }), true);
  assert.equal(mailerConfigured({ SMTP_HOST: "smtp.gmail.com" }), false);
});

test("branded reset email carries code and secure link", () => {
  const html = resetEmailHtml({ name: "حسام", code: "482913", link: "https://ghost-coach-husam.vercel.app/?reset=abc" });
  assert.match(html, /NIVALIA · نيفاليا/);
  assert.match(html, /482913/);
  assert.match(html, /\?reset=abc/);
  assert.match(html, /15 دقيقة/);
});

test("reset kills old sessions and UI exposes forgot flow", () => {
  assert.match(actions, /DELETE FROM ghost_tokens WHERE user_id=\$\{row\.user_id\}/);
  assert.match(actions, /attempts=attempts\+1/);
  assert.match(app, /نسيت كلمة المرور؟/);
  assert.match(app, /requestPasswordReset/);
  assert.match(app, /رمز الاسترجاع/);
  assert.match(app, /URLSearchParams\(location\.search\)\.get\("reset"\)/);
});
