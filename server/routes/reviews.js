import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";
import { accountFromRequest } from "../auth.js";

// Reviews live in MongoDB. New ones wait as "pending" until an admin approves them.
const router = Router();
const REVIEWS = "reviews";
const USERS = "users";

export function adminEmails() {
  return (process.env.ADMIN_EMAILS || "ishan2004tripathi@gmail.com")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

async function requireAdmin(req, res, next) {
  try {
    const uid = accountFromRequest(req);
    if (!uid || !ObjectId.isValid(uid)) return res.status(401).json({ error: "Please log in." });
    const user = await getDb().collection(USERS).findOne({ _id: new ObjectId(uid) });
    if (!user || !adminEmails().includes(user.email)) return res.status(403).json({ error: "Only the admin can do this." });
    next();
  } catch (err) {
    next(err);
  }
}

const recent = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter((t) => now - t < 60 * 60e3);
  list.push(now);
  recent.set(ip, list);
  return list.length > 5;
}

const shape = (r) => ({ id: String(r._id), name: r.name, role: r.role || "", text: r.text, rating: r.rating, date: r.createdAt });

/** GET /api/reviews — approved reviews, newest first */
router.get("/", async (_req, res, next) => {
  try {
    const list = await getDb().collection(REVIEWS).find({ status: "approved" }).sort({ createdAt: -1 }).limit(50).toArray();
    res.json({ reviews: list.map(shape) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/reviews — anyone can send one; it waits for approval */
router.post("/", async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.website) return res.json({ ok: true, pending: true }); // bot trap
    const name = String(b.name || "").trim().slice(0, 40);
    const role = String(b.role || "").trim().slice(0, 60);
    const text = String(b.text || "").trim().slice(0, 400);
    const rating = Math.min(5, Math.max(1, parseInt(b.rating, 10) || 5));
    if (name.length < 2 || text.length < 5) return res.status(400).json({ error: "Please write your name and a short review." });
    if (tooMany(req.ip)) return res.status(429).json({ error: "Too many reviews from here. Try again later." });
    await getDb().collection(REVIEWS).insertOne({ name, role, text, rating, status: "pending", createdAt: new Date() });
    res.status(201).json({ ok: true, pending: true });
  } catch (err) {
    next(err);
  }
});

/** GET /api/reviews/pending — admin only */
router.get("/pending", requireAdmin, async (_req, res, next) => {
  try {
    const list = await getDb().collection(REVIEWS).find({ status: "pending" }).sort({ createdAt: -1 }).limit(100).toArray();
    res.json({ reviews: list.map(shape) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/reviews/:id/approve — admin only */
router.post("/:id/approve", requireAdmin, async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Bad id" });
    await getDb().collection(REVIEWS).updateOne({ _id: new ObjectId(req.params.id) }, { $set: { status: "approved", approvedAt: new Date() } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/reviews/:id — admin only */
router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Bad id" });
    await getDb().collection(REVIEWS).deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
