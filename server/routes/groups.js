import { Router } from "express";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";
import { hit, limit } from "../security.js";
import { cleanCode, newCode } from "./org.js";
import { score, SOURCES } from "./rank.js";

// Small groups of friends. Joining one means: these people see your name, photo, study time and whether you study right now.
const router = Router();
const MAX_MEMBERS = 20, MAX_GROUPS = 5;
const groups = () => getDb().collection("groups"), users = () => getDb().collection("users");
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next), bad = (res, s, error) => res.status(s).json({ error });
const nameOf = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 40) : "");

router.use(wrap(async (req, res, next) => { req.user = await currentUser(req); if (!req.user) return bad(res, 401, "Please log in."); if (req.user.accountType === "org") return bad(res, 403, "Groups are for students and members."); next(); }));

router.get("/", wrap(async (req, res) => {
  const mine = await groups().find({ members: req.user._id }).limit(MAX_GROUPS).toArray(), ids = [...new Map(mine.flatMap((g) => g.members).map((i) => [String(i), i])).values()];
  const [people, docs] = await Promise.all([users().find({ _id: { $in: ids } }, { projection: { name: 1, photo: 1, studying: 1 } }).toArray(), getDb().collection("appdata").find({ userId: { $in: ids.map((i) => `acct:${i}`) }, key: { $in: SOURCES } }).toArray()]);
  const data = {}; for (const d of docs) (data[d.userId] ??= {})[d.key] = d.value;
  const now = Date.now(), by = new Map(people.map((p) => { const s = score(data[`acct:${p._id}`], now); return [String(p._id), { id: String(p._id), name: p.name, photo: p.photo || 0, now: p.studying > now ? Math.ceil((p.studying - now) / 60e3) : 0, today: s.today, week: s.week.mins, streak: s.streak, me: p._id.equals(req.user._id) }]; }));
  res.json({ groups: mine.map((g) => ({ code: g.code, name: g.name, owner: g.owner.equals(req.user._id), members: g.members.map((m) => by.get(String(m))).filter(Boolean).sort((a, b) => b.week - a.week) })) });
}));
router.post("/", limit("group-new", 10, 36e5), wrap(async (req, res) => {
  const name = nameOf(req.body?.name); if (name.length < 2) return bad(res, 400, "Give the group a name.");
  if ((await groups().countDocuments({ members: req.user._id })) >= MAX_GROUPS) return bad(res, 400, `You can be in ${MAX_GROUPS} groups.`);
  for (let i = 0; ; i++) try { const code = newCode(); await groups().insertOne({ name, code, owner: req.user._id, members: [req.user._id], createdAt: new Date() }); return res.status(201).json({ code }); } catch (e) { if (e?.code !== 11000 || i > 4) throw e; }
}));
const guess = async (req, res) => ((await hit("group-code", String(req.user._id), 15, 15 * 60e3)) ? (bad(res, 429, "Too many tries. Wait 15 minutes."), true) : false);
router.post("/peek", wrap(async (req, res) => { if (await guess(req, res)) return; const g = await groups().findOne({ code: cleanCode(req.body?.code) }); return g ? res.json({ name: g.name, members: g.members.length }) : bad(res, 404, "No group has this code."); }));
router.post("/join", wrap(async (req, res) => {
  if (await guess(req, res)) return; const code = cleanCode(req.body?.code);
  if ((await groups().countDocuments({ members: req.user._id })) >= MAX_GROUPS) return bad(res, 400, `You can be in ${MAX_GROUPS} groups.`);
  const g = await groups().findOne({ code }); if (!g) return bad(res, 404, "No group has this code.");
  const r = await groups().updateOne({ _id: g._id, [`members.${MAX_MEMBERS - 1}`]: { $exists: false } }, { $addToSet: { members: req.user._id } });
  return r.matchedCount ? res.json({ ok: true }) : bad(res, 400, "This group is full.");
}));
export async function leaveGroups(userId, code) {
  for (const g of await groups().find({ members: userId, ...(code ? { code } : {}) }).toArray()) {
    const left = g.members.filter((m) => !m.equals(userId));
    if (!left.length) await groups().deleteOne({ _id: g._id }); else await groups().updateOne({ _id: g._id }, { $pull: { members: userId }, ...(g.owner.equals(userId) ? { $set: { owner: left[0] } } : {}) });
  }
}
router.post("/leave", wrap(async (req, res) => { const code = cleanCode(req.body?.code); if (code) await leaveGroups(req.user._id, code); res.json({ ok: true }); }));
/** The timer tells when the round ends (0: stopped). Only friends in a group see it. */
router.post("/studying", limit("studying", 300, 36e5, { shared: false }), wrap(async (req, res) => {
  const until = Number(req.body?.until) || 0; await users().updateOne({ _id: req.user._id }, { $set: { studying: until > Date.now() && until < Date.now() + 4 * 36e5 ? until : 0 } }); res.json({ ok: true });
}));
/** A friend's photo: only for people in the same group. */
router.get("/photo/:id", wrap(async (req, res) => {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) return bad(res, 404, "Not found");
  const { ObjectId } = await import("mongodb"), _id = new ObjectId(req.params.id);
  const pic = (await groups().findOne({ members: { $all: [_id, req.user._id] } })) && (await getDb().collection("photos").findOne({ _id })); if (!pic) return bad(res, 404, "Not found");
  res.set("Cache-Control", "private, max-age=3600").type("image/jpeg").send(Buffer.from(pic.data.buffer));
}));
export default router;
