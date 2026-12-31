import Icon from "../common/Icon.jsx";
import { useState, useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import TimerRing from "./TimerRing.jsx";
import PomoSettings from "./PomoSettings.jsx";
import RoundNotes from "./RoundNotes.jsx";
import AmbientPanel from "./AmbientPanel.jsx";
import ShortcutsCard from "./ShortcutsCard.jsx";
import { isHandheld } from "../../utils/device.js";
import { getAuthUser } from "../../utils/auth.js";
import { fmtTime, todayStr } from "../../utils/helpers.js";
import { generateBreakSuggestion } from "../../utils/analytics.js";

export default function TimerPage({ timerState, phone, rec, cam }) {
  const { subjects, activeSubjId, setActiveSubjId, pomoMins, sessionLog } = useApp();

  const { mode, setMode, tl, running, toggleTimer, resetTimer, skipMode, total: totalSecs } = timerState;
  const [showSettings, setShowSettings] = useState(false);

  const elapsedSecs   = totalSecs - tl;
  const elapsedMins   = elapsedSecs / 60;
  const todaySessions = sessionLog.filter((e) => e.date === todayStr()).length;

  const breakHint = useMemo(() => generateBreakSuggestion({
    sessionCount: todaySessions,
    avgPosture:   null,
    avgFocus:     null,
    elapsedMins,
  }), [todaySessions, elapsedMins]);

  return (
    <div className="page timer-page">
      <div className="page-header">
        <h2 className="page-title">Focus Timer</h2>
        <p className="page-sub">One thing at a time. The break is part of the work.</p>
      </div>

      {/* Break suggestion banner */}
      {breakHint && (
        <div className="nb" style={{ marginBottom:"1rem" }}>
          <span>{breakHint.msg}</span>
        </div>
      )}

      <div className="timer-layout">
        {/* Timer main */}
        <div className="timer-main">
          {/* Mode buttons */}
          <div className="mode-btns">
            {["focus","short","long"].map((m) => (
              <button key={m} className={`mb${mode===m?" active":""}`} onClick={() => setMode(m)}>
                {m === "focus" ? "Focus" : m === "short" ? "Short" : "Long"}
                <span style={{ fontFamily:"var(--mono)", fontSize:".78rem", color:"var(--muted)", marginLeft:".3rem" }}>
                  {pomoMins[m]}m
                </span>
              </button>
            ))}
            <button className="pomo-settings" onClick={() => setShowSettings((s) => !s)} title="Settings" aria-label="Timer settings"><Icon name="settings" /></button>
          </div>

          {showSettings && (
            <div style={{ width:"100%", background:"var(--bg2)", border:"1px solid var(--border)", borderRadius:6, padding:"1rem" }}>
              <PomoSettings onClose={() => setShowSettings(false)} />
            </div>
          )}

          {/* Ring */}
          <TimerRing tl={tl} totalSecs={totalSecs} mode={mode} running={running} />

          {/* Controls */}
          <div className="timer-ctrls">
            <button className="bti" onClick={resetTimer} title="Stop and save the time studied" aria-label="Stop and save"><Icon name="reset" size={19} /></button>
            <button className="bti prim" onClick={toggleTimer} aria-label={running ? "Pause" : "Start"}><Icon name={running ? "pause" : "play"} size={24} /></button>
            <button className="bti" onClick={skipMode} title="Skip" aria-label="Skip"><Icon name="skip" size={19} /></button>
          </div>

          {running && mode === "focus" && !isHandheld() && getAuthUser() && (
            <p className="phone-line"><Icon name="phone" size={18} />{phone ? `Phone ${phone.state === "up" ? "is in your hand" : phone.state === "down" ? "is lying still" : "is joined"}. Picked up ${phone.count === 1 ? "once" : `${phone.count} times`}.` : "Open ArkMaester on your phone and lay it on the table. It joins this round by itself."}</p>
          )}

          {!isHandheld() && (cam.active
            ? <p className="phone-line cam-line"><Icon name="camera" size={18} /><span>{cam.status}</span><button className="link" onClick={cam.stop}>Stop camera</button></p>
            : <button className="btn-o" onClick={cam.start}><Icon name="camera" size={18} /> <span>Track my posture too</span></button>)}
          {cam.err && !isHandheld() && <div className="ab bad" role="alert">{cam.err}</div>}

          {/* Subject picker */}
          <select aria-label="Subject"
            className="subj-picker"
            value={activeSubjId ?? ""}
            onChange={(e) => setActiveSubjId(e.target.value ? +e.target.value : null)}
          >
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {/* Session stats */}
          <div style={{ display:"flex", gap:"1.4rem", marginTop:".2rem" }}>
            {[
              ["Today",    `${todaySessions} sessions`],
              ["Elapsed",  fmtTime(elapsedSecs)],
              ["Mode",     mode === "focus" ? "Focus" : "Break"],
            ].map(([l, v]) => (
              <div key={l} style={{ textAlign:"center" }}>
                <div style={{ fontFamily:"var(--mono)", fontSize:".78rem", color:"var(--muted)" }}>{l}</div>
                <div style={{ fontFamily:"var(--mono)", fontSize:".88rem", fontWeight:600, color:"var(--cyan)", marginTop:".18rem" }}>{v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <div className="sidebar">
          <RoundNotes rec={rec} />
          <AmbientPanel />
          {!isHandheld() && <ShortcutsCard />}

        </div>
      </div>
    </div>
  );
}
