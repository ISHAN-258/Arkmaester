import { describe, it, expect } from "vitest";
import { readPose } from "../utils/mediapipe.js";

const person = ({ nose = 0.5, noseVis = 1, shoulders = 0.9 } = {}) => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.9, visibility: 0.1 }));
  lm[0] = { x: nose, y: 0.4, visibility: noseVis };
  lm[2] = { x: 0.53, y: 0.37, visibility: 1 }; lm[5] = { x: 0.47, y: 0.37, visibility: 1 };
  lm[7] = { x: 0.6, y: 0.38, visibility: 1 }; lm[8] = { x: 0.4, y: 0.38, visibility: 1 };
  lm[11] = { x: 0.75, y: 0.8, visibility: shoulders }; lm[12] = { x: 0.25, y: 0.8, visibility: shoulders };
  return { poseLandmarks: lm };
};

describe("readPose", () => {
  it("still sees a person whose shoulders are unclear, but does not judge posture then", () => {
    expect(readPose(person({ shoulders: 0.41 }))).toMatchObject({ found: true });
    expect(readPose(person({ shoulders: 0.41 })).ratio).toBeCloseTo(0.86);
    expect(readPose(person({ shoulders: 0.1 }))).toMatchObject({ found: true, ratio: null });
  });
  it("tells a straight look from a turned head", () => {
    expect(Math.abs(readPose(person()).yaw)).toBeLessThan(0.01);
    expect(readPose(person({ nose: 0.6 })).yaw).toBeCloseTo(1);
    expect(readPose(person({ nose: 0.4 })).yaw).toBeCloseTo(-1);
  });
  it("sees nobody in an empty frame", () => {
    expect(readPose({}).found).toBe(false);
    expect(readPose(person({ noseVis: 0.2 })).found).toBe(false);
  });
});
