import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useMode, loadList, saveList } from "../../utils/mode.js";
import { last7Days } from "../../utils/helpers.js";

// Weekly report for the person who pays: the parent (Student Mode) or the
// owner (Office Mode). Built from this device's own data — no AI, no camera
// video, nothing uploaded — and sent on WhatsApp in Hindi or English.

const hrs = (s) => Math.round((s / 3600) * 10) / 10;

export function buildWeek({ sessionLog = [], subjects = [], tasks = [], distractionLog = [], engineCount = 0 }) {
  const days = last7Days();
  const inWeek = new Set(days.map((d) => d.str));
  const week = sessionLog.filter((e) => inWeek.has(e.date));
  const perDay = days.map((d) => ({ ...d, secs: week.filter((e) => e.date === d.str).reduce((a, e) => a + (e.secs || 0), 0) }));
  const totalSecs = perDay.reduce((a, d) => a + d.secs, 0);
  const activeDays = perDay.filter((d) => d.secs > 0).length;
  const best = perDay.reduce((b, d) => (d.secs > b.secs ? d : b), perDay[0]);
  const bySubj = {};
  week.forEach((e) => { bySubj[e.subjId ?? "none"] = (bySubj[e.subjId ?? "none"] || 0) + (e.secs || 0); });
  const subjRows = Object.entries(bySubj)
    .map(([id, secs]) => ({ name: subjects.find((s) => String(s.id) === id)?.name || "General", secs }))
    .sort((a, b) => b.secs - a.secs);
  const since = Date.now() - 7 * 864e5;
  const distractions = distractionLog.filter((d) => (d.ts || d.id || 0) >= since);
  const phone = distractions.filter((d) => /phone/i.test(d.type || "")).length;
  const posture = distractions.filter((d) => /posture|slouch/i.test(d.type || "")).length;
  const done = tasks.filter((t) => t.done).length;
  return { perDay, totalSecs, activeDays, best, subjRows, sessions: week.length, phone, posture, distractions: distractions.length, done, open: tasks.length - done, engineCount };
}

export function reportText(w, { name, lang, mode }) {
  const who = name || (mode === "office" ? "Team member" : "Student");
  const top = w.subjRows.slice(0, 3);
  if (lang === "hi") {
    const lines = [
      `📘 *ARKMaester साप्ताहिक रिपोर्ट*`,
      `${who} — पिछले 7 दिन`,
      ``,
      `⏱ कुल ${mode === "office" ? "फ़ोकस काम" : "पढ़ाई"}: *${hrs(w.totalSecs)} घंटे* (${w.sessions} सेशन)`,
      `📅 ${w.activeDays}/7 दिन ${mode === "office" ? "काम हुआ" : "पढ़ाई हुई"}${w.best?.secs ? ` · सबसे अच्छा दिन: ${w.best.label} (${hrs(w.best.secs)} घंटे)` : ""}`,
      top.length ? `📚 ${mode === "office" ? "काम" : "विषय"}: ${top.map((s) => `${s.name} ${hrs(s.secs)}घं`).join(", ")}` : null,
      `✅ ${w.done} काम पूरे, ${w.open} बाकी`,
      w.engineCount ? `🧠 AI से ${w.engineCount} ${mode === "office" ? "दस्तावेज़ पढ़े" : "चैप्टर के नोट्स/सवाल बनाए"}` : null,
      w.distractions ? `📵 ध्यान भटका: ${w.distractions} बार (फ़ोन ${w.phone}, बैठने का तरीका ${w.posture})` : null,
      ``,
      w.activeDays >= 5 ? `👏 बहुत अच्छा हफ़्ता रहा!` : w.activeDays >= 3 ? `👍 ठीक-ठाक हफ़्ता, थोड़ा और नियमित हो सकते हैं।` : `🙂 इस हफ़्ते समय कम रहा — रोज़ थोड़ा समय तय करें।`,
      `_कैमरा वीडियो कभी अपलोड नहीं होता; यह रिपोर्ट डिवाइस के डेटा से बनी है।_`,
    ];
    return lines.filter((l) => l !== null).join("\n");
  }
  const lines = [
    `📘 *ARKMaester weekly report*`,
    `${who} — last 7 days`,
    ``,
    `⏱ Total ${mode === "office" ? "focused work" : "study"}: *${hrs(w.totalSecs)} h* (${w.sessions} sessions)`,
    `📅 Active ${w.activeDays}/7 days${w.best?.secs ? ` · best day: ${w.best.label} (${hrs(w.best.secs)} h)` : ""}`,
    top.length ? `📚 ${mode === "office" ? "Work" : "Subjects"}: ${top.map((s) => `${s.name} ${hrs(s.secs)}h`).join(", ")}` : null,
    `✅ ${w.done} tasks done, ${w.open} open`,
    w.engineCount ? `🧠 ${w.engineCount} ${mode === "office" ? "documents read with AI" : "chapters turned into notes & questions"}` : null,
    w.distractions ? `📵 Distractions: ${w.distractions} (phone ${w.phone}, posture ${w.posture})` : null,
    ``,
    w.activeDays >= 5 ? `👏 Great, consistent week!` : w.activeDays >= 3 ? `👍 Decent week — a little more regularity will help.` : `🙂 Light week — try fixing a daily slot.`,
    `_Camera video is never uploaded; this report comes from the device's own data._`,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

export default function ReportPage() {
  const { sessionLog, subjects, tasks, distractionLog } = useApp();
  const [mode, , M] = useMode();
  const [cfg, setCfg] = useState(() => loadList("report_cfg", { name: "", phone: "", lang: "hi" }));
  const [copied, setCopied] = useState(false);
  const update = (k, v) => { const n = { ...cfg, [k]: v }; setCfg(n); saveList("report_cfg", n); };

  const engineCount = useMemo(() => {
    const since = Date.now() - 7 * 864e5;
    return loadList("engine_results_" + mode).filter((r) => r.id >= since).length;
  }, [mode]);
  const w = useMemo(() => buildWeek({ sessionLog, subjects, tasks, distractionLog, engineCount }), [sessionLog, subjects, tasks, distractionLog, engineCount]);
  const text = reportText(w, { name: cfg.name, lang: cfg.lang, mode });
  const maxSecs = Math.max(1, ...w.perDay.map((d) => d.secs));
  const phone = cfg.phone.replace(/\D/g, "");
  const waNumber = phone.length === 10 ? "91" + phone : phone;

  return (
    <div className="page suite-page">
      <div className="page-header">
        <div className="sl">// ARKMAESTER — {M.label.toUpperCase()}</div>
        <h2 className="page-title">{M.reportName}</h2>
        <p className="page-sub">
          A one-minute weekly summary for the {M.reportTo}, in Hindi or English, sent on WhatsApp.
          Proof of effort — not spying: only totals are shared, never camera video.
        </p>
      </div>

      <div className="report-grid">
        <div className="suite-card">
          <div className="stat-row">
            <div><span>{hrs(w.totalSecs)}h</span><small>{mode === "office" ? "focused work" : "studied"}</small></div>
            <div><span>{w.activeDays}/7</span><small>active days</small></div>
            <div><span>{w.done}</span><small>tasks done</small></div>
            <div><span>{w.distractions}</span><small>distractions</small></div>
          </div>
          <div className="bars" aria-label="Hours per day">
            {w.perDay.map((d) => (
              <div key={d.str} className="bar-col" title={`${d.label}: ${hrs(d.secs)} h`}>
                <div className="bar" style={{ height: `${(d.secs / maxSecs) * 100}%` }} />
                <small>{d.label}</small>
              </div>
            ))}
          </div>
          <div className="report-form">
            <label>{mode === "office" ? "Employee name" : "Student name"}
              <input value={cfg.name} onChange={(e) => update("name", e.target.value)} placeholder={mode === "office" ? "e.g. Neha" : "e.g. Aarav"} maxLength={40} />
            </label>
            <label>{mode === "office" ? "Owner's WhatsApp" : "Parent's WhatsApp"}
              <input value={cfg.phone} onChange={(e) => update("phone", e.target.value)} placeholder="10-digit number" inputMode="tel" maxLength={15} />
            </label>
            <div className="seg" role="group" aria-label="Report language">
              {[["hi", "हिंदी"], ["en", "English"]].map(([id, l]) => (
                <button key={id} className={cfg.lang === id ? "on" : ""} onClick={() => update("lang", id)}>{l}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="suite-card">
          <div className="wa-preview" lang={cfg.lang}>{text}</div>
          <div className="res-actions">
            <a className="btn-p wa-btn" href={`https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
              Send on WhatsApp
            </a>
            <button className="btn-o suite-mini" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}>
              {copied ? "✓ Copied" : "Copy text"}
            </button>
          </div>
          <p className="suite-muted" style={{ marginTop: ".6rem" }}>Automatic weekly sending comes with accounts (planned). For now, tap send once a week.</p>
        </div>
      </div>
    </div>
  );
}
