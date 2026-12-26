import { memo, useCallback, useEffect, useState } from "react";
import { dropSources, keepSource } from "../../utils/source.js";
import { useMode, loadList, saveList } from "../../utils/mode.js";
import EnginePanel from "./EnginePanel.jsx";
import { StudentResult, OfficeResult, MeetingResult } from "./Results.jsx";

const STORE = { material: "engine_results", meeting: "meeting_results" };

// kind="material": Study Material Engine (student) / Document Reader (office)
// kind="meeting":  Meeting to Tasks (office)
export default memo(EnginePage);   // the timer redraws the app every second; this page is heavy and must not go along
function EnginePage({ kind = "material" }) {
  const [mode, , M] = useMode();
  const key = STORE[kind] + "_" + (kind === "meeting" ? "office" : mode);
  const [saved, setSaved] = useState(() => loadList(key));
  const [openId, setOpenId] = useState(() => loadList(key)[0]?.id ?? null);

  const add = ({ material, ...item }) => {
    const next = [item, ...saved].slice(0, 12);
    setSaved(next); saveList(key, next); setOpenId(item.id);
    if (kind === "material" && mode === "student" && material) keepSource(item.id, material);
  };
  const change = useCallback((id, result) => setSaved((all) => {
    const next = all.map((s) => (s.id === id ? { ...s, result: { ...s.result, ...result } } : s));
    saveList(key, next); return next;
  }), [key]);
  useEffect(() => { if (mode === "student" && kind === "material") dropSources(saved.map((s) => s.id)); }, [saved, mode, kind]);
  const remove = (id) => {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next); saveList(key, next);
    if (openId === id) setOpenId(next[0]?.id ?? null);
  };
  const open = saved.find((s) => s.id === openId);

  const meeting = kind === "meeting";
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

      <EnginePanel
        kind={kind}
        mode={meeting ? "office" : mode}
        accept={meeting ? "audio/*,.m4a,.mp3,.wav" : "application/pdf,image/*"}
        hint={meeting ? "Audio up to ~3 MB (about 3–5 minutes), or paste the notes below" : "PDF or photos of the pages, up to 20 files"}
        allowText
        textPlaceholder={meeting ? "Or paste meeting notes / WhatsApp discussion here…" : mode === "student" ? "Or paste the chapter text here…" : "Or paste the document text here…"}
        buttonLabel={meeting ? "Get tasks" : mode === "office" ? "Read document" : "Make study material"}
        onResult={add}
      />

      {saved.length > 0 && (
        <div className="suite-saved">
          {saved.map((s) => (
            <button key={s.id} className={`saved-pill${s.id === openId ? " on" : ""}`} onClick={() => setOpenId(s.id)}>
              {s.result?.title || "Untitled"}
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="suite-card result">
          <div className="res-head">
            <div>
              <h3>{open.result?.title || "Result"}</h3>
              <div className="suite-muted">{open.source} · {new Date(open.createdAt || open.id).toLocaleString()}</div>
            </div>
            <button className="btn-ghost suite-mini" onClick={() => remove(open.id)} aria-label="Delete result">Delete</button>
          </div>
          {meeting ? <MeetingResult r={open.result} /> : open.mode === "office" ? <OfficeResult r={open.result} /> : <StudentResult key={open.id} id={open.id} lang={open.lang} r={open.result} onChange={change} />}
        </div>
      )}

      {!saved.length && (
        <div className="suite-empty">
          {meeting ? "Your meeting summaries will appear here." : mode === "office" ? "Your document summaries will appear here." : "Your notes, mind maps and practice questions will appear here."}
        </div>
      )}
    </div>
  );
}
