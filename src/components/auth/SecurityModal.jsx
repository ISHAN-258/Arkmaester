import { useState } from "react";
import { changePassword, deleteAccount, downloadMyData, logOut } from "../../utils/auth.js";
import TwoStep from "./TwoStep.jsx";

export default function SecurityModal({ onClose }) {
  const [now, setNow] = useState("");
  const [next, setNext] = useState("");
  const [del, setDel] = useState(null);                 // null = closed, string = typed password
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ ok: true, text: "" });

  async function run(job, done) {
    setBusy(true); setMsg({ ok: true, text: "" });
    try { await job(); if (done) setMsg({ ok: true, text: done }); else window.location.reload(); }
    catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  }

  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="sec-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h4 id="sec-title">Security and data</h4>
        {msg.text && <div className={msg.ok ? "sec-ok" : "auth-error"} role="status">{msg.text}</div>}

        <form className="auth-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await changePassword(now, next); setNow(""); setNext(""); }, "Password changed. Every other device has been logged out."); }}>
          <label>Current password
            <input type="password" autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} required maxLength={128} />
          </label>
          <label>New password
            <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={10} maxLength={128} />
          </label>
          <button className="btn-p auth-submit" disabled={busy}>Change password</button>
        </form>

        <TwoStep />
        <div className="sec-row">
          <div><b>Log out everywhere</b><small>Lost a phone or used a shared computer? This ends every login, including this one.</small></div>
          <button className="btn-o" disabled={busy} onClick={() => run(() => logOut({ everywhere: true }))}>Log out all</button>
        </div>
        <div className="sec-row">
          <div><b>Download my data</b><small>Everything saved in your account, as one file.</small></div>
          <button className="btn-o" disabled={busy} onClick={() => run(downloadMyData, "Your data has been downloaded.")}>Download</button>
        </div>
        <div className="sec-row">
          <div><b>Delete account</b><small>Removes your account, tasks and sessions for good.</small></div>
          {del === null && <button className="btn-o sec-danger" onClick={() => setDel("")}>Delete</button>}
        </div>
        {del !== null && (
          <form className="auth-form" onSubmit={(e) => { e.preventDefault(); run(() => deleteAccount(del)); }}>
            <label>Type your password to delete everything
              <input type="password" autoComplete="current-password" value={del} onChange={(e) => setDel(e.target.value)} required maxLength={128} autoFocus />
            </label>
            <div style={{ display: "flex", gap: ".6rem" }}>
              <button type="button" className="btn-o" onClick={() => setDel(null)}>Keep my account</button>
              <button className="btn-o sec-danger" disabled={busy}>Delete for good</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
