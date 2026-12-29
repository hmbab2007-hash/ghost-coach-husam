import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { verifyGoogleIdToken } from "../api/actions.js";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key", alg: "RS256", use: "sig" };
globalThis.fetch = async () => new Response(JSON.stringify({ keys: [jwk] }), {
  headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" },
});
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64({ alg: "RS256", kid: "test-key", typ: "JWT" });
  const payload = b64({
    iss: "https://accounts.google.com", aud: "client-123", sub: "google-sub-1",
    email: "husam@example.com", email_verified: true, name: "Husam",
    iat: now, exp: now + 3600, ...overrides,
  });
  const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url");
  return `${header}.${payload}.${signature}`;
}
test("accepts a valid Google ID token", async () => {
  const payload = await verifyGoogleIdToken(token(), "client-123");
  assert.equal(payload.sub, "google-sub-1");
});
test("rejects wrong audience", async () => {
  await assert.rejects(() => verifyGoogleIdToken(token({ aud: "other" }), "client-123"), /audience/);
});
test("rejects expired and unverified tokens", async () => {
  const now = Math.floor(Date.now() / 1000);
  await assert.rejects(() => verifyGoogleIdToken(token({ exp: now - 1 }), "client-123"), /expired/);
  await assert.rejects(() => verifyGoogleIdToken(token({ email_verified: false }), "client-123"), /not verified/);
});
test("rejects a tampered token", async () => {
  const parts = token().split(".");
  parts[1] = b64({ iss: "https://accounts.google.com", aud: "client-123", sub: "attacker", email: "a@example.com", email_verified: true, exp: Math.floor(Date.now()/1000)+3600 });
  await assert.rejects(() => verifyGoogleIdToken(parts.join("."), "client-123"), /signature/);
});
