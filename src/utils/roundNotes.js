// Spoken notes of a focus round: talk to the server, and the text versions of the notes.
import env from "../config/env.js";
import { uiLang } from "../i18n/lang.js";

const URL_ = () => `${env.API_BASE_URL.replace(/\/$/, "")}/study/round`;
async function post(body, fetchImpl = fetch) {
  let res;
  try { res = await fetchImpl(URL_(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(70_000) }); }
  catch { throw new Error("The notes could not be sent. Check your internet and try again."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The AI could not answer right now. Please try again.");
  return data;
}
export const toBase64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",").pop()); r.onerror = () => no(new Error("The recording could not be read.")); r.readAsDataURL(blob); });
export const hearPiece = async (blob) => (await post({ audio: { mime: blob.type.split(";")[0], data: await toBase64(blob) } })).words;
export const arrangeWords = async (o) => (await post(o)).notes;
/** The same language as the chapter notes. */
export const notesLang = () => { try { return localStorage.getItem("ark:lang") || uiLang(); } catch { return "en"; } };

/** Notes as plain text: for copying, and for the history of the round. */
export function asText(n) {
  if (!n) return "";
  return [n.title, ...n.sections.flatMap((s) => ["", s.h, ...s.points.map((p) => `• ${p}`)]), ...(n.check?.length ? ["", "Check in the book", ...n.check.map((p) => `• ${p}`)] : [])].filter((l, i) => i > 0 || l).join("\n").trim();
}
/** The finished round this talk belongs to: spoken during it, or within 15 minutes after it. */
export function roundOf(log, from, to) {
  return [...log].reverse().find((e) => e.ts - e.secs * 1000 < to && from < e.ts + 15 * 60e3) || null;
}
