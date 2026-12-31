import { everySecond } from "../utils/ticker.js";
import { noteFocus } from "../utils/focusStats.js";
import { useState, useRef, useCallback, useEffect } from "react";
import { loadMediaPipe, inferPose, readPose, isMpReady, isMpFailed } from "../utils/mediapipe.js";
import { FocusJudge } from "../utils/focusLogic.js";
import { sfxWarn } from "../utils/audio.js";
import { KINDS, Stretches } from "../utils/trackLog.js";

const SMOOTH = 4;        // looks that are averaged
const LEARN = 8;         // looks to learn how this person sits
const EMPTY = { found: false, posture: null, focus: null, issue: null, learned: 0 };
const SAVE_SECS = 30, LEAST_SECS = 15;
export const SAY = {
  away:    "You are out of the frame.",
  posture: "You have been slouching for a while. Sit up.",
  focus:   "You have been looking away for a while.",
};
const COUNTED = new Set(["posture", "focus"]);   // leaving the desk is not a distraction by itself

const push = (buf, v) => { buf.push(v); if (buf.length > SMOOTH) buf.shift(); return Math.round(buf.reduce((a, b) => a + b, 0) / buf.length); };

/**
 * Laptop camera: posture and looking away. Nothing is judged until the pose model has loaded
 * and the person's own posture is learned; there is no rough guess in between, because it gave false alerts.
 * Lives above the pages: the picture is read from a video of its own, so it goes on while the timer or another page is open.
 * onSession(entry) gets the record of the session every half minute and at the end, always with the same id.
 */
export function usePoseDetection({ onDistraction, onUndo, onSession } = {}) {
  const videoRef = useRef(null), stream = useRef(null), canvas = useRef(null), timers = useRef([]), busy = useRef(false), run = useRef(0);
  const learn = useRef([]), base = useRef(null), postures = useRef([]), focuses = useRef([]);
  const judge = useRef(new FocusJudge()), book = useRef(new Stretches()), session = useRef(0), shownIn = useRef(null);
  const cb = useRef({}); cb.current = { onSession };
  const save = useCallback(() => { if (!session.current) return; const e = book.current.entry(session.current); if (e.secs >= LEAST_SECS) cb.current.onSession?.(e); }, []);
  /** The visible video of the tracker page shows the same camera. */
  const view = useCallback((el) => { shownIn.current = el; if (el) { el.srcObject = stream.current; if (stream.current) el.play?.().catch(() => {}); } }, []);

  const [active, setActive] = useState(false);
  const [err, setErr] = useState("");
  const [state, setState] = useState("idle");        // idle | loading | learning | on | failed
  const [met, setMet] = useState(EMPTY);
  const [alert, setAlert] = useState(null);          // { kind, ts }
  const [log, setLog] = useState([]);
  const [elapsed, setElapsed] = useState(0);

  const look = useCallback(async () => {
    const v = videoRef.current, id = run.current;
    if (!v || v.readyState < 2 || !v.videoWidth || !isMpReady() || isMpFailed()) return;
    const c = canvas.current ??= document.createElement("canvas");
    const w = c.width = v.videoWidth, h = c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0, w, h);

    const raw = await inferPose(c);
    if (!raw || id !== run.current) return;                       // no answer from the model is not "nobody there"
    const pose = readPose(raw);

    if (base.current === null) {
      setState("learning");
      if (pose.ratio !== null && pose.nod !== null) learn.current.push(pose);
      const all = learn.current, n = all.length, mid = (k) => all.map((q) => q[k]).sort((a, b) => a - b)[n >> 1];
      setMet({ ...EMPTY, found: pose.ratio !== null, learned: Math.round((n / LEARN) * 100) });
      if (n >= LEARN) { base.current = { ratio: Math.max(0.05, mid("ratio")), yaw: mid("yaw"), nod: mid("nod") }; setState("on"); }
      return;
    }

    // Measured against how this person sat while learning, so a camera at the side is fine too
    let posture = null, focus = null;
    if (pose.ratio !== null) posture = push(postures.current, Math.min(100, Math.max(0, (pose.ratio / base.current.ratio) * 100)));
    else postures.current = [];                                  // can't see it: start fresh later, and say nothing now
    if (pose.found) focus = push(focuses.current, Math.max(0, 100 - Math.abs(pose.yaw - base.current.yaw) * 55));
    else focuses.current = [];

    const { issue, say } = judge.current.update({ found: pose.found, posture, focus });
    book.current.update({ found: pose.found, posture, focus, nod: pose.nod === null ? null : pose.nod - base.current.nod }); setLog(book.current.list().slice(0, 40));
    setMet({ found: pose.found, posture, focus, issue, learned: 100 }); if (pose.found) noteFocus({ posture, focus });
    if (say) {
      const ts = Date.now();
      sfxWarn();
      setAlert({ kind: say, ts });
      if (COUNTED.has(say)) onDistraction?.({ type: say, ts });
    }
  }, [onDistraction]);
  const lookRef = useRef(look);
  useEffect(() => { lookRef.current = look; }, [look]);

  const release = useCallback(() => {
    run.current++;
    timers.current.forEach((end) => end()); timers.current = [];
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    if (shownIn.current) shownIn.current.srcObject = null;
  }, []);

  const relearn = useCallback(() => { learn.current = []; base.current = null; postures.current = []; focuses.current = []; setAlert(null); setMet(EMPTY); setState("learning"); }, []);

  const start = useCallback(async () => {
    save(); session.current = 0; release(); setErr("");
    const id = run.current;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
      if (id !== run.current) { s.getTracks().forEach((t) => t.stop()); return; }   // page was left while the browser asked
      stream.current = s;
      const v = videoRef.current ??= Object.assign(document.createElement("video"), { muted: true, playsInline: true }); v.srcObject = s; if (shownIn.current) view(shownIn.current);
      s.getVideoTracks()[0].onended = () => stopRef.current?.();             // the camera was pulled out or taken by another app
      await videoRef.current.play();
    } catch (e) {
      if (id !== run.current) return;
      release();
      setErr(e.name === "NotAllowedError" ? "The camera is blocked. Allow it from the icon near the address bar, then try again."
        : e.name === "NotFoundError" ? "No camera was found on this laptop." : "The camera could not start. Close other apps that use it and try again.");
      return;
    }
    if (id !== run.current) return;
    relearn(); judge.current.reset(); book.current.reset(); session.current = Date.now(); setLog([]); setElapsed(0); setActive(true); setState("loading");
    timers.current = [
      everySecond(async () => { if (busy.current) return; busy.current = true; try { await lookRef.current(); } catch (e) { console.warn("Tracker look failed:", e); } finally { busy.current = false; } }),
      everySecond(() => { const n = Math.round((Date.now() - session.current) / 1000); setElapsed(n); if (n % SAVE_SECS === 0) save(); }),
    ];
    loadMediaPipe(() => {}, () => { if (id === run.current) setState("failed"); });
  }, [release, relearn, save, view]);

  const stop = useCallback(() => { save(); session.current = 0; release(); setActive(false); setAlert(null); setMet(EMPTY); setState("idle"); }, [release, save]);
  const stopRef = useRef(stop); stopRef.current = stop;

  /** "That is wrong": forget the alert, do not count it, and do not say it again in this session. */
  const wrong = useCallback(() => {
    if (!alert) return;
    judge.current.mute(alert.kind);
    book.current.drop(alert.kind); setLog(book.current.list().slice(0, 40));
    onUndo?.(alert.ts);
    setAlert(null);
  }, [alert, onUndo]);

  useEffect(() => { addEventListener("pagehide", save); return () => { removeEventListener("pagehide", save); save(); release(); }; }, [release, save]);

  // The screen stays awake while the camera runs
  useEffect(() => {
    if (!active) return;
    let lock, over = false;
    const wake = () => navigator.wakeLock?.request("screen").then((l) => { if (over) l.release(); else lock = l; }, () => {});
    const back = () => { if (document.visibilityState === "visible") wake(); };
    wake(); document.addEventListener("visibilitychange", back);
    return () => { over = true; lock?.release?.(); document.removeEventListener("visibilitychange", back); };
  }, [active]);

  // An alert is shown only while it is still true
  const shown = alert && met.issue === alert.kind ? alert : null;
  const going = log.find((e) => e.now);
  const status = !active ? "Camera is off"
    : state === "loading" ? "Getting ready. The first time can take a minute."
    : state === "failed" ? "The tracker could not load. Check your internet and reload the page."
    : state === "learning" ? (met.found ? `Sit the way you want to sit. Learning ${met.learned}%` : "Sit so that your head and both shoulders show")
    : !met.found ? "I can't see you" : going ? KINDS[going.k] : "All good";
  return { view, save, active, start, stop, relearn, wrong, met, alert: shown, log, elapsed, state, status, err };
}
