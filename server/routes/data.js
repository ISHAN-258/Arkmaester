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
  "exams",
  "round_notes",
  "tracker_log",
  "notes_student",
  "notes_office",
  "notes_meeting",
  "chat",
]);

/** Lists whose items can be changed one by one, and how many are kept. Two devices then never overwrite each other. */
const LISTS = { tasks: 3000, sessions: 20000, distractions: 3000, quiz_log: 3000, exams: 20, round_notes: 60, tracker_log: 120, notes_student: 30, notes_office: 30, notes_meeting: 30 };

/** Pure: items with the same id are replaced, new ones go to the end, `remove` takes away. */
export function changeList(list, set = [], remove = [], cap = 3000) {
  const by = new Map(set.map((x) => [String(x.id), x])), gone = new Set(remove.map(String));
  const kept = (Array.isArray(list) ? list : []).filter((x) => !gone.has(String(x?.id))).map((x) => { const k = String(x?.id), n = by.get(k); by.delete(k); return n || x; });
  return [...kept, ...by.values()].slice(-cap);
}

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
      { $set: { userId, key: req.params.key, value, updatedAt: new Date() }, $inc: { rev: 1 } },
      { upsert: true }
    );
    if (SOURCES.includes(req.params.key)) await touchRank(user, req.params.key === "sessions").catch((e) => console.error("[arkmaester] rank:", e.message));   // the work itself is saved
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/data/:key: { set: [items with an id], remove: [ids] } */
router.post("/:key", async (req, res, next) => {
  try {
    const { key } = req.params, cap = Object.hasOwn(LISTS, key) ? LISTS[key] : 0;
    if (!cap) return res.status(400).json({ error: "This cannot be changed item by item" });
    const { user, userId } = await getUser(req);
    const { set = [], remove = [] } = req.body || {};
    const okId = (id) => typeof id === "string" ? id.length > 0 && id.length <= 80 : Number.isFinite(id);
    if (!Array.isArray(set) || !Array.isArray(remove) || set.length > 500 || remove.length > 5000 || !remove.every(okId) || !set.every((x) => x && typeof x === "object" && !Array.isArray(x) && okId(x.id)) || !safeValue(set)) return res.status(400).json({ error: "That data cannot be saved." });
    const rows = getDb().collection(COLLECTION);
    for (let turn = 0; turn < 8; turn++) {                          // someone else changed it in between: read again
      const doc = await rows.findOne({ userId, key });
      const value = changeList(doc?.value, set, remove, cap), now = new Date();
      let done = false;
      if (doc) done = (await rows.updateOne({ _id: doc._id, rev: doc.rev ?? { $exists: false } }, { $set: { value, updatedAt: now, rev: (doc.rev || 0) + 1 } })).matchedCount === 1;
      else try { await rows.insertOne({ userId, key, value, updatedAt: now, rev: 1 }); done = true; } catch (e) { if (e?.code !== 11000) throw e; }
      if (done) {
        if (SOURCES.includes(key)) await touchRank(user, key === "sessions").catch((e) => console.error("[arkmaester] rank:", e.message));
        return res.json({ ok: true });
      }
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 80));
    }
    res.status(409).json({ error: "Busy. Try again." });
  } catch (err) {
    next(err);
  }
});

export default router;
