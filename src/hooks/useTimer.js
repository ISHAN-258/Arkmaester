import { useState, useRef, useEffect, useCallback } from "react";
import { sfxTick, sfxSessionEnd, sfxBreakEnd } from "../utils/audio.js";
import { requestNotifPermission, sendNotif } from "../utils/notifications.js";
import { toDateStr } from "../utils/helpers.js";
import { resetFocusStats, takeFocusStats } from "../utils/focusStats.js";
import { everySecond } from "../utils/ticker.js";
import { DEF_POMO_MINS } from "../utils/constants.js";

const KEY = "ark:timer", OLD = 12 * 36e5;
const read = () => { try { const t = JSON.parse(localStorage.getItem(KEY)); return t && ["focus", "short", "long"].includes(t.mode) ? t : null; } catch { return null; } };
const write = (t) => { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch {} };
/** Seconds left of a round that ends at `end`. */
export const leftOf = (end, now = Date.now()) => Math.max(0, Math.ceil((end - now) / 1000));
/** The finished round as it is saved. Its id is the end time, so a round finished in two tabs is one round. */
export function entryOf({ end, secs, subjId }, extra = {}) { const d = new Date(end); return { id: end, date: toDateStr(d), hour: d.getHours(), subjId: subjId ?? null, secs, ts: end, notes: "", ...extra }; }

/** A focus round that is stopped early: the part that was studied, from one minute on. */
export function partOf(r, now = Date.now()) {
  const secs = r.mode === "focus" ? r.secs - (r.running ? leftOf(r.end, now) : r.left) : 0;
  return secs >= 60 ? { ...r, end: now, secs } : null;
}

/**
 * The round. It is kept as an end time, not as a count: a slow or sleeping tab, or a reload, does not change it.
 * Calls onSessionComplete(entry) when a focus round is over, also when that happened while the page was closed.
 */
export function useTimer({ pomoMins = DEF_POMO_MINS, activeSubjId = null, setActiveSubjId, onSessionComplete, ready = true }) {
  const [mode, setModeState] = useState("focus");
  const [tl, setTl] = useState(pomoMins.focus * 60);
  const [running, setRunning] = useState(false);
  const round = useRef({ mode: "focus", running: false, end: 0, left: pomoMins.focus * 60, secs: pomoMins.focus * 60 });
  const now = useRef({}); now.current = { pomoMins, activeSubjId, onSessionComplete, setActiveSubjId };

  const put = useCallback((next) => {
    round.current = next; setModeState(next.mode); setRunning(next.running); setTl(next.running ? leftOf(next.end) : next.left);
    write(next.running || next.left < next.secs ? next : null);
  }, []);
  const fresh = useCallback((m) => { const secs = now.current.pomoMins[m] * 60; return { mode: m, running: false, end: 0, left: secs, secs }; }, []);

  const finish = useCallback((quiet) => {
    const r = round.current; put(fresh(r.mode));
    if (r.mode === "focus") {
      if (!quiet) { sfxSessionEnd(); sendNotif("Session Done!", "Take a break — great work."); }
      now.current.onSessionComplete?.(entryOf({ ...r, subjId: r.subjId ?? now.current.activeSubjId }, takeFocusStats()));
    } else if (!quiet) { sfxBreakEnd(); sendNotif("Break Over", "Back to work!"); }
  }, [put, fresh]);

  // A round from before the reload goes on, or is counted if it ended meanwhile
  const back = useRef(false);
  useEffect(() => {
    if (!ready || back.current) return; back.current = true;
    const old = read(); if (!old || !(old.secs > 0)) { put(fresh("focus")); return; }
    if (old.subjId) now.current.setActiveSubjId?.(old.subjId);
    if (!old.running) { round.current = old; put(old); return; }
    round.current = old;
    if (old.end > Date.now()) put(old);
    else if (Date.now() - old.end < OLD) finish(true);
    else put(fresh("focus"));
  }, [ready, put, fresh, finish]);

  useEffect(() => {
    if (!running) return;
    return everySecond(() => {
      const r = round.current; if (!r.running) return;
      const left = leftOf(r.end);
      if (left <= 0) return finish(false);
      if (left <= 5 && r.mode === "focus") sfxTick();
      setTl(left);
    });
  }, [running, finish]);

  // The subject can still be changed while it runs
  useEffect(() => { const r = round.current; if (back.current && r.running && r.subjId !== activeSubjId) { r.subjId = activeSubjId; write(r); } }, [activeSubjId]);

  // Stopped early, by reset, skip or another mode: what was studied until now is saved, not thrown away
  const keep = useCallback(() => { const r = round.current, p = partOf(r); if (p) now.current.onSessionComplete?.(entryOf({ ...p, subjId: r.subjId ?? now.current.activeSubjId }, takeFocusStats())); }, []);
  const setMode = useCallback((m) => { if (m === round.current.mode && round.current.running) return; keep(); put(fresh(m)); }, [put, fresh, keep]);
  const resetTimer = useCallback(() => { keep(); put(fresh(round.current.mode)); }, [put, fresh, keep]);
  /** The laptop has the same round: this one goes away without being saved. */
  const dropTimer = useCallback(() => put(fresh(round.current.mode)), [put, fresh]);
  const toggleTimer = useCallback(() => {
    const r = round.current;
    if (r.running) return put({ ...r, running: false, left: Math.max(1, leftOf(r.end)), end: 0 });
    if (r.left >= r.secs) resetFocusStats();
    void requestNotifPermission();                             // for “Session Done!”; asked at the first start, not on opening
    put({ ...r, running: true, end: Date.now() + r.left * 1000, subjId: now.current.activeSubjId });
  }, [put]);
  const skipMode = useCallback(() => setMode(round.current.mode === "focus" ? "short" : "focus"), [setMode]);

  // New lengths in the settings: only for a round that has not started
  useEffect(() => { const r = round.current; if (back.current && !r.running && r.left >= r.secs) put(fresh(r.mode)); }, [pomoMins, put, fresh]);

  return { mode, setMode, tl, running, toggleTimer, resetTimer, dropTimer, skipMode, total: round.current.secs };
}
