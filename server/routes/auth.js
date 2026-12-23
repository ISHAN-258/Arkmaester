import { Router } from "express";
import { getDb } from "../db.js";
import { hashPassword, verifyPassword, verifyOrPretend, needsRehash, passwordProblem, startSession, endSession, currentUser, MAX_PASSWORD } from "../auth.js";
import { clientIp, hit, limit } from "../security.js";
import { adminEmails } from "./reviews.js";

const router = Router();
const USERS = "users";
const DATA = "appdata";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GUEST_RE = /^[A-Za-z0-9-]{16,64}$/;
const QUARTER = 15 * 60e3, HOUR = 60 * 60e3;

const publicUser = (u) => ({ id: String(u._id), name: u.name, email: u.email, isAdmin: adminEmails().includes(u.email) });
const bad = (res, status, error) => res.status(status).json({ error });
const text = (v) => (typeof v === "string" ? v : "");
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

/** Move this browser's guest data into the new account. Moved, not copied: the next person on this device must not get it. */
async function adoptGuestData(db, guestId, accountKey) {
  if (!guestId || !GUEST_RE.test(guestId)) return;
  const docs = await db.collection(DATA).find({ userId: guestId }).toArray();
  if (!docs.length) return;
  await db.collection(DATA).bulkWrite(docs.map((d) => ({
    updateOne: {
      filter: { userId: accountKey, key: d.key },
      update: { $setOnInsert: { userId: accountKey, key: d.key, value: d.value, updatedAt: new Date() } },
      upsert: true,
    },
  })));
  await db.collection(DATA).deleteMany({ userId: guestId });
}

router.post("/signup", limit("signup", 8, HOUR, { message: "Too many new accounts from here. Try again in an hour." }), wrap(async (req, res) => {
  const name = text(req.body?.name).trim().slice(0, 60);
  const email = text(req.body?.email).trim().toLowerCase();
  const password = text(req.body?.password);
  if (!name) return bad(res, 400, "Please enter your name.");
  if (email.length > 254 || !EMAIL_RE.test(email)) return bad(res, 400, "Please enter a valid email.");
  const problem = passwordProblem(password, { email, name });
  if (problem) return bad(res, 400, problem);
  // We cannot check who owns an email, so nobody may claim an admin's address
  if (adminEmails().includes(email) && process.env.ALLOW_ADMIN_SIGNUP !== "true") return bad(res, 403, "This email cannot be used to sign up. Try logging in.");

  const db = getDb();
  const user = { name, email, password: await hashPassword(password), sessionVersion: 0, createdAt: new Date() };
  try {
    user._id = (await db.collection(USERS).insertOne(user)).insertedId;
  } catch (e) {
    if (e?.code === 11000) return bad(res, 409, "An account with this email already exists. Try logging in.");
    throw e;
  }
  await adoptGuestData(db, req.get("X-Ark-User"), `acct:${user._id}`);
  await startSession(res, user);
  res.status(201).json({ user: publicUser(user) });
}));

router.post("/login", wrap(async (req, res) => {
  const email = text(req.body?.email).trim().toLowerCase().slice(0, 254);
  const password = text(req.body?.password);
  const ip = clientIp(req);
  // per person, per address, and per account (guessing spread over many addresses)
  const wait = (await hit("login", `${ip}|${email}`, 8, QUARTER)) || (await hit("login-ip", ip, 40, QUARTER)) || (await hit("login-acct", email, 60, QUARTER));
  if (wait) { res.set("Retry-After", String(wait)); return bad(res, 429, "Too many attempts. Try again in 15 minutes."); }
  if (!email || !password || password.length > MAX_PASSWORD) return bad(res, 401, "Wrong email or password.");
  const users = getDb().collection(USERS), user = await users.findOne({ email });
  if (!(await verifyOrPretend(password, user))) return bad(res, 401, "Wrong email or password.");
  if (needsRehash(user.password)) await users.updateOne({ _id: user._id }, { $set: { password: await hashPassword(password) } });
  await startSession(res, user);
  res.json({ user: publicUser(user) });
}));

router.post("/logout", (_req, res) => { endSession(res); res.json({ ok: true }); });

/** Everything below needs a signed-in account. */
router.use(wrap(async (req, res, next) => {
  req.user = await currentUser(req);
  if (!req.user) return bad(res, 401, "Not signed in.");
  next();
}));

router.get("/me", (req, res) => res.json({ user: publicUser(req.user) }));

/** Ask for the password again before anything that cannot be undone. */
const confirmPassword = wrap(async (req, res, next) => {
  if (await hit("confirm", String(req.user._id), 8, QUARTER)) return bad(res, 429, "Too many attempts. Try again in 15 minutes.");
  if (!(await verifyPassword(text(req.body?.password), req.user.password))) return bad(res, 403, "That is not your current password.");
  next();
});

router.post("/password", confirmPassword, wrap(async (req, res) => {
  const next = text(req.body?.newPassword), problem = passwordProblem(next, req.user);
  if (problem) return bad(res, 400, problem);
  if (next === req.body.password) return bad(res, 400, "The new password is the same as the old one.");
  const user = { ...req.user, sessionVersion: (req.user.sessionVersion || 0) + 1 };
  await getDb().collection(USERS).updateOne({ _id: user._id }, { $set: { password: await hashPassword(next), sessionVersion: user.sessionVersion } });
  await startSession(res, user);                          // this device stays in, all others are signed out
  res.json({ ok: true });
}));

router.post("/logout-all", wrap(async (req, res) => {
  await getDb().collection(USERS).updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
  endSession(res); res.json({ ok: true });
}));

router.get("/export", wrap(async (req, res) => {
  const docs = await getDb().collection(DATA).find({ userId: `acct:${req.user._id}` }).toArray();
  res.json({ account: { name: req.user.name, email: req.user.email, createdAt: req.user.createdAt }, exportedAt: new Date(), data: Object.fromEntries(docs.map((d) => [d.key, d.value])) });
}));

router.post("/delete", confirmPassword, wrap(async (req, res) => {
  const db = getDb();
  await db.collection(DATA).deleteMany({ userId: `acct:${req.user._id}` });
  await db.collection(USERS).deleteOne({ _id: req.user._id });
  endSession(res); res.json({ ok: true });
}));

export default router;
