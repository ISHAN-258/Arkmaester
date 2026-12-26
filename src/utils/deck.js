// The Revise deck lives in storage under "cards" (+ "review_log"), so it syncs
// with the account like tasks do. Any part of the app can add cards; the page
// listens for the "ark:cards" event to refresh.
// One copy is kept here while the app is open: the screen never waits for the internet, and saving
// happens behind it, one save at a time and always the newest version.
import { storageGet, storageSet, KEYS } from "./storage.js";
import { mergeCards } from "./srs.js";

const list = (v) => (Array.isArray(v) ? v : []);
let deck = null, loading = null;
const saver = (key) => {
  let next, running = false;
  return Object.assign(async (value) => {
    next = { value };
    if (running) return;
    running = true;
    try {
      while (next) {
        const { value: v } = next; next = null;
        for (let i = 0; i < 3 && !(await storageSet(key, v)) && !next; i++) await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
      }
    } finally { running = false; }
  }, { busy: () => running });
};
const keepCards = saver(KEYS.CARDS), keepLog = saver(KEYS.REVIEW_LOG);

/** `fresh`: ask the account again (another device may have changed it), unless something here is still being saved. */
export function loadDeck({ fresh = false } = {}) {
  if (deck && (!fresh || keepCards.busy() || keepLog.busy())) return Promise.resolve(deck);
  loading ||= (async () => {
    const before = deck;
    const [cards, log] = await Promise.all([storageGet(KEYS.CARDS, []), storageGet(KEYS.REVIEW_LOG, [])]);
    if (deck === before) deck = { cards: list(cards), log: list(log) };      // changed here meanwhile: ours is newer
    return deck;
  })().finally(() => { loading = null; });
  return loading;
}

export function saveCards(cards) {
  deck = { cards, log: deck?.log ?? [] };
  void keepCards(cards);
  window.dispatchEvent(new Event("ark:cards"));
}

export function saveLog(log) {
  // keep the last 3000 answers: enough for streaks and 30-day retention
  const last = log.slice(-3000);
  deck = { cards: deck?.cards ?? [], log: last };
  void keepLog(last);
}

/** Add cards from anywhere (Study AI, import). Returns { added, skipped }. */
export async function addCards(incoming) {
  const { cards } = await loadDeck();
  const m = mergeCards(cards, incoming);
  if (m.added) saveCards(m.cards);
  return { added: m.added, skipped: m.skipped };
}
