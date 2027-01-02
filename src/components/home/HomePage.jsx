import { useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { getAuthUser } from "../../utils/auth.js";
import { useMode } from "../../utils/mode.js";
import { isHandheld } from "../../utils/device.js";
import { toDateStr } from "../../utils/helpers.js";
import { dueLabel } from "../../utils/voicePlan.js";
import { sortTasksSmart } from "../../utils/planner.js";
import UserCount from "../common/UserCount.jsx";
import Ruler from "../common/Ruler.jsx";
import Feedback from "./Feedback.jsx";
import { examPlan, daysTo, nextExam } from "../../utils/exam.js";
import { inDays } from "../planner/ExamCard.jsx";
import LaptopOnly from "../common/LaptopOnly.jsx";
import Reviews from "../landing/Reviews.jsx";
import AdminBar from "./AdminBar.jsx";

const ago = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Today's page: one thing to begin with, the day's hours on a ruler, and the list. */
export default function HomePage({ org, onOpenHelp }) {
  const { setPage, tasks, togTask, addTask, subjects, setActiveSubjId, todayStudiedHrs, dailyGoalHrs, setDailyGoalHrs, streak, sessionLog, exams, saveExam, weak, pomoMins } = useApp();
  const [mode] = useMode(), office = mode === "office", [line, setLine] = useState("");
  const exam = nextExam(exams), topics = exam ? examPlan(exam)[0]?.learn || [] : [];
  const h = new Date().getHours(), hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening", name = (getAuthUser()?.name || "").split(" ")[0];
  const [next, ...rest] = sortTasksSmart(tasks).filter((t) => !t.done), shown = rest.slice(0, 5);
  const begin = () => { if (next?.subjId && subjects.some((s) => s.id === next.subjId)) setActiveSubjId(next.subjId); setPage("study"); };
  const write = (e) => { e.preventDefault(); if (line.trim()) { addTask(line.trim()); setLine(""); } };
  const tickTopic = (id) => saveExam({ ...exam, topics: exam.topics.map((t) => (t.id === id ? { ...t, done: toDateStr(new Date()) } : t)) });
  const links = [
    ["engine", office ? "Read a document" : "Notes from a chapter"], office ? ["meeting", "Meeting to tasks"] : ["revise", "Revise flashcards"],
    ["planner", "Plan by voice"], ["tracker", isHandheld() ? "Keep the phone down" : "Focus tracker"], ["rank", "See your rank"],
  ];
  return (
    <div className="page home">
      <h1 className="home-hi">{hello}{name ? `, ${name}` : ""}</h1>
      <AdminBar />
      {org?.notices?.length > 0 && <section className="home-notes"><h3>{`From ${org.name}`}</h3>{org.notices.slice(0, 3).map((n) => <p key={n.id}>{n.text}<small>{ago(n.at)}</small></p>)}</section>}

      <section className="now">
        {next ? <h2 translate="no">{next.text}</h2> : <h2>{office ? "What needs your head first?" : "What will you study first?"}</h2>}
        <div className="now-acts">
          <button className="btn-p" onClick={begin}>{office ? "Start focused work" : "Start studying"}</button>
          {next && <button className="btn-o" onClick={() => togTask(next.id)}>It is done</button>}
          <span>{next?.dueDate ? dueLabel(next.dueDate) : sessionLog.length ? `${pomoMins.focus} minutes, then a break` : "Your first session is 25 minutes. Pick one thing and start."}</span>
        </div>
      </section>

      <section className="day-goal">
        <p><b>{`${todayStudiedHrs.toFixed(1)}h`}</b> <span>of</span> <select className="goal-pick" aria-label="Hours a day" value={dailyGoalHrs} onChange={(e) => setDailyGoalHrs(+e.target.value)}>{[...new Set([dailyGoalHrs, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x}h</option>)}</select> <span>today</span>{streak > 1 && <em>{`${streak} days in a row`}</em>}</p>
        <Ruler value={todayStudiedHrs} max={dailyGoalHrs} small={4} label="Today's goal" />
      </section>

      <div className="home-cols">
        <section>
          <div className="home-head"><h3>{rest.length || !next ? "On the list" : "Nothing else on the list"}</h3><button className="link" onClick={() => setPage("planner")}>{rest.length > shown.length ? `All ${rest.length + 1} tasks` : "Open Planner"}</button></div>
          <ul className="lines">
            {shown.map((t) => <li key={t.id}><label><input type="checkbox" checked={false} onChange={() => togTask(t.id)} /><span translate="no">{t.text}</span></label>{t.dueDate && <small>{dueLabel(t.dueDate)}</small>}</li>)}
            <li><form onSubmit={write}><input value={line} onChange={(e) => setLine(e.target.value)} maxLength={200} placeholder="Write the next task here" aria-label="Add a task" />{line.trim() && <button className="link">Add</button>}</form></li>
          </ul>
        </section>
        <section>
          {exam ? <>
            <div className="home-head"><h3><span translate="no">{exam.name}</span> {inDays(daysTo(exam.date))}</h3><button className="link" onClick={() => setPage("planner")}>Show the plan</button></div>
            <ul className="lines">{topics.slice(0, 4).map((t) => <li key={t.id}><label><input type="checkbox" checked={false} onChange={() => tickTopic(t.id)} /><span translate="no">{t.t}</span></label></li>)}{!topics.length && <li><span>Nothing new for today. Revise a little.</span></li>}{weak[0] && <li><button onClick={() => setPage("revise")}><span translate="no">{weak[0].ch}</span></button><small>{`${weak[0].pct}% right`}</small></li>}</ul>
          </> : <>
            <div className="home-head"><h3>{office ? "No deadline yet" : "No exam yet"}</h3></div>
            <p className="suite-muted">Give the date and the syllabus. You get a plan for every day, and it changes by itself when you miss one.</p>
            <button className="link" onClick={() => setPage("planner")}>Add an exam</button>
          </>}
        </section>
      </div>

      <nav className="home-links" aria-label="Open">{links.map(([id, label]) => <button key={id} data-guide={id} onClick={() => setPage(id)}>{label}</button>)}</nav>
      {isHandheld() && <details className="home-fold"><summary>Only on a laptop</summary><LaptopOnly share /></details>}
      <Feedback />
      <details className="home-fold"><summary>What people say about it</summary><Reviews /></details>
      <UserCount />
      <footer className="home-foot"><button className="link" onClick={onOpenHelp}>How it works</button><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="https://ishantripathi.in/contact.html" target="_blank" rel="noopener noreferrer">Contact</a><a href="https://ishantripathi.in" target="_blank" rel="noopener noreferrer" title="Ishan Tripathi" translate="no"><svg viewBox="3 5 42 40" width="15" height="14" fill="currentColor" aria-hidden="true"><path d="M3 5h42v9H28.5v31h-9V14H3z"/><path d="M3 20h9v25H3z"/></svg> An Ishan build</a><span>Version {__BUILD__}</span></footer>
    </div>
  );
}
