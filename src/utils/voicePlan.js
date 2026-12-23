// Spoken note → tasks. The AI on our server does the work; if it cannot be reached,
// the simple word rules in planner.js are used so nothing that was said is lost.
import env from "../config/env.js";
import { getMode } from "./mode.js";
import { toDateStr as localDate, todayStr } from "./helpers.js";
import { parseVoiceInput, sortTasksSmart } from "./planner.js";

/** Chrome on Android repeats earlier words in each new final result; keep them once. */
export function joinFinals(parts) {
  const out = [];
  for (const p of parts.map((s) => s.trim()).filter(Boolean)) {
    const last = out[out.length - 1];
    if (last && p.toLowerCase().startsWith(last.toLowerCase())) out[out.length - 1] = p;
    else out.push(p);
  }
  return out.join(" ");
}

export async function planVoiceTasks(text, subjects = [], fetchImpl = fetch) {
  const today = todayStr();
  try {
    const res = await fetchImpl(`${env.API_BASE_URL.replace(/\/$/, "")}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, today, mode: getMode(), subjects: subjects.map((s) => s.name) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { tasks } = await res.json();
    return {
      ai: true,
      tasks: tasks.map((t) => ({
        text: t.title, priority: t.priority, reason: t.reason, source: "voice",
        estimatedMins: t.minutes, dueDate: t.dueDate || undefined,
        subjId: subjects.find((s) => s.name === t.subject)?.id ?? null,
      })),
    };
  } catch {
    return {
      ai: false,
      tasks: sortTasksSmart(parseVoiceInput(text)).map(({ id, originalText, done, dueDate, ...t }) => t),
    };
  }
}

/** "Today", "Tomorrow" or "26 Dec" for a due date. */
export function dueLabel(due, now = new Date()) {
  if (!due) return "";
  if (due === localDate(now)) return "Today";
  if (due === localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return "Tomorrow";
  const [y, m, d] = due.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
