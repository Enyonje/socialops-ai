import { useEffect, useRef, useState } from "react";

export const SIZE = { LINKEDIN: [1080, 1350], INSTAGRAM: [1080, 1350], TIKTOK: [1080, 1920] };

function draw(canvas, guides, text, n, total, platform, v) {
const [w, h] = SIZE[platform];
  const c = canvas.getContext("2d");
  c.fillStyle = v.bg; c.fillRect(0, 0, w, h);
  c.fillStyle = v.accent; c.fillRect(90, 150, 140, 14);
  let size = 88, lines;
  do {
    c.font = `bold ${size}px "${v.font}"`;
    lines = [""];
    for (const word of text.split(/\s+/)) {
      const next = `${lines.at(-1)} ${word}`.trim();
      if (c.measureText(next).width > w - 260 && lines.at(-1)) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    size -= 4;
  } while (size > 30 && (lines.length * size * 1.3 > h * 0.55 || lines.some((l) => c.measureText(l).width > w - 180)));
  c.fillStyle = v.fg;
  lines.forEach((l, i) => c.fillText(l, 90, h * 0.28 + i * size * 1.3));
  c.font = `36px "${v.font}"`; c.fillStyle = v.accent;
  c.fillText(v.handle, 90, h * (platform === "TIKTOK" ? 0.72 : 0.93));
  if (total > 1) c.fillText(`${n}/${total}`, w - 180, h * 0.93);
  if (guides && platform === "TIKTOK") {
    c.fillStyle = "rgba(255,0,80,.35)";
    c.fillRect(0, 0, w, 160); c.fillRect(0, h - 440, w, 440); c.fillRect(w - 150, h * 0.4, 150, h * 0.37);
  }
}

function renderSlide(text, n, total, platform, v) {
  const [width, height] = SIZE[platform];
  const out = Object.assign(document.createElement("canvas"), { width, height });
  draw(out, false, text, n, total, platform, v);
  return out;
}

export function Slide({ text, n, total, platform, v, overlay }) {
  const ref = useRef();
  const [w, h] = SIZE[platform];
  useEffect(() => { draw(ref.current, overlay, text, n, total, platform, v); });
  const download = () => {
    Object.assign(document.createElement("a"), { href: renderSlide(text, n, total, platform, v).toDataURL("image/png"), download: `${platform.toLowerCase()}-${n}.png` }).click();
  };
  return (
    <div style={{ flex: "0 0 180px" }}>
      <canvas data-platform={platform} ref={ref} width={w} height={h} style={{ width: 180, borderRadius: 8 }} aria-label={text} />
      <button type="button" onClick={download}>Download PNG</button>
    </div>
  );
}

export default function Studio({ api, css }) {
  const wid = localStorage.getItem("socialops.workspace");
  const key = `socialops.studio.${wid}`;
  const saved = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const [show, setShow] = useState(false);
  const [v, setV] = useState(null);
  const [source, setSource] = useState(() => saved().source || "");
  const [pack, setPack] = useState(() => saved().pack || []);
  const [locked, setLocked] = useState({});
  const [overlay, setOverlay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => { localStorage.setItem(key, JSON.stringify({ source, pack })); }, [key, source, pack]);
  const run = async (fn) => { setBusy(true); setNote(""); try { await fn(); } catch (e) { setNote(e.message); } setBusy(false); };
  const call = (path, body, method = "POST") => api(`/workspaces/${wid}/${path}`, { method, body: JSON.stringify(body) });
  const [reviews, setReviews] = useState([]);
  const loadReviews = async () => setReviews(await api(`/workspaces/${wid}/studio/reviews`));
  const open = () => { setShow(true); run(async () => { setV(await api(`/workspaces/${wid}/vault`)); await loadReviews(); }); };
  const share = (platform, blocks) => run(async () => {
    const { token } = await call("studio/reviews", { platform, blocks });
    setNote(`Client link (14 days, copy it now): ${window.location.origin}/#review=${token}`);
    await loadReviews();
  });
  const pdf = (slides) => run(async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "px", format: [1080, 1350], hotfixes: ["px_scaling"] });
    // Redraw without guides at full size.
    slides.forEach((text, i) => {
      const c = renderSlide(text, i + 1, slides.length, "LINKEDIN", v);
      if (i) doc.addPage([1080, 1350]);
      doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 1080, 1350);
    });
    doc.save("linkedin-carousel.pdf");
  });
  const edit = (p, i, text) => setPack((all) => all.map((x) => x.platform === p ? { ...x, issues: [], blocks: x.blocks.map((b, j) => (j === i ? text : b)) } : x));
  if (!show) return <button type="button" onClick={open} style={{ position: "fixed", right: 110, bottom: 16, zIndex: 50, padding: "10px 16px" }}>Content Studio</button>;
  const field = (name, label, type = "text") => (
    <label>{label}<input type={type} value={name === "banned" ? v.banned.join(",") : v[name]} onChange={(e) => setV({ ...v, [name]: name === "banned" ? e.target.value.split(",") : type === "number" ? Number(e.target.value) : e.target.value })} /></label>
  );
  return (
    <div className="so-auth" style={{ position: "fixed", inset: 0, zIndex: 60, overflow: "auto", background: "#070e1b", color: "#edf2fb", padding: 20, margin: 0, alignContent: "start" }}>
      <style>{css}</style>
      <h2>Content Studio</h2>
      <button type="button" className="link" onClick={() => setShow(false)}>Close</button>
      {v && (
        <details><summary>Brand Vault</summary>
          <div className="so-auth">
            {field("tone", "Tone")}{field("banned", "Banned words and claims (comma separated)")}{field("cta", "Approved call to action")}
            {field("emojiLimit", "Emoji limit", "number")}{field("handle", "Handle")}
            {field("bg", "Background", "color")}{field("fg", "Text", "color")}{field("accent", "Accent", "color")}
            <label>Font<select value={v.font} onChange={(e) => setV({ ...v, font: e.target.value })}>{["Arial", "Georgia", "Verdana", "Trebuchet MS"].map((f) => <option key={f}>{f}</option>)}</select></label>
            <button type="button" disabled={busy} onClick={() => run(async () => { setV(await call("vault", { ...v, banned: v.banned.map((b) => b.trim()).filter(Boolean) }, "PUT")); setNote("Brand Vault saved"); })}>Save Brand Vault</button>
          </div>
        </details>
      )}
      <label>Source (article, transcript or product notes, 40+ characters)<textarea rows={6} value={source} onChange={(e) => setSource(e.target.value)} /></label>
      <button type="button" disabled={busy || source.length < 40} onClick={() => run(async () => { setPack(await call("studio/pack", { source })); setLocked({}); })}>{busy ? "Working…" : "Create campaign pack"}</button>
      <label><span><input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} style={{ width: "auto" }} /> Show TikTok safe zones (approximate)</span></label>
      {note && <p role="alert">{note}</p>}
      {v && pack.map(({ platform, blocks, issues }) => (
        <section key={platform} className="so-auth">
          <h3>{platform}</h3>
          {issues.map((i) => <p key={i.message} role="alert">{i.level === "block" ? "Blocked: " : "Check: "}{i.message}</p>)}
          {SIZE[platform] && <div style={{ display: "flex", gap: 12, overflowX: "auto" }}>{blocks.map((b, i) => <Slide key={i} text={b} n={i + 1} total={blocks.length} platform={platform} v={v} overlay={overlay} />)}</div>}
          {blocks.map((b, i) => {
            const id = `${platform}${i}`;
            return (
              <div key={id} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <textarea rows={2} style={{ flex: "1 1 260px" }} readOnly={locked[id]} value={b} onChange={(e) => edit(platform, i, e.target.value)} aria-label={`${platform} block ${i + 1}`} />
                <button type="button" onClick={() => setLocked({ ...locked, [id]: !locked[id] })}>{locked[id] ? "Unlock" : "Lock"}</button>
                <button type="button" disabled={busy || locked[id]} onClick={() => run(async () => edit(platform, i, (await call("studio/block", { platform, blocks, index: i, source })).text))}>Rewrite</button>
              </div>
            );
          })}
          <button type="button" disabled={busy} onClick={() => run(async () => { await call("studio/submit", { platform, blocks, title: blocks[0].slice(0, 100) }); setNote(`${platform} sent to approval. Reload to see it in the queue.`); })}>Send to approval</button>
          <button type="button" disabled={busy} onClick={() => share(platform, blocks)}>Client review link</button>
          {platform === "LINKEDIN" && <button type="button" disabled={busy} onClick={() => pdf(blocks)}>Download PDF carousel</button>}
        </section>
      ))}
      {reviews.length > 0 && <h3>Review history <button type="button" onClick={() => run(loadReviews)}>Refresh</button></h3>}
      {reviews.map((r) => (
        <details key={r.id}>
          <summary>{r.platform} · {r.status} · {new Date(r.createdAt).toLocaleString()}</summary>
          {r.data.blocks.map((b, i) => <p key={i}>{i + 1}. {b}</p>)}
          {r.comments.map((c) => <p key={c.at}><b>{c.name}</b>{c.slide === undefined ? "" : ` on ${c.slide + 1}`}: {c.text || c.decision}</p>)}
        </details>
      ))}
    </div>
  );
}
