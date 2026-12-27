import { useRef, useState } from "react";
import { savePhoto } from "../../utils/auth.js";
import { smallPhoto } from "../../utils/photo.js";
import Avatar from "../common/Avatar.jsx";

export default function PhotoModal({ user, onChange, onClose }) {
  const input = useRef(null);
  const [draft, setDraft] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const pick = async (file) => { if (!file) return; setErr(""); try { setDraft(await smallPhoto(file)); } catch (e) { setErr(e.message); } };
  const save = async (image) => {
    setBusy(true); setErr("");
    try { onChange(await savePhoto(image)); onClose(); }
    catch (e) { setErr(e instanceof TypeError ? "No internet. Try again in a moment." : e.message); setBusy(false); }
  };
  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal auth-modal photo-modal" role="dialog" aria-modal="true" aria-labelledby="photo-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h4 id="photo-title">Profile photo</h4>
        {draft ? <span className="av big"><img src={draft} alt="The new photo" /></span> : <Avatar name={user.name} photo={user.photo} className="av big" />}
        <p className="suite-muted">Only you see it, unless you show it on the leaderboard.</p>
        {err && <div className="auth-error" role="alert">{err}</div>}
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
        <div className="photo-acts">
          {draft && <button className="btn-p" disabled={busy} onClick={() => save(draft)}>{busy ? "Saving…" : "Save photo"}</button>}
          <button className={draft ? "btn-o" : "btn-p"} disabled={busy} onClick={() => input.current.click()}>{draft || user.photo ? "Choose another" : "Choose a photo"}</button>
          {!draft && !!user.photo && <button className="btn-o" disabled={busy} onClick={() => save(null)}>Remove photo</button>}
        </div>
      </div>
    </div>
  );
}
