// The AI check of the tracker: sends rows of numbers, gets one word per row.
import { authFetch } from "./auth.js";
import { rows } from "./pieces.js";

const KEY = "ark:trackai";
export const aiCheck = {
  on: () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } },
  set: (v) => { try { v ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, "off"); } catch {} },
};
/** null when the AI can't answer: then what this laptop measured stays. */
export async function askTrack(list) {
  try {
    const r = await authFetch("/track/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: rows(list) }) });
    const j = r.ok ? await r.json() : null;
    return Array.isArray(j?.labels) && j.labels.length === list.length ? { labels: j.labels, slouch: Array.isArray(j.slouch) ? j.slouch : [] } : null;
  } catch { return null; }
}
