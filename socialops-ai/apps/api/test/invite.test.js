import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerAuth } from "../src/auth.js";

test("used, expired or wrong-email invites are refused", async () => {
  process.env.AUTH_SECRET = "x".repeat(32);
  let invite;
  const app = Fastify();
  registerAuth(app, { invite: { findUnique: async () => invite } });
  const payload = { email: "a@b.co", password: "x".repeat(12), code: "t" };
  const good = { email: "a@b.co", usedAt: null, expiresAt: new Date(Date.now() + 1e6) };
  for (const bad of [{ usedAt: new Date() }, { expiresAt: new Date(0) }, { email: "c@d.co" }]) {
    invite = { ...good, ...bad };
    assert.equal((await app.inject({ method: "POST", url: "/api/v1/auth/signup", payload })).statusCode, 403);
  }
});
