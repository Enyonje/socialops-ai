import { prisma } from "../db.js";

export function monthStart() {
  const d = new Date(); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); return d;
}

export async function monthSpendCents(workspaceId) {
  const r = await prisma.agentActionUsage.aggregate({ where: { workspaceId, createdAt: { gte: monthStart() } }, _sum: { costCents: true } });
  return r._sum.costCents || 0;
}

export const estimateCopyCostCents = () => Number(process.env.AUTOPILOT_COPY_COST_CENTS || 1);

export function remainingBudgetCents(settings, spent) {
  return Math.max(0, (settings.monthlyBudgetCents ?? 0) - spent);
}
