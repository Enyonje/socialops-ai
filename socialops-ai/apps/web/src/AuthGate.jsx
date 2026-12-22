import { useState } from "react";

export default function AuthGate({ api, children }) {
  const [authed, setAuthed] = useState(() => Boolean(localStorage.getItem("socialops.token")));
  const [signup, setSignup] = useState(false);
  const [f, setF] = useState({ email: "", password: "", workspaceName: "", code: "" });
  const [error, setError] = useState("");
  if (authed) return children;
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
      setAuthed(true);
    } catch (err) { setError(err.message); }
  };
  const field = (name, label, type = "text", extra) => (
    <label style={{ display: "grid", gap: 4 }}>{label}
      <input required type={type} value={f[name]} onChange={(e) => setF({ ...f, [name]: e.target.value })} style={{ padding: 10 }} {...extra} />
    </label>
  );
  return (
    <form onSubmit={submit} style={{ maxWidth: 340, margin: "12vh auto", padding: 20, display: "grid", gap: 12 }}>
      <h1>{signup ? "Create your account" : "Sign in"}</h1>
      {field("email", "Email", "email")}
      {field("password", "Password (12+ characters)", "password", { minLength: 12 })}
      {signup && field("workspaceName", "Workspace name", "text", { minLength: 2 })}
      {signup && field("code", "Invite code")}
      {error && <p role="alert">{error}</p>}
      <button type="submit" style={{ padding: 10 }}>{signup ? "Sign up" : "Sign in"}</button>
      <button type="button" onClick={() => setSignup(!signup)}>{signup ? "I have an account" : "I have an invite code"}</button>
    </form>
  );
}
