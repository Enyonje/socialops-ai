import { z } from "zod";
import { prisma } from "../db.js";
import { runAutopilot } from "./engine.js";
import { monthSpendCents } from "./budget.js";
import { imageGenerationReady, imageProviderName, storageConfigured } from "./imagegen.js";
import { normalizeBrandKit } from "./templates.js";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const settingsSchema = z.object({
  enabled: z.boolean().optional(),
  postsPerDay: z.number().int().min(1).max(3).optional(),
  horizonDays: z.number().int().min(1).max(14).optional(),
  maxPostsPerRun: z.number().int().min(1).max(20).optional(),
  runEveryHours: z.number().int().min(1).max(168).optional(),
  postHourUtc: z.number().int().min(0).max(23).optional(),
  visualMode: z.enum(["template", "auto", "generative"]).optional(),
  autoApprove: z.boolean().optional(),
  monthlyBudgetCents: z.number().int().min(0).max(100000).optional(),
  pillars: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    description: z.string().max(300).default(""),
    evergreen: z.boolean().default(false),
    autoApprove: z.boolean().default(false),
  })).max(8).optional(),
  feeds: z.array(z.string().url().max(500)).max(10).optional(),
  brandKit: z.object({
    name: z.string().max(60).optional(), primary: hex.optional(), secondary: hex.optional(), text: hex.optional(),
    fontFamily: z.string().max(80).optional(), logoText: z.string().max(30).optional(), styleKeywords: z.string().max(200).optional(),
  }).optional(),
});

export async function registerAutopilotRoutes(app) {
  app.get("/api/v1/workspaces/:wid/autopilot", async (req) => {
    const workspaceId = req.params.wid;
    const settings = await prisma.autopilotSettings.findUnique({ where: { workspaceId } });
    const spent = await monthSpendCents(workspaceId);
    return {
      settings,
      spentThisMonthCents: spent,
      capabilities: { imageGeneration: imageGenerationReady(), imageProvider: imageProviderName(), storageConfigured: storageConfigured() },
    };
  });

  app.put("/api/v1/workspaces/:wid/autopilot", async (req, rep) => {
    const workspaceId = req.params.wid;
    const x = settingsSchema.parse(req.body || {});
    const ws = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { id: true } });
    if (!ws) return rep.code(404).send({ error: "Workspace not found" });
    const data = { ...x, ...(x.brandKit ? { brandKit: normalizeBrandKit(x.brandKit) } : {}) };
    if (data.enabled && !(x.pillars?.length || (await prisma.autopilotSettings.findUnique({ where: { workspaceId } }))?.pillars?.length)) {
      return rep.code(400).send({ error: "Add at least one content pillar before enabling autopilot." });
    }
    return prisma.autopilotSettings.upsert({ where: { workspaceId }, create: { workspaceId, ...data }, update: data });
  });

  app.post("/api/v1/workspaces/:wid/autopilot/run", async (req, rep) => {
    const x = z.object({ dryRun: z.boolean().default(false) }).parse(req.body || {});
    const result = await runAutopilot(req.params.wid, { dryRun: x.dryRun, logger: req.log });
    return rep.code(result.status === "SKIPPED" ? 409 : 200).send(result);
  });
}
