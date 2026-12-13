import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

const DEMO_ACCOUNTS = [
  { label: "Resident", email: "resident@example.com", password: "Resident@1234", role: "Citizen" },
  { label: "Ward 1 Officer", email: "officer.w1@city.gov", password: "Officer@1234", role: "Officer" },
  { label: "City Admin", email: "admin@city.gov", password: "Admin@1234", role: "Admin" },
];

export default function Auth() {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const nav = useNavigate();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function doAuth(payload, isLogin) {
    setBusy(true);
    setErr("");
    try {
      const res = isLogin ? await api.login(payload) : await api.register(payload);
      signIn(res);
      nav(res.user.role === "citizen" ? "/report" : "/dashboard");
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    doAuth(f, mode === "login");
  }

  function quickLogin(acc) {
    setMode("login");
    setF({ name: "", email: acc.email, password: acc.password });
    doAuth({ email: acc.email, password: acc.password }, true);
  }

  return (
    <div className="auth-wrap">
      <section className="card auth-card">
        <div className="eyebrow">Municipal Issue Portal</div>
        <h1>{mode === "login" ? "Sign in to FixMyWard" : "Create your citizen account"}</h1>
        <p className="muted">
          Snap a photo, confirm your pin, and let OpenCV + YOLO verify and route it directly to the right ward desk.
        </p>

        <form onSubmit={submit}>
          {mode === "register" && (
            <label>
              Full name
              <input required minLength={2} placeholder="Aarav Sen" value={f.name} onChange={set("name")} />
            </label>
          )}
          <label>
            Email
            <input type="email" required placeholder="you@example.com" value={f.email} onChange={set("email")} />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              minLength={8}
              placeholder="Minimum 8 characters"
              value={f.password}
              onChange={set("password")}
            />
          </label>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in..." : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="auth-switch">
          <button className="link" type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>
            {mode === "login" ? "New here? Create a citizen account" : "Already registered? Sign in"}
          </button>
        </div>

        <div className="demo-box">
          <div className="demo-title">1-Click Demo Access</div>
          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="demo-btn"
                disabled={busy}
                onClick={() => quickLogin(acc)}
              >
                <strong>{acc.label}</strong>
                <span>{acc.role}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
