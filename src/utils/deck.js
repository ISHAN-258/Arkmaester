// The Revise deck lives in storage under "cards" (+ "review_log"), so it syncs
// with the account like tasks do. Any part of the app can add cards; the page
// listens for the "ark:cards" event to refresh.
import { storageGet, storageSet, KEYS } from "./storage.js";
import { mergeCards } from "./srs.js";

export async function loadDeck() {
  const [cards, log] = await Promise.all([storageGet(KEYS.CARDS, []), storageGet(KEYS.REVIEW_LOG, [])]);
  return { cards: Array.isArray(cards) ? cards : [], log: Array.isArray(log) ? log : [] };
}

export async function saveCards(cards) {
  await storageSet(KEYS.CARDS, cards);
  window.dispatchEvent(new Event("ark:cards"));
}

export async function saveLog(log) {
  // keep the last 3000 answers: enough for streaks and 30-day retention
  await storageSet(KEYS.REVIEW_LOG, log.slice(-3000));
}

/** Add cards from anywhere (Study AI, import). Returns { added, skipped }. */
export async function addCards(incoming) {
  const { cards } = await loadDeck();
  const m = mergeCards(cards, incoming);
  if (m.added) await saveCards(m.cards);
  return { added: m.added, skipped: m.skipped };
}
