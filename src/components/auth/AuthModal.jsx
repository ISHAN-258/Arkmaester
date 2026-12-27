import { useState } from "react";
import { forgotPassword, logIn, pendingJoin, signUp } from "../../utils/auth.js";
import { getMode } from "../../utils/mode.js";

/** The login and sign-up form: inside a window (AuthModal) and on the first screen (Welcome). */
export function AuthForm({ initial = "login", titleId, profile, only }) {
  const [tab, setTab] = useState(initial);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState(null);               // null until the account asks for a second step

  const [orgName, setOrgName] = useState(""), [agree, setAgree] = useState(false), [sent, setSent] = useState("");
  const who = profile || (pendingJoin.get() ? { joinCode: pendingJoin.get() } : { accountType: "individual", role: getMode() });
  const isOrg = who.accountType === "org";
  async function forgot() {
    setError(""); setSent("");
    if (!email.includes("@")) return setError("Type your email above first, then tap “Forgot password”.");
    setBusy(true);
    try { await forgotPassword(email); setSent("If this email has an account, a reset link is on its way. It works for 30 minutes. Check spam too."); } catch (err) { setError(err.message); }
    setBusy(false);
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (tab === "signup") await signUp({ ...who, orgName, name, email, password, agree });
      else await logIn(email, password, code || undefined);
      window.location.reload();
    } catch (err) {
      if (err.needCode && code === null) setCode(""); else setError(err.message);
      setBusy(false);
    }
  }

  return (
      <>
        <h4 id={titleId}>{tab === "signup" ? "Create your account" : "Welcome back"}</h4>
        <p className="auth-sub">
          {tab === "signup"
            ? "Save your tasks, sessions and streaks to your account and open them on any device."
            : "Log in to get your tasks, sessions and streaks on this device."}
        </p>
        {!only && <div className="auth-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "login"} className={tab === "login" ? "on" : ""} onClick={() => { setTab("login"); setError(""); setCode(null); }}>Log in</button>
          <button role="tab" aria-selected={tab === "signup"} className={tab === "signup" ? "on" : ""} onClick={() => { setTab("signup"); setError(""); setCode(null); }}>Sign up</button>
        </div>}
        <form onSubmit={submit} className="auth-form">
          {tab === "signup" && (
            <label>Your name
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} />
            </label>
          )}
          {tab === "signup" && isOrg && (
            <label>{who.orgKind === "office" ? "Company or team name" : "School, college or coaching name"}
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} autoComplete="organization" required minLength={2} maxLength={80} />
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
          {code !== null && (
            <label>Code from your authenticator app
              <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoFocus required maxLength={20} placeholder="6 digits, or a backup code" />
            </label>
          )}
          {tab === "signup" && (
            <label className="tick"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
              <span>I accept the <a href="/terms.html" target="_blank">Terms</a> and <a href="/privacy.html" target="_blank">Privacy Policy</a>. {isOrg ? "I may invite these people, and parents have agreed for anyone under 18." : "I am 18 or older, or my parent has agreed."}</span></label>
          )}
          {tab === "login" && <button type="button" className="link forgot" disabled={busy} onClick={forgot}>Forgot password?</button>}
          {sent && <div className="sec-ok" role="status">{sent}</div>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="btn-p auth-submit" disabled={busy}>
            {busy ? "Please wait…" : tab === "signup" ? "Create account" : "Log in"}
          </button>
        </form>
      </>
  );
}

export default function AuthModal({ onClose, initial = "login" }) {
  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <AuthForm initial={initial} titleId="auth-title" />
      </div>
    </div>
  );
}
