// The language of the screens: English unless someone picks Hindi. (The language of AI notes is a separate choice, "ark:lang".)
import { useEffect, useState } from "react";

const KEY = "ark:ui", EVT = "ark-ui-lang";
let now = "en", words = null;
try { if (localStorage.getItem(KEY) === "hi") now = "hi"; } catch {}

export const uiLang = () => now;
const load = async () => { words ??= (await import("./hi.js")).default; };
const mark = () => { if (typeof document !== "undefined") document.documentElement.lang = now === "hi" ? "hi" : "en"; };
/** Before the first drawing. Hindi is a separate file, so nobody downloads it for nothing. */
export async function startLang() { if (now === "hi") await load().catch(() => { now = "en"; }); mark(); }
export async function setLang(l) {
  if (l === "hi") await load();
  now = l === "hi" ? "hi" : "en"; mark();
  try { localStorage.setItem(KEY, now); } catch {}
  window.dispatchEvent(new Event(EVT));
}
/** Redraws the component when the language changes. */
export function useLang() {
  const [l, set] = useState(now);
  useEffect(() => { const h = () => set(now); window.addEventListener(EVT, h); return () => window.removeEventListener(EVT, h); }, []);
  return l;
}

/** English text in, Hindi out. Text that is not in the list stays as it is, so a person's own words are never changed. */
export function t(s, label = false) {
  if (now !== "hi" || !words || typeof s !== "string") return s;
  const key = s.trim().replace(/\s+/g, " ");
  if (key.length < 2 || !/[A-Za-z]/.test(key)) return s;
  let out = Object.hasOwn(words.exact, key) ? words.exact[key] : undefined;
  if (out === undefined) for (const [re, to] of label ? [...words.patterns, ...words.labels] : words.patterns) if (re.test(key)) { out = key.replace(re, to); break; }
  return out === undefined ? s : s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}
