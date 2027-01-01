// Turn picked files into compact base64 parts for /api/study.
// Photos are resized to ~1600px JPEG so 8–10 pages fit under the server limit.

const MAX_TOTAL = 3_000_000; // bytes before base64
const inTime = (job, ms) => { let t; return Promise.race([job, new Promise((_, no) => { t = setTimeout(() => no(new Error("too slow")), ms); })]).finally(() => clearTimeout(t)); };
const MAX_SIDE = 1600;

function readAsBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.72));
    return blob || file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

import { TooManyPages, readPdf } from "./pdfText.js";

const MAX_TEXT = 80_000; // characters of extracted text (~20k tokens)
export const MAX_PAGES = 20; // in one go, over all files; the server checks it too
const TOO_MANY = (n) => `That is ${n} pages. Up to ${MAX_PAGES} pages at once: split the PDF and make notes of one part at a time.`;

/**
 * Returns { parts, text }: pages the AI has to look at, as photos, and the text pulled out of the other pages
 * (sent as Markdown, much cheaper).
 */
export async function prepareFiles(fileList, { pages: most = MAX_PAGES } = {}) {
  const files = [...fileList], parts = [], texts = [];
  let total = 0, pages = 0;
  const add = async (name, blob, mime) => { total += blob.size; parts.push({ name, mime, data: await readAsBase64(blob) }); };
  for (const f of files) {
    const mime = f.type === "audio/x-m4a" ? "audio/mp4" : f.type;
    if (mime === "application/pdf" || /\.pdf$/i.test(f.name)) {
      let r = null;
      try { r = await inTime(readPdf(f, { most: most - pages, room: Math.max(300_000, MAX_TOTAL - total) }), 120_000); }
      catch (e) {
        if (e instanceof TooManyPages) throw new Error(TOO_MANY(pages + Number(e.message)));
        if (/password/i.test(`${e?.name} ${e?.message}`)) throw new Error(`"${f.name}" is locked with a password. Save it without one and try again.`);
        console.warn("PDF could not be read here, sending the file", e);
      }
      if (!r) {                                                  // this browser can't open it: Google's own reader gets the file
        if (total + f.size > MAX_TOTAL) throw new Error(`"${f.name}" cannot be read here. Take photos of the pages instead.`);
        pages++; await add(f.name, f, "application/pdf"); continue;
      }
      pages += r.total;
      if (r.text) texts.push(`# ${f.name}\n\n${r.text}`);
      for (const p of r.photos) await add(`${f.name} page ${p.n}`, p.blob, "image/jpeg");
      if (r.photos.length && r.text) texts.push(`(Pages ${r.photos.map((p) => p.n).join(", ")} of ${f.name} are attached as photos, in this order.)`);
      continue;
    }
    if (/^image\//.test(mime)) { pages++; await add(f.name, await shrinkImage(f), "image/jpeg"); }
    else if (/^audio\//.test(mime)) await add(f.name, f, mime);
    else throw new Error(`"${f.name}" is not a PDF, photo or audio file.`);
    if (pages > most) throw new Error(TOO_MANY(pages));
  }
  if (total > MAX_TOTAL * 1.05) throw new Error("Too large. Photos and scans must stay under 3 MB in total (fewer pages or photos).");
  let text = texts.join("\n\n");
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT) + "\n\n[…rest cut to keep it short]";
  return { parts, text };
}

/** The material exactly as it was sent, so more questions can be asked about it later. */
export async function callEngine(body) {
  let res;
  try { res = await fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("The internet connection broke. Check it and try again."); }
  let j = {};
  try { j = await res.json(); } catch {}
  if (!res.ok) {
    if (j.error) throw Object.assign(new Error(j.error), { limit: !!j.limit });
    if (res.status === 504) throw new Error("The AI took too long. Try again, or upload fewer pages at once.");
    throw new Error(`Server error (${res.status}). Please try again.`);
  }
  return j;
}

/** How many notes can still be made today: { left, of } or null when the server does not say. */
export async function notesLeft() { try { const r = await fetch("/api/study/left"), j = r.ok ? await r.json() : null; return Number.isInteger(j?.left) ? j : null; } catch { return null; } }
