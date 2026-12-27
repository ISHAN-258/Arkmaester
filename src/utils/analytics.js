// ── Analytics & AI Insight Engine ────────────────────────────────────────
import { last7Days, last28Days, toDateStr } from "./helpers.js";
import { HEALTH_WEIGHTS } from "./constants.js";

// ── Weekly data from session log ──────────────────────────────────────────
export function buildWeeklyData(sessionLog) {
  const days = last7Days();
  return days.map(({ str, label }) => {
    const secs = sessionLog
      .filter((e) => e.date === str)
      .reduce((a, e) => a + e.secs, 0);
    return { label, hours: +(secs / 3600).toFixed(1), date: str };
  });
}

// ── 24-hour peak hours array ──────────────────────────────────────────────
export function buildPeakHours(sessionLog) {
  const arr = new Array(24).fill(0);
  sessionLog.forEach((e) => {
    if (e.hour >= 0 && e.hour < 24) arr[e.hour] += e.secs;
  });
  return arr;
}

// ── Subject hours mapping ─────────────────────────────────────────────────
export function enrichSubjectsWithHours(subjects, sessionLog) {
  return subjects.map((s) => {
    const loggedSecs = sessionLog
      .filter((e) => e.subjId === s.id)
      .reduce((a, e) => a + e.secs, 0);
    return { ...s, hours: +(s.manualHours + loggedSecs / 3600).toFixed(2) };
  });
}

// ── 28-day heatmap data ───────────────────────────────────────────────────
export function buildHeatmapData(sessionLog) {
  const days = last28Days();
  return days.map(({ str, label, date }) => {
    const secs = sessionLog.filter((e) => e.date === str).reduce((a, e) => a + e.secs, 0);
    const hours = +(secs / 3600).toFixed(1);
    return { date: str, label, hours, intensity: Math.min(4, Math.floor(hours / 0.75)) };
  });
}

// ── Distraction timeline ──────────────────────────────────────────────────
export function buildDistractionTimeline(distractionLog) {
  return [...distractionLog]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 50)
    .map((d) => ({
      ...d,
      timeStr: new Date(d.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      dateStr: new Date(d.ts).toLocaleDateString([], { month: "short", day: "numeric" }),
    }));
}

// ── Study Health Score (0–100) ────────────────────────────────────────────
// Posture and focus are known only when the camera tracker ran. What is not known is left out, not counted as half.
export function calcHealthScore({ avgPosture = null, avgFocus = null, streak, distractionsToday }) {
  const parts = [
    [avgPosture, HEALTH_WEIGHTS.posture], [avgFocus, HEALTH_WEIGHTS.focus],
    [Math.min(100, streak * 10), HEALTH_WEIGHTS.consistency], [Math.max(0, 100 - (distractionsToday ?? 0) * 10), HEALTH_WEIGHTS.distraction],
  ].filter(([v]) => v !== null && v !== undefined);
  return Math.round(parts.reduce((a, [v, w]) => a + Math.min(100, v) * w, 0) / parts.reduce((a, [, w]) => a + w, 0));
}

export function healthScoreLabel(score) {
  if (score >= 85) return { label: "Excellent", color: "var(--green)" };
  if (score >= 70) return { label: "Good",      color: "var(--cyan)"  };
  if (score >= 50) return { label: "Fair",      color: "var(--amber)" };
  return             { label: "Needs Work",     color: "var(--red)"   };
}

// ── AI Productivity Insights ──────────────────────────────────────────────
export function generateInsights({ peakHours, weeklyData, sessionLog, streak, distractionLog = [] }) {
  const insights = [];

  const maxHourSecs = Math.max(...peakHours);
  if (maxHourSecs > 0) {
    const peakHour = peakHours.indexOf(maxHourSecs);
    const period   = peakHour < 5 ? "night" : peakHour < 12 ? "morning" : peakHour < 17 ? "afternoon" : "night";
    insights.push({
      icon: "timer",
      text: `Arkmaester has observed: you focus best during the ${period} - peak hour is ${peakHour}:00-${(peakHour + 1) % 24}:00.`,
      type: "positive",
    });
  }

  const dayTotals = new Array(7).fill(0);
  sessionLog.forEach((e) => {
    const day = new Date(e.ts).getDay();
    dayTotals[day] += e.secs;
  });
  const bestDayIdx = dayTotals.indexOf(Math.max(...dayTotals));
  const dayNames   = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  if (dayTotals[bestDayIdx] > 0)
    insights.push({ icon: "planner", text: `Arkmaester notes: your best study day is ${dayNames[bestDayIdx]}.`, type: "positive" });

  if (streak >= 7)
    insights.push({ icon: "revise", text: `Arkmaester notes: ${streak}-day streak! Consistency is your superpower.`, type: "positive" });
  else if (streak === 0)
    insights.push({ icon: "notice", text: "Arkmaester recommends: no study activity today. Start a session to keep your streak alive.", type: "warning" });

  if (distractionLog.length >= 3) {
    const phoneEvents   = distractionLog.filter((d) => d.type === "phone").length;
    const postureEvents = distractionLog.filter((d) => d.type === "posture").length;
    if (phoneEvents > postureEvents)
      insights.push({ icon: "phone", text: `Arkmaester recommends: phone distractions are your #1 issue (${phoneEvents} events). Try placing phone face-down.`, type: "warning" });
    else if (postureEvents > 0)
      insights.push({ icon: "person", text: "Arkmaester observes: your posture tends to drop after long sessions. Set a 30-min posture reminder.", type: "warning" });
  }

  const thisWeek = weeklyData.reduce((a, d) => a + d.hours, 0);
  if (thisWeek >= 10)
    insights.push({ icon: "insights", text: `Arkmaester observes: strong week - ${thisWeek.toFixed(1)}h logged. Keep the momentum.`, type: "positive" });
  else if (thisWeek < 2 && sessionLog.length > 0)
    insights.push({ icon: "insights", text: `Arkmaester recommends: only ${thisWeek.toFixed(1)}h this week. Try adding one more 25-min session daily.`, type: "warning" });

  const longSessions = sessionLog.filter((e) => e.secs >= 45 * 60);
  if (longSessions.length >= 3)
    insights.push({ icon: "person", text: "Arkmaester notes you often study 45+ min without break. Posture tends to drop - consider shorter pomodoros.", type: "info" });

  if (insights.length === 0)
    insights.push({ icon: "engine", text: "Arkmaester needs more session data - complete more sessions to unlock personalised AI insights.", type: "info" });

  return insights;
}
export function generateBreakSuggestion({ sessionCount, avgPosture, avgFocus, elapsedMins }) {
  if (sessionCount > 0 && sessionCount % 4 === 0)
    return { msg: `You've completed ${sessionCount} sessions — take a 15-min long break.`, type: "long" };
  if (avgPosture !== null && avgPosture < 55)
    return { msg: "Posture score is low. Stand up, stretch your back for 2 minutes.", type: "posture" };
  if (avgFocus !== null && avgFocus < 50)
    return { msg: "Focus score dropping — splash water on your face and refocus.", type: "focus" };
  if (elapsedMins >= 50)
    return { msg: `${Math.round(elapsedMins)} min active — recommended 5-min break.`, type: "time" };
  return null;
}

// ── Smart Routine Generator ────────────────────────────────────────────────
export function generateRoutine(tasks, freeHours = 6, peakHour = 10, now = new Date()) {
  if (!tasks || tasks.length === 0) return [];

  const priorities = { high: 3, medium: 2, low: 1 };
  const sorted = [...tasks]
    .filter((t) => !t.done)
    .sort((a, b) => (priorities[b.priority] ?? 1) - (priorities[a.priority] ?? 1));

  // Starts two hours before the best hour, but never in the past, and runs over midnight for people who study at night
  const at = now.getHours() * 60 + now.getMinutes(), wish = ((peakHour + 24 - 2) % 24) * 60;
  const wait = (wish - at + 1440) % 1440;
  let t = wait <= 12 * 60 ? at + wait : Math.ceil((at + 1) / 15) * 15, left = Math.min(freeHours, 16) * 60;
  const routine = [];
  for (const task of sorted) {
    if (left <= 0) break;
    const dur = Math.min(task.estimatedMins || 30, left), h = Math.floor(t / 60) % 24;
    routine.push({ task, startHour: h, startMin: t % 60, durationMins: dur, label: `${String(h).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`, isPeak: h === peakHour });
    t += dur + 5; left -= dur + 5;                                       // five minutes to breathe
  }
  return routine;
}

// ── Weekly AI Summary ──────────────────────────────────────────────────────
export function generateWeeklySummary({ weeklyData, sessionLog, subjects, streak, distractionLog = [] }) {
  const totalHrs   = weeklyData.reduce((a, d) => a + d.hours, 0);
  const sessions   = sessionLog.filter((e) => {
    const d = new Date(e.ts);
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    return d >= weekAgo;
  }).length;
  const bestDay    = weeklyData.reduce((a, b) => a.hours >= b.hours ? a : b, { hours: 0, label: "—" });
  const topSubj    = subjects.length > 0 ? subjects.reduce((a, b) => a.hours >= b.hours ? a : b) : null;
  const distracts  = distractionLog.filter((d) => { const w = new Date(); w.setDate(w.getDate()-7); return new Date(d.ts) >= w; }).length;

  return {
    totalHrs:    +totalHrs.toFixed(1),
    sessions,
    bestDay:     bestDay.label,
    topSubject:  topSubj?.name ?? "—",
    streak,
    distractions: distracts,
    rating:      totalHrs >= 15 ? "Excellent" : totalHrs >= 8 ? "Good" : totalHrs >= 3 ? "Fair" : "Low",
    aiComment: totalHrs >= 15
      ? "Arkmaester says: Outstanding consistency! Maintain this rhythm."
      : totalHrs >= 8
      ? "Arkmaester says: Solid effort. Push for one extra session next week."
      : "Arkmaester recommends: Increase daily sessions to hit your study goals.",
  };
}


