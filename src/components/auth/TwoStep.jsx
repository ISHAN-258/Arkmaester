import { useEffect, useState } from "react";
import { getAuthUser, loginActivity, refreshMe, twoStep } from "../../utils/auth.js";

function Qr({ text }) {
  const [src, setSrc] = useState("");
  useEffect(() => { import("qrcode-generator").then(({ default: qrcode }) => { const q = qrcode(0, "M"); q.addData(text); q.make(); setSrc(q.createDataURL(5, 12)); }); }, [text]);
  return src ? <img className="qr" src={src} alt="QR code for your authenticator app" /> : null;
}

/** Two-step login: a code from an app on the phone, asked after the password. */
export default function TwoStep() {
  const [on, setOn] = useState(() => !!getAuthUser()?.twoStep);
  const [step, setStep] = useState("");                 // "", "password", "scan", "backups", "off"
  const [setup, setSetup] = useState(null), [backups, setBackups] = useState([]);
  const [password, setPassword] = useState(""), [code, setCode] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [logins, setLogins] = useState(null), [left, setLeft] = useState(0);
  useEffect(() => { loginActivity().then((a) => { setLogins(a.logins); setLeft(a.backupsLeft); }, () => setLogins([])); }, [on]);

  const go = (job) => async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await job(); } catch (err) { setError(err.message); } setBusy(false); };
  const reset = (to = "") => { setPassword(""); setCode(""); setError(""); setStep(to); };
  const pass = <label>Your password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required maxLength={128} autoFocus /></label>;
  const num = <label>{step === "off" ? "Code from the app, or a backup code" : "6-digit code from the app"}<input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" required maxLength={20} /></label>;

  return (
    <>
      <div className="sec-row">
        <div><b>Two-step login {on && <span className="sec-on">On</span>}</b><small>{on ? `After your password, a code from your phone is needed. Backup codes left: ${left}.` : "Even someone who knows your password cannot get in without your phone. Works with Google Authenticator and similar apps."}</small></div>
        {!step && <button className={on ? "btn-o" : "btn-p"} onClick={() => reset(on ? "off" : "password")}>{on ? "Turn off" : "Turn on"}</button>}
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {step === "password" && <form className="auth-form" onSubmit={go(async () => { setSetup(await twoStep.start(password)); reset("scan"); })}>{pass}<button className="btn-p auth-submit" disabled={busy}>Next</button></form>}
      {step === "scan" && setup && (
        <form className="auth-form" onSubmit={go(async () => { const r = await twoStep.enable(code); setBackups(r.backups); reset("backups"); setOn(true); refreshMe(); })}>
          <p className="sec-step">Scan this with your authenticator app. On this phone already? <a href={setup.url}>Open the app</a>, or type the key <code>{setup.secret.match(/.{4}/g).join(" ")}</code></p>
          <Qr text={setup.url} />{num}<button className="btn-p auth-submit" disabled={busy}>Turn on</button>
        </form>
      )}
      {step === "backups" && (
        <div className="auth-form">
          <p className="sec-step"><b>Two-step login is on.</b> Save these backup codes somewhere safe. Each works once if you lose your phone. They are shown only now.</p>
          <pre className="codes">{backups.join("\n")}</pre>
          <button className="btn-p auth-submit" onClick={() => reset()}>I have saved them</button>
        </div>
      )}
      {step === "off" && <form className="auth-form" onSubmit={go(async () => { await twoStep.disable(password, code); reset(); setOn(false); refreshMe(); })}>{pass}{num}<button className="btn-o sec-danger" disabled={busy}>Turn off two-step login</button></form>}

      <div className="sec-row sec-list">
        <div><b>Recent logins</b><small>Something you don't recognise? Change your password: it logs out every other device.</small>
          <ul>{(logins || []).slice(0, 5).map((l, i) => <li key={i}>{l.device}<span>{new Date(l.at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></li>)}{logins && !logins.length && <li>Shown from your next login.</li>}</ul>
        </div>
      </div>
    </>
  );
}
