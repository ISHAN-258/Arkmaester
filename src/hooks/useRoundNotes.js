import { useCallback, useEffect, useRef, useState } from "react";
import { storageGet, saveChanges, KEYS } from "../utils/storage.js";
import { arrangeWords, asText, hearPiece, notesLang, roundOf } from "../utils/roundNotes.js";
import { used } from "../utils/usage.js";

const PIECE_SECS = 480, PIECE_BYTES = 2_000_000, MOST_SECS = 3600, KEEP = 60;
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
export const canRecord = () => typeof window !== "undefined" && !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia;

/**
 * Speaks → notes. Lives above the pages, so it goes on while another page is open. A long talk is cut into pieces of
 * about 8 minutes that are written down on the way; when End is pressed, all the words together become notes.
 */
export function useRoundNotes({ ready, sessionLog, subjects, activeSubjId, updateSessionNotes }) {
  const [phase, setPhase] = useState("off");                   // off, on, working, failed
  const [secs, setSecs] = useState(0), [loud, setLoud] = useState(0), [error, setError] = useState(""), [list, setList] = useState([]), [openId, setOpenId] = useState(null);
  const now = useRef({}); now.current = { sessionLog, subjects, activeSubjId, updateSessionNotes };
  const live = useRef(null);                                   // the talk that is going on, or that could not be finished

  useEffect(() => { if (ready) storageGet(KEYS.ROUND_NOTES, []).then((l) => Array.isArray(l) && setList((mine) => [...l.filter((x) => !mine.some((m) => m.id === x.id)), ...mine])); }, [ready]);
  const change = useCallback((fn) => setList((prev) => { const next = fn(prev).slice(-KEEP); void saveChanges(KEYS.ROUND_NOTES, prev, next); return next; }), []);

  const silence = (t) => { clearInterval(t.tick); t.stream?.getTracks().forEach((x) => x.stop()); t.ctx?.close?.().catch(() => {}); t.lock?.release?.().catch(() => {}); document.removeEventListener("visibilitychange", t.wake); };

  /** One piece: recorded, then written down while the next one is already running. */
  const record = useCallback((t) => {
    let r; try { r = new MediaRecorder(t.stream, { ...(t.type ? { mimeType: t.type } : {}), audioBitsPerSecond: 16_000 }); } catch { r = new MediaRecorder(t.stream); }
    const parts = [], piece = { blob: null, words: null, heard: false }; let size = 0;
    t.pieces.push(piece); t.piece = piece; t.rec = r; t.from = Date.now();
    piece.done = new Promise((ok) => { r.onstop = () => { piece.blob = new Blob(parts, { type: r.mimeType || t.type || "audio/webm" }); ok(); }; });
    r.ondataavailable = (e) => { if (!e.data?.size) return; parts.push(e.data); size += e.data.size; if (size > PIECE_BYTES) t.next?.(); };
    r.start(1000);
  }, []);
  const write = (piece) => (piece.job ??= piece.done.then(async () => {
    if (piece.words === null) piece.words = piece.heard && piece.blob.size > 1500 ? await hearPiece(piece.blob) : "";
    piece.blob = null;
  }).catch((e) => { piece.job = null; throw e; }));

  const finish = useCallback(async () => {
    const t = live.current; if (!t) return; setPhase("working"); setError("");
    try {
      for (const p of t.pieces) await write(p);
      if (live.current !== t) return;
      const words = t.pieces.map((p) => p.words).filter(Boolean).join("\n").trim(), C = now.current;
      if (!words) { live.current = null; setPhase("off"); setError("No speech was heard. Speak a little closer to the mic and try again."); return; }
      const round = roundOf(C.sessionLog, t.start, t.end), subjId = round?.subjId ?? C.activeSubjId ?? null, mins = Math.max(1, Math.round((round?.secs ?? t.secs) / 60));
      const notes = await arrangeWords({ words, lang: notesLang(), subject: C.subjects.find((s) => s.id === subjId)?.name || "", mins });
      if (live.current !== t) return;
      if (!notes.sections.length) { live.current = null; setPhase("off"); setError("Nothing about your studies was heard, so no notes were made."); return; }
      const item = { id: t.start, ts: t.end, subjId, roundId: round?.id ?? null, mins, notes, words: words.slice(0, 12_000) };
      change((l) => [...l.filter((x) => x.id !== item.id), item]);
      const cur = round && C.sessionLog.find((e) => e.id === round.id); if (cur) C.updateSessionNotes(round.id, [cur.notes, asText(notes)].filter(Boolean).join("\n\n"));
      live.current = null; setOpenId(item.id); setPhase("off"); used("round_notes");
    } catch (e) { if (live.current === t) { setPhase("failed"); setError(e.message); } }
  }, [change]);

  const end = useCallback(() => {
    const t = live.current; if (!t || t.end) return;
    t.end = Date.now(); t.next = null; if (t.rec.state !== "inactive") t.rec.stop(); silence(t); void finish();
  }, [finish]);

  const start = useCallback(async () => {
    if (live.current && !live.current.end) return;
    if (!canRecord()) { setError("This browser cannot record sound. Try Chrome."); return; }
    setError("");
    const t = { start: Date.now(), secs: 0, end: 0, pieces: [], type: TYPES.find((x) => MediaRecorder.isTypeSupported?.(x)) || "" }; live.current = t;
    try { t.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { live.current = null; setPhase("off"); setError(e?.name === "NotFoundError" ? "No microphone was found." : "Mic permission is off. Allow the microphone for this site."); return; }
    if (live.current !== t) { t.stream.getTracks().forEach((x) => x.stop()); return; }
    t.start = Date.now();
    let look = null;                                           // how loud it is: shows that it hears you, and silent pieces are not sent
    try { t.ctx = new (window.AudioContext || window.webkitAudioContext)(); const a = t.ctx.createAnalyser(); a.fftSize = 1024; t.ctx.createMediaStreamSource(t.stream).connect(a); const buf = new Uint8Array(a.fftSize); void t.ctx.resume?.(); look = () => { if (t.ctx.state !== "running") return null; a.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return m / 128; }; } catch { /* then every piece is sent */ }
    t.next = () => { const old = t.piece, rec = t.rec; record(t); rec.stop(); write(old).catch(() => {}); };
    record(t);
    t.wake = () => { if (document.visibilityState === "visible" && !t.end) navigator.wakeLock?.request("screen").then((l) => { t.lock = l; if (t.end) l.release(); }, () => {}); };
    t.wake(); document.addEventListener("visibilitychange", t.wake);
    t.stream.getAudioTracks()[0].onended = () => end();        // a phone call or another app took the mic: keep what is there
    let n = 0;
    t.tick = setInterval(() => {
      const v = look?.() ?? null; if (v === null || v > 0.03) t.piece.heard = true;
      setLoud(v ?? 0.3); if (++n % 4 === 0) { t.secs = Math.round((Date.now() - t.start) / 1000); setSecs(t.secs); if (t.secs >= MOST_SECS) return end(); }
      if (Date.now() - t.from > PIECE_SECS * 1000) t.next?.();
    }, 250);
    setSecs(0); setPhase("on");
  }, [record, end]);

  /** Throw the talk away. */
  const cancel = useCallback(() => { const t = live.current; live.current = null; if (t) { t.next = null; if (t.rec && t.rec.state !== "inactive") t.rec.stop(); if (!t.end) { t.end = Date.now(); silence(t); } } setPhase("off"); setError(""); }, []);
  const remove = useCallback((id) => change((l) => l.filter((x) => x.id !== id)), [change]);

  // Leaving the page while it listens would lose the talk
  useEffect(() => { if (phase === "off") return; const h = (e) => { e.preventDefault(); e.returnValue = ""; }; window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h); }, [phase]);
  useEffect(() => () => cancel(), [cancel]);
  return { phase, secs, loud, error, list, openId, setOpenId, start, end, cancel, retry: finish, remove };
}
