import { useState } from "react";
import { logIn, signUp } from "../../utils/auth.js";

export default function AuthModal({ onClose, initial = "login" }) {
  const [tab, setTab] = useState(initial);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (tab === "signup") await signUp(name, email, password);
      else await logIn(email, password);
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h4 id="auth-title">{tab === "signup" ? "Create your account" : "Welcome back"}</h4>
        <p className="auth-sub">
          {tab === "signup"
            ? "Save your tasks, sessions and streaks to your account and open them on any device."
            : "Log in to get your tasks, sessions and streaks on this device."}
        </p>
        <div className="auth-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "login"} className={tab === "login" ? "on" : ""} onClick={() => { setTab("login"); setError(""); }}>Log in</button>
          <button role="tab" aria-selected={tab === "signup"} className={tab === "signup" ? "on" : ""} onClick={() => { setTab("signup"); setError(""); }}>Sign up</button>
        </div>
        <form onSubmit={submit} className="auth-form">
          {tab === "signup" && (
            <label>Name
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} />
            </label>
          )}
          <label>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label>Password
            <span className="auth-pass">
              <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={tab === "signup" ? "new-password" : "current-password"} required minLength={tab === "signup" ? 10 : 1} maxLength={128} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>
          {tab === "signup" && <small className="auth-hint">At least 10 characters; three or four unrelated words work well. What you've done on this device so far comes with you.</small>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="btn-p auth-submit" disabled={busy}>
            {busy ? "Please wait…" : tab === "signup" ? "Create account" : "Log in"}
          </button>
        </form>
      </div>
    </div>
  );
}
