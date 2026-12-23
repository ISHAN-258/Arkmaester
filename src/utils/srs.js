// Spaced repetition for the Revise deck (a small SM-2 variant, like Anki).
// Pure functions only, so they are easy to test. Times are epoch ms.

export const DAY = 864e5;
export const GRADES = ["again", "hard", "good", "easy"];

let seq = 0;
const uid = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function newCard(front, back, { deck = "General", source = "manual", now = Date.now() } = {}) {
  return {
    id: uid(),
    front: String(front).trim().slice(0, 500),
    back: String(back).trim().slice(0, 1200),
    deck: String(deck || "General").trim().slice(0, 60) || "General",
    source,
    created: now,
    due: now,        // new cards are due straight away
    interval: 0,     // days
    ease: 2.5,
    reps: 0,         // successful reviews in a row
    lapses: 0,
  };
}

/** The card after answering with grade ("again" | "hard" | "good" | "easy"). */
export function review(card, grade, now = Date.now()) {
  if (!GRADES.includes(grade)) throw new Error(`Unknown grade: ${grade}`);
  let { interval, ease, reps, lapses } = card;
  if (grade === "again") {
    // forgot: see it again in 10 minutes, start the ladder over
    return { ...card, interval: 0, reps: 0, lapses: lapses + 1, ease: Math.max(1.3, ease - 0.2), due: now + 10 * 60e3, last: now };
  }
  if (reps === 0) interval = grade === "easy" ? 4 : grade === "good" ? 1 : 0.5;
  else if (reps === 1) interval = grade === "easy" ? 7 : grade === "good" ? 3 : 2;
  else interval = interval * (grade === "hard" ? 1.2 : grade === "good" ? ease : ease * 1.3);
  if (grade === "hard") ease = Math.max(1.3, ease - 0.15);
  if (grade === "easy") ease = ease + 0.15;
  interval = Math.min(365, Math.round(interval * 10) / 10);
  return { ...card, interval, ease: Math.round(ease * 100) / 100, reps: reps + 1, lapses, due: now + interval * DAY, last: now };
}

/** Short label for when the card would come back, e.g. "10 min", "3 d", "2 mo". */
export function nextLabel(card, grade, now = Date.now()) {
  const ms = review(card, grade, now).due - now;
  if (ms < 60 * 60e3) return `${Math.round(ms / 60e3)} min`;
  if (ms < DAY) return `${Math.round(ms / 36e5)} h`;
  const d = ms / DAY;
  if (d < 30) return `${Math.round(d)} d`;
  if (d < 365) return `${Math.round(d / 30)} mo`;
  return `${Math.round(d / 365)} y`;
}

export const isDue = (c, now = Date.now()) => c.due <= now;

/** Cards to study now: overdue reviews first (oldest due first), then new ones. */
export function queue(cards, now = Date.now(), { newLimit = 20 } = {}) {
  const due = cards.filter((c) => isDue(c, now));
  const reviews = due.filter((c) => c.reps > 0 || c.lapses > 0).sort((a, b) => a.due - b.due);
  const fresh = due.filter((c) => c.reps === 0 && c.lapses === 0).sort((a, b) => a.created - b.created).slice(0, newLimit);
  return [...reviews, ...fresh];
}

const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** How many cards fall due on each of the next `days` days (today includes overdue). */
export function forecast(cards, now = Date.now(), days = 7) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, i) => {
    const from = start.getTime() + i * DAY, to = from + DAY;
    const n = cards.filter((c) => (i === 0 ? c.due < to : c.due >= from && c.due < to)).length;
    return { date: dayKey(from), label: i === 0 ? "Today" : new Date(from).toLocaleDateString("en-IN", { weekday: "short" }), n };
  });
}

/** Stats from the deck and the review log ([{ t, grade }]). */
export function deckStats(cards, log = [], now = Date.now()) {
  const days = new Set(log.map((r) => dayKey(r.t)));
  let streak = 0;
  const cur = new Date(now); cur.setHours(12, 0, 0, 0);
  if (!days.has(dayKey(cur.getTime()))) cur.setDate(cur.getDate() - 1); // today not done yet still keeps the streak
  while (days.has(dayKey(cur.getTime()))) { streak++; cur.setDate(cur.getDate() - 1); }
  const month = log.filter((r) => r.t >= now - 30 * DAY);
  const recalled = month.filter((r) => r.grade !== "again").length;
  return {
    total: cards.length,
    due: cards.filter((c) => isDue(c, now)).length,
    fresh: cards.filter((c) => c.reps === 0 && c.lapses === 0).length,
    mature: cards.filter((c) => c.interval >= 21).length,
    reviewedToday: log.filter((r) => dayKey(r.t) === dayKey(now)).length,
    retention: month.length ? Math.round((recalled / month.length) * 100) : null,
    streak,
  };
}

/** Cards from a Study AI result: key terms and practice questions. */
export function cardsFromResult(r, now = Date.now()) {
  const deck = r?.title || "Study AI";
  const terms = (r?.key_terms || []).filter((t) => t?.term && t?.meaning).map((t) => newCard(t.term, t.meaning, { deck, source: "ai-term", now }));
  const qs = (r?.questions || [])
    .filter((q) => q?.q && Array.isArray(q.options) && q.options[q.answer] != null)
    .map((q) => newCard(q.q, q.options[q.answer] + (q.explain ? `\n\n${q.explain}` : ""), { deck, source: "ai-question", now }));
  return [...terms, ...qs];
}

/** Paste import: one card per line, "front - back", "front :: back" or "front<TAB>back". */
export function parseImport(text, deck = "General", now = Date.now()) {
  return String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/\t| :: | - | – | — |: /))
    .filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join(" - ").trim())
    .map((p) => newCard(p[0], p.slice(1).join(" - "), { deck, source: "import", now }));
}

/** Drop cards whose front already exists in the same deck (case-insensitive). */
export function mergeCards(existing, incoming) {
  const seen = new Set(existing.map((c) => `${c.deck}\u0000${c.front.toLowerCase()}`));
  const add = incoming.filter((c) => {
    const k = `${c.deck}\u0000${c.front.toLowerCase()}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { cards: [...existing, ...add], added: add.length, skipped: incoming.length - add.length };
}
