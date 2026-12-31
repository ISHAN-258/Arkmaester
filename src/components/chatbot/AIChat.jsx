import Mark from "../common/Mark.jsx";
import { useState, useRef, useEffect, useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import Icon from "../common/Icon.jsx";
import { photoFor } from "../../utils/upload.js";
import { loadNotes } from "../../utils/notes.js";
import { notesAsText } from "../../utils/source.js";
import { storageGet, storageSet, KEYS } from "../../utils/storage.js";
import { daysTo, examPlan } from "../../utils/exam.js";
import { useMode } from "../../utils/mode.js";
import { getAuthUser } from "../../utils/auth.js";
import env from "../../config/env.js";

const HELLO = { role: "assistant", content: "Hi! I know your tasks, exams, notes and quiz results. Ask me anything, or send a photo of a question." };
/** The chapter the question is about: enough words of its title or headings are in it. */
export function chapterFor(question, notes) {
  const words = new Set((question.toLowerCase().match(/[\p{L}\p{M}\p{N}]{4,}/gu) || [])); let best = null, top = 0;
  for (const n of notes) { const t = `${n.result?.title || ""} ${(n.result?.sections || []).map((x) => x.h).join(" ")} ${(n.result?.key_terms || []).map((x) => x.term).join(" ")}`.toLowerCase(), inTitle = (n.result?.title || "").toLowerCase(); let s = 0; for (const w of words) if (inTitle.includes(w)) s += 3; else if (t.includes(w)) s += 1; if (s > top) { top = s; best = n; } }
  return top >= 2 ? best : null;
}

const SUGGESTIONS = [
  "What should I study today?",
  "Quiz me on my weakest chapter.",
  "What is going on with my studies right now?",
  "How was my study week?",
  "Which subject needs more time?",
  "Am I at risk of burnout?",
  "Help me plan tomorrow's sessions.",
];

export default function AIChatPage() {
  const {
    sessionLog, subjects, subjectsWithHours,
    streak, distractionLog, tasks,
    todayStudiedHrs, dailyGoalHrs, weeklyGoalHrs, exams, weak,
  } = useApp();
  const [mode] = useMode();
  const [notes, setNotes] = useState([]), [photos, setPhotos] = useState([]), [err, setErr] = useState("");
  const file = useRef(null), kept = useRef(false);

  const [messages, setMessages] = useState([HELLO]);
  // The talk is kept in the account: the last 40 messages, without the photos
  useEffect(() => {
    storageGet(KEYS.CHAT, []).then((l) => { if (Array.isArray(l) && l.length) setMessages((now) => (now.length > 1 ? now : [HELLO, ...l])); kept.current = true; });
    loadNotes(mode === "office" ? KEYS.NOTES_OFFICE : KEYS.NOTES_STUDENT).then(setNotes);
  }, [mode]);
  useEffect(() => { if (kept.current && messages.length > 1 && messages.at(-1).role === "assistant") void storageSet(KEYS.CHAT, messages.slice(1).filter((m) => !m.failed).slice(-40).map(({ role, content }) => ({ role, content: content.slice(0, 6000) }))); }, [messages]);
  const clear = () => { setMessages([HELLO]); void storageSet(KEYS.CHAT, []); };
  const [input,   setInput]   = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (messages.length > 1) bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, loading]);

  const contextSummary = useMemo(() => {
    const totalHrs = +(sessionLog.reduce((a, e) => a + e.secs, 0) / 3600).toFixed(1);
    const weekSecs = sessionLog.filter((e) => Date.now() - e.ts < 7 * 86400000).reduce((a, e) => a + e.secs, 0);
    const weekHrs  = +(weekSecs / 3600).toFixed(1);
    const topSubj  = subjectsWithHours.length > 0 ? subjectsWithHours.reduce((a, b) => a.hours >= b.hours ? a : b) : null;
    const pending  = tasks.filter((t) => !t.done).length;
    return `
USER STUDY DATA:
- Today studied: ${todayStudiedHrs.toFixed(1)}h (daily goal: ${dailyGoalHrs}h)
- This week: ${weekHrs}h (weekly goal: ${weeklyGoalHrs}h)
- Total all-time: ${totalHrs}h across ${sessionLog.length} sessions
- Current streak: ${streak} days
- Top subject: ${topSubj?.name ?? "None"} (${topSubj?.hours?.toFixed(1) ?? 0}h)
- Open tasks (${pending}): ${tasks.filter((t) => !t.done).slice(0, 20).map((t) => `${t.text} [${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ""}]`).join("; ") || "none"}
- Exams: ${exams.filter((e) => daysTo(e.date) >= 0).map((e) => `${e.name} on ${e.date} (${daysTo(e.date)} days, ${e.topics.filter((t) => t.done).length}/${e.topics.length} topics done; planned today: ${(examPlan(e)[0]?.learn || []).slice(0, 6).map((t) => t.t).join(", ") || "revision"}; still open: ${e.topics.filter((t) => !t.done).slice(0, 25).map((t) => t.t).join(", ") || "nothing"})`).join(" | ") || "none entered"}
- Weak chapters from practice questions: ${weak.map((w) => `${w.ch} (${w.pct}% right of ${w.n})`).join("; ") || "none known"}
- Chapters with notes: ${notes.map((n) => n.result?.title).filter(Boolean).slice(0, 30).join("; ") || "none"}
- Distractions this week: ${distractionLog.filter((d) => Date.now() - d.ts < 7 * 86400000).length}
- Subjects: ${subjectsWithHours.map((s) => `${s.name}(${s.hours.toFixed(1)}h/${s.target}h target)`).join(", ")}
    `.trim();
  }, [sessionLog, subjectsWithHours, streak, distractionLog, tasks, todayStudiedHrs, dailyGoalHrs, weeklyGoalHrs, exams, weak, notes]);

  const send = async (userMsg) => {
    const text = (userMsg ?? input).trim() || (photos.length ? "Explain this and solve it step by step." : "");
    if (!text || loading) return;
    setInput(""); setErr(""); const sent = photos; setPhotos([]);
    const about = chapterFor(text, notes) || (/weak/i.test(text) && weak[0] ? notes.find((n) => n.result?.title === weak[0].ch) : null);
    const userMessage  = { role: "user", content: text, photos: sent.map((p) => p.url) };
    const newMessages  = [...messages, userMessage];
    setMessages(newMessages);
    setLoading(true);
    try {
      const res = await fetch(`${env.API_BASE_URL.replace(/\/$/, "")}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: `You are Arkmaester AI, an intelligent study assistant embedded in Arkmaester, an AI productivity platform.
Be concise, encouraging and practical. Use data to give specific advice.
Never be generic - reference the actual numbers from the user's data.
Format: short paragraphs or bullet points. No markdown headers.

${contextSummary}${about ? `\n\nNOTES OF THE CHAPTER "${about.result.title}":\n${notesAsText(about.result).slice(0, 7000)}` : ""}`,
          messages: newMessages.filter((m) => m !== HELLO && !m.failed).map((m) => ({ role: m.role, content: m.content })),
          photos: sent.map(({ mime, data }) => ({ mime, data })),
        }),
      });
      const data  = await res.json().catch(() => ({}));
      const reply = res.ok && data.content
        ? data.content
        : `Arkmaester encountered an issue: ${data.error || `server returned ${res.status}`}`;
      setMessages((prev) => [...prev, { role: "assistant", content: reply, failed: !(res.ok && data.content) }]);
    } catch {
      setMessages((prev) => [...prev, { role: "assistant", content: "Arkmaester lost connection. Check your network and try again.", failed: true }]);
    } finally {
      setLoading(false);
    }
  };

  const pick = async (list) => { setErr(""); try { const got = []; for (const f of [...list].slice(0, 3 - photos.length)) got.push(await photoFor(f)); setPhotos((p) => [...p, ...got]); } catch (e) { setErr(e.message); } };

  return (
    <div className="page chat-page">
      <div className="page-header">
        <h2 className="page-title">Ask</h2>
        <p className="page-sub">A tutor that knows your notes, exams and weak chapters. Send a photo of a question too.</p>
      </div>

      {/* Identity banner */}
      <div className="chat-id" style={{ background:"var(--card)", border:"1px solid rgba(var(--accent-rgb),.18)", borderRadius:"var(--r-md)", padding:".85rem 1.15rem", marginBottom:"1.1rem", display:"flex", alignItems:"center", gap:".75rem" }}>
        <span className="ai-mark"><Mark size={24} /></span>
        <div>
          <div style={{ fontSize:".78rem", fontWeight:700, marginBottom:".1rem" }}>What it can see</div>
          <div style={{ fontSize:".78rem", color:"var(--text2)" }}>{tasks.filter(t=>!t.done).length} {tasks.filter(t=>!t.done).length === 1 ? "pending task" : "pending tasks"} · {notes.length} {notes.length === 1 ? "chapter" : "chapters"} · {weak.length} {weak.length === 1 ? "weak chapter" : "weak chapters"}</div>
          {getAuthUser() && <div style={{ fontSize:".78rem", color:"var(--muted)", marginTop:".15rem" }}>It can look up everything you have saved here, but cannot change it.</div>}
        </div>
        {messages.length > 1 && <button className="link" style={{ marginLeft:"auto" }} onClick={clear}>New chat</button>}
      </div>

      {/* Chat window */}
      <div className="chat-box">
        <div style={{ flex:1, overflowY:"auto", padding:"1.1rem", display:"flex", flexDirection:"column", gap:".8rem" }}>
          {messages.map((m, i) => (
            <div key={i} style={{ display:"flex", justifyContent: m.role==="user" ? "flex-end" : "flex-start" }}>
              {m.role === "assistant" && (
                <span className="ai-mark"><Mark size={18} /></span>
              )}
              <div style={{
                maxWidth:"76%",
                background: m.role==="user" ? "rgba(var(--accent-rgb),.1)" : "var(--bg2)",
                border: `1px solid ${m.role==="user" ? "rgba(var(--accent-rgb),.22)" : "var(--border)"}`,
                borderRadius: m.role==="user" ? "14px 14px 4px 14px" : "4px 14px 14px 14px",
                padding:".7rem .95rem",
                fontSize:".82rem",
                lineHeight:1.65,
                color:"var(--text)",
                whiteSpace:"pre-wrap",
                animation:"fadeUp .25s var(--ease)",
              }}>
                {m.photos?.length > 0 && <span className="chat-pics">{m.photos.map((u) => <img key={u} src={u} alt="Photo you sent" />)}</span>}
                {m === HELLO ? m.content : <span translate="no">{m.content}</span>}
              </div>
            </div>
          ))}

          {loading && (
            <div style={{ display:"flex", justifyContent:"flex-start", alignItems:"center", gap:".5rem" }}>
              <span className="ai-mark"><Mark size={18} /></span>
              <div style={{ background:"var(--bg2)", border:"1px solid var(--border)", borderRadius:"4px 14px 14px 14px", padding:".65rem .95rem", display:"flex", gap:".32rem", alignItems:"center" }}>
                {[0,1,2].map((i) => (
                  <div key={i} style={{ width:7, height:7, borderRadius:"50%", background:"var(--cyan)", animation:`pulse 1s ${i*.2}s infinite` }} />
                ))}
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {(photos.length > 0 || err) && <div className="chat-pics out">{photos.map((p, i) => <button key={p.url} aria-label="Remove photo" onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))}><img src={p.url} alt="" />✕</button>)}{err && <span role="alert">{err}</span>}</div>}
        {/* Input */}
        <div style={{ borderTop:"1px solid var(--border)", padding:".8rem 1.1rem", display:"flex", gap:".5rem" }}>
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
          <button className="btn-o chat-cam" aria-label="Send a photo" title="Send a photo" disabled={loading || photos.length > 2} onClick={() => file.current.click()}><Icon name="camera" size={20} /></button>
          <input
            className="ti" style={{ flex:1, minWidth:0, fontSize:".85rem", padding:".52rem .8rem" }}
            placeholder="Ask Arkmaester…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key==="Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            disabled={loading}
          />
          <button className="ba" style={{ width:44, height:44 }} onClick={() => send()} disabled={loading}>
            {loading ? "…" : "↑"}
          </button>
        </div>
      </div>

      {/* Quick prompts */}
      <div className="chat-quick">
        <div style={{ fontSize:".78rem", color:"var(--muted)", fontFamily:"var(--mono)", marginBottom:".52rem" }}>QUICK QUESTIONS</div>
        <div style={{ display:"flex", gap:".4rem", flexWrap:"wrap" }}>
          {SUGGESTIONS.map((s) => (
            <button key={s} className="mb" style={{ fontSize:".78rem", padding:".3rem .7rem" }} onClick={() => send(s)} disabled={loading}>{s}</button>
          ))}
        </div>
      </div>

    </div>
  );
}
