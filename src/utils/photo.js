// A profile photo: cut to a square and made small here, in the browser. Drawing it again also drops the hidden
// data a phone camera writes into a picture, such as the place it was taken.
const SIZE = 256;

/** The square to cut out: the middle, but a little higher on tall pictures, where the face usually is. */
export function square(w, h) {
  const s = Math.min(w, h);
  return { s, x: (w - s) / 2, y: h > w ? (h - s) * 0.35 : 0 };
}

export async function smallPhoto(file) {
  if (!file?.type?.startsWith("image/")) throw new Error("Choose a picture.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error("This picture cannot be opened here. Try a JPG or PNG."); });
    const c = document.createElement("canvas"); c.width = c.height = SIZE;
    const g = c.getContext("2d"), { s, x, y } = square(img.naturalWidth, img.naturalHeight);
    g.fillStyle = "#fff"; g.fillRect(0, 0, SIZE, SIZE); g.imageSmoothingQuality = "high";
    g.drawImage(img, x, y, s, s, 0, 0, SIZE, SIZE);
    for (const q of [0.86, 0.7, 0.5]) { const out = c.toDataURL("image/jpeg", q); if (out.length < 130e3) return out; }
    throw new Error("That picture could not be used. Try another one.");
  } finally { URL.revokeObjectURL(url); }
}
