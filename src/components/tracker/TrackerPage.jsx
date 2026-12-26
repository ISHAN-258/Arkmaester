import { useEffect } from "react";
import Icon from "../common/Icon.jsx";
import { useApp } from "../../context/AppContext.jsx";
import { usePhoneGuard } from "../../hooks/usePhoneGuard.js";
import { usePoseDetection, SAY } from "../../hooks/usePoseDetection.js";
import { isHandheld } from "../../utils/device.js";
import { fmtTime } from "../../utils/helpers.js";

const color = (v) => (v >= 75 ? "var(--green)" : v >= 50 ? "var(--amber)" : "var(--red)");
const SHORT = { away: "Out of the frame", posture: "Slouching", focus: "Looking away" };

export default function TrackerPage({ timerState }) { return isHandheld() ? <PhoneDown timer={timerState} /> : <Tracker />; }

/** On the phone: it lies on the table, shows the time, and notices when it is picked up. */
function PhoneDown({ timer }) {
  const { addDistraction } = useApp();
  const { tl, mode, running, toggleTimer } = timer;
  const focusing = running && mode === "focus";
  const { on, state, count, err, start, stop } = usePhoneGuard({ counting: focusing, onPickup: addDistraction });
  const go = async () => { if ((await start()) && !running) toggleTimer(); };
  const say = !running ? "The timer is paused" : mode !== "focus" ? "Break. Use the phone if you like" : state === "placing" ? "Lay the phone flat on the table" : state === "up" ? "Put me back down" : "Lying still. Keep going";

  if (on) return (
    <div className={`guard ${focusing ? state : "rest"}`}>
      <p role="status">{say}</p>
      <strong>{fmtTime(tl)}</strong>
      <p>{count === 0 ? "Not picked up so far" : count === 1 ? "Picked up once" : `Picked up ${count} times`}</p>
      <div className="cam-acts"><button onClick={toggleTimer}>{running ? "Pause" : "Go on"}</button><button onClick={stop}>Close</button></div>
    </div>
  );
  return (
    <div className="page">
      <div className="page-header"><h2 className="page-title">Keep the phone down</h2><p className="page-sub">The phone lies on the table and notices when you pick it up.</p></div>
      {err && <div className="ab bad" role="alert" style={{ marginBottom: "1rem" }}>{err}</div>}
      <div className="suite-card laptop-only">
        <ol>
          <li>Press start. Your focus timer runs along.</li>
          <li>Lay the phone flat on the table, face up or face down.</li>
          <li>Pick it up for more than 5 seconds and it is counted in your report. A quick look at the time is not.</li>
        </ol>
        <div className="cam-acts"><button className="btn-p" onClick={go}>Start</button></div>
        <p className="suite-muted" style={{ marginTop: "1rem" }}>Keep this screen open. If you lock the phone, it can't notice anything. The camera tracker for posture works on a laptop, at {window.location.host}.</p>
      </div>
    </div>
  );
}

function Tracker() {
  const { addDistraction, removeDistraction } = useApp();
  const { videoRef, active, start, stop, relearn, wrong, met, alert, log, elapsed, state, err } = usePoseDetection({ onDistraction: addDistraction, onUndo: removeDistraction });

  // The screen stays awake while the camera runs
  useEffect(() => {
    if (!active) return;
    let lock, over = false;
    const wake = () => navigator.wakeLock?.request("screen").then((l) => { if (over) l.release(); else lock = l; }, () => {});
    const back = () => { if (document.visibilityState === "visible") wake(); };
    wake(); document.addEventListener("visibilitychange", back);
    return () => { over = true; lock?.release?.(); document.removeEventListener("visibilitychange", back); };
  }, [active]);

  const on = state === "on";
  const status = !active ? "Camera is off"
    : state === "loading" ? "Getting ready. The first time can take a minute."
    : state === "failed" ? "The tracker could not load. Check your internet and reload the page."
    : state === "learning" ? (met.found ? `Sit the way you want to sit. Learning ${met.learned}%` : "Sit so that your head and both shoulders show")
    : !met.found ? "I can't see you" : met.issue ? SHORT[met.issue] : "All good";

  return (
    <div className="page">
      <div className="page-header">
        <h2 className="page-title">Focus Tracker</h2>
        <p className="page-sub">Notices slouching and looking away. Video stays on this laptop.</p>
      </div>
      {err && <div className="ab bad" role="alert" style={{ marginBottom: "1rem" }}>{err}</div>}

      <div className="tracker-layout">
        <div className="cam-card">
          <div className="cam-feed">
            <video ref={videoRef} playsInline muted style={{ display: active ? "block" : "none" }} />
            {!active && (
              <div className="cam-ph">
                <div className="icon"><Icon name="camera" size={44} /></div>
                <span>Sit where the camera sees your head and shoulders. It takes a few seconds to learn how you sit.</span>
                <button className="btn-p cam-start" onClick={start}>Start camera</button>
              </div>
            )}
          </div>
          {active && <div className="cam-acts"><button className="btn-o" onClick={relearn} disabled={!on}>Learn posture again</button><button className="btn-p" onClick={stop}>Stop</button></div>}
        </div>

        <div className="met-card">
          <div><div className="tk-time">{fmtTime(elapsed)}</div><div className="tk-state" role="status">{status}</div></div>

          {alert && <div className="tk-alert" role="alert"><b>{SAY[alert.kind]}</b><button className="btn-o" onClick={wrong}>That's wrong</button></div>}

          <Metric label="Posture" value={met.posture} show={on} />
          <Metric label="Facing the screen" value={met.focus} show={on} />
          <div className="tk-row"><span>Phone pick-ups</span><b>Open Tracker on your phone and lay it on the table</b></div>

          <div>
            <div className="ml" style={{ marginBottom: ".4rem" }}>This session</div>
            {log.length === 0 ? <p className="log-empty">Nothing to report.</p>
              : <div className="alog">{log.map((e) => <div key={e.ts} className="tk-row"><span>{SHORT[e.kind]}</span><b>{new Date(e.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b></div>)}</div>}
          </div>
          <p className="suite-muted">The camera can be mistaken. Press “That's wrong” and it stops saying it for this session, and it won't count in your report.</p>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, show: on }) {
  const show = on && value !== null;
  return (
    <div>
      <div className="mh"><span className="ml">{label}</span><span className="mv" style={{ color: show ? color(value) : "var(--muted)", fontSize: "1.1rem" }}>{show ? `${value}%` : "–"}</span></div>
      <div className="mbar"><div className="mbf" style={{ width: show ? `${value}%` : 0, background: color(value) }} /></div>
    </div>
  );
}
