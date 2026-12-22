import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";
import { hashPassword, verifyPassword, signToken, accountFromRequest } from "../auth.js";
import { adminEmails } from "./reviews.js";

const router = Router();
const USERS = "users";
const DATA = "appdata";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GUEST_RE = /^[A-Za-z0-9-]{16,64}$/;

// Very small in-memory brake on password guessing (per server instance).
const attempts = new Map();
function tooMany(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60e3);
  list.push(now);
  attempts.set(key, list);
  return list.length > 10;
}

function publicUser(u) {
  return { id: String(u._id), name: u.name, email: u.email, isAdmin: adminEmails().includes(u.email) };
}

function bad(res, status, error) {
  return res.status(status).json({ error });
}

/** Copy this browser's guest data into a new account, so nothing is lost on sign-up. */
async function adoptGuestData(db, guestId, accountKey) {
  if (!guestId || !GUEST_RE.test(guestId)) return;
  const docs = await db.collection(DATA).find({ userId: guestId }).toArray();
  if (!docs.length) return;
  await db.collection(DATA).bulkWrite(
    docs.map((d) => ({
      updateOne: {
        filter: { userId: accountKey, key: d.key },
        update: { $setOnInsert: { userId: accountKey, key: d.key, value: d.value, updatedAt: new Date() } },
        upsert: true,
      },
    }))
  );
}

router.post("/signup", async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 60);
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!name) return bad(res, 400, "Please enter your name.");
    if (!EMAIL_RE.test(email)) return bad(res, 400, "Please enter a valid email.");
    if (password.length < 8) return bad(res, 400, "Password must be at least 8 characters.");

    const db = getDb();
    await db.collection(USERS).createIndex({ email: 1 }, { unique: true });
    let result;
    try {
      result = await db.collection(USERS).insertOne({ name, email, password: hashPassword(password), createdAt: new Date() });
    } catch (e) {
      if (e?.code === 11000) return bad(res, 409, "An account with this email already exists. Try logging in.");
      throw e;
    }
    const user = { _id: result.insertedId, name, email };
    await adoptGuestData(db, req.get("X-Ark-User"), `acct:${user._id}`);
    res.status(201).json({ token: signToken(String(user._id)), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (tooMany(`${req.ip}|${email}`)) return bad(res, 429, "Too many attempts. Try again in 15 minutes.");
    const user = await getDb().collection(USERS).findOne({ email });
    if (!user || !verifyPassword(password, user.password)) return bad(res, 401, "Wrong email or password.");
    res.json({ token: signToken(String(user._id)), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get("/me", async (req, res, next) => {
  try {
    const uid = accountFromRequest(req);
    if (!uid || !ObjectId.isValid(uid)) return bad(res, 401, "Not signed in.");
    const user = await getDb().collection(USERS).findOne({ _id: new ObjectId(uid) });
    if (!user) return bad(res, 401, "Not signed in.");
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

export default router;
