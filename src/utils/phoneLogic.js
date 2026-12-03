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

// A hand or sleeve can look a little like a phone to the detector, but it scores low
// and its box is squarish. A real phone box is clearly longer than it is wide.
export const MIN_PHONE_SCORE = 0.4;   // detector confidence needed to even count
export const MIN_ASPECT      = 1.25;  // long side / short side (in pixels)
export const MIN_AREA_FRAC   = 0.002; // ignore tiny specks
export const MAX_AREA_FRAC   = 0.30;  // ignore boxes covering a huge part of the frame
// A tilted phone has a squarish bounding box. Hands only ever get low/medium scores,
// so above this confidence the shape check is skipped.
export const SHAPE_FREE_SCORE = 0.6;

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
    const bw = Math.max(1, bb.width), bh = Math.max(1, bb.height);
    out.push({
      score: cat.score ?? 0,
      aspect: Math.max(bw, bh) / Math.min(bw, bh),
      areaFrac: (bw * bh) / (w * h),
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

/** Does this detection look like a real phone (and not a hand)? */
export function isPlausiblePhone(d) {
  if (!d) return false;
  const aspect = d.aspect ?? 1.8;          // assume phone-shaped if unknown
  const area = d.areaFrac ?? 0.02;
  const shapeOk = d.score >= SHAPE_FREE_SCORE || aspect >= MIN_ASPECT;
  return d.score >= MIN_PHONE_SCORE && shapeOk && area >= MIN_AREA_FRAC && area <= MAX_AREA_FRAC;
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
 * Region of the frame worth "zooming into": the face plus any visible hands, padded.
 * The detector shrinks the whole frame to 320x320, so a phone in a webcam frame is tiny;
 * running it again on this crop makes the phone several times bigger to the model.
 * Returns a normalised box {l,t,w,h}, or null when zooming would not help.
 */
export function focusRegion(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 23) return null;
  const pts = [];
  const add = (i, minVis) => {
    const p = landmarks[i];
    if (p && (p.visibility ?? 1) >= minVis) pts.push(p);
  };
  add(NOSE, 0.5); add(7, 0.3); add(8, 0.3);            // nose + ears
  for (const i of HAND_POINTS) add(i, MIN_VIS);         // hands
  if (pts.length < 2 || !landmarks[NOSE]) return null;

  let l = Math.min(...pts.map((p) => p.x)), r = Math.max(...pts.map((p) => p.x));
  let t = Math.min(...pts.map((p) => p.y)), b = Math.max(...pts.map((p) => p.y));
  // pad generously: a held phone extends well beyond the fingertips
  const padX = Math.max(0.12, (r - l) * 0.35), padY = Math.max(0.12, (b - t) * 0.35);
  l -= padX; r += padX; t -= padY; b += padY;
  // never zoom in tighter than 35% of the frame
  const minSide = 0.35;
  if (r - l < minSide) { const c = (l + r) / 2; l = c - minSide / 2; r = c + minSide / 2; }
  if (b - t < minSide) { const c = (t + b) / 2; t = c - minSide / 2; b = c + minSide / 2; }
  l = clamp(l); t = clamp(t); r = clamp(r); b = clamp(b);
  const w = r - l, h = b - t;
  if (w * h > 0.8) return null;                          // almost the whole frame: no zoom gain
  return { l, t, w, h };
}

/** Map detections found inside a crop back into full-frame normalised coordinates. */
export function mapFromRegion(dets, region) {
  if (!Array.isArray(dets) || !region) return [];
  return dets.map((d) => ({
    ...d,
    areaFrac: (d.areaFrac ?? 0) * region.w * region.h,
    box: {
      l: region.l + d.box.l * region.w,
      t: region.t + d.box.t * region.h,
      w: d.box.w * region.w,
      h: d.box.h * region.h,
    },
  }));
}

/** Intersection-over-union of two normalised boxes. */
export function iou(a, b) {
  const x1 = Math.max(a.l, b.l), y1 = Math.max(a.t, b.t);
  const x2 = Math.min(a.l + a.w, b.l + b.w), y2 = Math.min(a.t + a.h, b.t + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const uni = a.w * a.h + b.w * b.h - inter;
  return uni > 0 ? inter / uni : 0;
}

/** Combine full-frame and zoomed detections; overlapping boxes keep the higher score. */
export function mergeDetections(...lists) {
  const all = lists.flat().filter(Boolean).sort((a, b) => b.score - a.score);
  const kept = [];
  for (const d of all) if (!kept.some((k) => iou(k.box, d.box) > 0.4)) kept.push(d);
  return kept;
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
    alpha = 0.5,           // smoothing of the displayed score: higher = reacts faster
    window = 5,            // look at the last 5 analyses (~5 s)
    hitsToOn = 3,          // phone in 3 of them → ON  (one flicker no longer resets it)
    hitsToStayOn = 2,      // fewer than 2 of them → OFF
    hitConf = 0.35,        // per-frame confidence that counts as a "hit"
    poseOnlyCap = 0.6,     // max confidence from pose alone when no detector
  } = {}) {
    this.alpha = alpha;
    this.window = window;
    this.hitsToOn = hitsToOn;
    this.hitsToStayOn = hitsToStayOn;
    this.hitConf = hitConf;
    this.poseOnlyCap = poseOnlyCap;
    this.reset();
  }

  reset() {
    this.ema = 0;
    this.hits = [];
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
    const rawBest = detections[0] ?? null;          // strongest raw detection (for display / tuning)
    const best = detections.find(isPlausiblePhone) ?? null;
    let conf = 0;
    let inHand = null;
    let source = "none";

    if (detectorAvailable) {
      source = "detector";
      if (best) {
        inHand = handNearBox(best.box, landmarks);
        const factor = inHand === true ? 1 : inHand === null ? 0.8 : 0.5;
        conf = clamp((best.score - MIN_PHONE_SCORE) / 0.35) * factor;
      }
      // pose can only add a tiny bit of support; it can never reach hitConf alone
      conf = Math.max(conf, 0.3 * poseEv);
    } else {
      source = "pose-only";
      conf = Math.min(this.poseOnlyCap, poseEv);
    }

    this.ema = this.alpha * conf + (1 - this.alpha) * this.ema;

    const hit = conf >= this.hitConf;
    this.hits.push(hit);
    if (this.hits.length > this.window) this.hits.shift();
    const count = this.hits.filter(Boolean).length;

    if (!this.detected && hit && count >= this.hitsToOn) this.detected = true;
    else if (this.detected && count < this.hitsToStayOn) this.detected = false;

    return {
      score: Math.round(this.ema * 100),
      detected: this.detected,
      visible: !!best,
      rawScore: rawBest ? Math.round(rawBest.score * 100) : 0,
      inHand,
      box: best ? best.box : null,
      source,
    };
  }
}
