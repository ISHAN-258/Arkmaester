// Read the text layer of a PDF in the browser and turn it into light Markdown,
// so only text (not the whole file) is sent to Gemini. Far fewer tokens, and
// large PDFs fit. Scanned PDFs have no text layer: the caller then sends the file.
const MAX_PAGES = 150;

export async function pdfToMarkdown(file) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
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
