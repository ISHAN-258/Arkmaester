import { everySecond } from "../utils/ticker.js";
import { noteFocus } from "../utils/focusStats.js";
import { useState, useRef, useCallback, useEffect } from "react";
import { loadMediaPipe, inferPose, readPose, isMpReady, isMpFailed } from "../utils/mediapipe.js";
import { inferFace, loadFaceMesh, readFace } from "../utils/faceMesh.js";
import { Pieces } from "../utils/pieces.js";
import { askTrack, aiCheck } from "../utils/trackAi.js";
import { FocusJudge } from "../utils/focusLogic.js";
import { sfxWarn } from "../utils/audio.js";
import { KINDS, Stretches } from "../utils/trackLog.js";

const SMOOTH = 4;        // looks that are averaged
const LEARN = 8;         // looks to learn how this person sits
const FIRST_ASK = 120, ASK_EVERY = 300;      // seconds: when the AI looks over what was measured
const EMPTY = { eyes: null, kept: null, found: false, posture: null, focus: null, issue: null, learned: 0 };
const SAVE_SECS = 30, LEAST_SECS = 15;
export const SAY = {
  away:    "You are out of the frame.",
  sleepy:  "Your eyes have been closed for a while. Take a short break or stretch.",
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
  const cb = useRef({}); cb.current = { onSession, onUndo };
  const pieces = useRef(new Pieces()), openEyes = useRef([]), told = useRef([]), [ai, setAi] = useState({ state: "", at: 0 });
  const entryOf = () => { const e = book.current.entry(session.current), kept = pieces.current.kept(); return kept === null ? e : { ...e, kept, checked: pieces.current.checked() }; };
  const save = useCallback(() => { if (!session.current) return; const e = entryOf(); if (e.secs >= LEAST_SECS) cb.current.onSession?.(e); }, []);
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
    const pose = readPose(raw), face = pose.found ? readFace(await inferFace(c), w, h) : null;
    if (id !== run.current) return;

    if (base.current === null) {
      setState("learning");
      if (pose.ratio !== null && pose.nod !== null) learn.current.push({ ...pose, ...face });
      const all = learn.current, n = all.length, mid = (k) => { const l = all.map((q) => q[k]).filter((v) => v != null).sort((a, b) => a - b); return l.length * 2 >= n ? l[l.length >> 1] : null; };
      setMet({ ...EMPTY, found: pose.ratio !== null, learned: Math.round((n / LEARN) * 100) });
      if (n >= LEARN) { base.current = { ratio: Math.max(0.05, mid("ratio")), yaw: mid("yaw"), nod: mid("nod"), open: mid("open"), side: mid("side"), size: mid("size") }; setState("on"); }
      return;
    }

    // Measured against how this person sat while learning, so a camera at the side is fine too
    let posture = null, focus = null;
    if (pose.ratio !== null) posture = push(postures.current, Math.min(100, Math.max(0, (pose.ratio / base.current.ratio) * 100)));
    else postures.current = [];                                  // can't see it: start fresh later, and say nothing now
    const b = base.current;
    // The eyes join a few looks later than the head when their model was still loading
    if (face && b.open === null) { openEyes.current.push(face); const l = openEyes.current, m = (k) => l.map((q) => q[k]).sort((p, q) => p - q)[l.length >> 1]; if (l.length >= LEARN && m("open") > 0.14) Object.assign(b, { open: m("open"), side: m("side"), size: m("size") }); else if (l.length >= LEARN) openEyes.current = []; }
    const turn = pose.yaw - b.yaw, eyes = face && b.open !== null;
    // Head to one side and eyes back to the screen is still looking at the screen, so both are added with their sign
    const side = eyes && Math.abs(turn) < 1.1 ? (face.side - b.side) * 5 : 0, dir = turn + side;
    const open = eyes && Math.abs(turn) < 1.1 ? Math.min(100, Math.round((face.open / b.open) * 100)) : null;
    if (pose.found) focus = push(focuses.current, Math.max(0, 100 - Math.abs(dir) * 55));
    else focuses.current = [];

    const { issue, say } = judge.current.update({ found: pose.found, posture, focus, open });
    book.current.update({ found: pose.found, posture, focus, nod: pose.nod === null ? null : pose.nod - b.nod, open });
    pieces.current.add({ found: pose.found, turn, side: eyes ? side : null, look: dir, nod: pose.nod === null ? null : pose.nod - b.nod, open, posture, near: eyes ? Math.round((face.size / b.size) * 100) : null });
    setLog(book.current.list().slice(0, 40));
    setMet({ found: pose.found, posture, focus, issue, learned: 100, kept: pieces.current.kept(), eyes: open === null ? null : open < 45 ? "closed" : Math.abs(side) > 0.8 ? "aside" : "open" }); if (pose.found) noteFocus({ posture, focus });
    if (say) {
      const ts = Date.now();
      sfxWarn();
      setAlert({ kind: say, ts });
      if (COUNTED.has(say)) { told.current.push({ k: say, ts }); onDistraction?.({ type: say, ts }); }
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

  /** The AI goes over the pieces that are not checked yet. Its answer replaces ours: in the score, the list and the report. */
  const review = useCallback(async () => {
    const mine = session.current, p = pieces.current, log_ = book.current, said = told.current;
    if (!mine || !aiCheck.on()) return;
    const list = p.toAsk(); if (!list.length) { setAi((a) => ({ ...a, state: "clear", at: Date.now() })); return; }
    const got = await askTrack(list);
    if (!got) { p.again(list); if (mine === session.current) setAi((a) => ({ ...a, state: "failed" })); return; }
    p.settle(list, got); const fine = log_.settle(list);
    for (const s of said.filter((x) => fine[x.k]?.some(([from, to]) => x.ts >= from && x.ts < to))) cb.current.onUndo?.(s.ts);
    if (mine === session.current) { setAi({ state: "done", at: p.ai }); setLog(log_.list().slice(0, 40)); save(); }
    else cb.current.onSession?.({ ...log_.entry(mine), kept: p.kept(), checked: p.checked() });        // the camera was stopped meanwhile
  }, [save]);

  const relearn = useCallback(() => { openEyes.current = []; learn.current = []; base.current = null; postures.current = []; focuses.current = []; setAlert(null); setMet(EMPTY); setState("learning"); }, []);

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
    relearn(); judge.current.reset(); book.current = new Stretches(); pieces.current = new Pieces(); told.current = []; setAi({ state: "", at: 0 }); session.current = Date.now(); setLog([]); setElapsed(0); setActive(true); setState("loading");
    timers.current = [
      everySecond(async () => { if (busy.current) return; busy.current = true; try { await lookRef.current(); } catch (e) { console.warn("Tracker look failed:", e); } finally { busy.current = false; } }),
      everySecond(() => { const n = Math.round((Date.now() - session.current) / 1000); setElapsed(n); if (n % SAVE_SECS === 0) save(); if (n === FIRST_ASK || (n > FIRST_ASK && n % ASK_EVERY === 0)) void review(); }),
    ];
    loadMediaPipe(() => { void loadFaceMesh(); }, () => { if (id === run.current) setState("failed"); });
  }, [release, relearn, save, view, review]);

  const stop = useCallback(() => { save(); void review(); session.current = 0; release(); setActive(false); setAlert(null); setMet(EMPTY); setState("idle"); }, [release, save, review]);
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
  return { view, save, active, start, stop, relearn, wrong, met, alert: shown, log, elapsed, state, status, err, ai };
}
