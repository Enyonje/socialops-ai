import { useEffect, useState } from "react";
import { Slide, SIZE } from "./Studio.jsx";

export default function ClientReview({ api, token }) {
  const [r, setR] = useState(null);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [slide, setSlide] = useState(0);
  const [note, setNote] = useState("");
  const load = () => api(`/public/studio/${token}`).then(setR).catch((e) => setNote(e.message));
  useEffect(() => { load(); }, []);
  const send = async (decision) => {
    if (!name.trim() || (!decision && !text.trim())) return setNote("Add your name and a comment");
    try {
      await api(`/public/studio/${token}`, { method: "POST", body: JSON.stringify({ name, text, slide, decision }) });
      setText(""); setNote("Sent"); load();
    } catch (e) { setNote(e.message); }
  };
  if (!r) return <p style={{ padding: 20 }}>{note || "Loading…"}</p>;
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: 20, display: "grid", gap: 12 }}>
      <h1>Review: {r.platform}</h1>
      <p>Status: {r.status}</p>
      {r.blocks.map((b, i) => (
        <div key={i} style={{ display: "flex", gap: 12, flexWrap: "wrap", border: slide === i ? "2px solid #6d5ef5" : "1px solid #888", borderRadius: 10, padding: 10 }}>
          {SIZE[r.platform] && <Slide text={b} n={i + 1} total={r.blocks.length} platform={r.platform} v={r.v} />}
          <div style={{ flex: "1 1 240px" }}>
            <p>{b}</p>
            <button type="button" onClick={() => setSlide(i)}>Comment on {i + 1}</button>
            {r.comments.filter((c) => c.slide === i && c.text).map((c) => <p key={c.at}><b>{c.name}:</b> {c.text}</p>)}
          </div>
        </div>
      ))}
      <input placeholder="Your name" aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      <textarea placeholder={`Comment on item ${slide + 1}`} aria-label="Comment" value={text} onChange={(e) => setText(e.target.value)} />
      <div><button type="button" onClick={() => send()}>Add comment</button> <button type="button" onClick={() => send("CHANGES")}>Request changes</button> <button type="button" onClick={() => send("APPROVED")}>Approve</button></div>
      {note && <p role="status">{note}</p>}
    </main>
  );
}
