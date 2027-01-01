import { memo, useCallback, useEffect, useState } from "react";
import { dropSources, keepSource } from "../../utils/source.js";
import { useMode } from "../../utils/mode.js";
import { loadNotes, notesHere, notesKey, saveNotes, trim } from "../../utils/notes.js";
import { notesLeft } from "../../utils/upload.js";
import { used } from "../../utils/usage.js";
import EnginePanel from "./EnginePanel.jsx";
import { StudentResult, OfficeResult, MeetingResult } from "./Results.jsx";

// kind="material": Study Material Engine (student) / Document Reader (office)
// kind="meeting":  Meeting to Tasks (office)
export default memo(EnginePage);   // the timer redraws the app every second; this page is heavy and must not go along
function EnginePage({ kind = "material" }) {
  const [mode, , M] = useMode();
  const key = notesKey(kind, mode);
  const [saved, setSaved] = useState(() => notesHere(key));
  const [openId, setOpenId] = useState(() => notesHere(key)[0]?.id ?? null);
  useEffect(() => { let on = true; loadNotes(key).then((l) => { if (!on) return; setSaved((now) => trim([...now.filter((n) => !l.some((x) => x.id === n.id) && n.id > Date.now() - 6e5), ...l])); setOpenId((id) => id ?? l[0]?.id ?? null); }); return () => { on = false; }; }, [key]);

  const add = ({ material, ...item }) => {
    setSaved((all) => { const next = trim([item, ...all]); void saveNotes(key, all, next); return next; }); setOpenId(item.id); setForm(false); used("notes_made"); if (kind === "material") setLeft((l) => (l && Number.isInteger(item.left) ? { ...l, left: item.left } : l));
    if (kind === "material" && mode === "student" && material) keepSource(item.id, material);
  };
  const change = useCallback((id, result) => setSaved((all) => {
    const next = all.map((s) => (s.id === id ? { ...s, result: { ...s.result, ...result } } : s));
    void saveNotes(key, all, next); return next;
  }), [key]);
  useEffect(() => { if (mode === "student" && kind === "material") if (saved.length) dropSources(saved.map((s) => s.id)); }, [saved, mode, kind]);
  const remove = (id) => {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next); void saveNotes(key, saved, next);
    if (openId === id) setOpenId(next[0]?.id ?? null);
  };
  const open = saved.find((s) => s.id === openId);

  const [form, setForm] = useState(false), [left, setLeft] = useState(null), count = useCallback(() => { notesLeft().then((l) => l && setLeft(l)); }, []);
  const meeting = kind === "meeting";
  useEffect(() => { if (!meeting) count(); }, [meeting, count]);
  const title = meeting ? "AI Meeting to Tasks" : M.engineTitle;
  const sub = meeting
    ? "Upload the meeting recording or paste the notes. Get the decisions and a task list with owners and deadlines — no more meetings that end without a next step."
    : M.engineSub;

  return (
    <div className="page suite-page">
      <div className="page-header">
        <h2 className="page-title">{title}</h2>
        <p className="page-sub">{sub}</p>
      </div>

      <div className={`desk-cols${saved.length ? " has" : ""}`}>
      <div className="desk-side">
        {saved.length > 0 && !form && <button className="btn-p" onClick={() => setForm(true)}>{meeting ? "New meeting" : mode === "office" ? "New document" : "New chapter"}</button>}
        {(form || !saved.length) && <EnginePanel
          kind={kind}
          mode={meeting ? "office" : mode}
          accept={meeting ? "audio/*,.m4a,.mp3,.wav" : "application/pdf,image/*"}
          hint={meeting ? "Audio up to ~3 MB (about 3–5 minutes), or paste the notes below" : "PDF, scan or photos of the pages. Up to 20 pages at once."}
          allowText
          textPlaceholder={meeting ? "Or paste meeting notes / WhatsApp discussion here…" : mode === "student" ? "Or paste the chapter text here…" : "Or paste the document text here…"}
          buttonLabel={meeting ? "Get tasks" : mode === "office" ? "Read document" : "Make study material"}
          onResult={add} left={meeting ? null : left} onLimit={count} onClose={saved.length ? () => setForm(false) : null}
        />}
        {!meeting && left && !form && saved.length > 0 && <p className="suite-muted left-today">{left.left === 0 ? "No new notes left today. The next ones after midnight." : `${left.left} of ${left.of} left today`}</p>}
        {saved.length > 0 && <ul className="lines notes-index">{saved.map((s) => <li key={s.id}><button className={s.id === openId ? "on" : ""} aria-current={s.id === openId || undefined} onClick={() => setOpenId(s.id)}><span translate="no">{s.result?.title || "Untitled"}</span><small>{new Date(s.createdAt || s.id).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small></button></li>)}</ul>}
      </div>

      {open && (
        <article className="result">
          <div className="res-head">
            <div>
              <h3>{open.result?.title || "Result"}</h3>
              <div className="suite-muted">{[open.source, new Date(open.createdAt || open.id).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(", ")}</div>
            </div>
            <button className="btn-ghost suite-mini" onClick={() => remove(open.id)} aria-label="Delete result">Delete</button>
          </div>
          {meeting ? <MeetingResult r={open.result} /> : open.mode === "office" ? <OfficeResult r={open.result} /> : <StudentResult key={open.id} id={open.id} lang={open.lang} r={open.result} onChange={change} />}
        </article>
      )}

      {!saved.length && (
        <div className="suite-empty">
          {meeting ? "Your meeting summaries will appear here." : mode === "office" ? "Your document summaries will appear here." : "Your notes, mind maps and practice questions will appear here."}
        </div>
      )}
      </div>
    </div>
  );
}
