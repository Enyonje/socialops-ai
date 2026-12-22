import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "./db.js";

const digest = (t) => createHash("sha256").update(t).digest("hex");

export function registerStudioReview(app) {
  const base = "/api/v1/workspaces/:wid/studio/reviews";
  app.post(base, async (req, rep) => {
    const x = z.object({ platform: z.enum(["LINKEDIN", "INSTAGRAM", "X", "TIKTOK"]), blocks: z.array(z.string().max(1000)).min(1).max(10) }).parse(req.body);
    const workspaceId = req.params.wid;
    const vault = (await prisma.brandVault.findUnique({ where: { workspaceId } }))?.data || {};
    // The client sees only visual tokens, never internal rules such as the banned list.
    const { bg = "#0b1424", fg = "#ffffff", accent = "#8d83ff", font = "Arial", handle = "" } = vault;
    const token = randomBytes(24).toString("base64url");
    await prisma.studioReview.create({ data: { workspaceId, tokenHash: digest(token), platform: x.platform, data: { blocks: x.blocks, v: { bg, fg, accent, font, handle } }, expiresAt: new Date(Date.now() + 14 * 864e5) } });
    return rep.code(201).send({ token });
  });
  app.get(base, async (req) => prisma.studioReview.findMany({ where: { workspaceId: req.params.wid }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, platform: true, status: true, comments: true, data: true, createdAt: true } }));

  const find = (req) => prisma.studioReview.findFirst({ where: { tokenHash: digest(req.params.token), expiresAt: { gt: new Date() } } });
  const gone = (rep) => rep.code(404).send({ error: "This review link is invalid or has expired" });
  app.get("/api/v1/public/studio/:token", async (req, rep) => {
    const r = await find(req);
    return r ? { platform: r.platform, status: r.status, comments: r.comments, ...r.data } : gone(rep);
  });
  app.post("/api/v1/public/studio/:token", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, rep) => {
    const x = z.object({ name: z.string().min(1).max(80), slide: z.number().int().min(0).max(9).optional(), text: z.string().max(1000).default(""), decision: z.enum(["APPROVED", "CHANGES"]).optional() }).parse(req.body);
    const r = await find(req);
    if (!r) return gone(rep);
    if (r.comments.length >= 100) return rep.code(429).send({ error: "Comment limit reached" });
    await prisma.studioReview.update({ where: { id: r.id }, data: { status: x.decision || r.status, comments: { push: { ...x, at: new Date().toISOString() } } } });
    return { ok: true };
  });
}
