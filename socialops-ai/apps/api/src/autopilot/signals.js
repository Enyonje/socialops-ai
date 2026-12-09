import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 500_000;

function isPrivateAddress(ip) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Feeds are user supplied, so refuse anything that resolves to an internal address (SSRF guard). */
async function assertPublicUrl(raw) {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http(s) feeds are allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".internal") || host.endsWith(".local")) throw new Error("Private host");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("Private address");
  return url;
}

const decode = (s) => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/\s+/g, " ").trim();

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
}

export function parseFeed(xml, limit = 5) {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
  return blocks.slice(0, limit).map((b) => ({
    title: tag(b, "title").slice(0, 200),
    summary: (tag(b, "description") || tag(b, "summary") || tag(b, "content")).slice(0, 400),
  })).filter((i) => i.title);
}

export async function fetchSignals(feedUrls = [], { perFeed = 4, maxTotal = 12, logger = console } = {}) {
  const out = [];
  for (const raw of feedUrls.slice(0, 10)) {
    try {
      const url = await assertPublicUrl(raw);
      const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "SocialOpsBot/1.0", Accept: "application/rss+xml, application/atom+xml, text/xml" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = (await res.text()).slice(0, MAX_BYTES);
      out.push(...parseFeed(text, perFeed).map((i) => ({ ...i, source: url.hostname })));
    } catch (error) {
      logger.warn?.({ feed: raw, message: error.message }, "Autopilot feed skipped");
    }
    if (out.length >= maxTotal) break;
  }
  return out.slice(0, maxTotal);
}
