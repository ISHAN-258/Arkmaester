import Mark from "../common/Mark.jsx";
import { useState } from "react";
import { resetPassword } from "../../utils/auth.js";

export default function ResetPassword({ token, onDone }) {
  const [password, setPassword] = useState(""), [state, setState] = useState({ busy: false, error: "", ok: false });
  async function submit(e) {
    e.preventDefault(); setState({ busy: true, error: "", ok: false });
    try { await resetPassword(token, password); setState({ busy: false, error: "", ok: true }); }
    catch (err) { setState({ busy: false, error: err.message, ok: false }); }
  }
  return (
    <div className="welcome"><div className="welcome-in">
      <div className="welcome-brand"><Mark size={34} />ARKMaester</div>
      {state.ok ? <><h1>Password changed</h1><p>Every device has been logged out. Log in with the new password.</p><button className="btn-p auth-submit" onClick={onDone}>Continue</button></> : (
        <form className="auth-form" onSubmit={submit}>
          <h1>Choose a new password</h1>
          <label>New password<input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} maxLength={128} autoFocus /></label>
          <small className="auth-hint">At least 10 characters; three or four unrelated words work well.</small>
          {state.error && <div className="auth-error" role="alert">{state.error}</div>}
          <button className="btn-p auth-submit" disabled={state.busy}>Save password</button>
        </form>
      )}
    </div></div>
  );
}
