import { useApp } from "../../context/AppContext.jsx";
import { KINDS, howLong, trackWeek } from "../../utils/trackLog.js";
import { isHandheld } from "../../utils/device.js";

/** What the camera noticed this week, session by session. */
export default function TrackerReport({ tracks }) {
  const { setPage } = useApp(), w = trackWeek(tracks), at = (t) => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return (
    <div className="suite-card track-report">
      <h3>Focus tracker</h3>
      {!w.week.length ? <><p className="suite-muted">Nothing recorded in the last 7 days. Start the camera on a laptop, and what it notices shows here with the time.</p>{!isHandheld() && <button className="btn-o" onClick={() => setPage("tracker")}>Open the tracker</button>}</> : (
        <>
          <div className="stat-row">
            <div><span>{howLong(w.secs)}</span><small>watched</small></div>
            <div><span>{w.kept === null ? "–" : `${w.kept}%`}</span><small>focused</small></div>
            <div><span>{w.posture === null ? "–" : `${w.posture}%`}</span><small>posture</small></div>
            <div><span>{w.focus === null ? "–" : `${w.focus}%`}</span><small>facing the screen</small></div>
          </div>
          <div className="tr-sum">{Object.entries(KINDS).filter(([k]) => w.by[k].n).map(([k, name]) => <div key={k} className="tk-row"><span>{name}</span><b>{w.by[k].n === 1 ? "once" : `${w.by[k].n} times`}, {howLong(w.by[k].secs)}</b></div>)}</div>
          <h4>When it happened</h4>
          {w.week.slice(0, 10).map((t, i) => (
            <details key={t.id} open={i === 0}>
              <summary><b>{new Date(t.ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, {at(t.ts)}</b><small>{howLong(t.secs)}{t.kept != null ? `, focused ${t.kept}%` : ""}{t.posture != null ? `, posture ${t.posture}%` : ""}</small></summary>
              {t.events.length ? t.events.slice(0, 40).map((e, j) => <div key={j} className="tk-row"><span>{KINDS[e.k]}{e.ai ? " (AI)" : ""}</span><b>{at(e.ts)}, {howLong(e.secs)}</b></div>) : <p className="suite-muted">You sat well the whole time.</p>}
            </details>
          ))}
          {w.week.some((t) => t.checked) && <p className="suite-muted">The AI went over the numbers, and its answer counts more than the first guess of the laptop.</p>}
          <p className="suite-muted">Head down can also mean that you were reading a book, so it does not count as a distraction.</p>
        </>
      )}
    </div>
  );
}
