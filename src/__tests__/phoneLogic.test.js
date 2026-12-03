import { describe, it, expect } from "vitest";
import {
  normalizeDetections, handNearBox, poseOnlyEvidence, PhoneTracker,
  isPlausiblePhone, focusRegion, mapFromRegion, mergeDetections, iou,
} from "../utils/phoneLogic.js";

// Build a fake 33-point pose with everything far away and visible
const pose = (over = {}) => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.9, visibility: 0.9 }));
  lm[0]  = { x: 0.5,  y: 0.30, visibility: 0.99 };  // nose
  lm[11] = { x: 0.62, y: 0.55, visibility: 0.99 };  // L shoulder
  lm[12] = { x: 0.38, y: 0.55, visibility: 0.99 };  // R shoulder
  lm[13] = { x: 0.68, y: 0.75, visibility: 0.9 };   // L elbow (down)
  lm[14] = { x: 0.32, y: 0.75, visibility: 0.9 };   // R elbow (down)
  for (const i of [15,16,17,18,19,20,21,22]) lm[i] = { x: i % 2 ? 0.25 : 0.75, y: 0.95, visibility: 0.9 }; // hands on desk, low
  return Object.assign(lm, over);
};
const phoneDet = (score, box = { l: 0.7, t: 0.8, w: 0.1, h: 0.15 }, aspect = 1.8, areaFrac = 0.02) => ({ score, box, aspect, areaFrac });

describe("normalizeDetections", () => {
  it("keeps only cell phones, normalises the box and sorts best-first", () => {
    const raw = [
      { categories: [{ categoryName: "cup", score: 0.9 }], boundingBox: { originX: 0, originY: 0, width: 10, height: 10 } },
      { categories: [{ categoryName: "cell phone", score: 0.4 }], boundingBox: { originX: 64, originY: 48, width: 64, height: 96 } },
      { categories: [{ categoryName: "cell phone", score: 0.8 }], boundingBox: { originX: 320, originY: 240, width: 32, height: 48 } },
    ];
    const out = normalizeDetections(raw, 640, 480);
    expect(out.length).toBe(2);
    expect(out[0].score).toBe(0.8);
    expect(out[0].box.l).toBe(0.5);
    expect(out[0].box.t).toBe(0.5);
    expect(out[0].aspect).toBeGreaterThan(1.4);
  });
  it("returns an empty list for bad input", () => {
    expect(normalizeDetections(null, 640, 480).length).toBe(0);
    expect(normalizeDetections([], 0, 0).length).toBe(0);
  });
});

describe("handNearBox", () => {
  it("is unknown without a pose", () => {
    expect(handNearBox({ l: 0.5, t: 0.5, w: 0.1, h: 0.1 }, undefined)).toBe(null);
  });
  it("is true when a wrist is at the phone and false when hands are far", () => {
    const box = { l: 0.4, t: 0.2, w: 0.1, h: 0.15 };
    const held = pose({ 16: { x: 0.45, y: 0.3, visibility: 0.9 } });
    expect(handNearBox(box, held)).toBe(true);
    expect(handNearBox(box, pose())).toBe(false);
  });
});

describe("PhoneTracker with the object detector", () => {
  const heldPose = pose({ 16: { x: 0.75, y: 0.85, visibility: 0.9 } });

  it("does not trigger on a single noisy frame", () => {
    const t = new PhoneTracker();
    const r = t.update({ detectorAvailable: true, detections: [phoneDet(0.7)], landmarks: heldPose });
    expect(r.detected).toBe(false);
    for (let i = 0; i < 5; i++) t.update({ detectorAvailable: true, detections: [], landmarks: heldPose });
    expect(t.detected).toBe(false);
  });

  it("triggers after a phone is held in view for a few frames", () => {
    const t = new PhoneTracker();
    let r;
    for (let i = 0; i < 4; i++) r = t.update({ detectorAvailable: true, detections: [phoneDet(0.75)], landmarks: heldPose });
    expect(r.detected).toBe(true);
    expect(r.inHand).toBe(true);
    expect(r.score).toBeGreaterThan(45);
  });

  it("stays on through one missed frame, then releases after the phone is gone", () => {
    const t = new PhoneTracker();
    for (let i = 0; i < 5; i++) t.update({ detectorAvailable: true, detections: [phoneDet(0.8)], landmarks: heldPose });
    expect(t.detected).toBe(true);
    t.update({ detectorAvailable: true, detections: [], landmarks: heldPose });
    expect(t.detected).toBe(true);
    for (let i = 0; i < 6; i++) t.update({ detectorAvailable: true, detections: [], landmarks: heldPose });
    expect(t.detected).toBe(false);
  });

  it("is less sensitive to a phone lying far from the hands", () => {
    const near = new PhoneTracker();
    const far = new PhoneTracker();
    const farBox = { l: 0.05, t: 0.05, w: 0.1, h: 0.15 }; // top-left corner, hands are far away
    let a, b;
    for (let i = 0; i < 3; i++) {
      a = near.update({ detectorAvailable: true, detections: [phoneDet(0.5)], landmarks: heldPose });
      b = far.update({ detectorAvailable: true, detections: [phoneDet(0.5, farBox)], landmarks: pose() });
    }
    expect(b.inHand).toBe(false);
    expect(a.score).toBeGreaterThan(b.score);
  });

  it("ignores a hand that the detector weakly mistakes for a phone", () => {
    const t = new PhoneTracker();
    for (let i = 0; i < 30; i++) t.update({ detectorAvailable: true, detections: [phoneDet(0.36)], landmarks: heldPose });
    expect(t.detected).toBe(false);
  });

  it("ignores squarish boxes even at medium confidence (hand-shaped)", () => {
    const t = new PhoneTracker();
    for (let i = 0; i < 30; i++) t.update({ detectorAvailable: true, detections: [phoneDet(0.55, undefined, 1.05)], landmarks: heldPose });
    expect(t.detected).toBe(false);
  });

  it("still detects a confident, phone-shaped box held in hand", () => {
    const t = new PhoneTracker();
    let r;
    for (let i = 0; i < 6; i++) r = t.update({ detectorAvailable: true, detections: [phoneDet(0.7)], landmarks: heldPose });
    expect(r.detected).toBe(true);
  });

  it("pose-only guess can never trigger while the detector is working", () => {
    const t = new PhoneTracker();
    const handToFace = pose({
      16: { x: 0.52, y: 0.32, visibility: 0.95 },
      14: { x: 0.45, y: 0.55, visibility: 0.95 },
    });
    expect(poseOnlyEvidence(handToFace)).toBeGreaterThan(0.5);
    for (let i = 0; i < 20; i++) t.update({ detectorAvailable: true, detections: [], landmarks: handToFace });
    expect(t.detected).toBe(false);
  });
});

describe("PhoneTracker fallback (detector could not load)", () => {
  it("can still flag a sustained raised-hand-near-face pose, but not a single frame", () => {
    const handToFace = pose({
      16: { x: 0.52, y: 0.32, visibility: 0.95 },
      14: { x: 0.45, y: 0.55, visibility: 0.95 },
    });
    const t = new PhoneTracker();
    let r = t.update({ detectorAvailable: false, landmarks: handToFace });
    expect(r.detected).toBe(false);
    for (let i = 0; i < 6; i++) r = t.update({ detectorAvailable: false, landmarks: handToFace });
    expect(r.detected).toBe(true);
    expect(r.source).toBe("pose-only");
  });
  it("does nothing for a relaxed pose", () => {
    const t = new PhoneTracker();
    for (let i = 0; i < 10; i++) t.update({ detectorAvailable: false, landmarks: pose() });
    expect(t.detected).toBe(false);
  });
});

describe("Update 4: tilt, voting and zoom", () => {
  const heldPose = pose({ 16: { x: 0.75, y: 0.85, visibility: 0.9 } });

  it("accepts a confident tilted (squarish-box) phone but still rejects a medium-score square box", () => {
    expect(isPlausiblePhone({ score: 0.72, aspect: 1.05, areaFrac: 0.02 })).toBe(true);
    expect(isPlausiblePhone({ score: 0.5,  aspect: 1.05, areaFrac: 0.02 })).toBe(false);
  });

  it("one missed frame during the first seconds no longer resets confirmation", () => {
    const t = new PhoneTracker();
    const seq = [0.75, 0.75, null, 0.75];               // hit, hit, miss, hit
    let r;
    for (const s of seq) r = t.update({ detectorAvailable: true, detections: s ? [phoneDet(s)] : [], landmarks: heldPose });
    expect(r.detected).toBe(true);
  });

  it("scattered single hits never add up to a detection", () => {
    const t = new PhoneTracker();
    for (let i = 0; i < 20; i++) {
      const s = i % 3 === 0 ? 0.75 : null;                // 1 hit every 3 frames
      t.update({ detectorAvailable: true, detections: s ? [phoneDet(s)] : [], landmarks: heldPose });
      expect(t.detected).toBe(false);
    }
  });

  it("focusRegion surrounds the face and hands and stays inside the frame", () => {
    const r = focusRegion(pose({ 16: { x: 0.55, y: 0.35, visibility: 0.9 } }));
    expect(r.l >= 0 && r.t >= 0 && r.l + r.w <= 1.0000001 && r.t + r.h <= 1.0000001).toBe(true);
    expect(r.w * r.h).toBeLessThan(0.8);
    expect(focusRegion(undefined)).toBe(null);
  });

  it("maps crop detections back to full-frame coordinates and area", () => {
    const region = { l: 0.5, t: 0.25, w: 0.5, h: 0.5 };
    const [d] = mapFromRegion([{ score: 0.7, areaFrac: 0.08, box: { l: 0.5, t: 0.5, w: 0.2, h: 0.4 } }], region);
    expect(d.box.l).toBe(0.75);
    expect(d.box.t).toBe(0.5);
    expect(d.box.w).toBe(0.1);
    expect(Math.abs(d.areaFrac - 0.02)).toBeLessThan(1e-9);
  });

  it("merging keeps the stronger of two overlapping boxes and keeps separate ones", () => {
    const a = { score: 0.5, box: { l: 0.40, t: 0.40, w: 0.10, h: 0.20 } };
    const b = { score: 0.8, box: { l: 0.41, t: 0.41, w: 0.10, h: 0.20 } };
    const c = { score: 0.6, box: { l: 0.05, t: 0.05, w: 0.10, h: 0.20 } };
    expect(iou(a.box, b.box)).toBeGreaterThan(0.4);
    const m = mergeDetections([a, c], [b]);
    expect(m.length).toBe(2);
    expect(m[0].score).toBe(0.8);
  });
});
