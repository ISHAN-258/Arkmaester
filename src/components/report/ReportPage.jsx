import { useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useMode } from "../../utils/mode.js";
import { notesHere, notesKey } from "../../utils/notes.js";
import { buildWeek, hrs, span } from "../../utils/report.js";
import TrackerReport from "./TrackerReport.jsx";
import WeeklyGoal from "./WeeklyGoal.jsx";
import { WeekScale } from "../common/DayScale.jsx";
import FirstRound from "../common/FirstRound.jsx";
import PageTabs from "../common/PageTabs.jsx";

/** The person's own week. Sending it to someone is the organisation admin's job. */
export default function ReportPage({ org, tracks, timerState }) {
  const { sessionLog, subjects, tasks, distractionLog } = useApp();
  const [mode] = useMode();
  const w = useMemo(() => {
    const since = Date.now() - 7 * 864e5;
    return buildWeek({ sessionLog, subjects, tasks, distractionLog, engineCount: notesHere(notesKey("material", mode)).filter((r) => r.id >= since).length });
  }, [sessionLog, subjects, tasks, distractionLog, mode]);
  const going = timerState?.mode === "focus" && timerState.total - timerState.tl >= 60, max = Math.max(1, ...w.subjRows.map((r) => r.secs));
  const also = [w.done > 0 && `${w.done} ${w.done === 1 ? "task" : "tasks"} done.`, w.distractions > 0 && `${w.distractions} ${w.distractions === 1 ? "distraction" : "distractions"}.`].filter(Boolean);
  return (
    <div className="page suite-page">
      <PageTabs />
      {going && <div className="ab warn" role="status" style={{ marginBottom: "1rem" }}>{`A round is going on: ${Math.floor((timerState.total - timerState.tl) / 60)} min so far. It is added here when it ends or when you stop it.`}</div>}
      {w.totalSecs > 0 && <p className="says"><b>{span(w.totalSecs)}</b> <span>{mode === "office" ? `of focused work on ${w.activeDays} of 7 days.` : `studied on ${w.activeDays} of 7 days.`}</span>{also.map((x) => <span key={x}> {x}</span>)}</p>}
      <WeekScale log={sessionLog} />
      {!w.totalSecs ? <FirstRound note="Each round is inked in at the hour you studied.">Nothing on the scale this week</FirstRound> : (
        <div className="report-grid">
          <section><WeeklyGoal hours={+hrs(w.totalSecs)} /></section>
          <section>
            <h3>{mode === "office" ? "Where the time went" : "Time by subject"}</h3>
            <ul className="lines inked">{w.subjRows.map((s) => <li key={s.name} style={{ "--w": `${(s.secs / max) * 100}%` }}><span>{s.name}</span><b>{span(s.secs)}</b></li>)}</ul>
            {w.engineCount > 0 && <p className="suite-muted">{w.engineCount} {mode === "office" ? (w.engineCount === 1 ? "document read with AI" : "documents read with AI") : (w.engineCount === 1 ? "chapter turned into notes" : "chapters turned into notes")} this week.</p>}
          </section>
        </div>
      )}
      {tracks?.length > 0 && <TrackerReport tracks={tracks} />}
      {org && <p className="suite-muted">{`Your admin at ${org.name} sees these totals too.`}</p>}
    </div>
  );
}
