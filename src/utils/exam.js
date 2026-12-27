// Exam mode: a date and a list of topics become a plan for each day. The plan is worked out again every day from what is
// still open, so a missed day spreads itself over the days that are left. Pure functions only.
import { toDateStr } from "./helpers.js";

export const daysTo = (date, now = new Date()) => Math.round((new Date(`${date}T12:00:00`) - new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)) / 864e5);

/** Topics from pasted text: one per line, or separated by commas or semicolons. Numbers and bullets in front go away. */
export function readTopics(text, now = Date.now()) {
  const raw = String(text || ""), many = raw.split(/\n/).filter((l) => l.trim()).length > 1;
  const seen = new Set();
  return raw.split(many ? /\n/ : /[\n,;]/).map((l) => l.replace(/^\s*(?:[-*•–▪]+|\(?\d{1,2}[.)]|\(?[a-z][.)])\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 120))
    .filter((l) => l.length > 1 && !seen.has(l.toLowerCase()) && seen.add(l.toLowerCase())).slice(0, 150).map((t, i) => ({ id: now + i, t }));
}

/**
 * [{ date, learn: [topics], revise: "" | "weak" | "all" }] from today to the day before the exam.
 * About the last fifth of the time is for revision (at least one day when there are three or more).
 */
export function examPlan(exam, now = new Date()) {
  const n = daysTo(exam.date, now); if (n <= 0) return [];
  const today = toDateStr(now), open = exam.topics.filter((t) => !t.done), doneToday = exam.topics.filter((t) => t.done === today).length;
  const rest = n >= 3 ? Math.max(1, Math.round(n * 0.2)) : 0, learn = Math.max(1, n - rest);
  const plan = []; let left = [...open];
  for (let i = 0; i < n; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i);
    let take = 0;
    // what was ticked today counts for today: finishing early does not pull tomorrow's work forward
    if (i < learn && left.length) take = i === 0 ? Math.max(0, Math.ceil((left.length + doneToday) / learn) - doneToday) : Math.ceil(left.length / (learn - i));
    plan.push({ date: toDateStr(d), learn: left.slice(0, take), revise: i >= learn ? "all" : "" }); left = left.slice(take);
  }
  return plan;
}

/** The next exam that is not over. */
export const nextExam = (exams, now = new Date()) => (Array.isArray(exams) ? exams : []).filter((e) => daysTo(e.date, now) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
/** More than five topics a day is too much for most people: say so early. */
export const tooMuch = (plan) => Math.max(0, ...plan.map((d) => d.learn.length)) > 5;

/** Chapters where many practice answers were wrong. The latest try of each question counts. */
export function weakChapters(log, { least = 5, under = 70 } = {}) {
  const by = new Map();
  for (const a of Array.isArray(log) ? log : []) if (a?.ch) { const c = by.get(a.ch) || { ch: a.ch, n: 0, right: 0, last: 0 }; c.n++; if (a.last ?? a.ok) c.right++; c.last = Math.max(c.last, a.lt || a.t || 0); by.set(a.ch, c); }
  return [...by.values()].filter((c) => c.n >= least).map((c) => ({ ...c, pct: Math.round((c.right / c.n) * 100) })).filter((c) => c.pct < under).sort((a, b) => a.pct - b.pct);
}
