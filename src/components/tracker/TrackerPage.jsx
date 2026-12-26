import { useEffect } from "react";
import Icon from "../common/Icon.jsx";
import { useApp } from "../../context/AppContext.jsx";
import { usePoseDetection, SAY } from "../../hooks/usePoseDetection.js";
import { isHandheld } from "../../utils/device.js";
import { fmtTime } from "../../utils/helpers.js";

const color = (v) => (v >= 75 ? "var(--green)" : v >= 50 ? "var(--amber)" : "var(--red)");
const SHORT = { phone: "Phone in hand", away: "Out of the frame", posture: "Slouching", focus: "Looking away" };

export default function TrackerPage() { return isHandheld() ? <LaptopOnly /> : <Tracker />; }

function LaptopOnly() {
  const { setPage } = useApp();
  return (
    <div className="page">
      <div className="page-header"><h2 className="page-title">Focus Tracker</h2></div>
      <div className="suite-card laptop-only">
        <h3>This one works on a laptop</h3>
        <p>It watches how you sit and whether you pick up your phone. It can't do that from the phone in your hand.</p>
        <ol>
          <li>Open <b>{window.location.host}</b> on your laptop.</li>
          <li>Sign in with the same account.</li>
          <li>Open Tracker and start the camera.</li>
        </ol>
        <p>On the phone, start the timer and keep the phone aside.</p>
        <div className="cam-acts" style={{ marginTop: "1rem" }}><button className="btn-p" onClick={() => setPage("study")}>Open the timer</button></div>
      </div>
    </div>
  );
}

function Tracker() {
  const { addDistraction, removeDistraction } = useApp();
  const { videoRef, active, start, stop, relearn, wrong, met, alert, log, elapsed, state, phoneCheck, err } = usePoseDetection({ onDistraction: addDistraction, onUndo: removeDistraction });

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
        <p className="page-sub">Notices slouching, looking away and picking up the phone. Video stays on this laptop.</p>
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
          <div className="tk-row"><span>Phone</span><b className={met.issue === "phone" ? "bad" : ""}>{!on ? "–" : !phoneCheck ? "Can't check right now" : met.issue === "phone" ? "In your hand" : "Not in your hand"}</b></div>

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
