// ── Phone object detector (MediaPipe Tasks Vision · EfficientDet-Lite0) ───
// Replaces the old "Objectron" loader. Objectron never had a "Phone" model
// (it only knows shoes, chairs, cups and cameras), so it could not detect phones.
// EfficientDet-Lite0 is trained on COCO, which has a real "cell phone" class.
//
// Everything runs in the browser. The library and model files are downloaded
// once from public CDNs and cached by the browser. If loading fails, the app
// keeps working with the pose-only fallback.

import { normalizeDetections } from "./phoneLogic.js";

const TASKS_VERSION = "0.10.14";
const BUNDLE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}/vision_bundle.mjs`;
const WASM_URL   = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}/wasm`;
const MODEL_URL  =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";

let detector = null;
let status = "idle";          // idle | loading | ready | failed
let loadPromise = null;

export const isPhoneDetectorReady  = () => status === "ready";
export const isPhoneDetectorFailed = () => status === "failed";
export const isPhoneDetectorLoading = () => status === "loading";

async function create(vision, ObjectDetector, delegate) {
  return ObjectDetector.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "IMAGE",
    maxResults: 5,
    scoreThreshold: 0.25,
    categoryAllowlist: ["cell phone"],
  });
}

/** Load the detector once. Safe to call many times. Resolves to true/false. */
export function loadPhoneDetector() {
  if (status === "ready") return Promise.resolve(true);
  if (status === "failed") return Promise.resolve(false);
  if (loadPromise) return loadPromise;

  status = "loading";
  loadPromise = (async () => {
    try {
      const mod = await import(/* @vite-ignore */ BUNDLE_URL);
      const { FilesetResolver, ObjectDetector } = mod;
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      try {
        detector = await create(vision, ObjectDetector, "GPU");
      } catch {
        detector = await create(vision, ObjectDetector, "CPU");
      }
      status = "ready";
      return true;
    } catch (e) {
      console.warn("Phone detector failed to load — using pose-only fallback:", e);
      status = "failed";
      return false;
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
}

/**
 * Run the detector on a canvas / video frame.
 * @returns {Array|null} normalised phone detections, or null if the detector is not usable
 */
export function detectPhones(source, width, height) {
  if (!detector || status !== "ready") return null;
  try {
    const result = detector.detect(source);
    return normalizeDetections(result?.detections ?? [], width, height);
  } catch (e) {
    console.warn("Phone detection frame failed:", e);
    return null;
  }
}
