// ── Phone-detection decision logic (pure functions, no browser APIs) ──────
// The object detector says "there is a phone-shaped object here".
// This file decides whether that really means "the student is using a phone".
//
// Rules of thumb used here:
//   1. One noisy frame must never trigger an alert → temporal smoothing.
//   2. A phone near the student's hands is much more likely to be in use
//      than a phone lying far away on the desk → hand-proximity weighting.
//   3. Once detected, don't flicker off on a single missed frame → hysteresis.
//   4. The pose-only guess (wrist near face) can NEVER trigger on its own while
//      the real object detector is working, because hands near the face also
//      happen when drinking, scratching, thinking, etc.

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

// MediaPipe pose landmark indices for the hands.
const HAND_POINTS = [15, 16, 17, 18, 19, 20, 21, 22]; // wrists, pinkies, index, thumbs
const NOSE = 0, L_SHOULDER = 11, R_SHOULDER = 12, L_ELBOW = 13, R_ELBOW = 14, L_WRIST = 15, R_WRIST = 16;
const MIN_VIS = 0.3;

/**
 * Convert raw MediaPipe ObjectDetector output into normalised phone boxes.
 * @param {Array} detections  result.detections from ObjectDetector.detect()
 * @param {number} w  frame width in pixels
 * @param {number} h  frame height in pixels
 * @returns {Array<{score:number, box:{l:number,t:number,w:number,h:number}}>} sorted best-first
 */
export function normalizeDetections(detections, w, h) {
  if (!Array.isArray(detections) || !w || !h) return [];
  const out = [];
  for (const d of detections) {
    const cat = (d.categories ?? []).find(
      (c) => (c.categoryName ?? c.displayName ?? "").toLowerCase() === "cell phone"
    );
    const bb = d.boundingBox;
    if (!cat || !bb) continue;
    out.push({
      score: cat.score ?? 0,
      box: {
        l: clamp(bb.originX / w),
        t: clamp(bb.originY / h),
        w: clamp(bb.width / w),
        h: clamp(bb.height / h),
      },
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Distance (normalised) from a point to a box; 0 if the point is inside it. */
export function distanceToBox(px, py, box) {
  const dx = Math.max(box.l - px, 0, px - (box.l + box.w));
  const dy = Math.max(box.t - py, 0, py - (box.t + box.h));
  return Math.hypot(dx, dy);
}

/**
 * Is any visible hand landmark close to the phone box?
 * Returns true / false, or null when there is no usable pose (unknown).
 */
export function handNearBox(box, landmarks) {
  if (!box || !Array.isArray(landmarks) || landmarks.length < 23) return null;
  const margin = 0.5 * Math.max(box.w, box.h) + 0.04;
  let seen = 0;
  for (const i of HAND_POINTS) {
    const p = landmarks[i];
    if (!p || (p.visibility ?? 1) < MIN_VIS) continue;
    seen++;
    if (distanceToBox(p.x, p.y, box) <= margin) return true;
  }
  return seen === 0 ? null : false;
}

/**
 * Weak pose-only guess: a wrist raised close to the face with the elbow bent.
 * Returns 0..1. Used only as a fallback and as a tiny supporting signal.
 */
export function poseOnlyEvidence(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 17) return 0;
  const nose = landmarks[NOSE];
  if (!nose) return 0;
  const sides = [
    { w: landmarks[L_WRIST], e: landmarks[L_ELBOW], s: landmarks[L_SHOULDER] },
    { w: landmarks[R_WRIST], e: landmarks[R_ELBOW], s: landmarks[R_SHOULDER] },
  ];
  let best = 0;
  for (const { w, e, s } of sides) {
    if (!w || !e || !s) continue;
    if ((w.visibility ?? 1) < 0.5 || (e.visibility ?? 1) < 0.5) continue;
    const dFace = Math.hypot(w.x - nose.x, w.y - nose.y);
    const raised = w.y < s.y;          // wrist above the shoulder line
    const bent = e.y > w.y;            // elbow lower than wrist = forearm pointing up
    if (dFace < 0.18 && raised && bent) best = Math.max(best, 1 - dFace / 0.18 * 0.5);
  }
  return clamp(best);
}

/**
 * Keeps a running, smoothed phone-confidence and decides detected / not detected.
 */
export class PhoneTracker {
  constructor({
    alpha = 0.5,           // smoothing: higher = reacts faster
    onThreshold = 0.45,    // smoothed confidence needed to switch ON
    offThreshold = 0.25,   // smoothed confidence below which we switch OFF
    confirmFrames = 3,     // consecutive frames above onThreshold before ON
    poseOnlyCap = 0.6,     // max confidence from pose alone when no detector
  } = {}) {
    this.alpha = alpha;
    this.onThreshold = onThreshold;
    this.offThreshold = offThreshold;
    this.confirmFrames = confirmFrames;
    this.poseOnlyCap = poseOnlyCap;
    this.reset();
  }

  reset() {
    this.ema = 0;
    this.above = 0;
    this.detected = false;
  }

  /**
   * @param {object} frame
   * @param {boolean} frame.detectorAvailable  true if the object detector is loaded and ran
   * @param {Array}   frame.detections         output of normalizeDetections()
   * @param {Array}   [frame.landmarks]        pose landmarks, if a pose was found
   */
  update({ detectorAvailable, detections = [], landmarks } = {}) {
    const poseEv = poseOnlyEvidence(landmarks);
    const best = detections[0] ?? null;
    let conf = 0;
    let inHand = null;
    let source = "none";

    if (detectorAvailable) {
      source = "detector";
      if (best) {
        inHand = handNearBox(best.box, landmarks);
        const factor = inHand === true ? 1 : inHand === null ? 0.85 : 0.6;
        conf = clamp((best.score - 0.25) / 0.45) * factor;
      }
      // pose can only add a tiny bit of support; it can never reach onThreshold alone
      conf = Math.max(conf, 0.3 * poseEv);
    } else {
      source = "pose-only";
      conf = Math.min(this.poseOnlyCap, poseEv);
    }

    this.ema = this.alpha * conf + (1 - this.alpha) * this.ema;

    if (this.ema >= this.onThreshold) this.above++;
    else this.above = 0;

    if (!this.detected && this.above >= this.confirmFrames) this.detected = true;
    else if (this.detected && this.ema < this.offThreshold) this.detected = false;

    return {
      score: Math.round(this.ema * 100),
      detected: this.detected,
      visible: !!best,
      inHand,
      box: best ? best.box : null,
      source,
    };
  }
}
