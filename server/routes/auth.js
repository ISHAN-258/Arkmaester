import crypto from "node:crypto";
import { Router } from "express";
import { getDb } from "../db.js";
import { hashPassword, verifyPassword, verifyOrPretend, needsRehash, passwordProblem, sessionKey, startSession, endSession, currentUser, MAX_PASSWORD } from "../auth.js";
import { clientIp, hit, limit } from "../security.js";
import { checkCode, device, hashBackup, leakCount, looksLikeBackup, newBackups, newSecret, open, seal } from "../twostep.js";
import { adminEmails } from "./reviews.js";
import { cleanCode, createOrg, ROLE_FOR } from "./org.js";
import { leaveGroups } from "./groups.js";
import { mailReady, sendMail } from "../mail.js";

const router = Router();
const USERS = "users";
const DATA = "appdata";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GUEST_RE = /^[A-Za-z0-9-]{16,64}$/;
const QUARTER = 15 * 60e3, HOUR = 60 * 60e3;

const publicUser = (u) => ({ id: String(u._id), name: u.name, email: u.email, isAdmin: adminEmails().includes(u.email), twoStep: !!u.twoStep?.on, accountType: u.accountType || null, role: u.role || null, photo: u.photo || 0 });
const bad = (res, status, error) => res.status(status).json({ error });
const text = (v) => (typeof v === "string" ? v : "");
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

/** Individual (student or office), or the admin of an organisation. Chosen once. */
async function readProfile(body) {
  const code = cleanCode(body?.joinCode);                 // invited: the organisation decides between student and office
  if (code) { const org = await getDb().collection("orgs").findOne({ code }); if (org) return { accountType: "individual", role: ROLE_FOR[org.kind] }; }
  const type = text(body?.accountType);
  if (type === "individual" && ["student", "office"].includes(body.role)) return { accountType: type, role: body.role };
  const kind = text(body?.orgKind), name = text(body?.orgName).replace(/\s+/g, " ").trim().slice(0, 80);
  if (type === "org" && ROLE_FOR[kind] && name.length >= 2) return { accountType: type, role: ROLE_FOR[kind], org: { name, kind } };
  return null;
}
async function openOrg(user, org) {
  const made = await createOrg({ ...org, adminId: user._id });
  await getDb().collection(USERS).updateOne({ _id: user._id }, { $set: { orgId: made._id } });
}

const LEAKED = "This password has appeared in a data leak, so attackers try it first. Please choose another one.";
/** Remember the last ten logins, so the owner can spot one that was not theirs. */
const noteLogin = (req, user) => getDb().collection(USERS).updateOne({ _id: user._id }, { $push: { logins: { $each: [{ at: new Date(), device: device(req.get("user-agent")) }], $slice: -10 } } });

/** Check a code from the app, or a backup code, and use it up. */
async function useCode(user, code) {
  const users = getDb().collection(USERS), t = user.twoStep;
  const step = checkCode(open(t.secret, await sessionKey()), code, t.last || 0);
  if (step) return (await users.updateOne({ _id: user._id, "twoStep.last": t.last || 0 }, { $set: { "twoStep.last": step } })).modifiedCount === 1;
  if (!looksLikeBackup(code)) return false; const h = hashBackup(code);
  return (await users.updateOne({ _id: user._id, "twoStep.backups": h }, { $pull: { "twoStep.backups": h } })).modifiedCount === 1;
}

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

router.post("/signup", limit("signup", 40, HOUR, { message: "Too many new accounts from here. Try again in an hour." }), wrap(async (req, res) => {
  const name = text(req.body?.name).trim().slice(0, 60);
  const email = text(req.body?.email).trim().toLowerCase();
  const password = text(req.body?.password);
  if (!name) return bad(res, 400, "Please enter your name.");
  if (email.length > 254 || !EMAIL_RE.test(email)) return bad(res, 400, "Please enter a valid email.");
  const problem = passwordProblem(password, { email, name });
  if (problem) return bad(res, 400, problem);
  if (await leakCount(password)) return bad(res, 400, LEAKED);
  if (req.body?.agree !== true) return bad(res, 400, "Please accept the Terms and Privacy Policy first.");
  const profile = await readProfile(req.body);
  if (!profile) return bad(res, 400, req.body.joinCode ? "No organisation has this code. Check it with your admin." : "Choose who this account is for.");
  // We cannot check who owns an email, so nobody may claim an admin's address
  if (adminEmails().includes(email) && process.env.ALLOW_ADMIN_SIGNUP !== "true") return bad(res, 403, "This email cannot be used to sign up. Try logging in.");

  const db = getDb();
  const user = { name, email, password: await hashPassword(password), sessionVersion: 0, createdAt: new Date(), accountType: profile.accountType, role: profile.role, agreedAt: new Date() };
  try {
    user._id = (await db.collection(USERS).insertOne(user)).insertedId;
  } catch (e) {
    if (e?.code === 11000) return bad(res, 409, "An account with this email already exists. Try logging in.");
    throw e;
  }
  if (profile.org) await openOrg(user, profile.org);
  await adoptGuestData(db, req.get("X-Ark-User"), `acct:${user._id}`);
  await noteLogin(req, user);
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
  if (user.twoStep?.on) {
    const code = text(req.body?.code).slice(0, 20); if (!code) return res.status(401).json({ error: "Enter the code from your authenticator app.", needCode: true });
    if (await hit("code", String(user._id), 6, QUARTER)) return bad(res, 429, "Too many wrong codes. Try again in 15 minutes.");
    if (!(await useCode(user, code))) return res.status(401).json({ error: "That code is wrong or already used. Wait for the next one.", needCode: true });
  }
  await noteLogin(req, user);
  if (needsRehash(user.password)) await users.updateOne({ _id: user._id }, { $set: { password: await hashPassword(password) } });
  await startSession(res, user);
  res.json({ user: publicUser(user) });
}));

router.post("/logout", (_req, res) => { endSession(res); res.json({ ok: true }); });

// ── forgotten password: a link by email, good once and for 30 minutes ──
const tokenHash = (t) => crypto.createHash("sha256").update(t).digest("hex");
router.post("/forgot", limit("forgot", 10, HOUR, { message: "Too many requests. Try again in an hour." }), wrap(async (req, res) => {
  if (!mailReady()) return bad(res, 503, "Reset by email is not switched on yet. Please contact support from the Privacy page.");
  const email = text(req.body?.email).trim().toLowerCase().slice(0, 254);
  const user = !(await hit("forgot-acct", email, 3, HOUR)) && (await getDb().collection(USERS).findOne({ email }));
  if (user) {
    const token = crypto.randomBytes(32).toString("base64url");
    await getDb().collection("resets").insertOne({ _id: tokenHash(token), userId: user._id, expireAt: new Date(Date.now() + 30 * 60e3) });
    const site = (process.env.SITE_URL || "https://arkmaester.vercel.app").replace(/\/$/, "");   // never from the request: a forged Host must not end up in the email
    await sendMail({ to: email, subject: "Reset your ARKMaester password", text: `Hello ${user.name},\n\nOpen this link to choose a new password. It works once, for 30 minutes:\n${site}/#reset=${token}\n\nIf you did not ask for this, ignore this email. Your password has not changed.` })
      .catch((e) => console.error("[arkmaester] reset email:", e.message));
  }
  res.json({ ok: true });                                 // same answer whether or not the account exists
}));
router.post("/reset", limit("reset", 15, HOUR), wrap(async (req, res) => {
  const db = getDb(), _id = tokenHash(text(req.body?.token).slice(0, 100)), expired = "This link has expired or was already used. Ask for a new one.";
  const found = await db.collection("resets").findOne({ _id });
  const user = found && found.expireAt > new Date() && (await db.collection(USERS).findOne({ _id: found.userId }));
  if (!user) return bad(res, 400, expired);
  const password = text(req.body?.password), problem = passwordProblem(password, user);
  if (problem) return bad(res, 400, problem);
  if (await leakCount(password)) return bad(res, 400, LEAKED);
  if (!(await db.collection("resets").deleteOne({ _id })).deletedCount) return bad(res, 400, expired);
  await db.collection("resets").deleteMany({ userId: user._id });
  await db.collection(USERS).updateOne({ _id: user._id }, { $set: { password: await hashPassword(password) }, $inc: { sessionVersion: 1 } });
  res.json({ ok: true });
}));

/** Everything below needs a signed-in account. */
router.use(wrap(async (req, res, next) => {
  req.user = await currentUser(req);
  if (!req.user) return bad(res, 401, "Not signed in.");
  next();
}));

/** Opening the app renews the login, so only someone away for a month has to log in again. */
router.get("/me", wrap(async (req, res) => { await startSession(res, req.user); res.json({ user: publicUser(req.user) }); }));

/** Accounts made before this question existed answer it once. */
router.post("/profile", limit("profile", 20, HOUR), wrap(async (req, res) => {
  const profile = await readProfile(req.body);
  if (!profile) return bad(res, 400, req.body?.joinCode ? "No organisation has this code. Check it with your admin." : "Choose who this account is for.");
  const set = { accountType: profile.accountType, role: profile.role };
  const r = await getDb().collection(USERS).updateOne({ _id: req.user._id, accountType: { $exists: false } }, { $set: set });
  if (r.modifiedCount && profile.org) await openOrg(req.user, profile.org);
  res.json({ user: publicUser(r.modifiedCount ? { ...req.user, ...set } : req.user) });
}));

// ── profile photo: a small square JPEG, cut and re-drawn in the browser (which also drops the place and time a camera writes into it) ──
export function readPhoto(v) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof v === "string" && v.length < 140e3 ? v : "");
  const b = m && Buffer.from(m[1], "base64");
  return b && b.length > 200 && b.readUIntBE(0, 3) === 0xffd8ff && b.readUInt16BE(b.length - 2) === 0xffd9 ? b : null;
}
router.post("/photo", limit("photo", 20, HOUR), wrap(async (req, res) => {
  const db = getDb(), _id = req.user._id, gone = req.body?.image === null, data = gone ? null : readPhoto(req.body?.image);
  if (!gone && !data) return bad(res, 400, "That picture could not be used. Try another one.");
  const photo = gone ? 0 : Date.now();
  if (gone) await db.collection("photos").deleteOne({ _id }); else await db.collection("photos").updateOne({ _id }, { $set: { data } }, { upsert: true });
  await db.collection(USERS).updateOne({ _id }, { $set: { photo } });
  if (req.user.rankPhoto) await db.collection("ranks").updateOne({ _id }, { $set: { photo } });
  res.json({ user: publicUser({ ...req.user, photo }) });
}));
router.get("/photo", wrap(async (req, res) => {
  const pic = await getDb().collection("photos").findOne({ _id: req.user._id });
  if (!pic) return bad(res, 404, "No photo.");
  res.set("Cache-Control", "private, max-age=86400").type("image/jpeg").send(Buffer.from(pic.data.buffer));
}));

/** Ask for the password again before anything that cannot be undone. */
const confirmPassword = wrap(async (req, res, next) => {
  if (await hit("confirm", String(req.user._id), 8, QUARTER)) return bad(res, 429, "Too many attempts. Try again in 15 minutes.");
  if (!(await verifyPassword(text(req.body?.password), req.user.password))) return bad(res, 403, "That is not your current password.");
  next();
});

router.post("/password", confirmPassword, wrap(async (req, res) => {
  const next = text(req.body?.newPassword), problem = passwordProblem(next, req.user);
  if (problem) return bad(res, 400, problem);
  if (await leakCount(next)) return bad(res, 400, LEAKED);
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

router.get("/activity", (req, res) => res.json({ logins: [...(req.user.logins || [])].reverse(), backupsLeft: req.user.twoStep?.on ? req.user.twoStep.backups.length : 0 }));

// ── two-step login ──
router.post("/twostep/start", confirmPassword, wrap(async (req, res) => {
  if (req.user.twoStep?.on) return bad(res, 400, "Two-step login is already on.");
  const secret = newSecret(); await getDb().collection(USERS).updateOne({ _id: req.user._id }, { $set: { twoStep: { on: false, secret: seal(secret, await sessionKey()), last: 0, backups: [] } } });
  res.json({ secret, url: `otpauth://totp/ARKMaester:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=ARKMaester` });
}));
router.post("/twostep/enable", wrap(async (req, res) => {
  const t = req.user.twoStep; if (!t || t.on) return bad(res, 400, "Start again from the beginning.");
  if (await hit("code", String(req.user._id), 6, QUARTER)) return bad(res, 429, "Too many wrong codes. Try again in 15 minutes.");
  const step = checkCode(open(t.secret, await sessionKey()), text(req.body?.code)); if (!step) return bad(res, 400, "That code does not match. Check that your phone's time is set automatically.");
  const backups = newBackups(), user = { ...req.user, sessionVersion: (req.user.sessionVersion || 0) + 1 };
  await getDb().collection(USERS).updateOne({ _id: user._id }, { $set: { "twoStep.on": true, "twoStep.last": step, "twoStep.backups": backups.map(hashBackup), sessionVersion: user.sessionVersion } });
  await startSession(res, user);                          // every other device has to log in again, with a code
  res.json({ backups });
}));
router.post("/twostep/disable", confirmPassword, wrap(async (req, res) => {
  if (!req.user.twoStep?.on) return res.json({ ok: true });
  if (!(await useCode(req.user, text(req.body?.code)))) return bad(res, 400, "That code is wrong or already used. Wait for the next one.");
  await getDb().collection(USERS).updateOne({ _id: req.user._id }, { $unset: { twoStep: "" } }); res.json({ ok: true });
}));

router.get("/export", wrap(async (req, res) => {
  const docs = await getDb().collection(DATA).find({ userId: `acct:${req.user._id}` }).toArray();
  const pic = await getDb().collection("photos").findOne({ _id: req.user._id });
  res.json({ photo: pic ? `data:image/jpeg;base64,${Buffer.from(pic.data.buffer).toString("base64")}` : null, account: { name: req.user.name, email: req.user.email, createdAt: req.user.createdAt, accountType: req.user.accountType, role: req.user.role }, exportedAt: new Date(), data: Object.fromEntries(docs.map((d) => [d.key, d.value])) });
}));

router.post("/delete", confirmPassword, wrap(async (req, res) => {
  const db = getDb();
  await db.collection(DATA).deleteMany({ userId: `acct:${req.user._id}` });
  const org = await db.collection("orgs").findOne({ adminId: req.user._id });
  if (org) {                                              // closing the organisation: members keep their accounts and data
    await db.collection(USERS).updateMany({ orgId: org._id }, { $unset: { orgId: "", joinedAt: "", batch: "" } });
    await db.collection("orgs").deleteOne({ _id: org._id });
  }
  await db.collection("resets").deleteMany({ userId: req.user._id });
  await db.collection("photos").deleteOne({ _id: req.user._id });
  await db.collection("ranks").deleteOne({ _id: req.user._id });
  await db.collection("push_subs").deleteMany({ userId: req.user._id });
  await leaveGroups(req.user._id);
  await db.collection(USERS).deleteOne({ _id: req.user._id });
  endSession(res); res.json({ ok: true });
}));

export default router;
