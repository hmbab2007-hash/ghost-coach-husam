import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/actions.js";

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; },
  };
}
async function call(action, args = {}) {
  const res = mockRes();
  await handler(
    { method: "POST", headers: {}, body: { action, args } },
    res,
  );
  return res;
}

test("platform actions without a session are rejected by the server", async () => {
  for (const action of ["listSessions", "saveSession", "deleteSession", "getSettings", "saveSettings"]) {
    const res = await call(action, {});
    assert.equal(res.statusCode, 401, action);
    assert.equal(res.body.ok, false, action);
  }
});

test("unknown actions without a session are rejected too", async () => {
  const res = await call("anythingElse", {});
  assert.equal(res.statusCode, 401);
});

test("me without a token reports no signed-in user", async () => {
  const res = await call("me", {});
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user, null);
});
