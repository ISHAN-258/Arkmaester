import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { daysTo, examPlan, readTopics, tooMuch } from "../../utils/exam.js";
import { toDateStr } from "../../utils/helpers.js";
import Reminders from "../common/Reminders.jsx";

export const inDays = (n) => (n < 0 ? "is over" : n === 0 ? "is today" : n === 1 ? "is tomorrow" : `in ${n} days`);
const dayName = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

function ExamForm({ exam, onSave, onCancel }) {
  const [name, setName] = useState(exam?.name || ""), [date, setDate] = useState(exam?.date || ""), [text, setText] = useState(""), [err, setErr] = useState("");
  const found = useMemo(() => readTopics(text), [text]);
  const submit = (e) => {
    e.preventDefault(); if (!exam && !found.length) return setErr("Write at least one topic from your syllabus.");
    const have = new Set((exam?.topics || []).map((t) => t.t.toLowerCase()));
    onSave({ ...(exam || { id: Date.now() }), name: name.trim(), date, topics: [...(exam?.topics || []), ...found.filter((t) => !have.has(t.t.toLowerCase()))].slice(0, 200) });
  };
  return (
    <form className="exam-form" onSubmit={submit}>
      <label>Exam<input className="ti" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="e.g. Maths final" /></label>
      <label>Date<input className="ti" type="date" value={date} min={toDateStr(new Date())} onChange={(e) => setDate(e.target.value)} required /></label>
      <label>{exam ? "Add topics" : "Syllabus"}<textarea className="ti" rows={5} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }} placeholder={"One topic per line, or with commas:\nTrigonometry\nCalculus\nVectors"} /></label>
      {found.length > 0 && <p className="suite-muted">{found.length} topics found</p>}
      {err && <div className="ab bad" role="alert">{err}</div>}
      <div className="exam-acts"><button className="btn-p">{exam ? "Save" : "Make my plan"}</button>{onCancel && <button type="button" className="btn-o" onClick={onCancel}>Cancel</button>}</div>
    </form>
  );
}

function Exam({ exam }) {
  const { saveExam, removeExam, weak } = useApp(), [edit, setEdit] = useState(false), [all, setAll] = useState(false);
  const n = daysTo(exam.date), plan = useMemo(() => examPlan(exam), [exam]), today = plan[0], done = exam.topics.filter((t) => t.done).length, stamp = toDateStr(new Date());
  const tick = (id) => saveExam({ ...exam, topics: exam.topics.map((t) => (t.id === id ? { ...t, done: t.done ? "" : stamp } : t)) });
  const doneToday = exam.topics.filter((t) => t.done === stamp);
  if (edit) return <ExamForm exam={exam} onSave={(e) => { saveExam(e); setEdit(false); }} onCancel={() => setEdit(false)} />;
  return (
    <div className="exam">
      <div className="exam-head"><div><b translate="no">{exam.name}</b><span>{inDays(n)}</span></div><button className="link" onClick={() => setEdit(true)}>Edit</button></div>
      <div className="goal-bar" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={exam.topics.length} aria-label="Topics done"><i style={{ width: `${exam.topics.length ? (done / exam.topics.length) * 100 : 0}%` }} /></div>
      <p className="suite-muted">{done} of {exam.topics.length} topics done</p>
      {n <= 0 ? <button className="btn-o" onClick={() => removeExam(exam.id)}>Remove this exam</button> : (
        <>
          {tooMuch(plan) && <div className="ab warn">That is more than five topics a day. Start with the ones that carry the most marks.</div>}
          <h4>Today</h4>
          {[...doneToday, ...(today?.learn || [])].map((t) => <label key={t.id} className="exam-t"><input type="checkbox" checked={!!t.done} onChange={() => tick(t.id)} /><span translate="no" className={t.done ? "over" : ""}>{t.t}</span></label>)}
          {today && !today.learn.length && <p>{today.revise ? "Revision day: go through your flashcards and the topics below." : done === exam.topics.length ? "Every topic is done. Revise until the exam." : "Done for today. Well done!"}</p>}
          {weak.length > 0 && <p className="exam-weak">Also look again at: <span translate="no">{weak.slice(0, 2).map((w) => w.ch).join(", ")}</span></p>}
          <button className="link" onClick={() => setAll(!all)}>{all ? "Hide the plan" : "Show the whole plan"}</button>
          {all && <ol className="exam-plan">{plan.slice(1).map((d) => <li key={d.date}><b>{dayName(d.date)}</b><span>{d.learn.length ? <span translate="no">{d.learn.map((t) => t.t).join(", ")}</span> : d.revise ? "Revision" : "Free"}</span></li>)}
            {done > 0 && <li><b>Done</b><span translate="no">{exam.topics.filter((t) => t.done && t.done !== stamp).map((t) => <button key={t.id} className="link" onClick={() => tick(t.id)}>{t.t} ✕</button>)}</span></li>}</ol>}
          {all && <button className="btn-o" onClick={() => { if (window.confirm("Delete this exam and its plan?")) removeExam(exam.id); }}>Delete exam</button>}
        </>
      )}
    </div>
  );
}

export default function ExamCard() {
  const { exams, saveExam } = useApp(), [adding, setAdding] = useState(false);
  const list = [...exams].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="pc exam-card">
      <h3>Exams</h3>
      {list.length === 0 && !adding && <p className="suite-muted">Give the date and the syllabus. You get a plan for every day, and it changes by itself when you miss one.</p>}
      {list.map((e) => <Exam key={e.id} exam={e} />)}
      {adding || (list.length === 0 && adding) ? <ExamForm onSave={(e) => { saveExam(e); setAdding(false); }} onCancel={() => setAdding(false)} /> : <button className={list.length ? "btn-o" : "btn-p"} onClick={() => setAdding(true)}>Add an exam</button>}
      {list.length > 0 && <div className="exam-rem"><Reminders /></div>}
    </div>
  );
}
