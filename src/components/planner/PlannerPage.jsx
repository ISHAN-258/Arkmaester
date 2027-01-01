import Icon from "../common/Icon.jsx";
import { useState, useMemo, useCallback, useRef } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useVoicePlanner } from "../../hooks/useVoicePlanner.js";
import { sortTasksSmart } from "../../utils/planner.js";
import ExamCard from "./ExamCard.jsx";
import { todayStr } from "../../utils/helpers.js";
import Views from "../common/Views.jsx";
import { SUBJ_COLORS, TASK_PRIORITIES } from "../../utils/constants.js";
import { generateRoutine } from "../../utils/analytics.js";
import { csvCell, exportSessionCSV } from "../../utils/export.js";
import { dueLabel } from "../../utils/voicePlan.js";
import { detectSubjectLabel } from "../../utils/subjectDetect.js";

const PRIORITY_COLORS = { high:"var(--red)", medium:"var(--amber)", low:"var(--cyan)" };

export default function PlannerPage() {
  return (
    <div className="page planner">
      <div className="page-header">
        <h2 className="page-title">Planner</h2>
        <p className="page-sub">Say or type what you have to do. It is sorted for you.</p>
      </div>
      <Views tabs={[["tasks", "Tasks"], ["exam", "Exam"], ["day", "Day plan"], ["subjects", "Subjects"]]} className="plan-layout">
        <div className="plan-side">
          <div data-in="exam"><ExamCard /></div>
          <div data-in="subjects"><SubjectTracker /></div>
          <div data-in="day"><RoutineCard /></div>
        </div>
        <div className="plan-main" data-in="tasks">
          <VoicePlannerCard />
          <TaskBoard />
        </div>
      </Views>
    </div>
  );
}

// ── Subject tracker ───────────────────────────────────────────────────────
function SubjectTracker() {
  const { subjects: rawSubjects, subjectsWithHours, sessionLog, updateSubject, deleteSubject, addSubject, saveSubjects } = useApp();
  const [newSubj, setNewSubj] = useState("");
  const [colorPick, setColorPick] = useState(SUBJ_COLORS[0]);
  const [editingId, setEditingId] = useState(null);

  const maxHrs = useMemo(
    () => Math.max(1, ...subjectsWithHours.map((s) => s.target || 1)),
    [subjectsWithHours]
  );

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newSubj.trim()) return;
    addSubject({ id: Date.now(), name: newSubj.trim(), color: colorPick, target: 10, manualHours: 0 });
    setNewSubj(""); setColorPick(SUBJ_COLORS[Math.floor(Math.random() * SUBJ_COLORS.length)]);
  };

  return (
    <div className="pc">
      <h3>Subjects</h3>
      {subjectsWithHours.map((s) => {
        const pct = Math.min(100, Math.round((s.hours / (s.target || 1)) * 100));
        return (
          <div className="sr-row" key={s.id}>
            <div className="sr-left">
              <span className="sdot2" style={{ background: s.color }} />
              {editingId === s.id ? (
                <input
                  className="ei"
                  defaultValue={s.name}
                  onBlur={(e) => { updateSubject(s.id, "name", e.target.value); setEditingId(null); }}
                  onKeyDown={(e) => { if (e.key==="Enter") { updateSubject(s.id,"name",e.target.value); setEditingId(null); } }}
                  autoFocus style={{ width:110 }}
                />
              ) : (
                <span className="sn" onDoubleClick={() => setEditingId(s.id)} title="Double-click to rename">{s.name}</span>
              )}
            </div>
            <div className="sr-right">
              <span className="sh">{s.hours.toFixed(1)}h /</span>
              <input
                className="ei"
                type="number" min="1" max="200" value={s.target}
                onChange={(e) => updateSubject(s.id, "target", +e.target.value)}
                title="Target hours"
              />
              <div className="sp"><div className="spf" style={{ width:`${pct}%`, background:s.color }} /></div>
              <button className="bsm dng" onClick={() => deleteSubject(s.id)} title="Delete">✕</button>
            </div>
          </div>
        );
      })}

      <form className="add-row" onSubmit={handleAdd}>
        <input className="ai" placeholder="New subject…" value={newSubj} onChange={(e) => setNewSubj(e.target.value)} />
        <select aria-label="Subject colour"
          style={{ background:"var(--bg2)", border:"1px solid var(--border)", borderRadius:4, padding:".3rem .4rem", color:"var(--text)", cursor:"pointer" }}
          value={colorPick}
          onChange={(e) => setColorPick(e.target.value)}
        >
          {SUBJ_COLORS.map((c) => (
            <option key={c} value={c} style={{ background:c }}>{'█'}</option>
          ))}
        </select>
        <button className="ba" type="submit">Add</button>
      </form>
    </div>
  );
}

// ── Task board ────────────────────────────────────────────────────────────
function TaskBoard() {
  const { tasks, addTask, togTask, clearDone, bringBack, delTask, updateTask, setTasks, subjects, sessionLog } = useApp();
  const [newTask,    setNewTask]    = useState("");
  const [priority,   setPriority]   = useState("medium");
  const [subjTag,    setSubjTag]    = useState("");
  const [due,        setDue]        = useState("");
  const [filter,     setFilter]     = useState("all");
  const [autoDetect, setAutoDetect] = useState(true);
  const dragId = useRef(null);

  // Auto-detect subject while typing
  const detected = useMemo(() => {
    if (!autoDetect || !newTask.trim()) return null;
    return detectSubjectLabel(newTask, subjects);
  }, [newTask, subjects, autoDetect]);

  const sorted = useMemo(() => sortTasksSmart(tasks), [tasks]);
  const visible = useMemo(() => {
    const open = sorted.filter((t) => !t.done);
    return filter === "all" ? open : open.filter((t) => t.priority === filter);
  }, [sorted, filter]);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const subjId = subjTag ? +subjTag : (autoDetect && detected ? detected.id : null);
    addTask(newTask.trim(), { priority, subjId, ...(due ? { dueDate: due } : {}) });
    setNewTask(""); setDue("");
  };

  // Drag handlers
  const onDragStart = (id) => { dragId.current = id; };
  const onDrop      = (targetId) => {
    if (!dragId.current || dragId.current === targetId) return;
    setTasks((prev) => {
      const arr  = [...prev];
      const from = arr.findIndex((t) => t.id === dragId.current);
      const to   = arr.findIndex((t) => t.id === targetId);
      if (from < 0 || to < 0) return prev;
      const [item] = arr.splice(from, 1);
      arr.splice(to, 0, item);
      return arr;
    });
    dragId.current = null;
  };

  const exportTasks = () => {
    const csv = ["Task,Priority,Done,Subject"]
      .concat(tasks.map((t) => {
        const s = subjects.find((s) => s.id === t.subjId);
        return [t.text, t.priority, t.done, s?.name ?? "—"].map(csvCell).join(",");
      })).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type:"text/csv" }));
    a.download = "tasks.csv"; a.click();
  };

  return (
    <div className="pc">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:".85rem" }}>
        <h3 style={{ margin:0 }}>Tasks</h3>
        <div className="wide-only" style={{ gap:".3rem", alignItems:"center" }}>
          <button className="export-btn" onClick={exportTasks}>Tasks as CSV</button>
          <button className="export-btn" onClick={() => exportSessionCSV(sessionLog, subjects)}>Sessions as CSV</button>
        </div>
      </div>

      {/* Filter */}
      <div style={{ display:"flex", gap:".25rem", flexWrap:"wrap", marginBottom:".75rem" }}>
        {["all","high","medium","low"].map((f) => (
          <button key={f} className={`mb${filter===f?" active":""}${"" }`} onClick={() => setFilter(f)} style={{ fontSize:".78rem", padding:".2rem .5rem" }}>{f}</button>
        ))}
      </div>

      {/* Add task */}
      <form className="task-add" style={{ display:"flex", gap:".3rem", marginBottom:".35rem", flexWrap:"wrap" }} onSubmit={handleAdd}>
        <input className="ai" style={{ flex:1, minWidth:120 }} placeholder="Add task…" value={newTask} onChange={(e) => setNewTask(e.target.value)} />
        <select aria-label="Priority" className="ai" style={{ width:"auto" }} value={priority} onChange={(e) => setPriority(e.target.value)}>
          {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select aria-label="Subject" className="ai" style={{ width:"auto" }} value={subjTag} onChange={(e) => setSubjTag(e.target.value)}>
          <option value="">No subject</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input type="date" className="ai task-due" aria-label="Due date" title="Due date" min={todayStr()} value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="ba" type="submit">Add</button>
      </form>

      {/* Auto-detect hint */}
      <div style={{ display:"flex", alignItems:"center", gap:".5rem", marginBottom:".65rem" }}>
        {detected && !subjTag && (
          <div style={{ fontSize:".78rem", color: detected.color, fontFamily:"var(--mono)", display:"flex", alignItems:"center", gap:".35rem" }}>
            <span style={{ width:8, height:8, borderRadius:2, background:detected.color, display:"inline-block" }} />
            Auto-detected: {detected.name}
          </div>
        )}
        <label className="wide-only" style={{ fontSize:".78rem", color:"var(--muted)", cursor:"pointer", marginLeft:"auto", alignItems:"center", gap:".3rem" }}>
          <input type="checkbox" checked={autoDetect} onChange={(e) => setAutoDetect(e.target.checked)} style={{ accentColor:"var(--cyan)" }} />
          Auto-detect subject
        </label>
      </div>

      {visible.length === 0 && <p className="log-empty">{filter !== "all" ? "No tasks for this filter." : tasks.some((t) => t.done && !t.cleared) ? "Everything is done. Well done!" : "No tasks yet. Add one above."}</p>}

      {visible.map((t) => {
        const subj = subjects.find((s) => s.id === t.subjId);
        return (
          <div
            className="task"
            key={t.id}
            draggable
            onDragStart={() => onDragStart(t.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => onDrop(t.id)}
          >
            <span className="drag-handle" title="Drag to reorder">⣿</span>
            <div className={`tck${t.done?" done":""}`} onClick={() => togTask(t.id)}>{t.done && "✓"}</div>
            <span className="priority-dot" style={{ background: PRIORITY_COLORS[t.priority] ?? "var(--muted)" }} />
            <span className={`ttx${t.done?" done":""}`} style={{ flex:1 }}>
              <span translate="no">{t.text}</span>
              {subj && <span className="subj-tag" style={{ fontFamily:"var(--mono)", fontSize:".78rem", "--c":subj.color, marginLeft:".4rem" }}>#{subj.name}</span>}
              {t.dueDate && !t.done && <span style={{ fontFamily:"var(--mono)", fontSize:".78rem", color:"var(--muted)", marginLeft:".4rem" }}>{dueLabel(t.dueDate)}</span>}
              {t.rescheduled && <span style={{ fontFamily:"var(--mono)", fontSize:".78rem", color:"var(--amber)", marginLeft:".35rem" }}>↻ rescheduled</span>}
            </span>
            <select aria-label="Priority" className="ei" style={{ width:68, fontSize:".78rem" }} value={t.priority} onChange={(e) => updateTask(t.id, { priority:e.target.value })}>
              {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <button className="tdl" onClick={() => delTask(t.id)}>✕</button>
          </div>
        );
      })}
      <DoneTasks tasks={tasks} togTask={togTask} clearDone={clearDone} bringBack={bringBack} />
    </div>
  );
}

/** What is finished: folded away under the list, and cleared with one press. */
function DoneTasks({ tasks, togTask, clearDone, bringBack }) {
  const [cleared, setCleared] = useState(null);
  const done = useMemo(() => tasks.filter((t) => t.done && !t.cleared).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)), [tasks]);
  if (!done.length) return cleared && (
    <div className="done-note" role="status"><span>{cleared.size === 1 ? "1 task cleared" : `${cleared.size} tasks cleared`}</span><button className="link" onClick={() => { bringBack(cleared); setCleared(null); }}>Undo</button></div>
  );
  return (
    <details className="done-tasks" open={done.length <= 3 || undefined}>
      <summary>Completed ({done.length})</summary>
      {done.map((t) => (
        <div className="task" key={t.id}>
          <button type="button" className="tck done" aria-label="Not done yet" title="Not done yet" onClick={() => togTask(t.id)}>✓</button>
          <span translate="no" className="ttx done">{t.text}</span>
        </div>
      ))}
      <button className="btn-o" onClick={() => { setCleared(new Set(done.map((t) => t.id))); clearDone(); }}>Clear completed</button>
    </details>
  );
}

// ── Voice planner card ────────────────────────────────────────────────────
function VoicePlannerCard() {
  const { subjects, addTasks, setTasks } = useApp();
  const [result, setResult] = useState(null);          // what was just added: { ai, tasks, ids }

  const onTasks = ({ tasks, ai }) => setResult({ ai, tasks, ids: addTasks(tasks) });
  const { listening, thinking, transcript, interimText, error, lang, setLang, start, stop, again, reset, plan, supported } =
    useVoicePlanner({ subjects, onTasks });

  const undo = () => {
    const ids = new Set(result.ids);
    setTasks((ts) => ts.filter((t) => !ids.has(t.id)));
    setResult(null); reset();
  };
  const drop = (i) => {                                 // one task was misheard: only that one goes
    const id = result.ids[i]; setTasks((ts) => ts.filter((t) => t.id !== id));
    if (result.ids.length === 1) { setResult(null); reset(); return; }
    setResult({ ...result, tasks: result.tasks.filter((_, k) => k !== i), ids: result.ids.filter((_, k) => k !== i) });
  };
  const retry = () => {                                 // the AI was unreachable: replace the rough version
    const said = transcript; undo(); plan(said);
  };
  const speak = () => { setResult(null); start(); };

  return (
    <div className="sc voice-card">
      <h4>Say your tasks</h4>
      {!supported ? (
        <p className="voice-hint">Voice does not work in this browser. Try Chrome.</p>
      ) : (
        <>
          <div className="voice-row">
            <button
              className={`voice-btn${listening ? " listening" : ""}`}
              onClick={listening ? stop : speak}
              disabled={thinking}
              aria-label={listening ? "Stop and make tasks" : "Speak your tasks"}
            >
              <Icon name={listening ? "pause" : "mic"} size={24} />
            </button>
            <div>
              <div className="voice-state" aria-live="polite">
                {listening ? "Listening… tap when done" : thinking ? "AI is sorting your tasks…" : "Tap to speak"}
              </div>
              <div className="voice-hint">Say everything in one go. AI separates the tasks, sets priority and adds them to your board.</div>
            </div>
          </div>

          {(listening || thinking) && (
            <div className="voice-actions voice-fix">
              {listening && <button className="btn-p" onClick={stop}>Done</button>}
              {listening && <button className="btn-o" onClick={again} disabled={!transcript && !interimText}>Clear and say again</button>}
              <button className="btn-o" onClick={reset}>Cancel</button>
            </div>
          )}

          {!listening && !thinking && !result && (
            <div className="voice-lang" role="group" aria-label="Speaking language">
              {[["hi-IN", "Hindi + English"], ["en-IN", "English"]].map(([id, label]) => (
                <button key={id} className={`mb${lang === id ? " active" : ""}`} aria-pressed={lang === id} onClick={() => setLang(id)}>{label}</button>
              ))}
            </div>
          )}

          {(transcript || interimText) && (
            <div className="voice-transcript">
              {transcript} {interimText && <span className="voice-interim">{interimText}</span>}
            </div>
          )}
          {error && <div className="ab warn" role="alert">{error}</div>}

          {result && (
            <div className="voice-result">
              <div className="voice-state">{result.tasks.length} task{result.tasks.length > 1 ? "s" : ""} added, most important first</div>
              {!result.ai && <div className="ab warn">AI could not be reached, so these were split by simple rules. Check them or try the AI again.</div>}
              <ol>
                {result.tasks.map((t, i) => {
                  const subj = subjects.find((s) => s.id === t.subjId);
                  const meta = [dueLabel(t.dueDate), t.estimatedMins && `${t.estimatedMins} min`, subj?.name].filter(Boolean).join(", ");
                  return (
                    <li key={result.ids[i]}>
                      <span className="priority-dot" style={{ background: PRIORITY_COLORS[t.priority] }} />
                      <div>
                        <strong translate="no">{t.text}</strong>
                        <small>{t.priority}{t.reason ? `: ${t.reason}` : ""}</small>
                        {meta && <small>{meta}</small>}
                      </div>
                      <button className="tdl" aria-label="Remove this task" title="Remove this task" onClick={() => drop(i)}>✕</button>
                    </li>
                  );
                })}
              </ol>
              <div className="voice-actions">
                {!result.ai && <button className="btn-p" onClick={retry}>Try AI again</button>}
                <button className="btn-o" onClick={undo}>Undo</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Smart routine card ────────────────────────────────────────────────────
function RoutineCard() {
  const { tasks, sessionLog } = useApp();
  const [freeHours, setFreeHours] = useState(6);

  const peakHour = useMemo(() => {
    const arr = new Array(24).fill(0);
    sessionLog.forEach((e) => { if (e.hour >= 0 && e.hour < 24) arr[e.hour] += e.secs; });
    return arr.indexOf(Math.max(...arr)) || 10;
  }, [sessionLog]);

  const routine = useMemo(
    () => generateRoutine(tasks, freeHours, peakHour),
    [tasks, freeHours, peakHour]
  );

  return (
    <div className="sc">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:".85rem" }}>
        <h4 style={{ margin:0 }}>Plan for the day</h4>
        <div style={{ display:"flex", alignItems:"center", gap:".4rem", fontSize:".78rem", color:"var(--muted)" }}>
          Free time:
          <input
            aria-label="Free hours" className="goal-input" type="number" min="1" max="16" value={freeHours}
            onChange={(e) => setFreeHours(+e.target.value)}
            style={{ width:44 }}
          />
          hrs
        </div>
      </div>

      {routine.length === 0 ? (
        <p className="log-empty">Add pending tasks to generate a routine.</p>
      ) : (
        routine.map((r, i) => (
          <div key={i} className={`routine-row${r.isPeak?" routine-peak":""}`}>
            <span className="routine-time">{r.label}</span>
            <span className="routine-task" translate="no">{r.task.text}</span>
            {r.isPeak && <span style={{ fontFamily:"var(--mono)", fontSize:".78rem", color:"var(--cyan)", whiteSpace:"nowrap" }}>peak</span>}
            <span className="routine-dur">{r.durationMins}m</span>
          </div>
        ))
      )}

      <div style={{ fontSize:".78rem", color:"var(--muted)", marginTop:".55rem", fontFamily:"var(--mono)" }}>
        {`You usually study most around ${peakHour}:00.`}
      </div>
    </div>
  );
}
