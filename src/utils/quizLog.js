// Practice questions answered, for the leaderboard: which one, when, and right or wrong. The first try counts, once.
import { storageGet, storageSet, KEYS } from "./storage.js";

let work = Promise.resolve();
/** Short id of a question's text. */
export function quizId(s) { let h = 5381; for (const c of String(s)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0; return `q${h.toString(36)}${String(s).length.toString(36)}`; }
export function noteAnswer(question, ok) {
  const item = { id: quizId(question), t: Date.now(), ok };
  work = work.then(async () => {
    const got = await storageGet(KEYS.QUIZ_LOG, []), log = Array.isArray(got) ? got : [];
    if (!log.some((a) => a.id === item.id)) await storageSet(KEYS.QUIZ_LOG, [...log, item].slice(-2000));
  }).catch(() => {});
}
