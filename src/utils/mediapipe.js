// ── MediaPipe — BlazePose (posture + focus) ───────────────────────────────

// ── Singleton state ───────────────────────────────────────────────────────
let mpPose      = null;
let poseReady   = false;
let poseFailed  = false;
let poseLoading = false;

export const isMpReady  = () => poseReady;
export const isMpFailed = () => poseFailed;

// ── BlazePose loader ──────────────────────────────────────────────────────
export async function loadMediaPipe(onReady, onFail) {
  if (poseReady)   { onReady(); return; }
  if (poseFailed)  { onFail();  return; }
  if (poseLoading) return;
  poseLoading = true;

  try {
    await loadScript(
      "https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/pose.js",
      "__mp_pose_loaded",
      "sha384-qcJQ+n/ZcF15Xu2EoRupB4Av+GEAGeW0Td1mp2A90u0NdNLzLYQVMUq1Ax1YAHqk"
    );

    const PoseClass = window.Pose;
    if (!PoseClass) throw new Error("window.Pose not found");

    mpPose = new PoseClass({
      locateFile: (f) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${f}`,
    });
    mpPose.setOptions({
      modelComplexity:        0,
      smoothLandmarks:        true,
      enableSegmentation:     false,
      minDetectionConfidence: 0.55,
      minTrackingConfidence:  0.55,
    });

    await Promise.race([
      new Promise((res) => {
        mpPose.onResults(() => {});
        mpPose.initialize().then(res).catch(res);
      }),
      new Promise((res) => setTimeout(res, 8000)),
    ]);

    poseReady   = true;
    poseLoading = false;
    onReady();
  } catch (e) {
    console.warn("BlazePose load failed:", e);
    poseFailed  = true;
    poseLoading = false;
    onFail();
  }
}

// ── BlazePose inference ───────────────────────────────────────────────────
export function inferPose(canvasEl) {
  return new Promise((resolve) => {
    if (!mpPose || !poseReady) { resolve(null); return; }

    let settled = false;
    const done  = (r) => { if (!settled) { settled = true; resolve(r); } };
    const timeout = setTimeout(() => { mpPose.onResults(() => {}); done(null); }, 3000);

    mpPose.onResults((results) => {
      clearTimeout(timeout);
      mpPose.onResults(() => {});
      done(results);
    });

    mpPose.send({ image: canvasEl }).catch(() => {
      clearTimeout(timeout);
      mpPose.onResults(() => {});
      done(null);
    });
  });
}

// ── Reading the pose ──────────────────────────────────────────────────────
const NOSE = 0, L_EYE = 2, R_EYE = 5, L_EAR = 7, R_EAR = 8, L_SHOULDER = 11, R_SHOULDER = 12;
const vis = (p) => p?.visibility ?? 1;

/**
 * found: a face is there. Shoulders are often half hidden by the desk edge or a shawl, so they do not decide that.
 * ratio: how high the eyes are above the shoulders, in shoulder widths; null when the shoulders can't be trusted.
 * tilt:  how much one shoulder hangs lower, in degrees.
 * nod:   how far the nose is below the ears, in half head widths; null when the head is turned away. Down is more.
 * yaw:   0 = nose midway between the ears, about 1 = head turned far to one side. The sign is the side.
 */
export function readPose(results) {
  const lm = results?.poseLandmarks;
  const none = { found: false, ratio: null, tilt: null, yaw: 0, nod: null, landmarks: undefined };
  if (!lm || lm.length < 17 || vis(lm[NOSE]) < 0.5) return none;
  const nose = lm[NOSE], le = lm[L_EAR], re = lm[R_EAR], ls = lm[L_SHOULDER], rs = lm[R_SHOULDER];
  const half = Math.max(0.02, Math.abs(le.x - re.x) / 2);
  const yaw = Math.max(-2, Math.min(2, (nose.x - (le.x + re.x) / 2) / half));
  const nod = Math.abs(yaw) > 0.9 ? null : ((nose.y - (le.y + re.y) / 2) * 0.75) / half;   // the picture is 4:3
  const width = Math.abs(ls.x - rs.x);
  const ratio = vis(ls) < 0.25 || vis(rs) < 0.25 || width < 0.04 ? null : ((ls.y + rs.y) / 2 - (lm[L_EYE].y + lm[R_EYE].y) / 2) / width;
  const tilt = ratio === null ? null : (Math.atan2((ls.y - rs.y) * 0.75, width) * 180) / Math.PI;
  return { found: true, ratio, tilt, yaw, nod, landmarks: lm };
}

/** Loads a file of MediaPipe once. hash: refuse the file if the CDN ever serves a different one. */
export function loadScript(src, flagKey, hash) {
  return new Promise((res, rej) => {
    if (window[flagKey]) { res(); return; }
    const s = document.createElement("script");
    s.crossOrigin = "anonymous";
    s.integrity = hash;
    s.src = src;
    s.onload  = () => { window[flagKey] = true; res(); };
    s.onerror = rej;
    document.head.appendChild(s);
  });
}
