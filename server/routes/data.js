import { Router } from "express";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";
import { safeValue } from "../security.js";
import { SOURCES, touchRank } from "./rank.js";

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
  "quiz_log",
  "guided",
]);

/** Only accounts are stored here. Without one, everything stays in the browser. */
async function getUser(req) {
  const user = await currentUser(req);
  if (!user) throw Object.assign(new Error("Please log in."), { status: 401 });
  return { user, userId: `acct:${user._id}` };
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
    const { userId } = await getUser(req);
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
    const { user, userId } = await getUser(req);
    if (!req.body || !("value" in req.body)) {
      return res.status(400).json({ error: "Request body must include 'value'" });
    }
    const { value } = req.body;
    if (!safeValue(value)) return res.status(400).json({ error: "That data cannot be saved." });
    await getDb().collection(COLLECTION).updateOne(
      { userId, key: req.params.key },
      { $set: { userId, key: req.params.key, value, updatedAt: new Date() } },
      { upsert: true }
    );
    if (SOURCES.includes(req.params.key)) await touchRank(user, req.params.key === "sessions").catch((e) => console.error("[arkmaester] rank:", e.message));   // the work itself is saved
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
