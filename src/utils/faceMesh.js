// MediaPipe Face Mesh: where the head points, eyes open or closed, where the eyes look, how far the face is. Runs on this laptop, like the pose model.
// If it can't load, the tracker goes on without the eyes.
import { headAngles } from "./head.js";
import { loadScript } from "./mediapipe.js";

const BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/";
let mesh = null, loading = null, misses = 0;
export const isFaceReady = () => !!mesh;

export function loadFaceMesh() {
  return (loading ??= (async () => {
    try {
      await loadScript(`${BASE}face_mesh.js`, "__mp_face_loaded", "sha384-nKiz5QrpRlMQLw5nrZcprT7N9vmmAcIgV8TuGuep4x91V4JIPsXa+D44Wxj0guoa");
      const m = new window.FaceMesh({ locateFile: (f) => BASE + f });
      m.setOptions({ maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      await m.initialize(); mesh = m;
    } catch (e) { console.warn("Face Mesh load failed:", e); loading = null; }
  })());
}

/** null: no answer from the model. Otherwise its result, also when no face was found. */
export function inferFace(canvas) {
  if (!mesh) return Promise.resolve(null);
  return new Promise((resolve) => {
    let over = false;
    const end = (r) => { if (over) return; over = true; clearTimeout(t); misses = r ? 0 : misses + 1; if (misses >= 5) mesh = null; resolve(r); };   // never let a stuck model slow the tracker down for good
    const t = setTimeout(() => end(null), 2500);
    mesh.onResults(end);
    mesh.send({ image: canvas }).catch(() => end(null));
  });
}

/**
 * open: height of the eye opening by its width. About 0.3 open, 0.1 closed.
 * side: where the iris stands between the corners of the eyes, 0 = left end of the picture, 1 = right end.
 * size: distance between the eyes in picture widths, so bigger = closer to the screen. yaw, pitch: see head.js.
 */
export function readFace(results, w = 640, h = 480) {
  const lm = results?.multiFaceLandmarks?.[0];
  if (!lm || lm.length < 478) return null;
  const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * w, (lm[a].y - lm[b].y) * h) || 1e-6;
  const wide = (a, b) => Math.hypot(d(a, b), ((lm[a].z || 0) - (lm[b].z || 0)) * w);      // a turned eye is as wide as before
  const at = (iris, from, to) => { const u = (lm[to].x - lm[from].x) * w, v = (lm[to].y - lm[from].y) * h; return ((lm[iris].x - lm[from].x) * w * u + (lm[iris].y - lm[from].y) * h * v) / (u * u + v * v || 1e-6); };
  return { open: ((d(159, 145) + d(160, 144) + d(158, 153)) / wide(33, 133) + (d(386, 374) + d(385, 380) + d(387, 373)) / wide(362, 263)) / 6, side: (at(468, 33, 133) + at(473, 362, 263)) / 2, ...headAngles(lm, w, h) };
}
