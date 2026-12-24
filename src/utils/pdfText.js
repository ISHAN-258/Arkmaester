// Read the text layer of a PDF in the browser and turn it into light Markdown,
// so only text (not the whole file) is sent to Gemini. Far fewer tokens, and
// large PDFs fit. Scanned PDFs have no text layer: the caller then sends the file.
const MAX_PAGES = 150;

// The "legacy" build also runs on phones whose browser is a year or two old
async function open(file) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
}

/** A scanned PDF as small page photos, so that big scans fit too. Returns { blobs, total }. */
export async function pdfToPhotos(file, { most = 20, room = 3_000_000 } = {}) {
  const task = await open(file), doc = await task.promise, n = Math.min(doc.numPages, most), blobs = [], each = room / n;
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i), one = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: Math.min(3, 1300 / Math.max(one.width, one.height)) });
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: pen, canvas, viewport }).promise;
    let blob; for (const q of [0.7, 0.5, 0.35, 0.22]) { blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", q)); if (blob.size <= each) break; }
    blobs.push(blob); page.cleanup();
  }
  const total = doc.numPages; try { await task.destroy(); } catch { /* ignore */ }
  return { blobs, total };
}

export async function pdfToMarkdown(file) {
  const task = await open(file);
  const doc = await task.promise;
  const total = doc.numPages;
  const pages = Math.min(total, MAX_PAGES);
  const out = [];
  let chars = 0;
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const sizes = items.filter((i) => i.str.trim()).map((i) => Math.abs(i.transform[3]));
    const body = sizes.length ? sizes.sort((a, b) => a - b)[Math.floor(sizes.length / 2)] : 0;
    const lines = [];
    let line = "", size = 0, lastY = null;
    const flush = () => {
      const t = line.replace(/\s+/g, " ").trim();
      if (t) lines.push(body && size > body * 1.35 && t.length < 120 ? `## ${t}` : t);
      line = ""; size = 0;
    };
    for (const it of items) {
      const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) flush();
      line += it.str;
      size = Math.max(size, Math.abs(it.transform[3]));
      lastY = y;
      if (it.hasEOL) { flush(); lastY = null; }
    }
    flush();
    const text = lines.join("\n");
    chars += text.replace(/\s/g, "").length;
    out.push(`<!-- page ${n} -->\n${text}`);
  }
  try { await task.destroy(); } catch { /* ignore */ }
  // Fewer than ~80 real characters a page means a scan or image PDF
  return { markdown: out.join("\n\n"), scanned: chars < pages * 80, pages, truncated: total > MAX_PAGES };
}
