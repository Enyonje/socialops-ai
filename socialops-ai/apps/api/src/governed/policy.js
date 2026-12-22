export const MODES = ["SHADOW", "SUPERVISED", "AUTONOMOUS"];
const LINK = /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|io|co|ke|net|org|ai)\b/i;
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** X price in mills (1/1000 USD). */
export const xCostMills = (body) => (LINK.test(body) ? Number(process.env.X_LINK_POST_MILLS || 200) : Number(process.env.X_POST_MILLS || 15));

export function contentIssues(body, blockedTerms = [], recent = []) {
  const text = ` ${norm(body)} `;
  const issues = blockedTerms.filter((t) => norm(t) && text.includes(` ${norm(t)} `)).map((t) => `blocked term: ${t}`);
  if (recent.some((r) => norm(r) === text.trim())) issues.push("duplicate of a recent post");
  return issues;
}

/** Autonomy unlocks only on a track record of human decisions. */
export const canUnlock = (decisions) =>
  decisions.length >= 20 && decisions.filter((d) => d === "APPROVED").length / decisions.length >= 0.9;
