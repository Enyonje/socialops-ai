import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { config } from "../config.js";
import { MODES } from "./policy.js";
import { callTool, runBatch, schemas, unlocked } from "./tools.js";

const sha = (s) => createHash("sha256").update(s).digest();
const bearer = (req) => (req.headers.authorization || "").replace(/^Bearer /, "");
const text = (v, isError = false) => ({ content: [{ type: "text", text: JSON.stringify(v) }], isError });

export function registerGovernedRoutes(app, db) {
  const tools = [
    ...Object.entries(schemas).map(([name, s]) => ({ name, description: name.replaceAll("_", " "), inputSchema: zodToJsonSchema(s) })),
    { name: "batch", description: "Run validated steps; use $N.contentItemId to chain", inputSchema: { type: "object", required: ["steps"], properties: { steps: { type: "array", items: { type: "object" } }, stopOnError: { type: "boolean" } } } },
  ];

  app.post("/mcp", async (req, rep) => {
    const origin = req.headers.origin;
    if (origin && !config.origins.includes(origin)) return rep.code(403).send({ error: "Origin not allowed" });
    const key = await db.agentKey.findFirst({ where: { hash: sha(bearer(req)).toString("hex"), revokedAt: null } });
    if (!key) return rep.code(401).send({ error: "Invalid key" });
    const { id, method, params } = req.body || {};
    if (id === undefined) return rep.code(202).send();
    const ok = (result) => ({ jsonrpc: "2.0", id, result });
    if (method === "initialize") return ok({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "socialops", version: "0.3.0" } });
    if (method === "ping") return ok({});
    if (method === "tools/list") return ok({ tools });
    if (method !== "tools/call") return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
    try {
      const out = params?.name === "batch" ? await runBatch(db, key, params.arguments || {}) : await callTool(db, key, params?.name, params?.arguments);
      return ok(text(out, out?.results?.some((r) => !r.ok)));
    } catch (error) {
      return ok(text({ error: error.message }, true));
    }
  });
  app.get("/mcp", async (_req, rep) => rep.code(405).send());

  // Operator routes: closed unless GOVERNANCE_ADMIN_TOKEN is set.
  const admin = { onRequest: async (req, rep) => {
    const t = process.env.GOVERNANCE_ADMIN_TOKEN;
    if (!t || !timingSafeEqual(sha(t), sha(bearer(req)))) return rep.code(401).send({ error: "Unauthorized" });
  } };
  const base = "/api/v1/governance/:wid";

  app.put(base, admin, async (req, rep) => {
    const data = z.object({ mode: z.enum(MODES), maxPostsPerDay: z.number().int().min(0).max(100), xBudgetMills: z.number().int().min(0), blockedTerms: z.array(z.string()).max(200) }).partial().strict().parse(req.body);
    const workspaceId = req.params.wid;
    if (data.mode === "AUTONOMOUS" && !(await unlocked(db, workspaceId))) return rep.code(409).send({ error: "Needs 20+ human decisions with 90% approved" });
    return db.governance.upsert({ where: { workspaceId }, create: { workspaceId, ...data }, update: data });
  });
  app.post(`${base}/keys`, admin, async (req) => {
    const secret = `so_${randomBytes(24).toString("base64url")}`;
    const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
    const k = await db.agentKey.create({ data: { workspaceId: req.params.wid, name, hash: sha(secret).toString("hex") } });
    return { id: k.id, secret };
  });
  app.delete(`${base}/keys/:id`, admin, async (req) => db.agentKey.updateMany({ where: { id: req.params.id, workspaceId: req.params.wid }, data: { revokedAt: new Date() } }));
  app.get(`${base}/audit`, admin, async (req) => db.auditLog.findMany({ where: { workspaceId: req.params.wid }, orderBy: { createdAt: "desc" }, take: 100 }));
}
