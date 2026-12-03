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
// Two copies of the model; the second is tried if the first cannot be used.
const MODEL_URLS = [
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite",
];

let detector = null;
let status = "idle";          // idle | loading | ready | failed
let loadPromise = null;
let lastError = "";
export const getPhoneDetectorError = () => lastError;

export const isPhoneDetectorReady  = () => status === "ready";
export const isPhoneDetectorFailed = () => status === "failed";
export const isPhoneDetectorLoading = () => status === "loading";

async function create(vision, ObjectDetector, modelUrl, delegate) {
  // No category allowlist here: normalizeDetections() keeps only "cell phone"
  // itself, and an unknown label name in an allowlist can make creation fail.
  return ObjectDetector.createFromOptions(vision, {
    baseOptions: { modelAssetPath: modelUrl, delegate },
    runningMode: "IMAGE",
    maxResults: 10,
    scoreThreshold: 0.2,
  });
}

const short = (e) => String(e?.message ?? e).slice(0, 160);

/** Load the detector once. Safe to call many times. Resolves to true/false. */
export function loadPhoneDetector() {
  if (status === "ready") return Promise.resolve(true);
  if (status === "failed") return Promise.resolve(false);
  if (loadPromise) return loadPromise;

  status = "loading";
  loadPromise = (async () => {
    try {
      let step = "library download";
      const errors = [];
      const mod = await import(/* @vite-ignore */ BUNDLE_URL);
      const { FilesetResolver, ObjectDetector } = mod;
      step = "wasm files";
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      step = "model";
      for (const url of MODEL_URLS) {
        for (const delegate of ["GPU", "CPU"]) {
          try {
            detector = await create(vision, ObjectDetector, url, delegate);
            break;
          } catch (e) {
            errors.push(`${delegate}/${url.includes("int8") ? "int8" : "fp16"}: ${short(e)}`);
          }
        }
        if (detector) break;
      }
      if (!detector) throw new Error(`could not create detector (${errors.join(" | ")})`);
      status = "ready";
      return true;
    } catch (e) {
      lastError = short(e);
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
