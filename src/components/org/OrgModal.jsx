import { useState } from "react";
import { pendingJoin } from "../../utils/auth.js";
import { orgCall } from "../../utils/org.js";

/** Join an organisation with a code, or see and leave the current one. */
export default function OrgModal({ org, onClose, onChange, startCode = "" }) {
  const [code, setCode] = useState(startCode);
  const [found, setFound] = useState(null);
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState({ busy: false, error: "" });
  const close = () => { pendingJoin.clear(); onClose(); };
  async function run(job) {
    setState({ busy: true, error: "" });
    try { await job(); setState({ busy: false, error: "" }); } catch (e) { setState({ busy: false, error: e.message }); }
  }
  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="org-title">
        <button className="modal-close" onClick={close} aria-label="Close">✕</button>
        {org ? (
          <>
            <h4 id="org-title">{org.name}</h4>
            <p className="auth-sub">Admin: {org.adminName}. They see your weekly totals: time, sessions, subjects, number of tasks and distractions.</p>
            <button className="btn-o sec-danger auth-submit" disabled={state.busy} onClick={() => run(async () => { await orgCall("/leave", {}); await onChange(); close(); })}>Leave this organisation</button>
          </>
        ) : !found ? (
          <form className="auth-form" onSubmit={(e) => { e.preventDefault(); run(async () => setFound(await orgCall("/peek", { code }))); }}>
            <h4 id="org-title">Join your organisation</h4>
            <label>Code from your admin<input className="code-input" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" required maxLength={12} /></label>
            <button className="btn-p auth-submit" disabled={state.busy}>Find</button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await orgCall("/join", { code, agree }); await onChange(); close(); }); }}>
            <h4 id="org-title">Join {found.name}?</h4>
            <p className="auth-sub">Admin: {found.adminName}</p>
            <div className="see">
              <div><b>The admin will see</b><ul><li>Focus time and sessions per day</li><li>Subjects and their time</li><li>How many tasks are done and open</li><li>How many distractions were noticed</li></ul></div>
              <div><b>The admin will never see</b><ul><li>Camera or photos</li><li>Text of tasks and notes</li><li>AI chats and files</li><li>Anything from before the day you join</li></ul></div>
            </div>
            <label className="tick"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required /><span>I agree to share these totals. I can leave any time.{found.kind === "education" ? " If I am under 18, my parent has agreed too." : ""}</span></label>
            <button className="btn-p auth-submit" disabled={state.busy}>Join</button>
          </form>
        )}
        {state.error && <div className="auth-error" role="alert">{state.error}</div>}
      </div>
    </div>
  );
}
