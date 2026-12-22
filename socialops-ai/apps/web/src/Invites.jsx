import { useState } from "react";

export default function Invites({ api, css }) {
  const [data, setData] = useState(null);
  const [email, setEmail] = useState("");
  const [team, setTeam] = useState(true);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const run = async (fn) => { setError(""); try { await fn(); } catch (e) { setError(e.message); } };
  const load = () => run(async () => {
    const d = await api("/invites");
    setData(d);
    setTeam(d.owner);
  });
  const create = (e) => {
    e.preventDefault();
    run(async () => {
      const { token } = await api("/invites", { method: "POST", body: JSON.stringify({ email, team }) });
      setLink(`${window.location.origin}/app#invite=${token}${team ? "&team=1" : ""}`);
      setData(await api("/invites"));
    });
  };
  const message = `You're invited to SocialOps. This link works once, for ${email}, for 7 days: ${link}`;
  const fixed = { position: "fixed", right: 16, bottom: 16, zIndex: 50 };
  if (!data) return <button type="button" className="so-panel" style={{ ...fixed, padding: "10px 16px", color: "#edf2fb", cursor: "pointer" }} onClick={load}>{error || "Invite"}</button>;
  return (
    <div className="so-panel" style={{ ...fixed, width: "min(360px, calc(100vw - 32px))", maxHeight: "80vh", overflow: "auto", color: "#edf2fb" }}>
      <style>{css}</style>
      <strong>Invite people</strong>
      {!data.owner && !data.admin ? <p>Only the workspace owner can invite people.</p> : (
        <form className="so-auth" onSubmit={create}>
          <label>Their email<input required type="email" value={email} onChange={(e) => { setEmail(e.target.value); setLink(""); }} /></label>
          {data.owner && data.admin && (
            <label>Invite as
              <select value={team ? "team" : "new"} onChange={(e) => { setTeam(e.target.value === "team"); setLink(""); }}>
                <option value="team">Teammate in my workspace</option>
                <option value="new">New customer with own workspace</option>
              </select>
            </label>
          )}
          <button type="submit">Create invite link</button>
        </form>
      )}
      {link && (
        <div className="so-auth">
          <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" />
          <button type="button" onClick={() => run(() => navigator.clipboard.writeText(link))}>Copy link</button>
          <a href={`mailto:${email}?subject=Your SocialOps invite&body=${encodeURIComponent(message)}`} style={{ color: "#a9a2ff" }}>Send by email</a>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" style={{ color: "#a9a2ff" }}>Send by WhatsApp</a>
        </div>
      )}
      {data.pending.map((p) => (
        <p key={p.id}>{p.email} (pending) <button type="button" onClick={() => run(async () => { await api(`/invites/${p.id}`, { method: "DELETE" }); setLink(""); setData(await api("/invites")); })}>Revoke</button></p>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="so-auth"><button type="button" className="link" onClick={() => { setData(null); setError(""); }}>Close</button></div>
    </div>
  );
}
