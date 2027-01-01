import { Router } from "express";
import { askAny, helpers } from "../ask.js";
import { parseJson } from "../json.js";
import { hit } from "../security.js";

// The tracker on the laptop measures; the AI here decides what it means. Only numbers arrive, nothing is stored.
const router = Router();
const MOST = 40, WORDS = ["work", "desk", "off", "sleepy", "away"], GOOGLE_A_DAY = 250;
//            seen      turn     eyes     look     nod      open      posture   near       move
const RANGE = [[0, 100], [-4, 4], [-5, 5], [-6, 6], [-4, 4], [0, 100], [0, 100], [0, 400], [0, 5]];

export const PROMPT = `A student sits at a laptop. A program on the laptop measured their head and eyes and made one row of numbers for every 10 seconds, in order of time. Decide for every row what the student was doing. Use the rows before and after it: what goes on for minutes means something else than a few seconds.

Each row: row number: seen turn eyes look nod open posture near move
- seen: % of the time a face was in the picture.
- turn: head turned to one side. 0 = as at the start, about 1 or -1 = far to one side.
- eyes: eyes moved to one side, same scale as turn.
- look: turn and eyes together, the real direction. 0 = at the screen, beyond 0.9 or -0.9 = past the edge of the screen.
- nod: head down. 0 = as at the start, above 0.45 = looking down at the desk or the lap, below -0.45 = looking up.
- open: how open the eyes are, 100 = as at the start. 50 to 75 is normal when looking down. Below 45 = closed.
- posture: 100 = upright as at the start, below 70 = slouching.
- near: distance to the screen, 100 = as at the start, 130 = much closer.
- move: how much the head moves from second to second. Below 0.05 = still.
"-" = could not be measured.

Words:
- work: looks at the screen. Also a short look away (one or two rows) between working rows: thinking is part of working.
- desk: reads or writes on the desk. Looks down again and again or for long, with small movements or looks back to the screen, eyes not closed.
- off: not studying. Looks past the screen for three or more rows, or looks far down without moving and without ever looking back (usually a phone in the lap).
- sleepy: eyes closed or nearly closed for most of the row, often with the head sinking slowly or nodding. Open below 45 while the head is down and still is sleepy too.
- away: seen below 40.

slouch: the numbers of the rows with really bad posture, which means below 70 for three or more rows in a row while NOT bending down to write or read (word desk). Leave it empty if there are none.

Answer with JSON only: {"labels":["work", ...one word per row, same order, same count],"slouch":[row numbers]}`;

/** Rows of numbers as text, or null when they are not what the tracker sends. */
export function rowsText(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > MOST) return null;
  const out = [];
  for (const [i, r] of rows.entries()) {
    if (!Array.isArray(r) || r.length !== RANGE.length) return null;
    const v = r.map((x, k) => (x === null ? "-" : typeof x === "number" && Number.isFinite(x) ? Math.round(Math.min(RANGE[k][1], Math.max(RANGE[k][0], x)) * 100) / 100 : undefined));
    if (v.includes(undefined)) return null;
    out.push(`${i}: ${v.join(" ")}`);
  }
  return out.join("\n");
}
/** Only a complete answer counts. */
export function readLabels(raw, n) {
  let j; try { j = parseJson(String(raw || "")); } catch { return null; }
  const labels = Array.isArray(j?.labels) ? j.labels.map((w) => String(w).toLowerCase().trim()) : [];
  if (labels.length !== n || labels.some((w) => !WORDS.includes(w))) return null;
  return { labels, slouch: (Array.isArray(j.slouch) ? j.slouch : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < n && labels[i] !== "desk") };
}
const google = async () => !(await hit("track-google", "all", GOOGLE_A_DAY, 864e5));
const ask = (text, n) => askAny({ system: PROMPT, text }, (raw) => readLabels(raw, n), { google });

/** POST /api/track/check { rows } → { labels, slouch, by } */
router.post("/check", async (req, res, next) => {
  try {
    const rows = req.body?.rows, text = rowsText(rows);
    if (!text) return res.status(400).json({ error: "Nothing to check." });
    const { value, by } = await ask(text, rows.length);
    res.json({ ...value, by });
  } catch (err) { next(err); }
});

// Made-up minutes with a known answer: does the AI that is connected right now understand the numbers?
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const SAMPLE = [
  ["work", rep(4, (i) => [100, 0.05, 0.1, 0.15, 0.02, 98, 96, 100, 0.06 + i / 100])],
  ["desk", rep(6, (i) => [100, 0.1, 0.1, 0.2, i % 3 === 2 ? 0.1 : 0.7, i % 3 === 2 ? 95 : 64, i % 3 === 2 ? 92 : 62, 104, 0.14])],
  ["off", rep(5, () => [100, 1.2, null, 1.2, 0.05, null, 90, 98, 0.12])],
  ["work", rep(3, () => [100, 0, 0.05, 0.05, 0, 99, 95, 100, 0.07])],
  ["sleepy", rep(5, (i) => [100, 0.05, 0, 0.05, 0.3 + i / 10, 30 - i, 70, 101, 0.02])],
  ["away", rep(3, () => [0, 0, null, 0, null, null, null, null, 0])],
  ["work", rep(3, () => [100, 0.05, 0, 0.05, 0, 100, 97, 100, 0.08])],
];
let seen = null;
/** GET /api/track/status — which AIs are connected, and how many of the made-up rows are judged right. Asked at most once in 10 minutes. */
router.get("/status", async (_req, res) => {
  if (!seen || Date.now() - seen.at > 600e3) {
    const want = SAMPLE.flatMap(([w, r]) => r.map(() => w)), rows = SAMPLE.flatMap(([, r]) => r), t = Date.now();
    seen = { at: t, connected: [...new Set(helpers().map((h) => h.by)), ...(process.env.GEMINI_API_KEY ? ["google"] : [])] };
    try { const { value, by, model } = await ask(rowsText(rows), rows.length); Object.assign(seen, { by, model, right: value.labels.filter((w, i) => w === want[i]).length, of: want.length, labels: value.labels.join(" "), slouch: value.slouch, ms: Date.now() - t }); }
    catch (e) { seen.error = e.status || e.name; }
  }
  res.json(seen);
});
export default router;
