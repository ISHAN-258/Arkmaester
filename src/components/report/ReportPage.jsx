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
      <div className="report-grid">
        <div className="suite-card">
          <div className="stat-row">
            <div><span>{span(w.totalSecs)}</span><small>{mode === "office" ? "focused work" : "studied"}</small></div><div><span>{w.activeDays}/7</span><small>active days</small></div>
            <div><span>{w.done}</span><small>tasks done</small></div><div><span>{w.distractions}</span><small>distractions</small></div>
          </div>
          <WeeklyGoal hours={+hrs(w.totalSecs)} />
          <Bars week={w} />
        </div>
        <div className="suite-card">
          <h3>{mode === "office" ? "Where the time went" : "Time by subject"}</h3>
          {w.subjRows.length ? <ul className="suite-list">{w.subjRows.map((s) => <li key={s.name}>{s.name}: {span(s.secs)}</li>)}</ul> : <p className="suite-muted">Finish a timer session and it shows here.</p>}
          {w.engineCount > 0 && <p className="suite-muted">{w.engineCount} {mode === "office" ? (w.engineCount === 1 ? "document read with AI" : "documents read with AI") : (w.engineCount === 1 ? "chapter turned into notes" : "chapters turned into notes")} this week.</p>}
        </div>
        <TrackerReport tracks={tracks} />
      </div>
    </div>
  );
}
