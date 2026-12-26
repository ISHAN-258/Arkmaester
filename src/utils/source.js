// The chapter a result was made from (its text, or the photos), kept in this browser only.
// Study AI needs it again when someone asks for more questions. Too big for localStorage, so IndexedDB.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open("ark-sources", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("s");
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  try { return await new Promise((ok, no) => { const t = db.transaction("s", mode), q = fn(t.objectStore("s")); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { db.close(); }
}
const quiet = (p, or) => p.catch((e) => { console.warn("Chapter store:", e?.message); return or; });
export const keepSource = (id, src) => quiet(run("readwrite", (s) => s.put(src, id)));
export const getSource = (id) => quiet(run("readonly", (s) => s.get(id)), null);
export const dropSources = (keep) => quiet((async () => { const ids = await run("readonly", (s) => s.getAllKeys()); const old = ids.filter((i) => !keep.includes(i)); if (old.length) await run("readwrite", (s) => { old.forEach((i) => s.delete(i)); }); })());
export const clearSources = () => { try { indexedDB.deleteDatabase("ark-sources"); } catch { /* no store */ } };

/** Results made before this existed have no chapter kept: their own detailed notes are the material then. */
export function notesAsText(r) {
  const s = (r?.sections || []).map((x) => [`## ${x.h}`, x.about, ...(x.points || []).map((p) => `- ${p.k}: ${p.t}${p.sub?.length ? ` (${p.sub.join("; ")})` : ""}`), ...(x.formulas || []), x.example].filter(Boolean).join("\n"));
  const old = (r?.notes || []).map((n) => `- ${n}`), terms = (r?.key_terms || []).map((t) => `- ${t.term}: ${t.meaning}`);
  return [`# ${r?.title || ""}`, ...s, ...old, ...terms].join("\n");
}
