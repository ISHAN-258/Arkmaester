import { Router } from "express";
import { getDb } from "../db.js";
import { accountFromRequest } from "../auth.js";

const router = Router();
const COLLECTION = "appdata";

/** Allowed storage keys (matches src/utils/storage.js KEYS) */
const ALLOWED_KEYS = new Set([
  "tasks",
  "subjects",
  "sessions",
  "studied_days",
  "pomo_mins",
  "theme",
  "sound",
  "daily_goal",
  "weekly_goal",
  "distractions",
  "tomorrow_plan",
  "onboarded",
  "username",
  "cards",
  "review_log",
]);

/** Each browser sends its own random id in the X-Ark-User header. */
const USER_ID_RE = /^[A-Za-z0-9-]{16,64}$/;

function getUserId(req) {
  // Signed in: data belongs to the account. Otherwise: this browser's guest id.
  const account = accountFromRequest(req);
  if (account) return `acct:${account}`;
  const id = req.get("X-Ark-User");
  if (!id || !USER_ID_RE.test(id)) {
    const err = new Error("Missing or invalid X-Ark-User header");
    err.status = 400;
    throw err;
  }
  return id;
}

function assertKey(key) {
  if (!ALLOWED_KEYS.has(key)) {
    const err = new Error(`Unknown storage key: ${key}`);
    err.status = 400;
    throw err;
  }
}

/** GET /api/data/:key — returns { key, value } (value null if missing) */
router.get("/:key", async (req, res, next) => {
  try {
    assertKey(req.params.key);
    const userId = getUserId(req);
    const doc = await getDb()
      .collection(COLLECTION)
      .findOne({ userId, key: req.params.key });
    res.json({ key: req.params.key, value: doc?.value ?? null });
  } catch (err) {
    next(err);
  }
});

/** PUT /api/data/:key — body: { value } */
router.put("/:key", async (req, res, next) => {
  try {
    assertKey(req.params.key);
    const userId = getUserId(req);
    if (!req.body || !("value" in req.body)) {
      return res.status(400).json({ error: "Request body must include 'value'" });
    }
    const { value } = req.body;
    await getDb().collection(COLLECTION).updateOne(
      { userId, key: req.params.key },
      { $set: { userId, key: req.params.key, value, updatedAt: new Date() } },
      { upsert: true }
    );
    res.json({ key: req.params.key, value });
  } catch (err) {
    next(err);
  }
});

export default router;
