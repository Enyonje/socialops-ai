import { z } from "zod";
import { canUnlock, contentIssues, xCostMills } from "./policy.js";

const platform = z.enum(["LINKEDIN", "X", "INSTAGRAM", "FACEBOOK", "TIKTOK", "YOUTUBE", "PINTEREST", "THREADS"]);
export const schemas = {
  list_accounts: z.object({}).strict(),
  estimate_cost: z.object({ body: z.string() }).strict(),
  create_draft: z.object({ title: z.string().min(1).max(200), body: z.string().min(1).max(5000), platform }).strict(),
  schedule_post: z.object({ contentItemId: z.string(), socialAccountId: z.string(), scheduledAt: z.string().datetime() }).strict(),
  get_metrics: z.object({}).strict(),
};
const WRITES = ["create_draft", "schedule_post"];

export const unlocked = async (db, workspaceId) =>
  canUnlock((await db.approval.findMany({ where: { workspaceId, status: { in: ["APPROVED", "REJECTED"] } }, orderBy: { decidedAt: "desc" }, take: 50 })).map((a) => a.status));

async function execute(db, ws, gov, mode, name, a) {
  const workspaceId = ws;
  if (name === "list_accounts")
    return db.socialAccount.findMany({ where: { workspaceId, isActive: true }, select: { id: true, platform: true, isDevelopment: true } });
  if (name === "estimate_cost") return { xUsd: xCostMills(a.body) / 1000 };
  if (name === "get_metrics") return db.analyticsSnapshot.findMany({ where: { workspaceId }, take: 30 });

  if (name === "create_draft") {
    const recent = await db.contentItem.findMany({ where: { workspaceId, platform: a.platform }, orderBy: { createdAt: "desc" }, take: 100 });
    const issues = contentIssues(`${a.body}`, gov.blockedTerms, recent.map((r) => r.body));
    if (issues.length) throw new Error(issues.join("; "));
    const status = mode === "AUTONOMOUS" ? "APPROVED" : "IN_REVIEW";
    const item = await db.contentItem.create({ data: { ...a, workspaceId, status, origin: "agent" } });
    if (status === "IN_REVIEW") await db.approval.create({ data: { workspaceId, contentId: item.id } });
    return { contentItemId: item.id, status };
  }

  // schedule_post: serializable so parallel calls cannot slip past the caps
  return db.$transaction(async (tx) => {
    const item = await tx.contentItem.findFirst({ where: { id: a.contentItemId, workspaceId } });
    if (item?.status !== "APPROVED") throw new Error("Content must exist and be approved");
    const account = await tx.socialAccount.findFirst({ where: { id: a.socialAccountId, workspaceId, isActive: true, isDevelopment: false } });
    if (!account || account.platform !== item.platform) throw new Error("No live account matching this content's platform");
    const issues = contentIssues(item.body, gov.blockedTerms);
    if (issues.length) throw new Error(issues.join("; "));
    const at = new Date(a.scheduledAt);
    const day = new Date(at); day.setUTCHours(0, 0, 0, 0);
    const count = await tx.publication.count({ where: { workspaceId, status: { notIn: ["FAILED", "CANCELLED"] }, scheduledAt: { gte: day, lt: new Date(+day + 864e5) } } });
    if (count >= gov.maxPostsPerDay) throw new Error("Daily post cap reached");
    if (account.platform === "X") {
      const month = new Date(day); month.setUTCDate(1);
      const next = new Date(month); next.setUTCMonth(next.getUTCMonth() + 1);
      const rows = await tx.publication.findMany({ where: { workspaceId, status: { notIn: ["FAILED", "CANCELLED"] }, scheduledAt: { gte: month, lt: next }, socialAccount: { platform: "X" } }, include: { contentItem: true } });
      const spent = rows.reduce((s, r) => s + xCostMills(r.contentItem.body), 0);
      if (spent + xCostMills(item.body) > gov.xBudgetMills) throw new Error("Monthly X budget reached");
    }
    const p = await tx.publication.create({ data: { workspaceId, contentItemId: item.id, socialAccountId: account.id, scheduledAt: at, status: "QUEUED" } });
    await tx.contentItem.update({ where: { id: item.id }, data: { status: "SCHEDULED", scheduledAt: at } });
    return { publicationId: p.id };
  }, { isolationLevel: "Serializable" });
}

export async function callTool(db, key, name, input) {
  if (!Object.hasOwn(schemas, name)) throw new Error("Unknown tool");
  const args = schemas[name].parse(input ?? {});
  const ws = key.workspaceId;
  const gov = (await db.governance.findUnique({ where: { workspaceId: ws } })) || { mode: "SHADOW", maxPostsPerDay: 3, xBudgetMills: 5000, blockedTerms: [] };
  let mode = gov.mode;
  if (mode === "AUTONOMOUS" && !(await unlocked(db, ws))) mode = "SUPERVISED";
  const log = (outcome, extra) => db.auditLog.create({ data: { workspaceId: ws, actor: key.id, tool: name, mode, outcome, detail: { args, ...extra } } });
  if (mode === "SHADOW" && WRITES.includes(name)) {
    await log("SHADOWED");
    return { shadow: true, wouldCall: name, args };
  }
  try {
    if (WRITES.includes(name)) await log("ATTEMPT");
    const result = await execute(db, ws, gov, mode, name, args);
    if (WRITES.includes(name)) await log("OK", { result });
    return result;
  } catch (error) {
    await log("DENIED", { error: error.message });
    throw error;
  }
}

/** Validate every step first; "$0.contentItemId" refers to an earlier result. */
export async function runBatch(db, key, { steps, stopOnError = true }) {
  const ref = /^\$(\d+)\.contentItemId$/;
  if (!Array.isArray(steps) || !steps.length || steps.length > 20) throw new Error("steps must hold 1-20 items");
  steps.forEach((s, i) => {
    if (!Object.hasOwn(schemas, s?.tool)) throw new Error(`step ${i}: unknown tool`);
    const m = ref.exec(s.args?.contentItemId ?? "");
    if (m && Number(m[1]) >= i) throw new Error(`step ${i}: reference must point backwards`);
    schemas[s.tool].parse(s.args ?? {});
  });
  const results = [];
  for (const [i, s] of steps.entries()) {
    try {
      const args = { ...s.args };
      const m = ref.exec(args.contentItemId ?? "");
      if (m) args.contentItemId = results[m[1]]?.result?.contentItemId ?? "missing";
      results.push({ step: i, ok: true, result: await callTool(db, key, s.tool, args) });
    } catch (error) {
      results.push({ step: i, ok: false, error: error.message });
      if (stopOnError) break;
    }
  }
  return { results, skipped: steps.length - results.length };
}
