import Icon from "../common/Icon.jsx";
import { useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useAnalytics } from "../../hooks/useAnalytics.js";
import { buildDistractionTimeline } from "../../utils/analytics.js";
import { healthScoreLabel } from "../../utils/analytics.js";
import { hourLabel } from "../../utils/helpers.js";
import Weak from "../common/Weak.jsx";
import Views from "../common/Views.jsx";
import StreakCalendar from "./StreakCalendar.jsx";
import { detectBurnout, calcOptimalSessionMins, calcLongestStreak, calcBestWorstWeeks } from "../../utils/burnout.js";

export default function InsightsPage() {
  const { sessionLog, subjects, subjectsWithHours, streak, distractionLog } = useApp();

  const {
    peakHours, heatmap, insights, weeklySummary, healthScore,
  } = useAnalytics({ sessionLog, subjects: subjectsWithHours, streak, distractionLog });

  const burnout     = useMemo(() => detectBurnout(sessionLog),          [sessionLog]);
  const optimalMins = useMemo(() => calcOptimalSessionMins(sessionLog),  [sessionLog]);
  const longestStreak = useMemo(() => calcLongestStreak(sessionLog),     [sessionLog]);
  const { best: bestWeek, worst: worstWeek } = useMemo(() => calcBestWorstWeeks(sessionLog), [sessionLog]);

  const { label: healthLabel } = healthScoreLabel(healthScore);
  const distrTimeline = useMemo(() => buildDistractionTimeline(distractionLog), [distractionLog]);

  return (
    <div className="page">
      <div className="page-header">
        <h2 className="page-title">Insights</h2>
        <p className="page-sub">What your own sessions say about how you study.</p>
      </div>

      {/* Burnout warning */}
      {burnout && (
        <div className="ab" style={{ marginBottom:"1rem", padding:".75rem 1rem", borderRadius:8, background:`rgba(${burnout.level==="high"?"255,68,68":"255,179,0"},.08)`, border:`1px solid ${burnout.color}`, color:burnout.color }}>
          {burnout.message}
        </div>
      )}

      <Views tabs={[["habits", "Habits"], ["time", "Time"], ["subjects", "Subjects"]]}>
      <div data-in="habits">
        {sessionLog.length > 0 && <ul className="remarks">{[...insights, { text: weeklySummary.aiComment }].map((r, i) => <li key={i} className={r.type || ""}>{r.text}</li>)}</ul>}
        {!sessionLog.length && <p className="log-empty">{insights[0]?.text}</p>}
        <dl className="facts">{[
          ["Longest streak", `${longestStreak} ${longestStreak === 1 ? "day" : "days"}`], ["Round length that suits you", optimalMins ? `${optimalMins} min` : "Needs more sessions"],
          ["Best week", bestWeek ? `${bestWeek.hrs}h` : "–"], ["Weakest week", worstWeek ? `${worstWeek.hrs}h` : "–"], ["Study health", `${healthScore} of 100, ${healthLabel.toLowerCase()}`],
        ].map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
      </div>

      <div data-in="time" className="stack-sm ins-time">
        <FocusHeatmap heatmap={heatmap} />
        <PeakHoursChart peakHours={peakHours} />
        <StreakCalendar />
      </div>

      <div data-in="subjects">
        <Weak />
      {subjectsWithHours.length > 0 && (
        <div className="sc" style={{ marginBottom:"1.1rem" }}>
          <h4>Hours by subject</h4>
          <div className="sbd">
            {subjectsWithHours.map((s) => {
              const max = Math.max(1, ...subjectsWithHours.map((x) => x.hours));
              const pct = Math.round((s.hours / max) * 100);
              return (
                <div className="bdi" key={s.id}>
                  <div className="bdd" style={{ background: s.color }} />
                  <div className="bdi-info">
                    <div className="bdi-name">{s.name}</div>
                    <div className="bdi-pct">{s.hours.toFixed(1)}h · {Math.round((s.hours/(s.target||1))*100)}% of target</div>
                    <div className="bdi-bar"><div className="bdi-bf" style={{ width:`${pct}%`, background:s.color }} /></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {distrTimeline.length > 0 && (
        <div className="sc" style={{ marginBottom:"1.1rem" }}>
          <h4>Distractions</h4>
          <div style={{ maxHeight:200, overflowY:"auto" }}>
            {distrTimeline.map((d, i) => (
              <div key={i} className={`distraction-item ${d.type}`}>
                <span style={{ fontSize:"1rem" }}>
                  <Icon name={d.type==="phone" ? "phone" : d.type==="posture" ? "person" : "tracker"} />
                </span>
                <span style={{ flex:1, fontWeight:600, textTransform:"capitalize" }}>{d.type}</span>
                <span className="distraction-ts">{d.timeStr} · {d.dateStr}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      </div>
      </Views>
    </div>
  );
}

// ── Focus heatmap (28-day GitHub style) ──────────────────────────────────
function FocusHeatmap({ heatmap }) {
  return (
    <div className="sc">
      <h4>The last 28 days</h4>
      <div className="heatmap-grid">
        {heatmap.map((d, i) => (
          <div
            key={i}
            className={`hm-cell hm-${d.intensity}`}
            title={`${d.label} ${d.date} — ${d.hours}h`}
            style={{ animation:`heatPop .3s ${i*.012}s ease both` }}
          />
        ))}
      </div>
      <div style={{ display:"flex", gap:".35rem", alignItems:"center", marginTop:".65rem", fontSize:".78rem", color:"var(--muted)" }}>
        Less
        {[0,1,2,3,4].map((n) => (
          <div key={n} className={`hm-cell hm-${n}`} style={{ width:12, height:12, flexShrink:0 }} />
        ))}
        More
      </div>
    </div>
  );
}

// ── Peak hours chart ───────────────────────────────────────────────────────
function PeakHoursChart({ peakHours }) {
  const max = Math.max(1, ...peakHours);
  const shown = [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23];
  return (
    <div className="sc">
      <h4>Hours of the day</h4>
      <div style={{ display:"flex", alignItems:"flex-end", gap:"2px", height:90 }}>
        {shown.map((h) => {
          const val = peakHours[h] ?? 0;
          const pct = (val / max) * 82;
          const isPeak = val === max && val > 0;
          return (
            <div key={h} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:2 }}>
              <div
                style={{
                  width:"100%", minHeight:2, height:Math.max(2, pct),
                  background: isPeak ? "var(--cyan)" : "rgba(var(--accent-rgb),.3)",
                  borderRadius:"2px 2px 0 0", transition:"height .5s ease",
                }}
                title={`${hourLabel(h)}: ${Math.round(val/60)}m`}
              />
              <span style={{ fontFamily:"var(--mono)", fontSize:".78rem", color: isPeak ? "var(--cyan)" : "var(--muted)" }}>
                {h % 3 === 0 ? hourLabel(h) : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
