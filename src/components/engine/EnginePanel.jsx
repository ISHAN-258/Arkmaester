import Icon from "../common/Icon.jsx";
import { uiLang } from "../../i18n/lang.js";
import { useRef, useState } from "react";
import { MAX_PAGES, prepareFiles, callEngine } from "../../utils/upload.js";

const STEPS = ["Reading pages…", "Checking unclear pages…", "Writing notes…", "Making questions…", "Putting it together…"];

// Upload / paste box shared by the Study Engine, Doc Reader and Meeting to Tasks.
export default function EnginePanel({ kind, mode, accept, head, hint, allowText, textPlaceholder, buttonLabel, onResult, left = null, onLimit, onClose }) {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [text, setText] = useState("");
  const [lang, setLang] = useState(() => { try { return localStorage.getItem("ark:lang") || uiLang(); } catch { return "en"; } });
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false), [typing, setTyping] = useState(false);

  const pickLang = (l) => { setLang(l); try { localStorage.setItem("ark:lang", l); } catch {} };
  const addFiles = (list) => {
    const picked = [...list];                              // copy now: the file box is emptied right after this, and React may run the line below later
    setErr(""); setFiles((f) => [...f, ...picked].slice(0, MAX_PAGES));
  };

  async function run() {
    setErr("");
    if (!files.length && !text.trim()) { setErr(allowText ? "Upload a file or paste the text first." : "Upload a PDF or photos first."); return; }
    setBusy(true); setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 3500);
    try {
      const { parts, text: pdfText } = await prepareFiles(files);
      const allText = [pdfText, text.trim()].filter(Boolean).join("\n\n");
      const material = { files: parts.map(({ mime, data }) => ({ mime, data })), text: allText };
      const out = await callEngine({ kind, mode, lang, ...material });
      onResult({ ...out, material, id: Date.now(), source: files.map((f) => f.name).join(", ") || "Pasted text" });
      setFiles([]); setText("");
    } catch (e) {
      if (e.limit) onLimit?.(); setErr(e.message || "The server did not answer. Wait a minute and try again.");
    } finally {
      clearInterval(timer); setBusy(false);
    }
  }

  return (
    <div className="suite-card engine-panel" data-busy={busy}>
      <div
        className={`drop${drag ? " over" : ""}`}
        onClick={() => !busy && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) addFiles(e.dataTransfer.files); }}
        role="button" tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}
      >
        <h2 className="drop-title">{head}</h2>
        <p>{hint}</p>
        <b className="btn-o"><Icon name="upload" size={18} /> <span>{files.length ? "Add more" : "Choose files"}</span></b>
        <input ref={inputRef} type="file" multiple accept={accept} hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {files.length > 0 && (
        <div className="chips">
          {files.map((f, i) => (
            <span key={i} className="chip">
              {f.name.length > 28 ? f.name.slice(0, 26) + "…" : f.name}
              <button aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
        </div>
      )}

      {allowText && !typing && !text && <button className="link" onClick={() => setTyping(true)}>Paste text instead</button>}
      {allowText && (typing || !!text) && (
        <textarea autoFocus className="suite-text" rows={5} placeholder={textPlaceholder} value={text} onChange={(e) => setText(e.target.value)} maxLength={60000} />
      )}

      <div className="engine-row">
        <div className="seg" role="group" aria-label="Output language">
          {[["en", "English"], ["hi", "हिंदी"], ["hinglish", "Hinglish"]].map(([id, l]) => (
            <button key={id} className={lang === id ? "on" : ""} onClick={() => pickLang(id)}>{l}</button>
          ))}
        </div>
        <button className="btn-p" onClick={run} disabled={busy || left?.left === 0}>{busy ? STEPS[step] : buttonLabel}</button>{onClose && !busy && <button className="btn-o" onClick={onClose}>Cancel</button>}
      </div>
      {left && !busy && <p className="suite-muted left-today">{left.left === 0 ? "No new notes left today. The next ones after midnight." : `${left.left} of ${left.of} left today`}</p>}
      {busy && <div className="engine-progress"><span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>}
      {err && <div className="ab bad" style={{ marginTop: ".8rem" }}>{err}</div>}
    </div>
  );
}
