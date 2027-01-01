// Reads a PDF page by page in the browser. A page with real text becomes light Markdown (cheap to send).
// A page that is a picture (scan, photo, handwriting), or whose text comes out as nonsense, becomes a photo for the AI to read.
// So a PDF with both kinds of pages works too.
const SIDE = 1600;                   // longer side of a page photo in pixels
const LITTLE = 80, FEW = 400;        // characters: a page with less has no text; with a picture and less than FEW, the picture is the content

// The "legacy" build also runs on phones whose browser is a year or two old
async function open(file) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  return { task: pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }), OPS: pdfjs.OPS };
}

/** Old Hindi fonts (Kruti Dev and others) and broken files give letters that are not what is printed: "fØ;k", "", "". */
export function nonsense(text) {
  const t = text.replace(/\s+/g, " ").trim(), chars = t.replace(/\s/g, "");
  if (chars.length < LITTLE) return false;
  const odd = (chars.match(/[\uE000-\uF8FF\uFFFD\u0000-\u0008\u000E-\u001F]/g) || []).length;
  if (odd / chars.length > 0.05) return true;
  const words = t.split(" ").filter((w) => w.length > 1), bad = words.filter((w) => /[a-zA-Z][;[\]{}|^~`=+<>@#$%&*\\¼½¾][a-zA-Z]|^[;[\]{}|^~`]+[a-zA-Z]|[ØÙÚÛƒ„‡ˆ‰‹ŒŽ]/.test(w)).length;
  return words.length > 12 && bad / words.length > 0.14;
}

/** What to do with a page: its text, or its picture. ops: { pictures, hidden } from the page's drawing orders. */
export function pageKind(text, { pictures = 0, hidden = false } = {}) {
  const n = text.replace(/\s/g, "").length;
  if (n < LITTLE) return pictures || n < 12 ? "photo" : "text";      // a nearly empty page with a few words stays text
  if (hidden || nonsense(text)) return "photo";                        // text laid invisibly over a scan is often wrong
  return pictures && n < FEW ? "photo" : "text";
}

function linesOf(items) {
  const sizes = items.filter((i) => i.str.trim()).map((i) => Math.abs(i.transform[3])).sort((a, b) => a - b), body = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
  const lines = []; let line = "", size = 0, lastY = null;
  const flush = () => { const t = line.replace(/\s+/g, " ").trim(); if (t) lines.push(body && size > body * 1.35 && t.length < 120 ? `## ${t}` : t); line = ""; size = 0; };
  for (const it of items) {
    const y = Math.round(it.transform[5]);
    if (lastY !== null && Math.abs(y - lastY) > 2) flush();
    line += it.str; size = Math.max(size, Math.abs(it.transform[3])); lastY = y;
    if (it.hasEOL) { flush(); lastY = null; }
  }
  flush(); return lines.join("\n");
}

async function drawn(page, OPS) {
  const { fnArray, argsArray } = await page.getOperatorList(), is = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObject].filter((x) => x !== undefined));
  let pictures = 0, shown = 0, unseen = 0, mode = 0;
  fnArray.forEach((f, i) => { if (is.has(f)) pictures++; else if (f === OPS.setTextRenderingMode) mode = argsArray[i]?.[0]; else if (f === OPS.showText) mode === 3 ? unseen++ : shown++; });
  return { pictures, hidden: pictures > 0 && unseen > shown };
}

/** Pale pencil and grey phone scans: stretch the light so that ink is dark and paper is white. Colours stay. */
export function clearUp(px) {
  const h = new Uint32Array(256); let n = 0;
  for (let i = 0; i < px.length; i += 16) { h[(px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8]++; n++; }
  const at = (share) => { let sum = 0; for (let v = 0; v < 256; v++) { sum += h[v]; if (sum >= n * share) return v; } return 255; };
  const dark = at(0.01), light = Math.max(at(0.6), dark + 60); if (dark < 24 && light > 244) return px;
  const k = 255 / (light - dark), map = Uint8ClampedArray.from({ length: 256 }, (_, v) => (v - dark) * k);
  for (let i = 0; i < px.length; i += 4) { px[i] = map[px[i]]; px[i + 1] = map[px[i + 1]]; px[i + 2] = map[px[i + 2]]; }
  return px;
}

async function photoOf(page, canvas, room) {
  const one = page.getViewport({ scale: 1 }), pen = canvas.getContext("2d", { willReadFrequently: true });
  let blob = null;
  for (const side of [SIDE, 1200, 900]) {
    const viewport = page.getViewport({ scale: Math.min(4, side / Math.max(one.width, one.height)) });
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: pen, canvas, viewport }).promise;
    const img = pen.getImageData(0, 0, canvas.width, canvas.height); clearUp(img.data); pen.putImageData(img, 0, 0);
    for (const q of [0.72, 0.55, 0.4]) { blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", q)); if (blob.size <= room) return blob; }
  }
  return blob;
}

export class TooManyPages extends Error {}

/**
 * Returns { total, text, photos: [{ n, blob }] }.
 * most: pages allowed; a longer PDF is refused, so nobody gets notes of half a chapter without knowing it. room: bytes for all photos.
 */
export async function readPdf(file, { most = 20, room = 3_000_000 } = {}) {
  const { task, OPS } = await open(file), doc = await task.promise;
  try {
    const total = doc.numPages;
    if (total > most) throw new TooManyPages(String(total));
    const pages = [];
    for (let n = 1; n <= total; n++) {
      const page = await doc.getPage(n), text = linesOf((await page.getTextContent()).items);
      pages.push({ n, text, kind: pageKind(text, text.replace(/\s/g, "").length < 3000 ? await drawn(page, OPS) : {}) }); page.cleanup();
    }
    const pics = pages.filter((p) => p.kind === "photo"), photos = [], canvas = document.createElement("canvas"); let free = room;
    for (const [i, p] of pics.entries()) { const page = await doc.getPage(p.n), blob = await photoOf(page, canvas, free / (pics.length - i)); free -= blob.size; photos.push({ n: p.n, blob }); page.cleanup(); }
    return { total, photos, text: pages.filter((p) => p.kind === "text").map((p) => `<!-- page ${p.n} -->\n${p.text}`).join("\n\n") };
  } finally { try { await task.destroy(); } catch { /* ignore */ } }
}
