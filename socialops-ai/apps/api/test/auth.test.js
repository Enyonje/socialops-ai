import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { issueToken, registerAuth } from "../src/auth.js";

test("tenants cannot reach each other's data", async () => {
  process.env.AUTH_SECRET = "x".repeat(32);
  const app = Fastify();
  registerAuth(app, {
    user: { findUnique: async () => ({ id: "u", organizationId: "A" }) },
    workspace: { findFirst: async ({ where }) => (where.id === "wa" && where.organizationId === "A" ? {} : null) },
    contentItem: { findUnique: async ({ where }) => ({ workspaceId: where.id === "mine" ? "wa" : "wb" }) },
  });
  app.get("/api/v1/workspaces/:wid/summary", async () => ({}));
  app.patch("/api/v1/content/:id", async () => ({}));
  const call = async (method, url, token = issueToken("u")) => (await app.inject({ method, url, headers: { authorization: `Bearer ${token}` } })).statusCode;
  assert.equal(await call("GET", "/api/v1/workspaces/wa/summary", "bad"), 401);
  assert.equal(await call("GET", "/api/v1/workspaces/wa/summary"), 200);
  assert.equal(await call("GET", "/api/v1/workspaces/wb/summary"), 404);
  assert.equal(await call("PATCH", "/api/v1/content/mine"), 200);
  assert.equal(await call("PATCH", "/api/v1/content/theirs"), 404);
});
