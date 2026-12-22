import { useEffect, useState } from "react";
import Invites from "./Invites.jsx";
import Studio from "./Studio.jsx";

const CSS = `.so-auth{display:grid;gap:14px;margin-top:20px}.so-auth label{display:grid;gap:6px;font-size:13px;color:#94a6c0}.so-auth input{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:10px;border:1px solid #2b3d59;background:#0b1424;color:#edf2fb;font:inherit}.so-auth input:focus{outline:2px solid #8d83ff}.so-auth button{padding:12px;border-radius:10px;border:0;font:inherit;font-weight:700;cursor:pointer;background:#6d5ef5;color:#fff}.so-auth button.link{background:none;color:#a9a2ff;padding:4px}.so-auth [role=alert]{color:#ff9b9b;margin:0;font-size:13px}`;

export default function AuthGate({ api, styles, children }) {
  const [authed, setAuthed] = useState(() => Boolean(localStorage.getItem("socialops.token")));
  const [signup, setSignup] = useState(true);
  const [open, setOpen] = useState(false);
  const [link] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const invite = link.get("invite");
  const team = Boolean(invite) && link.get("team") === "1";
  const [f, setF] = useState({ email: "", password: "", workspaceName: "", code: invite || "" });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!authed) api("/auth/config").then((c) => setOpen(c.openSignup)).catch(() => {});
  }, [authed]);
  if (authed) return <>{children}<Invites api={api} css={styles + CSS} /><Studio api={api} css={styles + CSS + " .so-auth textarea,.so-auth select{padding:10px;border-radius:10px;background:#0b1424;color:#edf2fb;border:1px solid #2b3d59;font:inherit}"} /></>;
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const body = signup ? f : { email: f.email, password: f.password };
      const r = await api(`/auth/${signup ? "signup" : "login"}`, { method: "POST", body: JSON.stringify(body) });
      localStorage.setItem("socialops.token", r.token);
      localStorage.setItem("socialops.organization", r.organizationId);
      localStorage.setItem("socialops.workspace", r.workspace.id);
      localStorage.setItem("socialops.workspace_name", r.workspace.name);
      if (invite) window.history.replaceState(null, "", window.location.pathname);
      setAuthed(true);
    } catch (err) { setError(err.message); }
  };
  const field = (name, label, type = "text", extra) => (
    <label>{label}
      <input required type={type} value={f[name]} onChange={(e) => setF({ ...f, [name]: e.target.value })} {...extra} />
    </label>
  );
  return (
    <div className="so-bootstrap"><style>{styles + CSS}</style>
      <div className="so-bootstrap-card so-panel" style={{ maxWidth: 420 }}>
        <div className="so-brand"><span className="so-brand-mark">S</span><span>socialops<span style={{ color: "#8d83ff" }}>.ai</span></span></div>
        <h1>{signup ? team ? "Join your team" : "Create your free workspace" : "Sign in"}</h1>
        <form className="so-auth" onSubmit={submit}>
          {field("email", "Email", "email")}
          {field("password", "Password (12+ characters)", "password", { minLength: 12 })}
          {signup && !team && field("workspaceName", "Workspace name", "text", { minLength: 2 })}
          {signup && !open && !invite && field("code", "Invite code")}
          {error && <p role="alert">{error}</p>}
          <button type="submit">{signup ? team ? "Join team" : "Create workspace" : "Sign in"}</button>
          <button type="button" className="link" onClick={() => { setSignup(!signup); setError(""); }}>
            {signup ? "Already have an account? Sign in" : "New here? Create a free workspace"}
          </button>
        </form>
      </div>
    </div>
  );
}
