/** Track A: deterministic branded SVG cards. No external services, no AI-garbled typography. */
const HEX = /^#[0-9a-fA-F]{6}$/;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function normalizeBrandKit(kit = {}) {
  const color = (v, d) => (HEX.test(String(v || "")) ? v : d);
  const font = String(kit.fontFamily || "").replace(/[^A-Za-z0-9 ,'-]/g, "").slice(0, 80);
  return {
    name: String(kit.name || "").slice(0, 60),
    primary: color(kit.primary, "#6c5ce7"),
    secondary: color(kit.secondary, "#0b1220"),
    text: color(kit.text, "#ffffff"),
    fontFamily: font || "Inter, Helvetica, Arial, sans-serif",
    logoText: String(kit.logoText || kit.name || "").slice(0, 30),
    styleKeywords: String(kit.styleKeywords || "").slice(0, 200),
  };
}

function wrap(text, maxChars, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = []; let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars && line) { lines.push(line); line = w; } else line = (line + " " + w).trim();
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/[\s.,;:]*$/, "") + "…"; }
  return lines;
}

export function renderCardSvg({ kind = "quote", headline, subtext = "", index = 0, total = 1 }, brandKit) {
  const b = normalizeBrandKit(brandKit);
  const W = 1080, H = 1080;
  const big = kind === "stat";
  const hSize = big ? 150 : 72;
  const hLines = wrap(headline, big ? 14 : 24, big ? 2 : 6);
  const sLines = wrap(subtext, 40, 5);
  let y = 300;
  const head = hLines.map((l) => { const t = `<text x="90" y="${y}" font-size="${hSize}" font-weight="800" fill="${b.text}">${esc(l)}</text>`; y += hSize * 1.18; return t; }).join("");
  y += 30;
  const sub = sLines.map((l) => { const t = `<text x="90" y="${y}" font-size="38" fill="${b.text}" fill-opacity="0.82">${esc(l)}</text>`; y += 54; return t; }).join("");
  const pager = total > 1 ? `<text x="${W - 90}" y="${H - 70}" font-size="30" text-anchor="end" fill="${b.text}" fill-opacity="0.7">${index + 1} / ${total}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${esc(b.fontFamily)}" role="img" aria-label="${esc(headline)}">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b.secondary}"/><stop offset="1" stop-color="${b.primary}" stop-opacity="0.55"/></linearGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#g)"/><rect x="90" y="150" width="120" height="10" rx="5" fill="${b.primary}"/>`
    + head + sub
    + (b.logoText ? `<text x="90" y="${H - 70}" font-size="34" font-weight="700" fill="${b.text}">${esc(b.logoText)}</text>` : "")
    + pager + `</svg>`;
}

export function renderVisual({ visualType, overlay = {} }, brandKit) {
  const headline = overlay.headline || "";
  if (visualType === "carousel" && Array.isArray(overlay.slides) && overlay.slides.length) {
    const slides = overlay.slides.slice(0, 8);
    return slides.map((s, i) => renderCardSvg({ kind: "quote", headline: s.headline || s.text || "", subtext: s.subtext || "", index: i, total: slides.length }, brandKit));
  }
  const kind = visualType === "stat_card" ? "stat" : "quote";
  return [renderCardSvg({ kind, headline, subtext: overlay.subtext || "" }, brandKit)];
}
