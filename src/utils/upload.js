// Turn picked files into compact base64 parts for /api/study.
// Photos are resized to ~1600px JPEG so 8–10 pages fit under the server limit.

const MAX_TOTAL = 3_000_000; // bytes before base64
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

export async function prepareFiles(fileList) {
  const files = [...fileList];
  const parts = [];
  let total = 0;
  for (const f of files) {
    let blob = f, mime = f.type;
    if (/^image\//.test(mime)) { blob = await shrinkImage(f); mime = "image/jpeg"; }
    else if (mime === "audio/x-m4a") mime = "audio/mp4";
    if (!/^(application\/pdf|image\/jpeg|audio\/)/.test(mime)) throw new Error(`"${f.name}" is not a PDF, photo or audio file.`);
    total += blob.size;
    if (total > MAX_TOTAL) throw new Error("Too large. Keep it under 3 MB in total (a shorter PDF, or fewer photos).");
    parts.push({ name: f.name, mime, data: await readAsBase64(blob) });
  }
  return parts;
}

export async function callEngine(body) {
  const res = await fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let j = {};
  try { j = await res.json(); } catch {}
  if (!res.ok) throw new Error(j.error || `Server error (${res.status})`);
  return j;
}
