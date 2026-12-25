import Mark from "../common/Mark.jsx";
import { useState, useRef, useEffect, useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import env from "../../config/env.js";

const SUGGESTIONS = [
  "How was my study week?",
  "Which subject needs more time?",
  "Am I at risk of burnout?",
  "What's my strongest study hour?",
  "Help me plan tomorrow's sessions.",
  "Give me a personalised study tip.",
];

export default function AIChatPage() {
  const {
    sessionLog, subjects, subjectsWithHours,
    streak, distractionLog, tasks,
    todayStudiedHrs, dailyGoalHrs, weeklyGoalHrs,
  } = useApp();

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "Hi! I can see your sessions and tasks. Ask me what to do next, or how your week went.",
    },
  ]);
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
- Pending tasks: ${pending}
- Distractions this week: ${distractionLog.filter((d) => Date.now() - d.ts < 7 * 86400000).length}
- Subjects: ${subjectsWithHours.map((s) => `${s.name}(${s.hours.toFixed(1)}h/${s.target}h target)`).join(", ")}
    `.trim();
  }, [sessionLog, subjectsWithHours, streak, distractionLog, tasks, todayStudiedHrs, dailyGoalHrs, weeklyGoalHrs]);

  const send = async (userMsg) => {
    const text = (userMsg ?? input).trim();
    if (!text || loading) return;
    setInput("");
    const userMessage  = { role: "user", content: text };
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
Always speak as Arkmaester: e.g. "Arkmaester recommends..." or "Arkmaester has observed...".
Format: short paragraphs or bullet points. No markdown headers.

${contextSummary}`,
          messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data  = await res.json().catch(() => ({}));
      const reply = res.ok && data.content
        ? data.content
        : `Arkmaester encountered an issue: ${data.error || `server returned ${res.status}`}`;
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setMessages((prev) => [...prev, { role: "assistant", content: "Arkmaester lost connection. Check your network and try again." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page chat-page">
      <div className="page-header">
        <h2 className="page-title">Ask</h2>
        <p className="page-sub">It knows your sessions, tasks and streak. Ask what to do next.</p>
      </div>

      {/* Identity banner */}
      <div className="chat-id" style={{ background:"var(--card)", border:"1px solid rgba(var(--accent-rgb),.18)", borderRadius:"var(--r-md)", padding:".85rem 1.15rem", marginBottom:"1.1rem", display:"flex", alignItems:"center", gap:".75rem" }}>
        <span className="ai-mark"><Mark size={24} /></span>
        <div>
          <div style={{ fontSize:".78rem", fontWeight:700, marginBottom:".1rem" }}>What it can see</div>
          <div style={{ fontSize:".78rem", color:"var(--text2)" }}>{sessionLog.length} sessions · {tasks.filter(t=>!t.done).length} pending tasks · {streak}-day streak</div>
        </div>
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
                {m.content}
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

        {/* Input */}
        <div style={{ borderTop:"1px solid var(--border)", padding:".8rem 1.1rem", display:"flex", gap:".5rem" }}>
          <input
            className="ti" style={{ flex:1, fontSize:".85rem", padding:".52rem .8rem" }}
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
