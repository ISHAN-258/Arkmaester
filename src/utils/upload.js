// Turn picked files into compact base64 parts for /api/study.
// Photos are resized to ~1600px JPEG so 8–10 pages fit under the server limit.

const MAX_TOTAL = 3_000_000; // bytes before base64
const MAX_PARTS = 24;        // the server takes no more files than this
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

/** One photo for the tutor: small enough to send, as base64. */
export async function photoFor(file) { if (!/^image\//.test(file?.type || "")) throw new Error("Choose a picture."); const b = await shrinkImage(file).catch(() => { throw new Error("This picture cannot be opened here. Try a JPG or PNG."); }); if (b.type !== "image/jpeg") throw new Error("This picture cannot be opened here. Try a JPG or PNG."); return { mime: "image/jpeg", data: await readAsBase64(b), url: URL.createObjectURL(b) }; }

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

import { pdfToMarkdown, pdfToPhotos } from "./pdfText.js";

const MAX_TEXT = 120_000; // characters of extracted text (~30k tokens)

// Returns { parts, text }: files that still need Gemini to look at them, and
// text pulled out of text-based PDFs (sent as Markdown, much cheaper).
export async function prepareFiles(fileList) {
  const files = [...fileList];
  const parts = [];
  const texts = [];
  let total = 0;
  for (const f of files) {
    let blob = f, mime = f.type;
    if (mime === "application/pdf" || /\.pdf$/i.test(f.name)) {
      try {
        const r = await inTime(pdfToMarkdown(f), 45_000);
        if (!r.scanned) {
          texts.push(`# ${f.name}${r.truncated ? ` (first ${r.pages} pages)` : ""}\n\n${r.markdown}`);
          continue;
        }
      } catch (e) { console.warn("PDF text read failed, sending the file", e); }
      mime = "application/pdf";
      if (total + f.size > MAX_TOTAL) {                       // a big scan: send its pages as small photos instead
        let shots = null;
        try { shots = await inTime(pdfToPhotos(f, { most: Math.max(1, Math.min(20, MAX_PARTS - parts.length)), room: Math.max(400_000, MAX_TOTAL - total) }), 90_000); } catch (e) { console.warn("PDF pages could not be drawn", e); }
        if (!shots) throw new Error(`"${f.name}" is too large to read here. Split it, or take photos of the pages.`);
        for (const [i, b] of shots.blobs.entries()) { total += b.size; parts.push({ name: `${f.name} page ${i + 1}`, mime: "image/jpeg", data: await readAsBase64(b) }); }
        if (shots.total > shots.blobs.length) texts.push(`(Only the first ${shots.blobs.length} of ${shots.total} pages of ${f.name} are attached.)`);
        continue;
      }
    }
    if (/^image\//.test(mime)) { blob = await shrinkImage(f); mime = "image/jpeg"; }
    else if (mime === "audio/x-m4a") mime = "audio/mp4";
    if (!/^(application\/pdf|image\/jpeg|audio\/)/.test(mime)) throw new Error(`"${f.name}" is not a PDF, photo or audio file.`);
    total += blob.size;
    if (total > MAX_TOTAL) throw new Error("Too large. Scanned PDFs and photos must stay under 3 MB in total (fewer pages or photos).");
    if (parts.length >= MAX_PARTS) throw new Error(`Up to ${MAX_PARTS} pages at once. Make the rest in a second go.`);
    parts.push({ name: f.name, mime, data: await readAsBase64(blob) });
  }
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
    if (j.error) throw new Error(j.error);
    if (res.status === 504) throw new Error("The AI took too long. Try again, or upload fewer pages at once.");
    throw new Error(`Server error (${res.status}). Please try again.`);
  }
  return j;
}
