import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";
import { limit } from "../security.js";
import { adminEmails } from "./reviews.js";

// The leaderboard. Off for everyone until they switch it on themselves. Points are worked out here, from the
// sessions and answers saved in the account, never taken from the browser. A person's row is deleted the moment they switch it off.
const router = Router();
const DAY = 864e5, IST = 5.5 * 36e5;
export const SOURCES = ["sessions", "review_log", "quiz_log"];
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const bad = (res, status, error) => res.status(status).json({ error });
const ranks = () => getDb().collection("ranks"), users = () => getDb().collection("users");

const dayOf = (t) => Math.floor((t + IST) / DAY);                    // days count from midnight in India
const mondayOf = (d) => d - ((d + 3) % 7);                           // day 0 was a Thursday
const monthOf = (d) => new Date(d * DAY).toISOString().slice(0, 7);
export const periods = (now = Date.now()) => ({ week: `w${mondayOf(dayOf(now))}`, month: monthOf(dayOf(now)) });

/** Longer rounds without a break are worth more per minute. */
export const roundTimes = (mins) => (mins >= 50 ? 1.5 : mins >= 25 ? 1.25 : 1);
/** Every further day in a row adds a tenth, up to one and a half times. */
export const streakTimes = (days) => Math.min(1.5, 1 + Math.max(0, days - 1) * 0.1);
const MAX_MINS = 12 * 60, MAX_CARDS = 100, MAX_QUIZ = 60;            // per day: more than this is not honest studying

/** Pure: saved data in, points out. */
export function score(data = {}, now = Date.now()) {
  const today = dayOf(now), days = new Map();
  const at = (t) => {
    if (!Number.isFinite(t) || t <= 0 || t > now + 6e4) return null;
    const d = dayOf(t);
    if (!days.has(d)) days.set(d, { mins: 0, time: 0, cards: 0, cardPts: 0, quiz: 0, quizPts: 0 });
    return days.get(d);
  };
  for (const s of list(data.sessions)) {
    const mins = Math.min(180, (Number(s.secs) || 0) / 60), d = mins >= 1 && at(Number(s.ts || s.id));
    if (!d) continue;
    const counted = Math.min(mins, MAX_MINS - d.mins);
    d.mins += counted; d.time += counted * roundTimes(mins);
  }
  for (const a of list(data.review_log)) {
    const d = at(Number(a.t)); if (!d || d.cards >= MAX_CARDS) continue;
    d.cards++; d.cardPts += a.grade === "good" || a.grade === "easy" ? 2 : 1;
  }
  const asked = new Set();
  for (const a of list(data.quiz_log)) {
    if (asked.has(a.id)) continue; asked.add(a.id);                  // the same question counts once
    const d = at(Number(a.t)); if (!d || d.quiz >= MAX_QUIZ) continue;
    d.quiz++; d.quizPts += a.ok === true ? 3 : 1;
  }
  const add = (from) => {
    const sum = { points: 0, mins: 0, answers: 0 };
    for (const [d, x] of days) {
      if (d < from || d > today) continue;
      let run = 1; while (days.has(d - run)) run++;
      sum.points += (x.time + x.cardPts + x.quizPts) * streakTimes(run);
      sum.mins += x.mins; sum.answers += x.cards + x.quiz;
    }
    return { points: Math.round(sum.points), mins: Math.round(sum.mins), answers: sum.answers };
  };
  let streak = 0; const start = days.has(today) ? today : today - 1;
  while (days.has(start - streak)) streak++;
  return { today: Math.round(days.get(today)?.mins || 0), week: add(mondayOf(today)), month: add(dayOf(Date.parse(`${monthOf(today)}-01T00:00:00+05:30`))), streak, times: streakTimes(streak) };
}

async function scoreOf(user) {
  const docs = await getDb().collection("appdata").find({ userId: `acct:${user._id}`, key: { $in: SOURCES } }).toArray();
  return score(Object.fromEntries(docs.map((d) => [d.key, d.value])));
}
const row = (user, s, p = periods()) => ({ name: user.name, photo: user.rankPhoto ? user.photo || 0 : 0, weekKey: p.week, week: s.week, monthKey: p.month, month: s.month, streak: s.streak, at: new Date() });

/** After new work is saved: bring this person's row up to date. At most once a minute, and only if they are on the board. */
export async function touchRank(user, always) {
  if (!user.rankShow) return;
  if (!always && !(await ranks().updateOne({ _id: user._id, at: { $lt: new Date(Date.now() - 60e3) } }, { $set: { at: new Date() } })).modifiedCount) return;
  await ranks().updateOne({ _id: user._id }, { $set: row(user, await scoreOf(user)) });     // no upsert: switched off meanwhile stays off
}

router.use(wrap(async (req, res, next) => {
  req.user = await currentUser(req);
  if (!req.user) return bad(res, 401, "Please log in.");
  if (req.user.accountType === "org") return bad(res, 403, "The leaderboard is for students and members.");
  next();
}));

router.get("/", wrap(async (req, res) => {
  const by = req.query.by === "month" ? "month" : "week", p = periods(), u = req.user, mine = await scoreOf(u);
  if (u.rankShow) await ranks().updateOne({ _id: u._id }, { $set: row(u, mine, p) }, { upsert: true });
  const now = { [`${by}Key`]: p[by], [`${by}.points`]: { $gt: 0 } };
  const top = await ranks().find(now).sort({ [`${by}.points`]: -1, _id: 1 }).limit(50).toArray();
  const ahead = await ranks().countDocuments({ ...now, _id: { $ne: u._id }, [`${by}.points`]: { $gt: mine[by].points } });
  let place = 0, last = -1;
  res.json({
    me: { ...mine[by], streak: mine.streak, times: mine.times, place: mine[by].points > 0 ? ahead + 1 : 0, show: !!u.rankShow, showPhoto: !!u.rankPhoto },
    admin: adminEmails().includes(u.email),
    // first name and first letter of the surname: this board is seen by people they may not know
    list: top.map((r, i) => {
      if (r[by].points !== last) { place = i + 1; last = r[by].points; }
      const [first, ...rest] = String(r.name || "").trim().split(/\s+/), sur = rest.at(-1);
      return { id: String(r._id), me: r._id.equals(u._id), place, name: `${first}${sur ? ` ${[...sur][0].toUpperCase()}.` : ""}`, photo: r.photo || 0, ...r[by] };
    }),
  });
}));

router.post("/settings", limit("rank-set", 60, 60 * 60e3), wrap(async (req, res) => {
  const set = { rankShow: req.body?.show === true, rankPhoto: req.body?.show === true && req.body?.photo === true };
  await users().updateOne({ _id: req.user._id }, { $set: set });
  if (set.rankShow) await ranks().updateOne({ _id: req.user._id }, { $set: row({ ...req.user, ...set }, await scoreOf(req.user)) }, { upsert: true });
  else await ranks().deleteOne({ _id: req.user._id });
  res.json({ ok: true });
}));

const personId = (req, res, next) => (/^[a-f0-9]{24}$/.test(req.params.id) ? next() : bad(res, 404, "Not found"));
/** Only a photo its owner has put on the board. */
router.get("/photo/:id", personId, wrap(async (req, res) => {
  const _id = new ObjectId(req.params.id);
  const pic = (await ranks().findOne({ _id, photo: { $gt: 0 } })) && (await getDb().collection("photos").findOne({ _id }));
  if (!pic) return bad(res, 404, "Not found");
  res.set("Cache-Control", "private, max-age=3600").type("image/jpeg").send(Buffer.from(pic.data.buffer));
}));
/** The maker can take an unsuitable photo down. */
router.post("/photo/:id/remove", personId, wrap(async (req, res) => {
  if (!adminEmails().includes(req.user.email)) return bad(res, 403, "Only the maker can do this.");
  const _id = new ObjectId(req.params.id);
  await getDb().collection("photos").deleteOne({ _id });
  await users().updateOne({ _id }, { $unset: { photo: "" }, $set: { rankPhoto: false } });
  await ranks().updateOne({ _id }, { $set: { photo: 0 } });
  res.json({ ok: true });
}));

export default router;
