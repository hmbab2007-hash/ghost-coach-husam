import test from "node:test";
import assert from "node:assert/strict";
import { googleAccountDecision, GOOGLE_NOT_REGISTERED } from "../api/actions.js";

test("unregistered Gmail login is rejected with the exact Arabic message", () => {
  const d = googleAccountDecision({ bySub: null, byEmail: null, mode: "login", sub: "123" });
  assert.equal(d.kind, "reject");
  assert.equal(d.error, "ما عندك حساب مسجل في نيفاليا بعد. اعمل حسابك أولًا من تسجيل حساب جديد، وبعدها سجل دخولك.");
  assert.equal(GOOGLE_NOT_REGISTERED, d.error);
});

test("registered Gmail account can log in", () => {
  const user = { id: 1, email: "a@gmail.com", google_sub: "123" };
  assert.equal(googleAccountDecision({ bySub: user, byEmail: null, mode: "login", sub: "123" }).kind, "login");
  const manual = { id: 2, email: "b@gmail.com", google_sub: null };
  assert.equal(googleAccountDecision({ bySub: null, byEmail: manual, mode: "login", sub: "456" }).kind, "link-login");
});

test("register creates only when no account exists", () => {
  assert.equal(googleAccountDecision({ bySub: null, byEmail: null, mode: "register", sub: "123" }).kind, "create");
  const user = { id: 1, email: "a@gmail.com", google_sub: "123" };
  assert.equal(googleAccountDecision({ bySub: user, byEmail: null, mode: "register", sub: "123" }).kind, "reject");
});
