import { useState, useRef, useEffect, useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { loadNotes } from "../../utils/notes.js";
import { storageGet, storageSet, KEYS } from "../../utils/storage.js";
import { daysTo, examPlan } from "../../utils/exam.js";
import { useMode } from "../../utils/mode.js";
import { getAuthUser } from "../../utils/auth.js";
import env from "../../config/env.js";

const MINE = ["What should I do first today?", "How was my week?", "Which subject needs more time?", "Which chapters am I weak in?"];
const APP = ["How do I make notes from a PDF?", "How does the phone notice that I pick it up?", "How do I get a plan for my exam?"];

/** The help desk: the person's own numbers, and how the app works. Nothing else, so it stays short and cheap. */
export default function AIChatPage() {
  const { sessionLog, subjectsWithHours, streak, distractionLog, tasks, todayStudiedHrs, dailyGoalHrs, weeklyGoalHrs, exams, weak } = useApp();
  const [mode] = useMode(), guest = !getAuthUser();
  const [notes, setNotes] = useState([]), [messages, setMessages] = useState([]), [input, setInput] = useState(""), [loading, setLoading] = useState(false);
  const kept = useRef(false), end = useRef(null);

  // The talk is kept in the account: the last 20 messages
  useEffect(() => {
    storageGet(KEYS.CHAT, []).then((l) => { if (Array.isArray(l) && l.length) setMessages((now) => (now.length ? now : l.slice(-20))); kept.current = true; });
    if (guest) loadNotes(mode === "office" ? KEYS.NOTES_OFFICE : KEYS.NOTES_STUDENT).then(setNotes);
  }, [mode, guest]);
  useEffect(() => { if (kept.current && messages.at(-1)?.role === "assistant") void storageSet(KEYS.CHAT, messages.filter((m) => !m.failed).slice(-20).map(({ role, content }) => ({ role, content: content.slice(0, 3000) }))); }, [messages]);
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages, loading]);
  const clear = () => { setMessages([]); void storageSet(KEYS.CHAT, []); };

  // Logged in, the server looks the data up by itself. A guest's data is only here, so the short version goes along.
  const mine = useMemo(() => {
    if (!guest) return "";
    const week = sessionLog.filter((e) => Date.now() - e.ts < 7 * 864e5), hours = (l) => (l.reduce((a, e) => a + e.secs, 0) / 3600).toFixed(1), open = tasks.filter((t) => !t.done);
    return [
      `Studied today ${todayStudiedHrs.toFixed(1)}h of ${dailyGoalHrs}h; last 7 days ${hours(week)}h of ${weeklyGoalHrs}h; all time ${hours(sessionLog)}h in ${sessionLog.length} sessions; ${streak} days in a row`,
      `Subjects: ${subjectsWithHours.slice(0, 15).map((s) => `${s.name} ${s.hours.toFixed(1)}h of ${s.target}h`).join(", ") || "none"}`,
      `Open tasks (${open.length}): ${open.slice(0, 20).map((t) => `${t.text} [${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ""}]`).join("; ") || "none"}`,
      `Exams: ${exams.filter((e) => daysTo(e.date) >= 0).map((e) => `${e.name} in ${daysTo(e.date)} days, ${e.topics.filter((t) => t.done).length} of ${e.topics.length} topics done, today: ${(examPlan(e)[0]?.learn || []).slice(0, 5).map((t) => t.t).join(", ") || "revision"}`).join(" | ") || "none"}`,
      `Weak chapters: ${weak.slice(0, 8).map((w) => `${w.ch} ${w.pct}% right`).join("; ") || "none known"}`,
      `Notes saved: ${notes.map((n) => n.result?.title).filter(Boolean).slice(0, 20).join("; ") || "none"}`,
      `Distractions in 7 days: ${distractionLog.filter((d) => Date.now() - d.ts < 7 * 864e5).length}`,
    ].join("\n");
  }, [guest, sessionLog, subjectsWithHours, streak, distractionLog, tasks, todayStudiedHrs, dailyGoalHrs, weeklyGoalHrs, exams, weak, notes]);

  const send = async (said) => {
    const text = (said ?? input).trim(); if (!text || loading) return;
    const all = [...messages, { role: "user", content: text }]; setInput(""); setMessages(all); setLoading(true);
    const say = (content, failed = false) => setMessages((l) => [...l, { role: "assistant", content, failed }]);
    try {
      const res = await fetch(`${env.API_BASE_URL.replace(/\/$/, "")}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: all.filter((m) => !m.failed).slice(-8).map(({ role, content }) => ({ role, content })), ...(mine ? { data: mine } : {}) }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.content) say(j.content); else say(j.error || "The server did not answer. Wait a minute and try again.", true);
    } catch { say("The internet connection broke. Check it and try again.", true); }
    finally { setLoading(false); }
  };

  return (
    <div className="page chat-page">
      <div className="page-header">
        <h2 className="page-title">Ask</h2>
        <p className="page-sub">About your own study data, and how this app works. For a chapter, use Study AI.</p>
      </div>

      <div className="talk" aria-live="polite">
        {messages.length === 0 && <div className="talk-start">
          {[["Your data", MINE], ["This app", APP]].map(([h, l]) => <section key={h}><h3>{h}</h3><ul className="lines">{l.map((q) => <li key={q}><button onClick={() => send(q)}>{q}</button></li>)}</ul></section>)}
        </div>}
        {messages.map((m, i) => m.role === "user"
          ? <p key={i} className="q" translate="no">{m.content}</p>
          : <p key={i} className={`a${m.failed ? " bad" : ""}`} translate={m.failed ? undefined : "no"}>{m.content}</p>)}
        {loading && <p className="a wait" role="status">Looking it up…</p>}
        <div ref={end} />
      </div>

      <form className="talk-in" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input className="ti" placeholder="Write your question" aria-label="Your question" maxLength={600} value={input} onChange={(e) => setInput(e.target.value)} disabled={loading} />
        <button className="btn-p" disabled={loading || !input.trim()}>Ask</button>
      </form>
      <p className="suite-muted talk-note">{guest ? "You are not logged in, so a short summary of your data is sent with the question." : "It can read everything you have saved here, but cannot change it."}{messages.length > 0 && <button className="link" onClick={clear}>New chat</button>}</p>
    </div>
  );
}
