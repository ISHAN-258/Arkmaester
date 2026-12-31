import { last7Days } from "./helpers.js";

// A week in numbers. The person sees their own; only an organisation's admin can send it on.

/** "25 min", "1.5 h" */
export const span = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : `${hrs(s)} h`);
export const hrs = (s) => Math.round((s / 3600) * 10) / 10;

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
      `_कैमरा वीडियो कभी अपलोड नहीं होता; इसमें सिर्फ़ कुल समय और गिनती है।_`,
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
    w.engineCount ? `🧠 ${w.engineCount} ${mode === "office" ? (w.engineCount === 1 ? "document read with AI" : "documents read with AI") : `${w.engineCount === 1 ? "chapter" : "chapters"} turned into notes & questions`}` : null,
    w.distractions ? `📵 Distractions: ${w.distractions} (phone ${w.phone}, posture ${w.posture})` : null,
    ``,
    w.activeDays >= 5 ? `👏 Great, consistent week!` : w.activeDays >= 3 ? `👍 Decent week — a little more regularity will help.` : `🙂 Light week — try fixing a daily slot.`,
    `_Camera video is never uploaded; this shows only totals._`,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

/** One member, as the server sends it, in the shape buildWeek reads. */
export function memberWeek(m) {
  return buildWeek({
    sessionLog: m.sessions.map((s) => ({ date: s.date, secs: s.secs, subjId: s.subject })),
    subjects: [...new Set(m.sessions.map((s) => s.subject))].map((n) => ({ id: n, name: n })),
    tasks: [...Array(m.done).fill({ done: true }), ...Array(m.open).fill({ done: false })],
    distractionLog: m.distractions,
  });
}
