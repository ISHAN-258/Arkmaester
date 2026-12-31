import { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from "react";
import { storageGet, storageSet, saveChanges, KEYS } from "../utils/storage.js";
import { DEF_TASKS, DEF_SUBJ, DEF_POMO_MINS } from "../utils/constants.js";
import { enrichSubjectsWithHours } from "../utils/analytics.js";
import { currentStreak, todayStr } from "../utils/helpers.js";
import { fireConfetti } from "../utils/export.js";
import { setSelectedSound as audioSetSound } from "../utils/audio.js";
import { isOrgAdmin } from "../utils/auth.js";
import { weakChapters } from "../utils/exam.js";
import { loadQuizLog } from "../utils/quizLog.js";
import { rescheduleOverdueTasks } from "../utils/planner.js";

// ── Context ────────────────────────────────────────────────────────────────
const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

// The page a reminder asked for. Read here because App.jsx takes it out of the address before the first drawing.
const FIRST_PAGE = new URLSearchParams(globalThis.location?.search || "").get("go");

// ── Provider ───────────────────────────────────────────────────────────────
export function AppProvider({ children }) {
  // ── Core data ────────────────────────────────────────────────────────────
  const [tasks,       setTasksState]    = useState(DEF_TASKS);
  const [subjects,    setSubjectsState] = useState(DEF_SUBJ);
  const [sessionLog,  setSessionLog]    = useState([]);
  const [studiedDays, setStudiedDays]   = useState(new Set());

  // ── Exams, and chapters that are still weak ───────────────────────────────
  const [exams, setExams] = useState([]);
  const [weak, setWeak] = useState([]);
  const saveExam = useCallback((exam) => setExams((prev) => { const next = prev.some((e) => e.id === exam.id) ? prev.map((e) => (e.id === exam.id ? exam : e)) : [...prev, exam]; void saveChanges(KEYS.EXAMS, prev, next); return next; }), []);
  const removeExam = useCallback((id) => setExams((prev) => { const next = prev.filter((e) => e.id !== id); void saveChanges(KEYS.EXAMS, prev, next); return next; }), []);
  useEffect(() => {
    const look = () => loadQuizLog().then((l) => setWeak(weakChapters(l))); if (!isOrgAdmin()) { storageGet(KEYS.EXAMS, []).then((l) => setExams(Array.isArray(l) ? l.filter((e) => e?.date && Array.isArray(e.topics)) : [])); look(); }
    window.addEventListener("ark:quiz", look); return () => window.removeEventListener("ark:quiz", look);
  }, []);

  // ── Pomodoro settings ─────────────────────────────────────────────────────
  const [pomoMins, setPomoMinsState] = useState(DEF_POMO_MINS);
  const pomoMinsRef = useRef(DEF_POMO_MINS);
  const setPomoMins = useCallback((m) => {
    pomoMinsRef.current = m;
    setPomoMinsState(m);
    void storageSet(KEYS.POMO_MINS, m);
  }, []);

  // ── Sound ─────────────────────────────────────────────────────────────────
  const [selectedSound, setSelectedSoundState] = useState("piano");
  const setSelectedSound = useCallback((s) => {
    setSelectedSoundState(s);
    audioSetSound(s);
    void storageSet(KEYS.SOUND, s);
  }, []);

  // ── Goals ─────────────────────────────────────────────────────────────────
  const [dailyGoalHrs,  setDailyGoalHrsState]  = useState(4);
  const [weeklyGoalHrs, setWeeklyGoalHrsState] = useState(20);
  const setDailyGoalHrs  = useCallback((h) => { setDailyGoalHrsState(h);  void storageSet(KEYS.DAILY_GOAL,  h); }, []);
  const setWeeklyGoalHrs = useCallback((h) => { setWeeklyGoalHrsState(h); void storageSet(KEYS.WEEKLY_GOAL, h); }, []);

  // ── Distraction log (for tracker) ────────────────────────────────────────
  const [distractionLog, setDistractionLog] = useState([]);
  const [tracks, setTracks] = useState([]);

  // ── Toast / modals ────────────────────────────────────────────────────────
  const [toast,       setToast]       = useState(null);
  const [reportEntry, setReportEntry] = useState(null);
  const [notesModal,  setNotesModal]  = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((t) => {
    clearTimeout(toastTimerRef.current);
    setToast(t);
    toastTimerRef.current = setTimeout(() => setToast(null), 5000);
  }, []);

  // ── Active subject (for timer) ────────────────────────────────────────────
  const [activeSubjId, setActiveSubjId] = useState(null);

  // ── Active page ────────────────────────────────────────────────────────────
  const [page, setPage] = useState(() => { if (isOrgAdmin()) return "team"; const go = FIRST_PAGE; return ["planner", "revise", "study", "rank"].includes(go) ? go : "home"; });
  useEffect(() => {                                             // a reminder was tapped while the app was open
    const h = (e) => { if (["planner", "revise", "study"].includes(e.data?.go) && !isOrgAdmin()) setPage(e.data.go); };
    navigator.serviceWorker?.addEventListener("message", h); return () => navigator.serviceWorker?.removeEventListener("message", h);
  }, []);

  // ── Load persisted data ───────────────────────────────────────────────────
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    (async () => {
      const [tk, su, log, sd, pm, snd, dg, wg, dl] = await Promise.all([
        storageGet(KEYS.TASKS,          DEF_TASKS),
        storageGet(KEYS.SUBJECTS,       DEF_SUBJ),
        storageGet(KEYS.SESSION_LOG,    []),
        storageGet(KEYS.STUDIED_DAYS,   []),
        storageGet(KEYS.POMO_MINS,      DEF_POMO_MINS),
        storageGet(KEYS.SOUND,          "piano"),
        storageGet(KEYS.DAILY_GOAL,     4),
        storageGet(KEYS.WEEKLY_GOAL,    20),
        storageGet(KEYS.DISTRACTION_LOG,[]),
      ]);
      setTasksState(rescheduleOverdueTasks(tk));
      setSubjectsState(su);
      setSessionLog(log);
      setStudiedDays(new Set((Array.isArray(sd) ? sd : []).filter((d) => typeof d === "string")));   // older versions kept only the day of the month, which cannot be told apart
      pomoMinsRef.current = pm;
      setPomoMinsState(pm);
      audioSetSound(snd);
      setSelectedSoundState(snd);
      setDailyGoalHrsState(dg);
      setWeeklyGoalHrsState(wg);
      setDistractionLog(dl);
      setLoaded(true);
    })();
  }, []);

  // ── Session complete callback (passed to useTimer) ────────────────────────
  const handleSessionComplete = useCallback((entry) => {
    setSessionLog((prev) => {
      if (prev.some((e) => e.id === entry.id)) return prev;      // the same round, finished in two tabs
      const enriched = { ...entry, sessionIndex: prev.filter((e) => e.date === entry.date).length + 1 };
      const next = [...prev, enriched];
      void saveChanges(KEYS.SESSION_LOG, prev, next);
      showToast({ subjId: enriched.subjId, secs: enriched.secs, entry: enriched });
      setTimeout(() => setNotesModal({ entry: enriched }), 400);
      return next;
    });
  }, [showToast]);

  // ── Tasks CRUD ────────────────────────────────────────────────────────────
  const setTasks = useCallback((updater) => {
    setTasksState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      const a = prev.map((t) => t.id), b = new Set(next.map((t) => t.id)), keep = a.filter((id) => b.has(id));
      if (next.map((t) => t.id).filter((id) => a.includes(id)).join() !== keep.join()) void storageSet(KEYS.TASKS, next);   // dragged into another order
      else void saveChanges(KEYS.TASKS, prev, next);
      return next;
    });
  }, []);
  const addTask    = useCallback((text, extras = {}) => setTasks((ts) => [...ts, { id:Date.now(), text, done:false, priority:"medium", ...extras }]), [setTasks]);
  // Several at once: every task needs its own id, Date.now() alone would repeat
  const addTasks   = useCallback((list) => {
    const base = Date.now();
    const made = list.map((t, i) => ({ done:false, priority:"medium", ...t, id: base + i }));
    setTasks((ts) => [...ts, ...made]);
    return made.map((t) => t.id);
  }, [setTasks]);
  const togTask    = useCallback((id) => setTasks((ts) => ts.map((t) => t.id === id ? { ...t, done: !t.done, doneAt: t.done ? undefined : Date.now(), cleared: undefined } : t)), [setTasks]);
  // Cleared tasks leave the list but still count as done in the report. The newest 300 are kept.
  const clearDone  = useCallback(() => setTasks((ts) => { const next = ts.map((t) => (t.done && !t.cleared ? { ...t, cleared: true } : t)), extra = next.filter((t) => t.cleared).length - 300; let n = 0; return extra > 0 ? next.filter((t) => !t.cleared || ++n > extra) : next; }), [setTasks]);
  const bringBack  = useCallback((ids) => setTasks((ts) => ts.map((t) => (ids.has(t.id) ? { ...t, cleared: undefined } : t))), [setTasks]);
  const delTask    = useCallback((id) => setTasks((ts) => ts.filter((t) => t.id !== id)), [setTasks]);
  const updateTask = useCallback((id, changes) => setTasks((ts) => ts.map((t) => t.id === id ? { ...t, ...changes } : t)), [setTasks]);

  // ── Subjects CRUD ─────────────────────────────────────────────────────────
  const saveSubjects   = useCallback((s) => { setSubjectsState(s); void storageSet(KEYS.SUBJECTS, s); }, []);
  const updateSubject  = useCallback((id, field, val) => saveSubjects(subjects.map((s) => s.id === id ? { ...s, [field]: val } : s)), [saveSubjects, subjects]);
  const deleteSubject  = useCallback((id) => saveSubjects(subjects.filter((s) => s.id !== id)), [saveSubjects, subjects]);
  const addSubject     = useCallback((s) => saveSubjects([...subjects, s]), [saveSubjects, subjects]);

  // ── Session log ───────────────────────────────────────────────────────────
  const clearSessionLog = useCallback(() => setSessionLog((prev) => { void saveChanges(KEYS.SESSION_LOG, prev, []); return []; }), []);
  const updateSessionNotes = useCallback((entryId, notes) => {
    setSessionLog((prev) => {
      const next = prev.map((e) => e.id === entryId ? { ...e, notes } : e);
      void saveChanges(KEYS.SESSION_LOG, prev, next);
      return next;
    });
  }, []);

  // ── Studied days ──────────────────────────────────────────────────────────
  const toggleDay = useCallback((day) => {
    if (day > todayStr()) return;
    setStudiedDays((prev) => {
      const ns = new Set(prev);
      ns.has(day) ? ns.delete(day) : ns.add(day);
      void storageSet(KEYS.STUDIED_DAYS, [...ns]);
      return ns;
    });
  }, []);
  const allDays = useMemo(() => new Set([...studiedDays, ...sessionLog.map((e) => e.date)]), [studiedDays, sessionLog]);

  // ── Distraction log ───────────────────────────────────────────────────────
  // Phone and laptop can both add to it at the same time, so each change is made on the newest saved list
  const addDistraction = useCallback((event) => {
    const item = { ...event, id: Date.now() };
    setDistractionLog((prev) => { const next = [...prev, item]; void saveChanges(KEYS.DISTRACTION_LOG, prev, next); return next; });
  }, []);
  // The camera's record of each session. The same id comes again and again while it runs.
  useEffect(() => { if (loaded) storageGet(KEYS.TRACKER_LOG, []).then((l) => Array.isArray(l) && setTracks((mine) => [...l.filter((x) => !mine.some((m) => m.id === x.id)), ...mine])); }, [loaded]);
  const saveTrack = useCallback((entry) => setTracks((prev) => { const next = [...prev.filter((t) => t.id !== entry.id), entry].slice(-120); void saveChanges(KEYS.TRACKER_LOG, prev, next); return next; }), []);
  /** The phone may have added to it from the other side. */
  const reloadDistractions = useCallback(() => { storageGet(KEYS.DISTRACTION_LOG, []).then((l) => Array.isArray(l) && setDistractionLog(l)); }, []);
  /** The person says an alert was wrong: it must not count in their report. */
  const removeDistraction = useCallback((ts) => {
    setDistractionLog((prev) => { const next = prev.filter((d) => d.ts !== ts); void saveChanges(KEYS.DISTRACTION_LOG, prev, next); return next; });
  }, []);

  // ── Derived / computed ────────────────────────────────────────────────────
  const subjectsWithHours = useMemo(
    () => enrichSubjectsWithHours(subjects, sessionLog),
    [subjects, sessionLog]
  );

  const todayStudiedHrs = useMemo(() => {
    const today = todayStr();
    return sessionLog.filter((e) => e.date === today).reduce((a, e) => a + e.secs, 0) / 3600;
  }, [sessionLog]);

  const dailyGoalPct = Math.min(100, Math.round((todayStudiedHrs / dailyGoalHrs) * 100));

  const streak = useMemo(() => currentStreak(allDays), [allDays]);

  // Back after a while: another device may have added something
  useEffect(() => {
    if (!loaded) return;
    let left = 0;
    const h = () => {
      if (document.hidden) { left = Date.now(); return; }
      if (!left || Date.now() - left < 30e3) return;
      storageGet(KEYS.TASKS, null).then((t) => Array.isArray(t) && setTasksState(t));
      storageGet(KEYS.SESSION_LOG, null).then((l) => Array.isArray(l) && setSessionLog(l));
    };
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, [loaded]);

  // ── Confetti on goal hits ─────────────────────────────────────────────────
  const prevDailyPct  = useRef(0);
  const prevStreak    = useRef(0);
  useEffect(() => {
    if (dailyGoalPct >= 100 && prevDailyPct.current < 100) fireConfetti({ count: 70 });
    prevDailyPct.current = dailyGoalPct;
  }, [dailyGoalPct]);
  useEffect(() => {
    if (streak > 0 && streak !== prevStreak.current && streak % 5 === 0) fireConfetti({ count: 60 });
    prevStreak.current = streak;
  }, [streak]);

  // ── Context value ─────────────────────────────────────────────────────────
  const value = useMemo(() => ({
    // State
    exams, weak, saveExam, removeExam,
    tasks, subjects, subjectsWithHours,
    sessionLog, studiedDays: allDays, distractionLog, tracks, saveTrack,
    streak, todayStudiedHrs, dailyGoalPct,
    dailyGoalHrs, weeklyGoalHrs,
    pomoMins, selectedSound,
    activeSubjId, page,
    toast, reportEntry, notesModal,
    loaded,
    // Actions
    setPage,
    setPomoMins, setSelectedSound,
    setDailyGoalHrs, setWeeklyGoalHrs,
    addTask, addTasks, togTask, clearDone, bringBack, delTask, updateTask, setTasks,
    saveSubjects, updateSubject, deleteSubject, addSubject,
    clearSessionLog, updateSessionNotes,
    handleSessionComplete,
    toggleDay,
    addDistraction, removeDistraction, reloadDistractions,
    setActiveSubjId,
    showToast, setToast, setReportEntry, setNotesModal,
  }), [
    exams, weak, saveExam, removeExam,
    tasks, subjects, subjectsWithHours,
    sessionLog, allDays, distractionLog, tracks, saveTrack,
    streak, todayStudiedHrs, dailyGoalPct,
    dailyGoalHrs, weeklyGoalHrs,
    pomoMins, selectedSound,
    activeSubjId, page,
    toast, reportEntry, notesModal, loaded,
    setPomoMins, setSelectedSound, setDailyGoalHrs, setWeeklyGoalHrs,
    addTask, addTasks, togTask, clearDone, bringBack, delTask, updateTask, setTasks,
    saveSubjects, updateSubject, deleteSubject, addSubject,
    clearSessionLog, updateSessionNotes,
    handleSessionComplete, toggleDay, addDistraction, removeDistraction, reloadDistractions,
    setActiveSubjId, showToast, setToast, setReportEntry, setNotesModal,
  ]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
