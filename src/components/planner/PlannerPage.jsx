import Icon from "../common/Icon.jsx";
import { useState, useMemo, useCallback, useRef } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useVoicePlanner } from "../../hooks/useVoicePlanner.js";
import { sortTasksSmart } from "../../utils/planner.js";
import Ruler from "../common/Ruler.jsx";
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
      <Views tabs={[["tasks", "Tasks"], ["exam", "Exams"], ["day", "Day"], ["subjects", "Subjects"]]}>
        <div data-in="tasks"><TaskBoard /></div>
        <div data-in="exam"><ExamCard /></div>
        <div data-in="day"><RoutineCard /></div>
        <div data-in="subjects"><SubjectTracker /></div>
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

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newSubj.trim()) return;
    addSubject({ id: Date.now(), name: newSubj.trim(), color: colorPick, target: 10, manualHours: 0 });
    setNewSubj(""); setColorPick(SUBJ_COLORS[Math.floor(Math.random() * SUBJ_COLORS.length)]);
  };

  return (
    <div className="pc">
      {!subjectsWithHours.length && <div className="first"><h2>What do you study?</h2><p>With subjects, every round shows where the time went.</p></div>}
      {subjectsWithHours.map((s) => {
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
              <span className="sh">{`${s.hours.toFixed(1)}h of`}</span>
              <input className="ei" type="number" min="1" max="200" value={s.target} aria-label="Target hours" title="Target hours" onChange={(e) => updateSubject(s.id, "target", +e.target.value)} />
              <button className="tdl" onClick={() => deleteSubject(s.id)} aria-label="Delete" title="Delete">✕</button>
            </div>
            <Ruler value={s.hours} max={s.target || 1} big={s.target > 40 ? 20 : s.target > 12 ? 5 : 1} label={s.name} />
          </div>
        );
      })}

      <form className="add-row" onSubmit={handleAdd}>
        <input className="ai" placeholder="New subject…" value={newSubj} onChange={(e) => setNewSubj(e.target.value)} />
        <select aria-label="Subject colour"
          className="ai subj-colour" style={{ color: colorPick }}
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
  const dragId = useRef(null);
  const said = useVoice();

  // Auto-detect subject while typing
  const detected = useMemo(() => {
    if (!newTask.trim()) return null;
    return detectSubjectLabel(newTask, subjects);
  }, [newTask, subjects]);

  const sorted = useMemo(() => sortTasksSmart(tasks), [tasks]);
  const visible = useMemo(() => {
    const open = sorted.filter((t) => !t.done);
    return filter === "all" ? open : open.filter((t) => t.priority === filter);
  }, [sorted, filter]);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const subjId = subjTag === "none" ? null : subjTag ? +subjTag : detected?.id ?? null;
    addTask(newTask.trim(), { priority, subjId, ...(due ? { dueDate: due } : {}) });
    setNewTask(""); setDue(""); setSubjTag("");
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
      <form className="write" onSubmit={handleAdd}>
        <input placeholder={said.supported ? "Write a task, or say them all" : "Write a task"} aria-label="Add a task" maxLength={200} value={newTask} onChange={(e) => setNewTask(e.target.value)} />
        {newTask.trim() ? <button className="btn-p" type="submit">Add</button> : said.supported && (
          <button type="button" className={`write-mic${said.listening ? " on" : ""}`} onClick={said.listening ? said.stop : said.speak} disabled={said.thinking} aria-label={said.listening ? "Stop and make tasks" : "Speak your tasks"}><Icon name={said.listening ? "pause" : "mic"} size={22} /></button>)}
        {newTask.trim() && <div className="write-more">
          <select aria-label="Priority" className="ai" value={priority} onChange={(e) => setPriority(e.target.value)}>{TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
          <select aria-label="Subject" className="ai" value={subjTag || (detected ? "" : "none")} onChange={(e) => setSubjTag(e.target.value)}>
            {detected && <option value="">{detected.name}</option>}<option value="none">No subject</option>
            {subjects.filter((x) => x.id !== detected?.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <input type="date" className="ai" aria-label="Due date" title="Due date" min={todayStr()} value={due} onChange={(e) => setDue(e.target.value)} />
        </div>}
      </form>
      <VoiceSaid said={said} />

      {tasks.filter((t) => !t.done).length > 6 && <select className="ai task-filter" aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value)}>{[["all", "All tasks"], ["high", "High priority"], ["medium", "Medium priority"], ["low", "Low priority"]].map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>}

      {visible.length === 0 && (filter !== "all" ? <p className="suite-muted">No tasks for this filter.</p> : tasks.some((t) => t.done && !t.cleared) ? <p className="suite-muted">Everything is done. Well done!</p> : <div className="first"><h2>Nothing to do yet</h2><p>Say everything in one go, like “DBMS assignment tomorrow, then revise deadlocks”. It is split and sorted for you.</p></div>)}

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
            <button type="button" className="tck" aria-label="It is done" title="It is done" onClick={() => togTask(t.id)} />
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
            <button className="tdl" aria-label="Remove this task" title="Remove this task" onClick={() => delTask(t.id)}>✕</button>
          </div>
        );
      })}
      <DoneTasks tasks={tasks} togTask={togTask} clearDone={clearDone} bringBack={bringBack} />
      {tasks.length > 0 && <p className="wide-only csv"><button className="link" onClick={exportTasks}>Tasks as CSV</button>{sessionLog.length > 0 && <button className="link" onClick={() => exportSessionCSV(sessionLog, subjects)}>Sessions as CSV</button>}</p>}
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

// ── Tasks by voice ────────────────────────────────────────────────────
/** Listening, sorting and what came out of it. The button for it stands in the line where tasks are written. */
function useVoice() {
  const { subjects, addTasks, setTasks } = useApp();
  const [result, setResult] = useState(null);          // what was just added: { ai, tasks, ids }

  const onTasks = ({ tasks, ai }) => setResult({ ai, tasks, ids: addTasks(tasks) });
  const voice = useVoicePlanner({ subjects, onTasks }), { transcript, start, reset, plan } = voice;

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

  return { ...voice, subjects, result, undo, drop, retry, speak };
}
function VoiceSaid({ said }) {
  const { listening, thinking, transcript, interimText, error, lang, setLang, stop, again, reset, supported, subjects, result, undo, drop, retry } = said;
  if (!supported) return null;
  return (
    <div className="voice-card">
      {!listening && !thinking && !result && <label className="voice-lang">The mic hears <select className="ai" value={lang} onChange={(e) => setLang(e.target.value)}>{[["hi-IN", "Hindi + English"], ["en-IN", "English"]].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
      {(listening || thinking) && <div className="voice-state" role="status">{listening ? "Listening. Say everything in one go." : "AI is sorting your tasks…"}</div>}
          {(transcript || interimText) && (
            <div className="voice-transcript">
              {transcript} {interimText && <span className="voice-interim">{interimText}</span>}
            </div>
          )}
          {(listening || thinking) && (
            <div className="voice-actions voice-fix">
              {listening && <button className="btn-p" onClick={stop}>Done</button>}
              {listening && <button className="btn-o" onClick={again} disabled={!transcript && !interimText}>Clear and say again</button>}
              <button className="btn-o" onClick={reset}>Cancel</button>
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
    const most = Math.max(...arr);
    return most > 0 ? arr.indexOf(most) : null;         // nothing studied yet: nothing is known, and nothing is claimed
  }, [sessionLog]);

  const routine = useMemo(
    () => generateRoutine(tasks, freeHours, peakHour ?? undefined),
    [tasks, freeHours, peakHour]
  );

  return (
    <div className="sc">
      {routine.length === 0 ? <div className="first"><h2>Write a task first</h2><p>Then the day is laid out here, the hardest one at your best hour.</p></div> : (
        <>
          <label className="free">Free today <input aria-label="Free hours" className="goal-input" type="number" min="1" max="16" value={freeHours} onChange={(e) => setFreeHours(+e.target.value)} /> hours</label>
          {routine.map((r, i) => (
            <div key={i} className="routine-row">
              <span className="routine-time">{r.label}</span>
              <span className="routine-task" translate="no">{r.task.text}</span>
              {r.isPeak && peakHour !== null && <small>your best hour</small>}
              <span className="routine-dur">{r.durationMins}m</span>
            </div>
          ))}
          {peakHour !== null && <p className="suite-muted">{`You usually study most around ${peakHour}:00.`}</p>}
        </>
      )}
    </div>
  );
}
