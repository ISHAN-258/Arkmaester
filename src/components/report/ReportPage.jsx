import { useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useMode } from "../../utils/mode.js";
import { notesHere, notesKey } from "../../utils/notes.js";
import { buildWeek, hrs, span } from "../../utils/report.js";
import TrackerReport from "./TrackerReport.jsx";
import WeeklyGoal from "./WeeklyGoal.jsx";
import { Bars } from "../org/AdminPages.jsx";

/** The person's own week. Sending it to someone is the organisation admin's job. */
export default function ReportPage({ org, tracks, timerState }) {
  const { sessionLog, subjects, tasks, distractionLog } = useApp();
  const [mode, , M] = useMode();
  const w = useMemo(() => {
    const since = Date.now() - 7 * 864e5;
    return buildWeek({ sessionLog, subjects, tasks, distractionLog, engineCount: notesHere(notesKey("material", mode)).filter((r) => r.id >= since).length });
  }, [sessionLog, subjects, tasks, distractionLog, mode]);
  return (
    <div className="page suite-page">
      <div className="page-header"><h2 className="page-title">{M.reportName}</h2><p className="page-sub">{org ? `Your admin at ${org.name} sees these totals too.` : "Your last 7 days in numbers. Only you see this."}</p></div>
      {timerState?.mode === "focus" && timerState.total - timerState.tl >= 60 && <div className="ab warn" role="status" style={{ marginBottom: "1rem" }}>{`A round is going on: ${Math.floor((timerState.total - timerState.tl) / 60)} min so far. It is added here when it ends or when you stop it.`}</div>}
      <p className="says">{w.totalSecs ? <><b>{span(w.totalSecs)}</b> <span>{mode === "office" ? `of focused work on ${w.activeDays} of 7 days.` : `studied on ${w.activeDays} of 7 days.`}</span></> : <span>No sessions in the last 7 days.</span>} <span>{`${w.done} ${w.done === 1 ? "task" : "tasks"} done, ${w.distractions} ${w.distractions === 1 ? "distraction" : "distractions"}.`}</span></p>
      <div className="report-grid">
        <section className="week-chart">{w.totalSecs > 0 && <Bars week={w} />}<WeeklyGoal hours={+hrs(w.totalSecs)} /></section>
        <section>
          <h3>{mode === "office" ? "Where the time went" : "Time by subject"}</h3>
          {w.subjRows.length ? <ul className="lines">{w.subjRows.map((s) => <li key={s.name}><span>{s.name}</span><b>{span(s.secs)}</b></li>)}</ul> : <p className="suite-muted">Finish a timer session and it shows here.</p>}
          {w.engineCount > 0 && <p className="suite-muted">{w.engineCount} {mode === "office" ? (w.engineCount === 1 ? "document read with AI" : "documents read with AI") : (w.engineCount === 1 ? "chapter turned into notes" : "chapters turned into notes")} this week.</p>}
        </section>
        <TrackerReport tracks={tracks} />
      </div>
    </div>
  );
}
