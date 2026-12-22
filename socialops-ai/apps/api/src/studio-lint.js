import { contentIssues } from "./governed/policy.js";

export function lint(platform, parts, vault, source = "") {
  const text = parts.join("\n");
  const out = contentIssues(text, vault.banned).map((m) => ({ level: "block", message: m }));
  const warn = (message) => out.push({ level: "warn", message });
  if ((text.match(/\p{Extended_Pictographic}/gu) || []).length > vault.emojiLimit) warn("Over the emoji limit");
  if (platform === "X" && parts.some((p) => p.length > 280)) warn("A post is over 280 characters");
  if (platform === "X" && parts.slice(0, -1).some((p) => /https?:\/\//.test(p))) warn("Move links to the last reply to limit X link fees");
  if (parts[0].split(/\s+/).length > 14) warn("Hook is long: aim for 14 words or fewer");
  if (source) for (const n of new Set(text.match(/\d+(?:[.,]\d+)*%?/g) || [])) if (n.length > 1 && !source.includes(n)) warn(`Check this number, it is not in your source: ${n}`);
  return out;
}
