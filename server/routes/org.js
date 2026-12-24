import crypto from "node:crypto";
import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";
import { hit } from "../security.js";

// Organisations: one admin, and members who joined with a code. The admin sees totals only
// (time, sessions, subjects, number of tasks and distractions), from the day the member joined.
const router = Router();
const QUARTER = 15 * 60e3, DAY = 864e5, MAX_MEMBERS = 500, MAX_NOTICES = 20;
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";                 // no 0/O, 1/I/L
export const ROLE_FOR = { education: "student", office: "office" };

export const newCode = () => Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
export const cleanCode = (v) => (typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) : "");
const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const bad = (res, status, error) => res.status(status).json({ error });
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const orgs = () => getDb().collection("orgs"), users = () => getDb().collection("users");
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

export async function createOrg({ name, kind, adminId }) {
  for (let i = 0; ; i++) {
    const org = { name, kind, adminId, code: newCode(), notices: [], createdAt: new Date() };
    try { org._id = (await orgs().insertOne(org)).insertedId; return org; }
    catch (e) { if (e?.code !== 11000 || i > 4) throw e; }
  }
}

/** What the admin may see of one member. Task text, notes, chats and files never leave the server. */
export function memberView(user, data = {}) {
  const from = user.joinedAt ? new Date(user.joinedAt).getTime() : 0;
  const first = new Date(Math.max(from, Date.now() - 35 * DAY)).toISOString().slice(0, 10);
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  const names = Object.fromEntries(list(data.subjects).map((s) => [String(s.id), str(s.name, 60)]));
  const tasks = list(data.tasks);
  return {
    id: String(user._id), name: user.name, batch: user.batch || "", joinedAt: user.joinedAt || null,
    sessions: list(data.sessions).filter((s) => typeof s.date === "string" && s.date >= first)
      .map((s) => ({ date: s.date.slice(0, 10), secs: num(s.secs), subject: names[String(s.subjId)] || "General" })),
    distractions: list(data.distractions).map((d) => ({ ts: num(d.ts || d.id), type: str(d.type, 40) })).filter((d) => d.ts >= Math.max(from, Date.now() - 35 * DAY)),
    done: tasks.filter((t) => t.done).length, open: tasks.filter((t) => !t.done).length,
  };
}

router.use(wrap(async (req, res, next) => {
  req.user = await currentUser(req);
  if (!req.user) return bad(res, 401, "Please log in.");
  req.org = req.user.orgId ? await orgs().findOne({ _id: req.user.orgId }) : null;
  req.isAdmin = !!req.org && String(req.org.adminId) === String(req.user._id);
  next();
}));

const admin = (req, res, next) => (req.isAdmin ? next() : bad(res, 403, "Only the organisation's admin can do this."));
const noticeFor = (user) => (n) => !n.batch || n.batch === user.batch;

router.get("/", wrap(async (req, res) => {
  if (!req.org) return res.json({ org: null });
  const { name, kind, notices = [] } = req.org;
  if (req.isAdmin) return res.json({ org: { name, kind, code: req.org.code, admin: true, notices } });
  const boss = await users().findOne({ _id: req.org.adminId }, { projection: { name: 1 } });
  res.json({ org: { name, kind, admin: false, adminName: boss?.name || "", notices: notices.filter(noticeFor(req.user)) } });
}));

/** Codes are guessable only by trying, so tries are few. */
async function byCode(req, res) {
  if (await hit("orgcode", String(req.user._id), 15, QUARTER)) { bad(res, 429, "Too many tries. Wait 15 minutes."); return null; }
  const code = cleanCode(req.body?.code), org = code.length === 8 ? await orgs().findOne({ code }) : null;
  if (!org) { bad(res, 404, "No organisation has this code. Check it with your admin."); return null; }
  if (req.org) { bad(res, 409, `You are already in ${req.org.name}. Leave it first.`); return null; }
  if (req.user.role && req.user.role !== ROLE_FOR[org.kind]) {
    bad(res, 409, org.kind === "office" ? "This code is for an office team, and your account is a student account." : "This code is for students, and your account is an office account."); return null;
  }
  return org;
}

router.post("/peek", wrap(async (req, res) => {
  const org = await byCode(req, res); if (!org) return;
  const boss = await users().findOne({ _id: org.adminId }, { projection: { name: 1 } });
  res.json({ name: org.name, kind: org.kind, adminName: boss?.name || "" });
}));

router.post("/join", wrap(async (req, res) => {
  if (req.body?.agree !== true) return bad(res, 400, "Please agree to share your weekly totals first.");
  const org = await byCode(req, res); if (!org) return;
  if ((await users().countDocuments({ orgId: org._id })) >= MAX_MEMBERS) return bad(res, 409, "This organisation is full.");
  await users().updateOne({ _id: req.user._id }, { $set: { orgId: org._id, joinedAt: new Date(), accountType: "individual", role: ROLE_FOR[org.kind] } });
  res.json({ ok: true });
}));

router.post("/leave", wrap(async (req, res) => {
  if (req.isAdmin) return bad(res, 400, "The admin cannot leave. Delete the account to close the organisation.");
  await users().updateOne({ _id: req.user._id }, { $unset: { orgId: "", joinedAt: "", batch: "" } });
  res.json({ ok: true });
}));

// ── admin ──
router.get("/members", admin, wrap(async (req, res) => {
  const list = await users().find({ orgId: req.org._id, _id: { $ne: req.user._id } }, { projection: { name: 1, batch: 1, joinedAt: 1 } }).sort({ name: 1 }).limit(MAX_MEMBERS).toArray();
  const docs = list.length ? await getDb().collection("appdata").find({ userId: { $in: list.map((u) => `acct:${u._id}`) }, key: { $in: ["sessions", "subjects", "tasks", "distractions"] } }).toArray() : [];
  const data = {};
  for (const d of docs) (data[d.userId] ||= {})[d.key] = d.value;
  res.json({ members: list.map((u) => memberView(u, data[`acct:${u._id}`])) });
}));

const memberId = (req, res, next) => (ObjectId.isValid(req.params.id) && String(req.params.id) !== String(req.user._id) ? next() : bad(res, 400, "Unknown member."));

router.post("/members/:id/batch", admin, memberId, wrap(async (req, res) => {
  const r = await users().updateOne({ _id: new ObjectId(req.params.id), orgId: req.org._id }, { $set: { batch: str(req.body?.batch, 30) } });
  return r.matchedCount ? res.json({ ok: true }) : bad(res, 404, "Unknown member.");
}));

router.post("/members/:id/remove", admin, memberId, wrap(async (req, res) => {
  const r = await users().updateOne({ _id: new ObjectId(req.params.id), orgId: req.org._id }, { $unset: { orgId: "", joinedAt: "", batch: "" } });
  return r.matchedCount ? res.json({ ok: true }) : bad(res, 404, "Unknown member.");
}));

router.post("/code", admin, wrap(async (req, res) => {
  const code = newCode();
  await orgs().updateOne({ _id: req.org._id }, { $set: { code } });
  res.json({ code });
}));

router.post("/notices", admin, wrap(async (req, res) => {
  const text = str(req.body?.text, 400); if (!text) return bad(res, 400, "Write something first.");
  const notice = { id: crypto.randomUUID(), text, batch: str(req.body?.batch, 30), at: new Date() };
  await orgs().updateOne({ _id: req.org._id }, { $push: { notices: { $each: [notice], $position: 0, $slice: MAX_NOTICES } } });
  res.status(201).json({ notice });
}));

router.post("/notices/:id/remove", admin, wrap(async (req, res) => {
  await orgs().updateOne({ _id: req.org._id }, { $pull: { notices: { id: String(req.params.id) } } });
  res.json({ ok: true });
}));

export default router;
