import { useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { STARTER, SUBJ_COLORS } from "../../utils/constants.js";
import { useMode } from "../../utils/mode.js";

/** One short setup on first use: hours a day and what they are spent on. */
export default function Onboarding({ onComplete }) {
  const { setDailyGoalHrs, saveSubjects } = useApp();
  const [mode] = useMode(), office = mode === "office";
  const [goal, setGoal] = useState(4), [list, setList] = useState(() => STARTER[mode]), [text, setText] = useState("");
  const add = () => { const name = text.trim(); if (!name) return; setList((l) => [...l, { id: Date.now(), name, color: SUBJ_COLORS[l.length % SUBJ_COLORS.length], target: 10, manualHours: 0 }]); setText(""); };
  return (
    <div className="modal-bg" style={{ zIndex: 500 }}>
      <form className="modal auth-modal setup" role="dialog" aria-modal="true" aria-labelledby="setup-title" onSubmit={(e) => { e.preventDefault(); setDailyGoalHrs(goal); saveSubjects(list); onComplete(); }}>
        <h4 id="setup-title">Set up your day</h4>
        <b>{office ? "Focused hours a day" : "Study hours a day"}</b>
        <div className="chips">{[1, 2, 3, 4, 6, 8].map((h) => <button type="button" key={h} className={goal === h ? "on" : ""} aria-pressed={goal === h} onClick={() => setGoal(h)}>{h}h</button>)}</div>
        <b>{office ? "What you work on" : "Your subjects"}</b>
        <div className="chips">{list.map((s) => <button type="button" key={s.id} onClick={() => setList((l) => l.filter((x) => x.id !== s.id))} aria-label={`Remove ${s.name}`}>{s.name} ✕</button>)}</div>
        <div className="add"><input value={text} maxLength={40} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder={office ? "Add an area" : "Add a subject"} aria-label={office ? "Add an area" : "Add a subject"} /><button type="button" className="btn-o" onClick={add}>Add</button></div>
        <button className="btn-p auth-submit">Start</button>
      </form>
    </div>
  );
}
