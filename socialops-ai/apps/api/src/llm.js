import { prisma } from "./db.js";

export const AGENT_PROVIDERS = {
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

export function resolveProviderOrder(requestedProvider) {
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

export async function callProvider(providerId, systemPrompt, userPrompt) {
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

export function extractJsonCandidate(value) {
    const text = String(value || "").trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI response did not contain a JSON object.");
    return text.slice(start, end + 1);
}

export function parseGrowthPlan(value) {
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

export async function checkAgentQuota(workspaceId) {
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

