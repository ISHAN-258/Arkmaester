import Icon from "../common/Icon.jsx";
import { useState, useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import Ruler from "../common/Ruler.jsx";
import PomoSettings from "./PomoSettings.jsx";
import RoundNotes from "./RoundNotes.jsx";
import AmbientPanel from "./AmbientPanel.jsx";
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

      {breakHint && <p className="nb">{breakHint.msg}</p>}

      <div className="timer-layout">
        <div className="timer-main">
          <div className="mode-btns">
            {["focus","short","long"].map((m) => (
              <button key={m} className={`mb${mode===m?" active":""}`} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "focus" ? "Focus" : m === "short" ? "Short" : "Long"} <span>{`${pomoMins[m]}m`}</span></button>
            ))}
            <button className="pomo-settings" onClick={() => setShowSettings((s) => !s)} title="Settings" aria-label="Timer settings" aria-expanded={showSettings}><Icon name="settings" /></button>
          </div>
          {showSettings && <div className="timer-set"><PomoSettings onClose={() => setShowSettings(false)} /></div>}

          <p className={`clock${running ? " on" : ""}${tl <= 10 && mode === "focus" ? " end" : ""}`} role="timer">{fmtTime(tl)}</p>
          <Ruler value={elapsedMins} max={totalSecs / 60} big={totalSecs > 2400 ? 10 : 5} label="Time of this round" tone={mode === "focus" ? "" : "rest"} />

          <div className="timer-ctrls">
            <button className="btn-p" onClick={toggleTimer} aria-label={running ? "Pause" : "Start"}><Icon name={running ? "pause" : "play"} size={20} /><span>{running ? "Pause" : "Start"}</span></button>
            <button className="btn-o" onClick={resetTimer} title="Stop and save the time studied">Stop and save</button>
            <button className="btn-o" onClick={skipMode}>Skip</button>
            <select aria-label="Subject" className="subj-picker" value={activeSubjId ?? ""} onChange={(e) => setActiveSubjId(e.target.value ? +e.target.value : null)}>
              <option value="">No subject</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <p className="timer-sum">{todaySessions === 0 ? "No round finished today yet." : todaySessions === 1 ? "1 round finished today." : `${todaySessions} rounds finished today.`}</p>

          {running && mode === "focus" && !isHandheld() && getAuthUser() && (
            <p className="phone-line"><Icon name="phone" size={18} />{phone ? `Phone ${phone.state === "up" ? "is in your hand" : phone.state === "down" ? "is lying still" : "is joined"}. Picked up ${phone.count === 1 ? "once" : `${phone.count} times`}.` : "Open ArkMaester on your phone and lay it on the table. It joins this round by itself."}</p>
          )}

          {!isHandheld() && (cam.active
            ? <p className="phone-line cam-line"><Icon name="camera" size={18} /><span>{cam.status}</span><button className="link" onClick={cam.stop}>Stop camera</button></p>
            : <button className="btn-o" onClick={cam.start}><Icon name="camera" size={18} /> <span>Track my posture too</span></button>)}
          {cam.err && !isHandheld() && <div className="ab bad" role="alert">{cam.err}</div>}

          {!isHandheld() && <p className="keys">Keys: <kbd>Space</kbd> start or pause, <kbd>R</kbd> stop, <kbd>S</kbd> skip, <kbd>1</kbd> to <kbd>7</kbd> open a page.</p>}
        </div>

        {/* Sidebar */}
        <div className="sidebar">
          <RoundNotes rec={rec} />
          <AmbientPanel />
        </div>
      </div>
    </div>
  );
}
