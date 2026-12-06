import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma } from "./db.js";
import { providers } from "./providers.js";
import { listPublishingAdapters } from "./publishing/adapters.js";
import { registerLinkedInRoutes } from "./integrations/linkedin.js";
import { registerStripeRoutes } from "./integrations/stripe.js";

const AGENT_PROVIDERS = {
    gemini: {
        keyEnv: "GEMINI_API_KEY",
        defaultModel: "gemini-2.5-flash",
        modelEnv: "GEMINI_MODEL",
    },
    groq: {
        keyEnv: "GROQ_API_KEY",
        defaultModel: "llama-3.3-70b-versatile",
        modelEnv: "GROQ_MODEL",
    },
    openai: {
        keyEnv: "OPENAI_API_KEY",
        defaultModel: "gpt-4o-mini",
        modelEnv: "OPENAI_MODEL",
    },
    deepseek: {
        keyEnv: "DEEPSEEK_API_KEY",
        defaultModel: "deepseek-chat",
        modelEnv: "DEEPSEEK_MODEL",
    },
};

function resolveProviderOrder(requestedProvider) {
    const all = ["gemini", "groq", "openai", "deepseek"];
    const preferred = (requestedProvider || process.env.AGENT_PROVIDER || "").toLowerCase();
    if (all.includes(preferred)) {
        return [preferred, ...all.filter((p) => p !== preferred)];
    }
    return all;
}

async function callOpenAICompatible({ url, apiKey, model, systemPrompt, userPrompt }) {
    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
            ],
        }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data?.error?.message || `HTTP ${res.status}`);
    }
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("Empty model response");
    return text;
}

async function callGemini({ apiKey, model, systemPrompt, userPrompt }) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data?.error?.message || `HTTP ${res.status}`);
    }
    const text = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || "")
        .join("")
        .trim();
    if (!text) throw new Error("Empty model response");
    return text;
}

async function callProvider(providerId, systemPrompt, userPrompt) {
    const cfg = AGENT_PROVIDERS[providerId];
    const apiKey = process.env[cfg.keyEnv];
    if (!apiKey) return null;

    const model = process.env[cfg.modelEnv] || cfg.defaultModel;
    if (providerId === "gemini") {
        return callGemini({ apiKey, model, systemPrompt, userPrompt });
    }
    if (providerId === "groq") {
        return callOpenAICompatible({
            url: "https://api.groq.com/openai/v1/chat/completions",
            apiKey,
            model,
            systemPrompt,
            userPrompt,
        });
    }
    if (providerId === "openai") {
        return callOpenAICompatible({
            url: "https://api.openai.com/v1/chat/completions",
            apiKey,
            model,
            systemPrompt,
            userPrompt,
        });
    }
    if (providerId === "deepseek") {
        return callOpenAICompatible({
            url: "https://api.deepseek.com/chat/completions",
            apiKey,
            model,
            systemPrompt,
            userPrompt,
        });
    }
    return null;
}

async function runAgentTask({ workspaceId, agent, task, provider }) {
    const brand = await prisma.brandProfile.findUnique({ where: { workspaceId } });
    const systemPrompt = [
        `You are the ${agent} agent in SocialOps AI.`,
        brand?.voice ? `Brand voice: ${brand.voice}` : "",
        brand?.audience ? `Target audience: ${brand.audience}` : "",
        brand?.guidelines ? `Brand guidelines: ${brand.guidelines}` : "",
    ]
        .filter(Boolean)
        .join("\n");

    const order = resolveProviderOrder(provider);
    const errors = [];

    for (const candidate of order) {
        const apiKey = process.env[AGENT_PROVIDERS[candidate].keyEnv];
        if (!apiKey) continue;
        try {
            const output = await callProvider(candidate, systemPrompt, task);
            if (output) {
                return { status: "COMPLETED", result: output };
            }
        } catch (err) {
            errors.push(`${candidate}: ${err?.message || "request failed"}`);
        }
    }

    if (errors.length) {
        return { status: "FAILED", result: errors.join(" | ") };
    }
    return {
        status: "FAILED",
        result: "No LLM API key configured. Set GEMINI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY, or DEEPSEEK_API_KEY.",
    };
}

async function fireAutomations(workspaceId, trigger, context = {}) {
    const rules = await prisma.automationRule.findMany({
        where: { workspaceId, trigger, enabled: true },
    });

    for (const rule of rules) {
        if (rule.action === "REQUEST_APPROVAL" && context.contentId) {
            const existing = await prisma.approval.findFirst({
                where: { workspaceId, contentId: context.contentId, status: "PENDING" },
            });
            if (!existing) {
                await prisma.contentItem.update({
                    where: { id: context.contentId },
                    data: { status: "IN_REVIEW" },
                });
                await prisma.approval.create({
                    data: { workspaceId, contentId: context.contentId },
                });
            }
        }

        if (rule.action === "RUN_AGENT") {
            const prompt = (rule.agentTask || "Review workspace activity and suggest next steps.")
                .replaceAll("{{title}}", context.title || "Untitled")
                .replaceAll("{{body}}", context.body || "");
            const outcome = await runAgentTask({
                workspaceId,
                agent: "Automation Agent",
                task: prompt,
            });
            await prisma.agentRun.create({
                data: {
                    workspaceId,
                    agent: "Automation Agent",
                    task: prompt,
                    status: outcome.status,
                    result: outcome.result,
                },
            });
        }

        await prisma.automationRule.update({
            where: { id: rule.id },
            data: { runCount: { increment: 1 }, lastRunAt: new Date() },
        });
    }
}

const platforms = ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "TIKTOK", "YOUTUBE", "X", "PINTEREST", "THREADS"];

function extractJsonCandidate(value) {
    const text = String(value || "").trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI response did not contain a JSON object.");
    return text.slice(start, end + 1);
}

function parseGrowthPlan(value) {
    const candidate = extractJsonCandidate(value);
    const attempts = [candidate, candidate.replace(/,\s*([}\]])/g, "$1")];
    let lastError;
    for (const attempt of attempts) {
        try {
            const parsed = JSON.parse(attempt);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                throw new Error("AI response must be a JSON object.");
            }
            return parsed;
        } catch (error) {
            lastError = error;
        }
    }
    throw new Error(`AI returned malformed JSON (${lastError?.message || "invalid JSON"}).`);
}

function normalizeGrowthPlatform(value, allowedPlatforms, fallbackIndex = 0) {
    const raw = String(value || "").trim().toUpperCase();
    const compact = raw.replace(/[^A-Z0-9]/g, "");
    const aliases = {
        IG: "INSTAGRAM", INSTA: "INSTAGRAM", INSTAGRAM: "INSTAGRAM",
        FB: "FACEBOOK", META: "FACEBOOK", FACEBOOK: "FACEBOOK",
        LI: "LINKEDIN", LINKEDIN: "LINKEDIN",
        TT: "TIKTOK", TIKTOK: "TIKTOK",
        YT: "YOUTUBE", YOUTUBE: "YOUTUBE",
        TWITTER: "X", X: "X",
        PIN: "PINTEREST", PINTEREST: "PINTEREST",
        THREAD: "THREADS", THREADS: "THREADS",
    };
    const normalized = aliases[compact] || raw;
    if (allowedPlatforms.includes(normalized)) return normalized;
    return allowedPlatforms[fallbackIndex % allowedPlatforms.length];
}

function normalizeGrowthPost(post, allowedPlatforms, index) {
    const item = post && typeof post === "object" ? post : { caption: String(post || "") };
    const platform = normalizeGrowthPlatform(
        item.platform || item.network || item.channel || item.socialPlatform,
        allowedPlatforms,
        index,
    );
    const caption = item.caption ?? item.body ?? item.content ?? item.text ?? item.copy ?? item.description ?? "";
    const hashtags = Array.isArray(item.hashtags)
        ? item.hashtags
        : typeof item.hashtags === "string" ? item.hashtags.split(/\s+/).filter(Boolean) : [];
    const callToAction = item.callToAction ?? item.cta ?? "";
    const visualDirection = item.visualDirection ?? item.visual ?? item.creativeDirection ?? "";
    return {
        platform,
        title: String(item.title || item.hook || `Growth post ${index + 1} for ${platform}`).slice(0, 240),
        caption: String(caption),
        hashtags,
        callToAction: String(callToAction),
        visualDirection: String(visualDirection),
    };
}

async function repairGrowthPlanJson(raw, providerOrder) {
    const repairPrompt = [
        "Repair the following model output into one valid JSON object.",
        "Return ONLY strict RFC 8259 JSON: double-quoted property names and strings, no comments, no markdown fences, no trailing commas.",
        "Preserve the original meaning and content. Do not add explanatory text.",
        "Required shape: {\"strategy\":\"...\",\"brandPositioning\":\"...\",\"visualIdentity\":\"...\",\"weeklyActions\":[\"...\"],\"posts\":[{\"platform\":\"INSTAGRAM\",\"title\":\"...\",\"caption\":\"...\",\"hashtags\":[\"#...\"],\"visualDirection\":\"...\",\"callToAction\":\"...\"}]}",
        "Malformed output to repair:",
        String(raw).slice(0, 24000),
    ].join("\n\n");
    for (const candidate of providerOrder) {
        try {
            const repaired = await callProvider(
                candidate,
                "You are a strict JSON repair utility. Output valid JSON only.",
                repairPrompt,
            );
            if (repaired) return parseGrowthPlan(repaired);
        } catch {
            // Try the next configured provider; the original response remains untouched.
        }
    }
    throw new Error("The AI provider returned malformed JSON and automatic repair failed. Please retry the growth launch.");
}

async function checkAgentQuota(workspaceId) {
    const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { organizationId: true } });
    if (!workspace) return { allowed: false, limit: 0, used: 0, plan: "none", reason: "Workspace not found." };
    const active = await prisma.billingSubscription.findFirst({ where: { organizationId: workspace.organizationId, status: { in: ["active", "trialing"] } }, orderBy: { createdAt: "desc" } });
    const limits = { free: 10, growth: 500, agency: 2500, scale: 10000 };
    const plan = active ? (limits[active.plan] ? active.plan : "growth") : "free";
    const limit = limits[plan];
    const since = new Date(); since.setUTCDate(1); since.setUTCHours(0,0,0,0);
    const used = await prisma.agentActionUsage.aggregate({ where: { workspaceId, createdAt: { gte: since } }, _sum: { units: true } });
    const count = used._sum.units || 0;
    return { allowed: count < limit, limit, used: count, plan, reason: count >= limit ? `Monthly Agent Action limit reached (${limit}). Upgrade or add an action pack to continue.` : null };
}

export async function routes(app) {
    await registerLinkedInRoutes(app);
    await registerStripeRoutes(app);

    app.get("/api/v1/health", async () => ({ ok: true, service: "socialops-api" }));
    app.get("/api/v1/ready", async () => {
        await prisma.$queryRaw`SELECT 1`;
        return { ready: true };
    });

    // Capture qualified website enquiries in the database for sales follow-up.
    app.post("/api/v1/contact", async (req, rep) => {
        const input = z.object({
            name: z.string().trim().min(2).max(120),
            email: z.string().trim().email().max(254),
            teamSize: z.string().trim().min(1).max(40),
            message: z.string().trim().min(10).max(5000),
            source: z.string().trim().max(80).optional().default("website"),
            website: z.string().max(500).optional().default(""),
        }).parse(req.body || {});
        // Quietly accept bot honeypot submissions without storing them.
        if (input.website) return rep.code(202).send({ received: true });
        const inquiry = await prisma.contactInquiry.create({
            data: {
                name: input.name,
                email: input.email.toLowerCase(),
                teamSize: input.teamSize,
                message: input.message,
                source: input.source || "website",
            },
            select: { id: true, createdAt: true },
        });

        // Optional sales notification. Database capture remains successful if email is not configured.
        if (process.env.RESEND_API_KEY && process.env.SALES_INBOX_EMAIL && process.env.RESEND_FROM_EMAIL) {
            try {
                const emailResponse = await fetch("https://api.resend.com/emails", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        from: process.env.RESEND_FROM_EMAIL,
                        to: [process.env.SALES_INBOX_EMAIL],
                        reply_to: input.email.toLowerCase(),
                        subject: `New SocialOps enquiry from ${input.name}`,
                        text: `Name: ${input.name}\\nEmail: ${input.email}\\nTeam size: ${input.teamSize}\\nSource: ${input.source || "website"}\\n\\n${input.message}`,
                    }),
                });
                if (!emailResponse.ok) {
                    req.log.warn({ status: emailResponse.status }, "SocialOps enquiry notification email failed");
                }
            } catch (emailError) {
                req.log.warn({ err: emailError }, "SocialOps enquiry notification email failed");
            }
        }
        return rep.code(201).send({ received: true, inquiryId: inquiry.id });
    });

    app.post("/api/v1/bootstrap", async (req, rep) => {
        const x = z.object({
            organizationName: z.string().min(2),
            workspaceName: z.string().min(2),
        }).parse(req.body);
        const o = await prisma.organization.create({
            data: {
                name: x.organizationName,
                workspaces: { create: { name: x.workspaceName } },
            },
            include: { workspaces: true },
        });
        return rep.code(201).send({ organizationId: o.id, workspace: o.workspaces[0] });
    });

    app.get("/api/v1/providers", async () => {
        const adapters = listPublishingAdapters();
        return providers.map((provider) => {
            const adapterReady = adapters.find((adapter) => adapter.platform === provider.id)?.ready === true;
            return {
                ...provider,
                ready: adapterReady,
                publishingReady: adapterReady,
                integrationStatus: adapterReady ? "CONFIGURED" : "NOT_CONFIGURED",
            };
        });
    });
    app.get("/api/v1/publishing/adapters", async () => listPublishingAdapters());

    app.get("/api/v1/workspaces/:wid/brand", async (req) => {
        const profile = await prisma.brandProfile.findUnique({ where: { workspaceId: req.params.wid } });
        return profile || { voice: "", audience: "", guidelines: "" };
    });

    app.put("/api/v1/workspaces/:wid/brand", async (req, rep) => {
        const x = z.object({
            voice: z.string().max(5000).default(""),
            audience: z.string().max(5000).default(""),
            guidelines: z.string().max(10000).default(""),
        }).parse(req.body);
        return rep.send(
            await prisma.brandProfile.upsert({
                where: { workspaceId: req.params.wid },
                create: { workspaceId: req.params.wid, ...x },
                update: x,
            })
        );
    });

    app.get("/api/v1/workspaces/:wid/summary", async (req) => {
        const w = req.params.wid;
        const [content, accounts, queued, approvals, unreadInteractions] = await Promise.all([
            prisma.contentItem.count({ where: { workspaceId: w } }),
            prisma.socialAccount.count({ where: { workspaceId: w, isActive: true } }),
            prisma.publication.count({ where: { workspaceId: w, status: "QUEUED" } }),
            prisma.approval.count({ where: { workspaceId: w, status: "PENDING" } }),
            prisma.socialInteraction.count({ where: { workspaceId: w, isRead: false } }),
        ]);
        return { content, accounts, queued, approvals, unreadInteractions };
    });

    app.get("/api/v1/workspaces/:wid/accounts", async (req) => {
        return prisma.socialAccount.findMany({
            where: { workspaceId: req.params.wid },
            select: {
                id: true,
                platform: true,
                accountName: true,
                isDevelopment: true,
                isActive: true,
                createdAt: true,
            },
        });
    });

    // Register a public profile handle without pretending OAuth publishing is connected.
    app.post("/api/v1/workspaces/:wid/accounts/register-handle", async (req, rep) => {
        const x = z.object({
            platform: z.enum(platforms),
            accountName: z.string().min(1).max(160),
            profileUrl: z.string().url().optional().or(z.literal("")),
        }).parse(req.body);
        const handle = x.accountName.trim().replace(/^@/, "");
        const account = await prisma.socialAccount.upsert({
            where: { workspaceId_platform_accountName: { workspaceId: req.params.wid, platform: x.platform, accountName: handle } },
            create: { workspaceId: req.params.wid, platform: x.platform, accountName: handle, profileUrl: x.profileUrl || null, isDevelopment: true, isActive: true },
            update: { profileUrl: x.profileUrl || undefined, isActive: true },
        });
        return rep.code(201).send({ ...account, connectionState: "PROFILE_ADDED", publishingReady: false });
    });

    app.post("/api/v1/workspaces/:wid/accounts/dev-connect", async (req, rep) => {
        if (process.env.NODE_ENV === "production") return rep.code(404).send({ error: "Not found" });
        const x = z.object({ platform: z.enum(platforms), accountName: z.string().min(1) }).parse(req.body);
        const a = await prisma.socialAccount.upsert({
            where: { workspaceId_platform_accountName: { workspaceId: req.params.wid, ...x } },
            create: { workspaceId: req.params.wid, ...x, isDevelopment: true },
            update: { isActive: true },
        });
        return rep.code(201).send({
            id: a.id,
            platform: a.platform,
            accountName: a.accountName,
            isDevelopment: a.isDevelopment,
            isActive: a.isActive,
        });
    });

    app.patch("/api/v1/workspaces/:wid/accounts/:id", async (req, rep) => {
        if (process.env.NODE_ENV === "production") return rep.code(404).send({ error: "Not found" });
        const x = z.object({ isActive: z.boolean() }).parse(req.body);
        const existing = await prisma.socialAccount.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
        });
        if (!existing) return rep.code(404).send({ error: "Account not found" });
        return prisma.socialAccount.update({
            where: { id: existing.id },
            data: { isActive: x.isActive },
        });
    });

    app.get("/api/v1/workspaces/:wid/content", (req) =>
        prisma.contentItem.findMany({ where: { workspaceId: req.params.wid }, orderBy: { updatedAt: "desc" } })
    );

    app.post("/api/v1/workspaces/:wid/content", async (req, rep) => {
        const x = z.object({
            title: z.string().min(1),
            body: z.string().default(""),
            platform: z.enum(platforms).nullable().optional(),
        }).parse(req.body);

        const created = await prisma.contentItem.create({
            data: {
                workspaceId: req.params.wid,
                title: x.title.trim(),
                body: x.body,
                ...(x.platform ? { platform: x.platform } : {}),
            },
        });

        await fireAutomations(req.params.wid, "CONTENT_CREATED", {
            contentId: created.id,
            title: created.title,
            body: created.body,
        });

        const refreshed = await prisma.contentItem.findUnique({ where: { id: created.id } });
        return rep.code(201).send(refreshed || created);
    });

    app.patch("/api/v1/content/:id", async (req, rep) => {
        const x = z.object({
            title: z.string().min(1).max(240),
            body: z.string().max(10000).default(""),
            platform: z.enum(platforms).nullable().optional(),
        }).parse(req.body);
        const current = await prisma.contentItem.findUnique({ where: { id: req.params.id } });
        if (!current) return rep.code(404).send({ error: "Content item not found" });
        if (current.status !== "DRAFT") return rep.code(409).send({ error: "Only draft content can be edited. Return rejected content to draft first." });
        return prisma.contentItem.update({
            where: { id: current.id },
            data: { title: x.title.trim(), body: x.body, ...(x.platform !== undefined ? { platform: x.platform } : {}) },
        });
    });

    app.put("/api/v1/content/:id/visual", async (req, rep) => {
        const x = z.object({ visualSvg: z.string().min(20).max(250000) }).parse(req.body);
        const current = await prisma.contentItem.findUnique({ where: { id: req.params.id } });
        if (!current) return rep.code(404).send({ error: "Content item not found" });
        if (current.status === "PUBLISHED") return rep.code(409).send({ error: "Published content is locked. Duplicate it to create a new visual." });
        if (!x.visualSvg.trim().startsWith("<svg")) return rep.code(400).send({ error: "Visual must be a valid SVG poster." });
        return prisma.contentItem.update({
            where: { id: current.id },
            data: { visualSvg: x.visualSvg },
        });
    });

    app.post("/api/v1/content/:id/request-approval", async (req, rep) => {
        const c = await prisma.contentItem.findUniqueOrThrow({ where: { id: req.params.id } });
        await prisma.contentItem.update({ where: { id: c.id }, data: { status: "IN_REVIEW" } });
        const approval = await prisma.approval.create({
            data: { workspaceId: c.workspaceId, contentId: c.id },
        });
        await fireAutomations(c.workspaceId, "APPROVAL_REQUESTED", {
            contentId: c.id,
            title: c.title,
            body: c.body,
        });
        return rep.code(201).send(approval);
    });

    app.get("/api/v1/workspaces/:wid/approvals", async (req) => {
        return prisma.approval.findMany({
            where: { workspaceId: req.params.wid, status: "PENDING" },
            orderBy: { createdAt: "desc" },
        });
    });

    app.post("/api/v1/approvals/:id/decision", async (req) => {
        const x = z.object({
            decision: z.enum(["APPROVED", "REJECTED"]),
            note: z.string().optional(),
        }).parse(req.body);

        const a = await prisma.approval.update({
            where: { id: req.params.id },
            data: { status: x.decision, note: x.note, decidedAt: new Date() },
        });

        const content = await prisma.contentItem.update({
            where: { id: a.contentId },
            data: { status: x.decision === "APPROVED" ? "APPROVED" : "DRAFT" },
        });

        if (x.decision === "APPROVED") {
            await fireAutomations(a.workspaceId, "CONTENT_APPROVED", {
                contentId: content.id,
                title: content.title,
                body: content.body,
            });
        }

        return a;
    });

    app.post("/api/v1/workspaces/:wid/schedule", async (req, rep) => {
        const x = z.object({
            contentItemId: z.string(),
            socialAccountId: z.string().min(1),
            scheduledAt: z.string().datetime(),
        }).parse(req.body);

        const c = await prisma.contentItem.findFirstOrThrow({
            where: { id: x.contentItemId, workspaceId: req.params.wid },
        });
        if (c.status !== "APPROVED") {
            return rep.code(409).send({ error: "Content must be approved before scheduling" });
        }

        const account = await prisma.socialAccount.findFirst({
            where: { id: x.socialAccountId, workspaceId: req.params.wid, isActive: true },
        });
        if (!account) {
            return rep.code(400).send({ error: "Selected social account is not active in this workspace" });
        }
        if (account.isDevelopment) {
            return rep.code(409).send({ error: "Development accounts cannot receive live scheduled publications" });
        }

        const p = await prisma.publication.create({
            data: {
                workspaceId: req.params.wid,
                contentItemId: c.id,
                socialAccountId: x.socialAccountId,
                scheduledAt: new Date(x.scheduledAt),
            },
        });
        await prisma.contentItem.update({
            where: { id: c.id },
            data: { status: "SCHEDULED", scheduledAt: new Date(x.scheduledAt) },
        });
        return rep.code(201).send(p);
    });

    app.get("/api/v1/workspaces/:wid/calendar", (req) =>
        prisma.publication.findMany({
            where: { workspaceId: req.params.wid },
            include: { contentItem: true, socialAccount: true },
            orderBy: { scheduledAt: "asc" },
        })
    );

    app.get("/api/v1/workspaces/:wid/publications", (req) =>
        prisma.publication.findMany({
            where: { workspaceId: req.params.wid },
            include: { contentItem: true, socialAccount: true },
            orderBy: { scheduledAt: "desc" },
            take: 100,
        })
    );

    app.post("/api/v1/workspaces/:wid/publications/:id/cancel", async (req, rep) => {
        const p = await prisma.publication.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
        });
        if (!p) return rep.code(404).send({ error: "Publication not found" });
        if (!["QUEUED", "FAILED"].includes(p.status)) {
            return rep.code(409).send({ error: "Only queued or failed publications can be cancelled" });
        }
        const updated = await prisma.publication.update({
            where: { id: p.id },
            data: { status: "CANCELLED" },
        });
        await prisma.contentItem.update({
            where: { id: p.contentItemId },
            data: { status: "DRAFT", scheduledAt: null },
        });
        return updated;
    });

    app.post("/api/v1/workspaces/:wid/publications/:id/retry", async (req, rep) => {
        const p = await prisma.publication.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
            include: { socialAccount: true },
        });
        if (!p) return rep.code(404).send({ error: "Publication not found" });
        if (p.status !== "FAILED") return rep.code(409).send({ error: "Only failed publications can be retried" });
        if (!p.socialAccountId || !p.socialAccount?.isActive || p.socialAccount.isDevelopment) {
            return rep.code(409).send({ error: "A live connected social account is required before retrying" });
        }
        return prisma.publication.update({
            where: { id: p.id },
            data: { status: "QUEUED", attempts: 0, lastError: null, scheduledAt: new Date() },
        });
    });

    app.post("/api/v1/workspaces/:wid/growth/launch", async (req, rep) => {
        const x = z.object({
            objective: z.string().min(10).max(2000),
            provider: z.enum(["gemini", "groq", "openai", "deepseek"]).optional(),
            posts: z.coerce.number().int().min(3).max(14).default(7),
        }).parse(req.body);
        const workspaceId = req.params.wid;
        const quota = await checkAgentQuota(workspaceId);
        if (!quota.allowed || quota.used + x.posts > quota.limit) return rep.code(402).send({ error: quota.reason || `This growth sprint needs ${x.posts} actions but only ${Math.max(0, quota.limit - quota.used)} remain this month.`, usage: quota });
        const [accounts, brand] = await Promise.all([
            prisma.socialAccount.findMany({ where: { workspaceId, isActive: true }, select: { platform: true, accountName: true } }),
            prisma.brandProfile.findUnique({ where: { workspaceId } }),
        ]);
        if (!accounts.length) return rep.code(409).send({ error: "Add at least one social profile handle before launching your growth plan." });
        const platformsInUse = [...new Set(accounts.map((a) => a.platform))];
        const prompt = `Create a practical ${x.posts}-post social growth sprint. Return ONLY valid JSON, no markdown, with this shape: {"strategy":"...","brandPositioning":"...","visualIdentity":"...","weeklyActions":["..."],"posts":[{"platform":"INSTAGRAM","title":"...","caption":"...","hashtags":["#..."],"visualDirection":"...","callToAction":"..."}]}. Produce exactly ${x.posts} distinct posts, distribute across these platforms only: ${platformsInUse.join(", ")}. Every post must be original, useful, platform-native, non-repetitive and designed to encourage genuine conversation/saves/shares without engagement bait, fake claims or spam. Include practical visual direction so the user can create a branded image/video. Do not claim guaranteed follower growth. Objective: ${x.objective}. Brand voice: ${brand?.voice || "clear, useful and distinctive"}. Audience: ${brand?.audience || "infer from objective and ask useful questions in content"}. Brand guidelines: ${brand?.guidelines || "Use consistent visual identity, accessible language and truthful claims."}. Profiles: ${accounts.map((a) => `${a.platform}: @${a.accountName}`).join("; ")}.`;
        const run = await prisma.agentRun.create({ data: { workspaceId, agent: "Autonomous Growth Strategist", task: x.objective, status: "RUNNING", result: "Building brand-aware growth sprint..." } });
        try {
            const providerOrder = resolveProviderOrder(x.provider);
            const raw = await (async () => {
                for (const candidate of providerOrder) {
                    try {
                        const result = await callProvider(candidate, "You are an expert ethical social media growth strategist and brand creative director. Output strict RFC 8259 JSON only. Use double-quoted keys and strings. Never include trailing commas or markdown fences.", prompt);
                        if (result) return result;
                    } catch (error) { app.log?.warn?.({ provider: candidate, error: error.message }, "Growth provider failed"); }
                }
                throw new Error("No configured AI provider succeeded. Configure GEMINI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY or DEEPSEEK_API_KEY.");
            })();
            let plan;
            try {
                plan = parseGrowthPlan(raw);
            } catch (parseError) {
                app.log?.warn?.({ error: parseError.message }, "Growth plan JSON invalid; attempting automatic repair");
                plan = await repairGrowthPlanJson(raw, providerOrder);
            }
            const generatedPosts = Array.isArray(plan.posts) ? plan.posts :
                Array.isArray(plan.content) ? plan.content :
                    Array.isArray(plan.contentCalendar) ? plan.contentCalendar : [];
            if (!generatedPosts.length) throw new Error("The AI provider returned a strategy but no post content. Please retry or configure another AI provider.");
            const created = [];
            const normalizedPosts = generatedPosts.slice(0, x.posts).map((post, index) =>
                normalizeGrowthPost(post, platformsInUse, index));
            for (const post of normalizedPosts) {
                const platform = post.platform;
                const hashtags = post.hashtags.join(" ");
                const body = [post.caption, hashtags, post.callToAction ? `\n\n${post.callToAction}` : "", post.visualDirection ? `\n\n[Visual direction] ${post.visualDirection}` : ""].filter(Boolean).join("").trim();
                if (!body) continue;
                created.push(await prisma.contentItem.create({ data: { workspaceId, platform, title: post.title, body, status: "DRAFT" } }));
            }
            if (!created.length) throw new Error("The AI returned empty post text. Please retry the growth launch.");
            const brandAddendum = [plan.brandPositioning ? `AI positioning: ${plan.brandPositioning}` : "", plan.visualIdentity ? `Visual identity direction: ${plan.visualIdentity}` : ""].filter(Boolean).join("\n");
            if (brandAddendum) {
                await prisma.brandProfile.upsert({
                    where: { workspaceId },
                    create: { workspaceId, voice: brand?.voice || "", audience: brand?.audience || "", guidelines: [brand?.guidelines || "", brandAddendum].filter(Boolean).join("\n\n") },
                    update: { guidelines: [brand?.guidelines || "", brandAddendum].filter(Boolean).join("\n\n") },
                });
            }
            const result = JSON.stringify({ strategy: plan.strategy || "", brandPositioning: plan.brandPositioning || "", visualIdentity: plan.visualIdentity || "", weeklyActions: plan.weeklyActions || [], generatedDrafts: created.length, note: "Drafts saved for review. Connect each platform through its official authorization flow before enabling automatic publishing." }, null, 2);
            await prisma.agentRun.update({ where: { id: run.id }, data: { status: "COMPLETED", result } });
            await prisma.agentActionUsage.create({ data: { workspaceId, action: "GROWTH_SPRINT", units: created.length, metadata: { requestedPosts: x.posts } } });
            return rep.code(201).send({ runId: run.id, plan: { ...plan, generatedDrafts: created.length }, drafts: created });
        } catch (error) {
            await prisma.agentRun.update({ where: { id: run.id }, data: { status: "FAILED", result: error.message || "Growth plan failed." } });
            return rep.code(502).send({ error: error.message || "Unable to generate growth plan." });
        }
    });

    app.post("/api/v1/workspaces/:wid/agents/run", async (req, rep) => {
        const x = z.object({
            agent: z.string().min(1).max(120).default("SocialOps Agent"),
            task: z.string().min(1).max(4000),
            provider: z.enum(["gemini", "groq", "openai", "deepseek"]).optional(),
        }).parse(req.body);
        const workspaceId = req.params.wid;
        const quota = await checkAgentQuota(workspaceId);
        if (!quota.allowed) return rep.code(402).send({ error: quota.reason, usage: quota });
        const run = await prisma.agentRun.create({
            data: { workspaceId, agent: x.agent, task: x.task, status: "RUNNING", result: "Running agent task..." },
        });
        const outcome = await runAgentTask({
            workspaceId,
            agent: x.agent,
            task: x.task,
            provider: x.provider,
        });
        const updated = await prisma.agentRun.update({
            where: { id: run.id },
            data: { status: outcome.status, result: outcome.result },
        });
        if (outcome.status === "COMPLETED") await prisma.agentActionUsage.create({ data: { workspaceId, action: "CUSTOM_AGENT_RUN", units: 1, metadata: { agent: x.agent } } });
        return rep.code(outcome.status === "COMPLETED" ? 201 : 502).send(updated);
    });

    app.get("/api/v1/workspaces/:wid/agents/runs", (req) =>
        prisma.agentRun.findMany({ where: { workspaceId: req.params.wid }, orderBy: { createdAt: "desc" } })
    );

    app.get("/api/v1/workspaces/:wid/inbox", (req) =>
        prisma.socialInteraction.findMany({ where: { workspaceId: req.params.wid }, orderBy: { receivedAt: "desc" } })
    );

    app.post("/api/v1/workspaces/:wid/inbox", async (req, rep) => {
        const x = z.object({
            platform: z.enum(platforms),
            author: z.string().min(1),
            message: z.string().min(1),
        }).parse(req.body);

        const created = await prisma.socialInteraction.create({
            data: {
                workspaceId: req.params.wid,
                platform: x.platform,
                author: x.author.trim(),
                message: x.message.trim(),
                isRead: false,
            },
        });
        return rep.code(201).send(created);
    });

    app.post("/api/v1/workspaces/:wid/interactions/:id/read", async (req, rep) => {
        const item = await prisma.socialInteraction.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
        });
        if (!item) return rep.code(404).send({ error: "Interaction not found" });
        return prisma.socialInteraction.update({ where: { id: item.id }, data: { isRead: true } });
    });

    app.get("/api/v1/workspaces/:wid/analytics", (req) =>
        prisma.analyticsSnapshot.findMany({ where: { workspaceId: req.params.wid }, orderBy: { capturedAt: "desc" } })
    );

    app.post("/api/v1/workspaces/:wid/analytics", async (req, rep) => {
        const x = z.object({
            platform: z.enum(platforms).nullable().optional(),
            metric: z.string().min(1).max(120),
            value: z.coerce.number().finite(),
        }).parse(req.body);

        const created = await prisma.analyticsSnapshot.create({
            data: {
                workspaceId: req.params.wid,
                platform: x.platform || null,
                metric: x.metric.trim(),
                value: x.value,
            },
        });
        return rep.code(201).send(created);
    });

    app.get("/api/v1/workspaces/:wid/competitors", (req) =>
        prisma.competitorProfile.findMany({
            where: { workspaceId: req.params.wid },
            orderBy: { updatedAt: "desc" },
        })
    );

    app.post("/api/v1/workspaces/:wid/competitors", async (req, rep) => {
        const x = z.object({
            name: z.string().min(1).max(160),
            platform: z.enum(platforms),
            handle: z.string().min(1).max(160),
            profileUrl: z.string().url().max(500).optional().or(z.literal("")),
            notes: z.string().max(4000).optional().default(""),
            followers: z.coerce.number().int().nonnegative().nullable().optional(),
        }).parse(req.body);

        const normalizedHandle = x.handle.trim().replace(/^@+/, "");
        const created = await prisma.competitorProfile.upsert({
            where: {
                workspaceId_platform_handle: {
                    workspaceId: req.params.wid,
                    platform: x.platform,
                    handle: normalizedHandle,
                },
            },
            create: {
                workspaceId: req.params.wid,
                name: x.name.trim(),
                platform: x.platform,
                handle: normalizedHandle,
                profileUrl: x.profileUrl ? x.profileUrl.trim() : null,
                notes: x.notes.trim(),
                followers: x.followers ?? null,
            },
            update: {
                name: x.name.trim(),
                profileUrl: x.profileUrl ? x.profileUrl.trim() : null,
                notes: x.notes.trim(),
                followers: x.followers ?? null,
            },
        });
        return rep.code(201).send(created);
    });

    app.delete("/api/v1/workspaces/:wid/competitors/:id", async (req, rep) => {
        const existing = await prisma.competitorProfile.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
        });
        if (!existing) return rep.code(404).send({ error: "Competitor not found" });

        await prisma.competitorProfile.delete({ where: { id: existing.id } });
        return { deleted: true };
    });

    app.get("/api/v1/workspaces/:wid/automations", (req) =>
        prisma.automationRule.findMany({
            where: { workspaceId: req.params.wid },
            orderBy: { createdAt: "desc" },
        })
    );

    app.post("/api/v1/workspaces/:wid/automations", async (req, rep) => {
        const x = z.object({
            name: z.string().min(2),
            trigger: z.enum(["CONTENT_CREATED", "APPROVAL_REQUESTED", "CONTENT_APPROVED"]),
            action: z.enum(["REQUEST_APPROVAL", "RUN_AGENT"]),
            agentTask: z.string().max(2000).optional().default(""),
            enabled: z.boolean().optional().default(true),
        }).parse(req.body);

        const created = await prisma.automationRule.create({
            data: { workspaceId: req.params.wid, ...x },
        });
        return rep.code(201).send(created);
    });

    app.patch("/api/v1/workspaces/:wid/automations/:id", async (req, rep) => {
        const existing = await prisma.automationRule.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
        });
        if (!existing) return rep.code(404).send({ error: "Automation not found" });

        const x = z.object({ enabled: z.boolean() }).parse(req.body);
        return prisma.automationRule.update({
            where: { id: existing.id },
            data: { enabled: x.enabled },
        });
    });

    app.delete("/api/v1/workspaces/:wid/automations/:id", async (req, rep) => {
        const existing = await prisma.automationRule.findFirst({
            where: { id: req.params.id, workspaceId: req.params.wid },
        });
        if (!existing) return rep.code(404).send({ error: "Automation not found" });

        await prisma.automationRule.delete({ where: { id: existing.id } });
        return { deleted: true };
    });
    // Agentic end-to-end operations: repurpose one source into native channel drafts.
    app.post("/api/v1/workspaces/:wid/agents/repurpose", async (req, rep) => {
        const x = z.object({
            source: z.string().trim().min(20).max(12000),
            sourceType: z.enum(["article", "podcast", "video", "voice-note", "brief", "url"]).default("brief"),
            platforms: z.array(z.enum(platforms)).min(1).max(8),
            objective: z.string().max(1000).optional().default("Build awareness and qualified engagement"),
        }).parse(req.body || {});
        const workspaceId = req.params.wid;
        const quota = await checkAgentQuota(workspaceId);
        if (!quota.allowed) return rep.code(402).send({ error: quota.reason, usage: quota });
        const brand = await prisma.brandProfile.findUnique({ where: { workspaceId } });
        const connected = await prisma.socialAccount.findMany({ where: { workspaceId, isActive: true }, select: { platform: true } });
        const selected = [...new Set(x.platforms)];
        const prompt = `Repurpose the source into platform-native social content. Do not merely shorten or copy-paste. Respect each platform's format, audience norms, hook, structure, CTA and appropriate length.\nReturn ONLY JSON: {"strategy":"...","posts":[{"platform":"LINKEDIN","title":"...","caption":"...","hashtags":["#..."],"callToAction":"...","visualDirection":"...","videoScript":"..."}]}.\nBrand voice: ${brand?.voice || "clear, useful, human"}\nAudience: ${brand?.audience || "the target customers described in the source"}\nBrand rules: ${brand?.guidelines || "Avoid generic claims and unsupported statistics."}\nObjective: ${x.objective}\nSource type: ${x.sourceType}\nPlatforms: ${selected.join(", ")}\nSOURCE:\n${x.source}`;
        const providerOrder = resolveProviderOrder();
        let raw = null;
        for (const candidate of providerOrder) { try { raw = await callProvider(candidate, "You are SocialOps' senior cross-platform content strategist. Produce useful, original, brand-safe work.", prompt); if (raw) break; } catch (e) { req.log.warn({ provider: candidate, message: e.message }, "Repurpose provider failed"); } }
        if (!raw) return rep.code(503).send({ error: "No AI provider is available. Configure at least one supported provider key." });
        let plan;
        try { plan = parseGrowthPlan(raw); } catch { return rep.code(502).send({ error: "The AI provider did not return valid structured content. Please retry." }); }
        const posts = Array.isArray(plan.posts) ? plan.posts : [];
        if (!posts.length) return rep.code(502).send({ error: "The AI provider returned no channel drafts." });
        const created = [];
        for (const [index, post] of posts.entries()) {
            const normalized = normalizeGrowthPost(post, selected, index);
            const body = [normalized.caption, normalized.hashtags.join(" "), normalized.callToAction, normalized.visualDirection ? `Visual direction: ${normalized.visualDirection}` : "", post.videoScript ? `Video script:\n${post.videoScript}` : ""].filter(Boolean).join("\n\n");
            if (!body.trim()) continue;
            created.push(await prisma.contentItem.create({ data: { workspaceId, platform: normalized.platform, title: normalized.title, body, status: "DRAFT" } }));
        }
        await prisma.agentRun.create({ data: { workspaceId, agent: "Autonomous Repurposing Agent", task: `Repurpose ${x.sourceType} for ${selected.join(", ")}`, status: "COMPLETED", result: JSON.stringify({ strategy: plan.strategy || "", draftsCreated: created.length, platforms: selected, connectedPlatforms: connected.map(a => a.platform), note: "Drafts are saved for review. Publishing requires an approved official platform integration." }) } });
        await prisma.agentActionUsage.create({ data: { workspaceId, action: "CONTENT_REPURPOSE", units: created.length, metadata: { sourceType: x.sourceType, platforms: selected } } });
        return rep.code(201).send({ strategy: plan.strategy || "", drafts: created, connectedPlatforms: connected.map(a => a.platform), approvalRequired: true });
    });

    // Governance checks are advisory; they never silently publish or rewrite approved content.
    app.post("/api/v1/workspaces/:wid/agents/governance", async (req, rep) => {
        const x = z.object({ contentId: z.string().optional(), title: z.string().max(240).optional(), body: z.string().min(1).max(12000).optional() }).refine(v => v.contentId || v.body, "Provide contentId or body").parse(req.body || {});
        const quota = await checkAgentQuota(req.params.wid);
        if (!quota.allowed) return rep.code(402).send({ error: quota.reason, usage: quota });
        const content = x.contentId ? await prisma.contentItem.findFirst({ where: { id: x.contentId, workspaceId: req.params.wid } }) : null;
        if (x.contentId && !content) return rep.code(404).send({ error: "Content not found in this workspace." });
        const brand = await prisma.brandProfile.findUnique({ where: { workspaceId: req.params.wid } });
        const body = x.body || content.body;
        const prompt = `Review this social post against the brand rules and common platform safety/compliance concerns. Identify unsupported factual claims, prohibited wording, privacy risks, misleading offers, tone mismatch and accessibility issues. Return ONLY JSON: {"score":0,"decision":"PASS|REVIEW|BLOCK","issues":[{"severity":"LOW|MEDIUM|HIGH","issue":"...","suggestion":"..."}],"improvedDraft":"..."}. Do not invent legal requirements. Brand voice: ${brand?.voice || ""}. Audience: ${brand?.audience || ""}. Rules: ${brand?.guidelines || ""}. Title: ${x.title || content?.title || ""}. Post: ${body}`;
        const outcome = await runAgentTask({ workspaceId: req.params.wid, agent: "Brand Governance Agent", task: prompt });
        if (outcome.status !== "COMPLETED") return rep.code(503).send({ error: outcome.result });
        await prisma.agentRun.create({ data: { workspaceId: req.params.wid, agent: "Brand Governance Agent", task: `Governance review: ${x.title || content?.title || "post"}`, status: "COMPLETED", result: outcome.result } });
        await prisma.agentActionUsage.create({ data: { workspaceId: req.params.wid, action: "GOVERNANCE_REVIEW", units: 1, metadata: { contentId: content?.id || null } } });
        return { result: outcome.result, contentId: content?.id || null };
    });

    // Inbox intent triage produces recommended actions, never sends unsolicited replies.
    app.post("/api/v1/workspaces/:wid/agents/triage-inbox", async (req, rep) => {
        const x = z.object({ interactionId: z.string().optional(), message: z.string().max(5000).optional(), author: z.string().max(160).optional(), platform: z.enum(platforms).optional() }).refine(v => v.interactionId || v.message, "Provide interactionId or message").parse(req.body || {});
        const quota = await checkAgentQuota(req.params.wid);
        if (!quota.allowed) return rep.code(402).send({ error: quota.reason, usage: quota });
        const item = x.interactionId ? await prisma.socialInteraction.findFirst({ where: { id: x.interactionId, workspaceId: req.params.wid } }) : null;
        if (x.interactionId && !item) return rep.code(404).send({ error: "Inbox item not found." });
        const message = x.message || item.message;
        const brand = await prisma.brandProfile.findUnique({ where: { workspaceId: req.params.wid } });
        const prompt = `Classify this social message. Detect buyer intent, urgency, spam, support request, partnership, complaint or general engagement. Draft a concise brand-voice reply, but DO NOT send it. Return ONLY JSON: {"category":"BUYING_INTENT|SUPPORT|COMPLAINT|SPAM|PARTNERSHIP|GENERAL","intentScore":0,"priority":"LOW|NORMAL|HIGH|URGENT","reason":"...","suggestedReply":"...","recommendedAction":"...","needsHuman":true}. Brand voice: ${brand?.voice || "friendly and helpful"}. Guidelines: ${brand?.guidelines || "Do not promise unverified outcomes or prices."}. Platform: ${x.platform || item?.platform || "unknown"}. Author: ${x.author || item?.author || "unknown"}. Message: ${message}`;
        const outcome = await runAgentTask({ workspaceId: req.params.wid, agent: "Revenue & Inbox Triage Agent", task: prompt });
        if (outcome.status !== "COMPLETED") return rep.code(503).send({ error: outcome.result });
        await prisma.agentRun.create({ data: { workspaceId: req.params.wid, agent: "Revenue & Inbox Triage Agent", task: `Triage inbox message from ${x.author || item?.author || "unknown"}`, status: "COMPLETED", result: outcome.result } });
        await prisma.agentActionUsage.create({ data: { workspaceId: req.params.wid, action: "INBOX_TRIAGE", units: 1, metadata: { interactionId: item?.id || null } } });
        if (item) await prisma.socialInteraction.update({ where: { id: item.id }, data: { isRead: true } });
        return { interactionId: item?.id || null, result: outcome.result, sent: false, humanApprovalRequired: true };
    });

    app.get("/api/v1/workspaces/:wid/agent-usage", async (req) => {
        const since = new Date(); since.setUTCDate(1); since.setUTCHours(0,0,0,0);
        const [rows, total] = await Promise.all([
            prisma.agentActionUsage.groupBy({ by: ["action"], where: { workspaceId: req.params.wid, createdAt: { gte: since } }, _sum: { units: true }, _count: { _all: true } }),
            prisma.agentActionUsage.aggregate({ where: { workspaceId: req.params.wid, createdAt: { gte: since } }, _sum: { units: true } }),
        ]);
        return { periodStart: since, totalUnits: total._sum.units || 0, byAction: rows.map(r => ({ action: r.action, units: r._sum.units || 0, runs: r._count._all })) };
    });

    // Client approval links: token is random, expires, and can only decide its own approval.
    app.post("/api/v1/approvals/:id/share", async (req, rep) => {
        const approval = await prisma.approval.findUnique({ where: { id: req.params.id } });
        if (!approval || approval.status !== "PENDING") return rep.code(404).send({ error: "Pending approval not found." });
        const token = randomBytes(32).toString("hex");
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        await prisma.approval.update({ where: { id: approval.id }, data: { publicToken: token, expiresAt } });
        const base = (process.env.APP_URL || process.env.WEB_ORIGIN?.split(",")[0] || "https://socialops.nexusthecore.com").replace(/\/$/, "");
        return { url: `${base}/review/${token}`, expiresAt };
    });
    app.get("/api/v1/public/reviews/:token", async (req, rep) => {
        const approval = await prisma.approval.findFirst({ where: { publicToken: req.params.token, status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, include: { content: { select: { title: true, body: true, platform: true, visualSvg: true } } } });
        if (!approval) return rep.code(404).send({ error: "This approval link is invalid, expired or already used." });
        return { id: approval.id, content: approval.content, expiresAt: approval.expiresAt };
    });
    app.post("/api/v1/public/reviews/:token/decision", async (req, rep) => {
        const x = z.object({ decision: z.enum(["APPROVED", "REJECTED"]), note: z.string().max(2000).optional() }).parse(req.body || {});
        const approval = await prisma.approval.findFirst({ where: { publicToken: req.params.token, status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
        if (!approval) return rep.code(404).send({ error: "This approval link is invalid, expired or already used." });
        await prisma.$transaction([
            prisma.approval.update({ where: { id: approval.id }, data: { status: x.decision, note: x.note, decidedAt: new Date(), publicToken: null } }),
            prisma.contentItem.update({ where: { id: approval.contentId }, data: { status: x.decision === "APPROVED" ? "APPROVED" : "DRAFT" } }),
        ]);
        return { decided: true, decision: x.decision };
    });


    // Calendar optimization uses recorded metrics and queue context; changes are suggestions until approved.
    app.post("/api/v1/workspaces/:wid/agents/optimize-calendar", async (req, rep) => {
        const x = z.object({ lookbackDays: z.coerce.number().int().min(7).max(90).default(30) }).parse(req.body || {});
        const quota = await checkAgentQuota(req.params.wid);
        if (!quota.allowed) return rep.code(402).send({ error: quota.reason, usage: quota });
        const since = new Date(Date.now() - x.lookbackDays * 86400000);
        const [metrics, queued, brand] = await Promise.all([
            prisma.analyticsSnapshot.findMany({ where: { workspaceId: req.params.wid, capturedAt: { gte: since } }, orderBy: { capturedAt: "desc" }, take: 250 }),
            prisma.publication.findMany({ where: { workspaceId: req.params.wid, status: "QUEUED" }, include: { contentItem: true, socialAccount: { select: { platform: true, accountName: true } } }, orderBy: { scheduledAt: "asc" }, take: 100 }),
            prisma.brandProfile.findUnique({ where: { workspaceId: req.params.wid } }),
        ]);
        const prompt = `Act as a social media calendar optimization agent. Analyze the supplied performance snapshots and scheduled queue. Identify winning themes, weak patterns, gaps, cadence and practical experiments. Return JSON: {"summary":"...","experiments":[{"hypothesis":"...","action":"...","measurement":"...","priority":"HIGH|MEDIUM|LOW"}],"queueRisks":["..."],"recommendedCadence":"..."}. Do not claim causal certainty from small samples. Do not change or publish anything. Brand: ${brand?.voice || ""}. Metrics: ${JSON.stringify(metrics.map(m => ({ platform:m.platform, metric:m.metric, value:m.value, capturedAt:m.capturedAt })))}. Queue: ${JSON.stringify(queued.map(q => ({ platform:q.socialAccount?.platform, account:q.socialAccount?.accountName, title:q.contentItem?.title, scheduledAt:q.scheduledAt })))}.`;
        const outcome = await runAgentTask({ workspaceId: req.params.wid, agent: "Self-Optimizing Calendar Agent", task: prompt });
        if (outcome.status !== "COMPLETED") return rep.code(503).send({ error: outcome.result });
        await prisma.agentRun.create({ data: { workspaceId: req.params.wid, agent: "Self-Optimizing Calendar Agent", task: `Optimize publishing calendar using ${x.lookbackDays} days of available data`, status: "COMPLETED", result: outcome.result } });
        await prisma.agentActionUsage.create({ data: { workspaceId: req.params.wid, action: "CALENDAR_OPTIMIZATION", units: 1, metadata: { lookbackDays: x.lookbackDays, metrics: metrics.length, queued: queued.length } } });
        return { result: outcome.result, dataCoverage: { metrics: metrics.length, queued: queued.length }, changesApplied: false };
    });

    // Trend and crisis watch accepts connected/listening signals when available, or a manual signal brief.
    app.post("/api/v1/workspaces/:wid/agents/trend-crisis", async (req, rep) => {
        const x = z.object({ signals: z.string().trim().min(10).max(10000), mode: z.enum(["TREND", "CRISIS", "BOTH"]).default("BOTH") }).parse(req.body || {});
        const quota = await checkAgentQuota(req.params.wid);
        if (!quota.allowed) return rep.code(402).send({ error: quota.reason, usage: quota });
        const [brand, upcoming] = await Promise.all([
            prisma.brandProfile.findUnique({ where: { workspaceId: req.params.wid } }),
            prisma.publication.findMany({ where: { workspaceId: req.params.wid, status: "QUEUED", scheduledAt: { gte: new Date() } }, include: { contentItem: true }, take: 50 }),
        ]);
        const prompt = `Act as a proactive trend and reputation risk agent. Mode: ${x.mode}. Analyze only the supplied signals; clearly separate evidence from inference. Identify trend opportunities, emerging complaints, misinformation, sensitivity and whether scheduled content should be reviewed or paused by a human. Return JSON: {"signalSummary":"...","trendOpportunities":[{"idea":"...","whyNow":"...","expiryRisk":"..."}],"riskLevel":"LOW|MEDIUM|HIGH|CRITICAL","crisisFlags":[{"issue":"...","evidence":"...","recommendedResponse":"..."}],"queueReview":"...","recommendedActions":["..."],"humanApprovalRequired":true}. Never autonomously respond to a crisis or publish trend content. Brand rules: ${brand?.guidelines || ""}. Signals: ${x.signals}. Upcoming queue: ${JSON.stringify(upcoming.map(q => ({ title:q.contentItem?.title, scheduledAt:q.scheduledAt })))}.`;
        const outcome = await runAgentTask({ workspaceId: req.params.wid, agent: "Trend & Crisis Intervention Agent", task: prompt });
        if (outcome.status !== "COMPLETED") return rep.code(503).send({ error: outcome.result });
        await prisma.agentRun.create({ data: { workspaceId: req.params.wid, agent: "Trend & Crisis Intervention Agent", task: `Trend and crisis review (${x.mode})`, status: "COMPLETED", result: outcome.result } });
        await prisma.agentActionUsage.create({ data: { workspaceId: req.params.wid, action: "TREND_CRISIS_SCAN", units: 1, metadata: { mode: x.mode } } });
        return { result: outcome.result, changesApplied: false, humanApprovalRequired: true };
    });

}
