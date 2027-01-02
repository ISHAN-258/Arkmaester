import { useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { getAuthUser } from "../../utils/auth.js";
import { useMode } from "../../utils/mode.js";
import { isHandheld } from "../../utils/device.js";
import { fmtTime, toDateStr } from "../../utils/helpers.js";
import { dueLabel } from "../../utils/voicePlan.js";
import { sortTasksSmart } from "../../utils/planner.js";
import UserCount from "../common/UserCount.jsx";
import Ruler from "../common/Ruler.jsx";
import { DayScale } from "../common/DayScale.jsx";
import Feedback from "./Feedback.jsx";
import { examPlan, daysTo, nextExam } from "../../utils/exam.js";
import { inDays } from "../planner/ExamCard.jsx";
import LaptopOnly from "../common/LaptopOnly.jsx";
import { uiLang } from "../../i18n/lang.js";
import Reviews from "../landing/Reviews.jsx";
import AdminBar from "./AdminBar.jsx";

const ago = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Today's page: one thing to begin with, the day's hours on a ruler, and the list. */
export default function HomePage({ org, onOpenHelp, timerState }) {
  const { setPage, tasks, togTask, addTask, subjects, setActiveSubjId, todayStudiedHrs, dailyGoalHrs, setDailyGoalHrs, sessionLog, exams, saveExam, weak, pomoMins } = useApp();
  const [mode] = useMode(), office = mode === "office", [line, setLine] = useState("");
  const exam = nextExam(exams), topics = exam ? examPlan(exam)[0]?.learn || [] : [];
  const h = new Date().getHours(), hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening", name = (getAuthUser()?.name || "").split(" ")[0];
  const [next, ...rest] = sortTasksSmart(tasks).filter((t) => !t.done), shown = rest.slice(0, 5);
  const begin = () => { if (next?.subjId && subjects.some((s) => s.id === next.subjId)) setActiveSubjId(next.subjId); setPage("study"); };
  const write = (e) => { e.preventDefault(); if (line.trim()) { addTask(line.trim()); setLine(""); } };
  const tickTopic = (id) => saveExam({ ...exam, topics: exam.topics.map((t) => (t.id === id ? { ...t, done: toDateStr(new Date()) } : t)) });
  const { running, tl, total, mode: kind } = timerState, focusing = kind === "focus" && tl < total, live = focusing ? (total - tl) / 60 : 0;
  const date = new Date().toLocaleDateString(uiLang() === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="page home">
      <p className="home-hi"><span>{`${hello}${name ? `, ${name}` : ""}`}</span><span translate="no">{date}</span></p>
      <AdminBar />
      {org?.notices?.length > 0 && <section className="home-notes"><h3>{`From ${org.name}`}</h3>{org.notices.slice(0, 3).map((n) => <p key={n.id}>{n.text}<small>{ago(n.at)}</small></p>)}</section>}

      <section className="now">
        {focusing ? <h1 className="now-clock" translate="no">{fmtTime(tl)}</h1> : next ? <h1 translate="no">{next.text}</h1> : <h1>{office ? "What needs your head first?" : "What will you study first?"}</h1>}
        <div className="now-acts">
          {focusing ? <button className="btn-p" onClick={() => setPage("study")}>{running ? "Open the timer" : "Go on with the round"}</button> : <button className="btn-p" onClick={begin}>{`Start ${pomoMins.focus} minutes`}</button>}
          {next && !focusing && <button className="btn-o" onClick={() => togTask(next.id)}>It is done</button>}
          {!focusing && next?.dueDate && <span>{dueLabel(next.dueDate)}</span>}
        </div>
      </section>

      <section className="day-goal">
        <p><b>{`${(todayStudiedHrs + live / 60).toFixed(1)}h`}</b> <span>of</span> <select className="goal-pick" aria-label="Hours a day" value={dailyGoalHrs} onChange={(e) => setDailyGoalHrs(+e.target.value)}>{[...new Set([dailyGoalHrs, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x}h</option>)}</select> <span>today</span></p>
        <DayScale log={sessionLog} live={live} />
      </section>

      <div className="home-cols">
        <section>
          <div className="home-head"><h2>{rest.length || !next ? "On the list" : "Nothing else on the list"}</h2><button className="link" onClick={() => setPage("planner")}>{rest.length > shown.length ? `All ${rest.length + 1} tasks` : "Open Planner"}</button></div>
          <ul className="lines">
            {shown.map((t) => <li key={t.id}><label><input type="checkbox" checked={false} onChange={() => togTask(t.id)} /><span translate="no">{t.text}</span></label>{t.dueDate && <small>{dueLabel(t.dueDate)}</small>}</li>)}
            <li><form onSubmit={write}><input value={line} onChange={(e) => setLine(e.target.value)} maxLength={200} placeholder="Write the next task here" aria-label="Add a task" />{line.trim() && <button className="link">Add</button>}</form></li>
          </ul>
        </section>
        <section>
          {exam ? <>
            <div className="home-head"><h2><span translate="no">{exam.name}</span> {inDays(daysTo(exam.date))}</h2><button className="link" onClick={() => setPage("planner")}>Show the plan</button></div>
            {exam.topics.length > 0 && <Ruler value={exam.topics.filter((t) => t.done).length} max={exam.topics.length} big={exam.topics.length > 30 ? 10 : exam.topics.length > 8 ? 5 : 1} label="Topics done" tone="ink" />}
            <ul className="lines">{topics.slice(0, 4).map((t) => <li key={t.id}><label><input type="checkbox" checked={false} onChange={() => tickTopic(t.id)} /><span translate="no">{t.t}</span></label></li>)}{!topics.length && <li><span>Nothing new for today. Revise a little.</span></li>}{weak[0] && <li><button onClick={() => setPage("revise")}><span translate="no">{weak[0].ch}</span></button><small>{`${weak[0].pct}% right`}</small></li>}</ul>
          </> : <>
            <div className="home-head"><h2>{office ? "No deadline yet" : "No exam yet"}</h2></div>
            <p className="suite-muted">Give the date and the syllabus, get a plan for every day.</p>
            <button className="link" onClick={() => setPage("planner")}>Add an exam</button>
          </>}
        </section>
      </div>

      {isHandheld() && <details className="home-fold"><summary>Only on a laptop</summary><LaptopOnly share /></details>}
      <Feedback />
      <details className="home-fold"><summary>What people say about it</summary><Reviews /></details>
      <UserCount />
      <footer className="home-foot"><button className="link" onClick={onOpenHelp}>How it works</button><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="https://ishantripathi.in/contact.html" target="_blank" rel="noopener noreferrer">Contact</a><a href="https://ishantripathi.in" target="_blank" rel="noopener noreferrer" title="Ishan Tripathi" translate="no"><svg viewBox="3 5 42 40" width="15" height="14" fill="currentColor" aria-hidden="true"><path d="M3 5h42v9H28.5v31h-9V14H3z"/><path d="M3 20h9v25H3z"/></svg> An Ishan build</a><span>Version {__BUILD__}</span></footer>
    </div>
  );
}
