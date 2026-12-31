import { useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { canRecord } from "../../hooks/useRoundNotes.js";
import { asText, notesLang } from "../../utils/roundNotes.js";
import { fmtTime } from "../../utils/helpers.js";
import Icon from "../common/Icon.jsx";

const LANGS = [["en", "English"], ["hi", "Hindi"], ["hinglish", "Hinglish"]];

/** Say what you studied; it is kept as notes in points. */
export default function RoundNotes({ rec }) {
  const { phase, secs, loud, error, list, openId, setOpenId, start, end, cancel, retry, remove } = rec;
  const { subjects } = useApp();
  const [lang, setLang] = useState(notesLang), [copied, setCopied] = useState(0), [sure, setSure] = useState(0);
  const pick = (l) => { setLang(l); try { localStorage.setItem("ark:lang", l); } catch {} };
  const copy = async (n) => { try { await navigator.clipboard.writeText(asText(n.notes)); setCopied(n.id); setTimeout(() => setCopied(0), 2000); } catch {} };

  return (
    <section className="sc round-notes" aria-label="Notes by voice">
      <h4>Notes by voice</h4>
      {!canRecord() ? <p className="voice-hint">This browser cannot record sound. Try Chrome.</p> : phase === "on" ? (
        <>
          <div className="rn-live"><i style={{ "--l": Math.min(1, loud * 2.5) }} aria-hidden="true" /><b>{fmtTime(secs)}</b><span role="status">Listening. Say what you studied.</span></div>
          <div className="rn-acts"><button className="btn-p" onClick={end}>End and make notes</button><button className="btn-o" onClick={cancel}>Cancel</button></div>
          <p className="voice-hint">Keep this screen on. You can open other pages of ArkMaester meanwhile.</p>
        </>
      ) : phase === "working" ? (
        <>
          <p className="rn-state" role="status">Writing your notes…</p>
          <div className="rn-acts"><button className="btn-o" onClick={cancel}>Cancel</button></div>
        </>
      ) : phase === "failed" ? (
        <>
          <div className="ab warn" role="alert">{error}</div>
          <p className="voice-hint">Your recording is still here. Do not close the page.</p>
          <div className="rn-acts"><button className="btn-p" onClick={retry}>Try again</button><button className="btn-o" onClick={cancel}>Throw away</button></div>
        </>
      ) : (
        <>
          <p className="voice-hint">Press start and say what you studied, during the round or after it. AI sorts it into points and saves it here.</p>
          <div className="voice-lang" role="group" aria-label="Language of the notes">{LANGS.map(([id, l]) => <button key={id} className={`mb${lang === id ? " active" : ""}`} aria-pressed={lang === id} onClick={() => pick(id)}>{l}</button>)}</div>
          <div className="rn-acts"><button className="btn-p" onClick={start}><Icon name="mic" size={18} /> <span>Start speaking</span></button></div>
          {error && <div className="ab warn" role="alert">{error}</div>}
        </>
      )}

      {[...list].reverse().map((n) => {
        const subj = subjects.find((s) => s.id === n.subjId), d = new Date(n.ts);
        return (
          <details key={n.id} className="rn-note" open={openId === n.id} onToggle={(e) => { if (e.currentTarget.open) setOpenId(n.id); else if (openId === n.id) setOpenId(null); }}>
            <summary><b translate="no">{n.notes.title}</b><small>{d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, {`${n.mins} min`}{subj ? `, ${subj.name}` : ""}</small></summary>
            {n.notes.sections.map((s, i) => <div key={i} translate="no"><h5>{s.h}</h5><ul>{s.points.map((p, j) => <li key={j}>{p}</li>)}</ul></div>)}
            {n.notes.check?.length > 0 && <div className="rn-check"><h5>Check in the book</h5><ul translate="no">{n.notes.check.map((p, j) => <li key={j}>{p}</li>)}</ul></div>}
            <div className="rn-acts"><button className="btn-o" onClick={() => copy(n)}>{copied === n.id ? "Copied" : "Copy"}</button><button className="btn-o" onClick={() => (sure === n.id ? remove(n.id) : setSure(n.id))}>{sure === n.id ? "Delete for good?" : "Delete"}</button></div>
          </details>
        );
      })}
    </section>
  );
}
