import { useState, useRef, useCallback, useEffect } from "react";
import { planVoiceTasks, joinFinals } from "../utils/voicePlan.js";

const LANG_KEY = "ark:voice-lang";
const savedLang = () => { try { return localStorage.getItem(LANG_KEY) || "hi-IN"; } catch { return "hi-IN"; } };

/**
 * Speech → AI → tasks. When the speaker stops, the whole note goes to the AI, which
 * separates the tasks and sets their priority; `onTasks({ tasks, ai })` gets the result.
 */
export function useVoicePlanner({ subjects, onTasks }) {
  const [listening,   setListening]   = useState(false);
  const [thinking,    setThinking]    = useState(false);
  const [transcript,  setTranscript]  = useState("");
  const [interimText, setInterimText] = useState("");
  const [error,       setError]       = useState("");
  const [lang,        setLangState]   = useState(savedLang);
  const rec = useRef(null), said = useRef(""), skip = useRef(0), heard = useRef(0), run = useRef(0);
  const latest = useRef({}); latest.current = { subjects, onTasks };

  const supported = typeof window !== "undefined" &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const setLang = useCallback((l) => { setLangState(l); try { localStorage.setItem(LANG_KEY, l); } catch {} }, []);

  const plan = useCallback(async (text) => {
    const clean = text.trim(), id = ++run.current;
    if (!clean) { setError("Kuch sunai nahi diya. Try again."); return; }
    setTranscript(clean); setError(""); setThinking(true);
    const result = await planVoiceTasks(clean, latest.current.subjects);
    if (id !== run.current) return;                       // cancelled or replaced meanwhile
    setThinking(false);
    if (result.tasks.length) latest.current.onTasks(result);
    else setError("Isme koi task nahi mila. Try again.");
  }, []);

  const start = useCallback(() => {
    if (!supported || rec.current) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new SR();
    r.lang = lang; r.interimResults = true; r.maxAlternatives = 1; r.continuous = true;
    let failed = "";
    said.current = ""; skip.current = heard.current = 0;
    r.onresult = (e) => {
      const finals = []; let interim = "";
      heard.current = e.results.length;
      for (let i = skip.current; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finals.push(t); else interim += t;
      }
      const done = joinFinals(finals);
      said.current = `${done} ${interim}`.trim();         // keep unfinished words too
      setTranscript(done); setInterimText(interim);
    };
    r.onerror = (e) => { failed = e.error; };
    r.onend = () => {
      if (rec.current !== r) return;                       // cancelled
      rec.current = null;
      setListening(false); setInterimText("");
      if (!said.current && /not-allowed|service-not-allowed/.test(failed)) setError("Mic permission is off. Allow the microphone for this site.");
      else if (!said.current && failed === "network") setError("Speech recognition needs internet. Try again.");
      else plan(said.current);
    };
    run.current++;
    rec.current = r;
    setTranscript(""); setInterimText(""); setError(""); setThinking(false);
    try { r.start(); setListening(true); } catch { rec.current = null; setError("Could not start the mic. Try again."); }
  }, [supported, lang, plan]);

  const stop = useCallback(() => rec.current?.stop(), []);
  /** Said something wrong: forget it, and go on listening. */
  const again = useCallback(() => { skip.current = heard.current; said.current = ""; setTranscript(""); setInterimText(""); }, []);
  const reset = useCallback(() => {
    const r = rec.current; rec.current = null; run.current++;
    r?.abort?.();
    setListening(false); setThinking(false); setTranscript(""); setInterimText(""); setError("");
  }, []);
  useEffect(() => () => { const r = rec.current; rec.current = null; run.current++; r?.abort?.(); }, []);

  return { listening, thinking, transcript, interimText, error, lang, setLang, start, stop, again, reset, plan, supported };
}
