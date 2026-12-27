import { Router } from "express";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";
import { limit } from "../security.js";
import { adminEmails } from "./reviews.js";

// How often each part of the app is opened: one number per part and day. No name, account, address or device is kept.
const router = Router();
export const PARTS = ["home", "study", "engine", "planner", "tracker", "report", "meeting", "revise", "rank", "insights", "history", "chat", "exam", "notes_made", "quiz", "group", "team"];
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
router.post("/", limit("usage", 300, 36e5, { shared: false }), async (req, res, next) => {
  try {
    if (!PARTS.includes(req.body?.part)) return res.status(400).json({ error: "Unknown part" });
    await getDb().collection("usage").updateOne({ _id: today() }, { $inc: { [`n.${req.body.part}`]: 1 } }, { upsert: true }); res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get("/", async (req, res, next) => {
  try {
    const u = await currentUser(req); if (!u || !adminEmails().includes(u.email)) return res.status(403).json({ error: "Only the maker can see this." });
    const days = await getDb().collection("usage").find({}).sort({ _id: -1 }).limit(30).toArray(), sum = {};
    for (const d of days) for (const [k, v] of Object.entries(d.n || {})) sum[k] = (sum[k] || 0) + v;
    const db = getDb(), week = new Date(Date.now() - 7 * 864e5);
    res.json({ parts: Object.entries(sum).sort((a, b) => b[1] - a[1]), accounts: await db.collection("users").countDocuments(), fresh: await db.collection("users").countDocuments({ createdAt: { $gte: week } }), active: (await db.collection("appdata").distinct("userId", { updatedAt: { $gte: week } })).length });
  } catch (e) { next(e); }
});
export default router;
