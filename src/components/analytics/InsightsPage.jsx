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

  const { label: healthLabel, color: healthColor } = healthScoreLabel(healthScore);
  const distrTimeline = useMemo(() => buildDistractionTimeline(distractionLog), [distractionLog]);

  const CIRC = 2 * Math.PI * 42;
  const healthDash = CIRC * (healthScore / 100);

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
      <div className="ag" style={{ marginBottom:"1.1rem" }}>
        {[
          { l:"Longest Streak",    v:`${longestStreak} days`,                         c:"var(--amber)"  },
          { l:"Optimal Session",   v:optimalMins ? `${optimalMins} min` : "Need data", c:"var(--cyan)"  },
          { l:"Best Week",         v:bestWeek  ? `${bestWeek.hrs}h`  : "—",           c:"var(--green)"  },
          { l:"Worst Week",        v:worstWeek ? `${worstWeek.hrs}h` : "—",           c:"var(--purple)" },
        ].map(({ l,v,c }) => (
          <div className="as-card" key={l}>
            <div className="as-l">{l}</div>
            <div className="as-v" style={{ color:c, fontSize:"1.2rem" }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="stack-sm ins-top">
        <div className="sc" style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:".65rem", padding:"1.25rem 1.5rem" }}>
          <div style={{ fontSize:".78rem", color:"var(--muted)", fontFamily:"var(--mono)" }}>Health Score</div>
          <div className="health-ring">
            <svg viewBox="0 0 96 96" width="100" height="100">
              <circle cx="48" cy="48" r="42" fill="none" stroke="var(--border)" strokeWidth="7" />
              <circle
                cx="48" cy="48" r="42"
                fill="none" stroke={healthColor} strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${healthDash} ${CIRC}`}
                style={{ transform:"rotate(-90deg)", transformOrigin:"50% 50%", transition:"stroke-dasharray .8s ease" }}
              />
            </svg>
            <div className="health-ring-label">
              <span className="health-score-num" style={{ color: healthColor }}>{healthScore}</span>
              <span className="health-score-lbl">/100</span>
            </div>
          </div>
          <div style={{ fontWeight:700, fontSize:".82rem", color: healthColor }}>{healthLabel}</div>
        </div>

        <div className="insights-grid">
          {(sessionLog.length ? [...insights, { type: "", icon: "insights", text: weeklySummary.aiComment }] : insights).map((ins, i) => (
            <div key={i} className={`insight-card ${ins.type}`} style={{ animationDelay:`${i*.07}s` }}>
              <span className="insight-icon"><Icon name={ins.icon} size={18} /></span>
              <span className="insight-text">{ins.text}</span>
            </div>
          ))}
        </div>
      </div>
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
          <h4>Subject-wise Analytics</h4>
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
          <h4>Distraction Timeline</h4>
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
      <h4>28-Day Focus Heatmap</h4>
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
      <h4>Peak Study Hours</h4>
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
