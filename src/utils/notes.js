// Results of Study AI, the document reader and meetings: in the account, so logging out or another phone does not lose them.
import { loadList } from "./mode.js";
import { storageGet, saveChanges, KEYS } from "./storage.js";

const MOST = 30;
export const notesKey = (kind, mode) => (kind === "meeting" ? KEYS.NOTES_MEETING : mode === "office" ? KEYS.NOTES_OFFICE : KEYS.NOTES_STUDENT);
const oldKey = (key) => (key === KEYS.NOTES_MEETING ? "meeting_results_office" : key === KEYS.NOTES_OFFICE ? "engine_results_office" : "engine_results_student");
const newest = (l) => [...l].sort((a, b) => b.id - a.id);

/** What this browser already has: shown at once, before the account answers. */
export const notesHere = (key) => { const l = loadList(key), old = loadList(oldKey(key)); return newest([...l, ...old.filter((o) => !l.some((x) => x.id === o.id))]).filter((x) => x?.id && x.result); };
export async function loadNotes(key) {
  const got = await storageGet(key, []), all = Array.isArray(got) ? got : [], old = loadList(oldKey(key)).filter((o) => o?.id && !all.some((x) => x.id === o.id));
  if (old.length) await saveChanges(key, all, [...all, ...old]);                 // from before notes were kept in the account
  try { localStorage.removeItem(`ark:${oldKey(key)}`); } catch { /* fine */ }
  return newest([...all, ...old]);
}
/** Both lists newest first, as the page shows them. */
export const saveNotes = (key, prev, next) => saveChanges(key, [...prev].reverse(), [...next].reverse());
export const trim = (list) => list.slice(0, MOST);
