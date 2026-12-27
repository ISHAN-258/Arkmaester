import { useApp } from "../../context/AppContext.jsx";
import { getAuthUser } from "../../utils/auth.js";
import { useMode } from "../../utils/mode.js";
import { isHandheld } from "../../utils/device.js";
import Icon from "../common/Icon.jsx";
import Feedback from "./Feedback.jsx";
import LaptopOnly from "../common/LaptopOnly.jsx";
import Reviews from "../landing/Reviews.jsx";

const ago = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export default function HomePage({ org, onOpenHelp }) {
  const { setPage, tasks, togTask, todayStudiedHrs, dailyGoalHrs, dailyGoalPct, streak, sessionLog } = useApp();
  const [mode] = useMode(), office = mode === "office";
  const h = new Date().getHours(), hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const name = (getAuthUser()?.name || "").split(" ")[0];
  const rank = { high: 0, medium: 1, low: 2 };
  const next = tasks.filter((t) => !t.done).sort((a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1)).slice(0, 5);
  const quick = [
    ["engine", office ? "Read a document" : "Notes from a chapter", "engine"], office ? ["meeting", "Meeting to tasks", "meeting"] : ["revise", "Revise flashcards", "revise"],
    ["planner", "Plan by voice", "planner"], isHandheld() ? ["tracker", "Keep the phone down", "phone"] : ["tracker", "Focus tracker", "tracker"],
  ];
  return (
    <div className="page home">
      <h1 className="home-hi">{hello}{name ? `, ${name}` : ""}</h1>
      {org?.notices?.length > 0 && <div className="suite-card home-notes"><h3>From {org.name}</h3>{org.notices.slice(0, 3).map((n) => <p key={n.id}>{n.text}<small>{ago(n.at)}</small></p>)}</div>}
      <section className="suite-card home-goal">
        <div><strong>{todayStudiedHrs.toFixed(1)}h</strong><span>of {dailyGoalHrs}h today</span></div>
        <div className="goal-bar" role="progressbar" aria-valuenow={dailyGoalPct} aria-valuemin={0} aria-valuemax={100} aria-label="Today's goal"><i style={{ width: `${dailyGoalPct}%` }} /></div>
        <p>{sessionLog.length ? `${sessionLog.length} ${sessionLog.length === 1 ? "session" : "sessions"} finished so far.${streak > 1 ? ` ${streak} active days this month.` : ""}` : "Your first session is 25 minutes. Pick one thing and start."}</p>
        <button className="btn-p" onClick={() => setPage("study")}>{office ? "Start focused work" : "Start studying"}</button>
      </section>
      <section className="suite-card">
        <div className="home-head"><h3>Next up</h3><button className="link" onClick={() => setPage("planner")}>{next.length ? "All tasks" : "Add a task"}</button></div>
        {next.length ? <ul className="home-tasks">{next.map((t) => <li key={t.id}><label><input type="checkbox" checked={false} onChange={() => togTask(t.id)} /><span translate="no">{t.text}</span></label><i className={`pri ${t.priority || "medium"}`} title={`${t.priority || "medium"} priority`} /></li>)}</ul>
          : <p className="suite-muted">Nothing planned. Tap “Add a task” and say your plan out loud.</p>}
      </section>
      <div className="home-quick">{quick.map(([id, label, icon]) => <button key={id} data-guide={id} onClick={() => setPage(id)}><Icon name={icon} size={20} />{label}</button>)}</div>
      <button className="suite-card home-rank" data-guide="rank" onClick={() => setPage("rank")}><Icon name="rank" size={26} /><span><b>See your rank</b>Points for study time and right answers. Still in testing.</span></button>
      {isHandheld() && <section className="suite-card"><LaptopOnly share /></section>}
      <Feedback />
      <Reviews />
      <footer className="home-foot"><button className="link" onClick={onOpenHelp}>How it works</button><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="https://ishantripathi.in" target="_blank" rel="noopener noreferrer">Contact</a><span>Version {__BUILD__}</span></footer>
    </div>
  );
}
