// Practice questions answered: which one, from which chapter, when, and right or wrong. The first try counts for the
// leaderboard; the latest try tells whether the chapter is still weak. A wrong one goes into Revise by itself.
import { storageGet, saveChanges, KEYS } from "./storage.js";
import { addCards } from "./deck.js";
import { newCard } from "./srs.js";

let work = Promise.resolve();
/** Short id of a question's text. */
export function quizId(s) { let h = 5381; for (const c of String(s)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0; return `q${h.toString(36)}${String(s).length.toString(36)}`; }
export function noteAnswer(q, ok, chapter = "") {
  const id = quizId(q.q), t = Date.now();
  if (!ok && q.options?.[q.answer] != null) void addCards([newCard(q.q, q.options[q.answer] + (q.explain ? `\n\n${q.explain}` : ""), { deck: chapter || "Study AI", source: "ai-question" })]);
  work = work.then(async () => {
    const got = await storageGet(KEYS.QUIZ_LOG, []), log = Array.isArray(got) ? got : [], old = log.find((a) => a.id === id);
    const item = old ? { ...old, last: ok, lt: t, ch: chapter || old.ch } : { id, t, ok, last: ok, lt: t, ch: chapter };
    await saveChanges(KEYS.QUIZ_LOG, log, old ? log.map((a) => (a.id === id ? item : a)) : [...log, item]);
    window.dispatchEvent(new Event("ark:quiz"));
  }).catch(() => {});
}
export const loadQuizLog = () => storageGet(KEYS.QUIZ_LOG, []).then((l) => (Array.isArray(l) ? l : []));
