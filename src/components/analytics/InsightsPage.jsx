import { useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useAnalytics } from "../../hooks/useAnalytics.js";
import { buildDistractionTimeline } from "../../utils/analytics.js";
import { healthScoreLabel } from "../../utils/analytics.js";
import Weak from "../common/Weak.jsx";
import PageTabs from "../common/PageTabs.jsx";
import FirstRound from "../common/FirstRound.jsx";
import { HoursScale } from "../common/DayScale.jsx";
import StreakCalendar from "./StreakCalendar.jsx";
import { detectBurnout, calcOptimalSessionMins, calcLongestStreak, calcBestWorstWeeks } from "../../utils/burnout.js";

const ENOUGH = 3;                                           // below this, any score or habit would be made up
export default function InsightsPage() {
  const { sessionLog, subjects, subjectsWithHours, streak, distractionLog } = useApp();

  const {
    peakHours, insights, weeklySummary, healthScore,
  } = useAnalytics({ sessionLog, subjects: subjectsWithHours, streak, distractionLog });

  const burnout     = useMemo(() => detectBurnout(sessionLog),          [sessionLog]);
  const optimalMins = useMemo(() => calcOptimalSessionMins(sessionLog),  [sessionLog]);
  const longestStreak = useMemo(() => calcLongestStreak(sessionLog),     [sessionLog]);
  const { best: bestWeek, worst: worstWeek } = useMemo(() => calcBestWorstWeeks(sessionLog), [sessionLog]);

  const { label: healthLabel } = healthScoreLabel(healthScore);
  const distrTimeline = useMemo(() => buildDistractionTimeline(distractionLog), [distractionLog]);

  const n = sessionLog.length, enough = n >= ENOUGH;
  const facts = [
    [longestStreak > 1, "Longest streak", `${longestStreak} days`], [optimalMins, "Round length that suits you", `${optimalMins} min`],
    [bestWeek, "Best week", `${bestWeek?.hrs}h`], [worstWeek && worstWeek.hrs !== bestWeek?.hrs, "Weakest week", `${worstWeek?.hrs}h`], [true, "Study health", `${healthScore} of 100, ${healthLabel.toLowerCase()}`],
  ].filter(([show]) => show), most = Math.max(1, ...subjectsWithHours.map((x) => x.hours)), studied = subjectsWithHours.filter((x) => x.hours > 0);

  return (
    <div className="page">
      <PageTabs />
      {burnout && <div className="ab warn" role="status" style={{ marginBottom: "1.4rem" }}>{burnout.message}</div>}

      {!enough ? <FirstRound note={n ? `${n} of ${ENOUGH} rounds so far.` : undefined}>After three rounds, this page knows when you study best</FirstRound> : (
        <>
          <ul className="remarks">{[...insights, { text: weeklySummary.aiComment }].map((r, i) => <li key={i} className={r.type || ""}>{r.text}</li>)}</ul>
          <section className="when"><h2>Hours of the day</h2><HoursScale hours={peakHours} /></section>
        </>
      )}
      <div className="report-grid">
        <StreakCalendar />
        <div>
          {enough && <dl className="facts">{facts.map(([, l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>}
          {studied.length > 0 && <><h3>Hours by subject</h3><ul className="lines inked">{studied.map((s) => <li key={s.id} style={{ "--w": `${(s.hours / most) * 100}%` }}><span translate="no">{s.name}</span><b>{`${s.hours.toFixed(1)}h`}</b></li>)}</ul></>}
          <Weak />
        </div>
      </div>
      {distrTimeline.length > 0 && <details className="home-fold"><summary>Distractions</summary>
        <ul className="lines">{distrTimeline.map((d, i) => <li key={i}><span style={{ textTransform: "capitalize" }}>{d.type}</span><small>{d.timeStr}, {d.dateStr}</small></li>)}</ul></details>}
    </div>
  );
}
