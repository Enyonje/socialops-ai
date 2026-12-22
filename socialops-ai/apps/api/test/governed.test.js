import test from "node:test";
import assert from "node:assert/strict";
import { canUnlock, contentIssues, xCostMills } from "../src/governed/policy.js";
import { callTool, runBatch } from "../src/governed/tools.js";

const logs = [];
const db = { governance: { findUnique: async () => null }, auditLog: { create: async ({ data }) => logs.push(data) } };
const key = { id: "k", workspaceId: "w" };
const draft = { title: "t", body: "hello", platform: "X" };

test("policy", () => {
  assert.equal(xCostMills("see https://a.co"), 200);
  assert.equal(xCostMills("hello"), 15);
  assert.equal(contentIssues("Guaranteed returns!", ["guaranteed returns"]).length, 1);
  assert.equal(canUnlock(Array(19).fill("APPROVED")), false);
  assert.equal(canUnlock(Array(20).fill("APPROVED")), true);
});
test("shadow mode writes nothing but the audit log", async () => {
  assert.equal((await callTool(db, key, "create_draft", draft)).shadow, true);
  assert.equal(logs.at(-1).outcome, "SHADOWED");
});
test("batch validates everything before running", async () => {
  const before = logs.length;
  await assert.rejects(runBatch(db, key, { steps: [{ tool: "create_draft", args: draft }, { tool: "create_draft", args: {} }] }));
  assert.equal(logs.length, before);
});
