import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "../common/Icon.jsx";
import { useApp } from "../../context/AppContext.jsx";
import { usePhoneGuard } from "../../hooks/usePhoneGuard.js";
import { auto, live as askLaptop, usePhoneSide } from "../../hooks/useLive.js";
import { SAY } from "../../hooks/usePoseDetection.js";
import { aiCheck } from "../../utils/trackAi.js";
import { KINDS, howLong } from "../../utils/trackLog.js";
import { isHandheld } from "../../utils/device.js";
import { fmtTime } from "../../utils/helpers.js";

const color = (v) => (v >= 75 ? "var(--green)" : v >= 50 ? "var(--amber)" : "var(--red)");

export default function TrackerPage({ timerState, phone, cam }) { return isHandheld() ? <PhoneDown timer={timerState} /> : <Tracker phone={phone} cam={cam} timer={timerState} />; }

/** On the phone: it lies on the table, shows the time, and notices when it is picked up. */
function PhoneDown({ timer }) {
  const { addDistraction } = useApp();
  const live = useRef(false);
  const guard = usePhoneGuard({ counting: () => live.current, onPickup: addDistraction });
  const { on, state, count, err, start, stop } = guard;
  const laptop = usePhoneSide({ on, state, count });
  // The laptop's round comes first. Then this phone's own timer stands still, so a round is never saved twice.
  const { tl, mode, running } = laptop ? { tl: laptop.left, mode: laptop.mode, running: laptop.running } : timer;
  const focusing = running && mode === "focus";
  useEffect(() => { live.current = focusing; }, [focusing]);
  const { running: ownRunning, dropTimer, toggleTimer } = timer;
  useEffect(() => { if (laptop && ownRunning) dropTimer(); }, [laptop, ownRunning, dropTimer]);

  const [joining, setJoining] = useState(false);
  const go = useCallback(async () => {
    if (!(await start())) return;
    const t = (await askLaptop())?.timer;
    if (!t?.running && !ownRunning) toggleTimer();
  }, [start, ownRunning, toggleTimer]);
  useEffect(() => { if (!auto.go) return; auto.go = false; setJoining(true); start(); }, [start]);
  const close = () => { auto.closed(); setJoining(false); stop(); };
  const say = !running ? (laptop ? "Waiting for the timer on your laptop" : "The timer is paused") : mode !== "focus" ? "Break. Use the phone if you like" : state === "placing" ? "Lay the phone flat on the table" : state === "up" ? "Put me back down" : "Lying still. Keep going";

  if (on) return (
    <div className={`guard ${focusing ? state : "rest"}`}>
      <p role="status">{say}</p>
      <strong>{fmtTime(tl)}</strong>
      {laptop && <p>With your laptop</p>}
      <p>{count === 0 ? "Not picked up so far" : count === 1 ? "Picked up once" : `Picked up ${count} times`}</p>
      <div className="cam-acts">{!laptop && <button onClick={toggleTimer}>{running ? "Pause" : "Go on"}</button>}<button onClick={close}>Close</button></div>
    </div>
  );
  return (
    <div className="page">
      <div className="page-header"><h2 className="page-title">Keep the phone down</h2><p className="page-sub">The phone lies on the table and notices when you pick it up.</p></div>
      {joining ? <div className="ab warn" role="status" style={{ marginBottom: "1rem" }}>A round is running on your laptop. Press Start to join it.</div>
        : err && <div className="ab bad" role="alert" style={{ marginBottom: "1rem" }}>{err}</div>}
      <div className="suite-card laptop-only">
        <ol>
          <li>Press Start. Your focus timer runs along. If you started a round on your laptop, the phone joins that one.</li>
          <li>Lay the phone flat on the table, face up or face down.</li>
          <li>Pick it up for more than 5 seconds and it is counted in your report. A quick look at the time is not.</li>
        </ol>
        <div className="cam-acts"><button className="btn-p" onClick={go}>Start</button></div>
        <p className="suite-muted" style={{ marginTop: "1rem" }}>Keep this screen open. If you lock the phone, it can't notice anything. The camera tracker for posture works on a laptop, at {window.location.host}.</p>
      </div>
    </div>
  );
}

function Tracker({ phone, cam, timer }) {
  const { setPage } = useApp();
  const { view, active, start, stop, relearn, wrong, met, alert, log, elapsed, state, status, err, ai } = cam;
  const [check, setCheck] = useState(aiCheck.on);
  const on = state === "on", focusing = timer.running && timer.mode === "focus";

  return (
    <div className="page">
      <div className="page-header">
        <h2 className="page-title">Focus Tracker</h2>
        <p className="page-sub">Notices slouching, looking away, closed eyes, and the head going up or down. Video stays on this laptop.</p>
      </div>
      {err && <div className="ab bad" role="alert" style={{ marginBottom: "1rem" }}>{err}</div>}

      <div className="tracker-layout">
        <div className="cam-card">
          <div className="cam-feed">
            <video ref={view} playsInline muted autoPlay style={{ display: active ? "block" : "none" }} />
            {!active && (
              <div className="cam-ph">
                <div className="icon"><Icon name="camera" size={44} /></div>
                <span>Sit where the camera sees your head and shoulders. It takes a few seconds to learn how you sit.</span>
                <button className="btn-p cam-start" onClick={start}>Start camera</button>
              </div>
            )}
          </div>
          {active && <div className="cam-acts"><button className="btn-o" onClick={relearn} disabled={!on}>Learn posture again</button><button className="btn-p" onClick={stop}>Stop</button></div>}
          {active && <div className="tk-foot"><span>{focusing ? `Timer running, ${fmtTime(timer.tl)} left. You can open other pages; the camera goes on.` : "The timer is not running. Start it to count this as study time."}</span>{!focusing && <button className="btn-o" onClick={timer.toggleTimer}>Start timer</button>}</div>}
        </div>

        <div className="met-card">
          <div><div className="tk-time">{fmtTime(elapsed)}</div><div className="tk-state" role="status">{status}</div></div>

          {alert && <div className="tk-alert" role="alert"><b>{SAY[alert.kind]}</b><button className="btn-o" onClick={wrong}>That's wrong</button></div>}

          <Metric label="Focused so far" value={met.kept} show={on} />
          <p className="suite-muted" role="status" style={{ marginTop: "-.5rem" }}>{!check ? "Measured on this laptop, every 10 seconds." : ai.state === "done" ? `Checked by AI until ${new Date(ai.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ai.state === "clear" ? "Nothing was unclear, so the AI was not asked." : ai.state === "failed" ? "The AI could not answer. What this laptop measured counts." : "Counted every 10 seconds. The AI goes over it after 2 minutes, then every 5."}</p>
          <div className="ml">Right now</div>
          <Metric label="Posture" value={met.posture} show={on} />
          <Metric label="Facing the screen" value={met.focus} show={on} />
          <div className="tk-row"><span>Eyes</span><b className={on && met.eyes === "closed" ? "bad" : ""}>{!on || !met.eyes ? "–" : { open: "Open", closed: "Closed", aside: "To the side" }[met.eyes]}</b></div>
          <div className="tk-row"><span>Phone pick-ups</span><b className={phone?.state === "up" ? "bad" : ""}>{phone ? `${phone.count}${phone.state === "up" ? ", in your hand now" : ""}` : "Start the timer here and open the app on your phone"}</b></div>

          <div>
            <div className="ml" style={{ marginBottom: ".4rem" }}>{active || !log.length ? "What was noticed" : "Last session"}</div>
            {log.length === 0 ? <p className="log-empty">{active ? "Nothing so far. Anything that lasts more than 4 seconds is written here." : "Start the camera and it is written here with the time."}</p>
              : <div className="alog">{log.map((e) => <div key={`${e.k}${e.ts}`} className="tk-row"><span>{KINDS[e.k]}{e.now ? " (now)" : e.ai ? " (AI)" : ""}</span><b>{new Date(e.ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" })}, {howLong(e.secs)}</b></div>)}</div>}
            {log.length > 0 && <button className="link" style={{ marginTop: ".6rem" }} onClick={() => setPage("report")}>See it in the report</button>}
          </div>
          <label className="tk-ai"><input type="checkbox" checked={check} onChange={(e) => { aiCheck.set(e.target.checked); setCheck(e.target.checked); }} /><span>Let the AI check it. It gets numbers such as “head turned” or “eyes open”, never a picture.</span></label>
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
