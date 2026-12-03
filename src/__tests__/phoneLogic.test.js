import { describe, it, expect } from "vitest";
import {
  normalizeDetections, handNearBox, poseOnlyEvidence, PhoneTracker,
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
const phoneDet = (score, box = { l: 0.7, t: 0.8, w: 0.1, h: 0.15 }) => ({ score, box });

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
