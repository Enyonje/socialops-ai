import { z } from "zod";
import { prisma } from "./db.js";
import { callProvider, checkAgentQuota, extractJsonCandidate, resolveProviderOrder } from "./llm.js";
import { contentIssues } from "./governed/policy.js";
import { lint } from "./studio-lint.js";

const vaultSchema = z.object({ tone: z.string().max(300).default("clear, direct"), banned: z.array(z.string().max(100)).max(100).default([]), cta: z.string().max(120).default(""), emojiLimit: z.number().int().min(0).max(20).default(2), bg: z.string().regex(/^#[0-9a-f]{6}$/i).default("#0b1424"), fg: z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff"), accent: z.string().regex(/^#[0-9a-f]{6}$/i).default("#8d83ff"), font: z.enum(["Arial", "Georgia", "Verdana", "Trebuchet MS"]).default("Arial"), handle: z.string().max(60).default("") });
const PLATFORMS = ["LINKEDIN", "INSTAGRAM", "X", "TIKTOK"];
const blocks = z.array(z.string().max(1000)).min(1).max(10);

async function ask(wid, task) {
  const quota = await checkAgentQuota(wid);
  if (!quota.allowed) throw Object.assign(new Error(quota.reason), { statusCode: 402 });
  for (const id of resolveProviderOrder()) {
    try {
      const raw = await callProvider(id, "You write marketing copy. Use only facts in the source; never invent numbers, quotes or results. Reply with JSON only.", task);
      if (!raw) continue;
      const json = JSON.parse(extractJsonCandidate(typeof raw === "string" ? raw : raw.text || raw.result));
      await prisma.agentActionUsage.create({ data: { workspaceId: wid, action: "STUDIO", units: 1, metadata: {} } });
      return json;
    } catch { /* try the next provider */ }
  }
  throw Object.assign(new Error("No AI provider returned a usable result"), { statusCode: 503 });
}

export function registerStudio(app) {
  const base = "/api/v1/workspaces/:wid";
  const vaultOf = async (workspaceId) => vaultSchema.parse((await prisma.brandVault.findUnique({ where: { workspaceId } }))?.data || {});
  const rules = (v) => `Tone: ${v.tone}. CTA: ${v.cta || "none"}. Max emoji: ${v.emojiLimit}. Never say: ${v.banned.join(", ") || "n/a"}.`;

  app.get(`${base}/vault`, async (req) => vaultOf(req.params.wid));
  app.put(`${base}/vault`, async (req) => {
    const data = vaultSchema.parse(req.body);
    await prisma.brandVault.upsert({ where: { workspaceId: req.params.wid }, create: { workspaceId: req.params.wid, data }, update: { data } });
    return data;
  });

  app.post(`${base}/studio/pack`, async (req) => {
    const { source } = z.object({ source: z.string().min(40).max(20000) }).parse(req.body);
    const v = await vaultOf(req.params.wid);
    const json = await ask(req.params.wid, `${rules(v)}\nReturn {"LINKEDIN":[5-7 carousel slide texts, hook first, under 30 words each],"INSTAGRAM":[4-6 slide texts],"X":[3-5 thread posts without links, last is an optional follow-up reply],"TIKTOK":[1 cover headline under 9 words]}.\nSOURCE:\n${source}`);
    const pack = z.object(Object.fromEntries(PLATFORMS.map((p) => [p, blocks]))).parse(json);
    return PLATFORMS.map((platform) => ({ platform, blocks: pack[platform], issues: lint(platform, pack[platform], v, source) }));
  });

  app.post(`${base}/studio/block`, async (req) => {
    const x = z.object({ platform: z.enum(PLATFORMS), blocks, index: z.number().int().min(0), source: z.string().max(20000) }).parse(req.body);
    const v = await vaultOf(req.params.wid);
    const { text } = z.object({ text: z.string().max(1000) }).parse(await ask(req.params.wid, `${rules(v)}\nRewrite only block ${x.index + 1} of this ${x.platform} set, keeping it consistent with the others. Return {"text":""}.\nBLOCKS:${JSON.stringify(x.blocks)}\nSOURCE:\n${x.source}`));
    return { text };
  });

  app.post(`${base}/studio/submit`, async (req, rep) => {
    const x = z.object({ platform: z.enum(PLATFORMS), blocks, title: z.string().min(1).max(200) }).parse(req.body);
    const workspaceId = req.params.wid;
    const body = x.blocks.join("\n\n");
    const recent = await prisma.contentItem.findMany({ where: { workspaceId, platform: x.platform }, orderBy: { createdAt: "desc" }, take: 100 });
    const hard = [...lint(x.platform, x.blocks, await vaultOf(workspaceId)).filter((i) => i.level === "block").map((i) => i.message), ...contentIssues(body, [], recent.map((r) => r.body))];
    if (hard.length) return rep.code(422).send({ error: hard.join("; ") });
    const item = await prisma.contentItem.create({ data: { workspaceId, title: x.title, body, platform: x.platform, status: "IN_REVIEW", origin: "studio" } });
    await prisma.approval.create({ data: { workspaceId, contentId: item.id } });
    return { id: item.id };
  });
}
