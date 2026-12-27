import { Router } from "express";
import webpush from "web-push";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";
import { limit } from "../security.js";

// Reminders that arrive with the app closed. Twice a day a scheduled call (vercel.json "crons") sends them: in the morning
// what waits today, in the evening a nudge to those who have not studied yet. Nobody gets an empty reminder.
const router = Router();
const IST = 5.5 * 36e5, DAY = 864e5;
const subs = () => getDb().collection("push_subs");
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
// Only the browsers' own push services: the server must not be made to call any other address
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

let keys;
async function vapid() {
  if (keys) return keys;
  const doc = await getDb().collection("server_config").findOneAndUpdate({ _id: "push-keys" }, { $setOnInsert: { ...webpush.generateVAPIDKeys(), createdAt: new Date() } }, { upsert: true, returnDocument: "after" });
  return (keys = { publicKey: doc.publicKey, privateKey: doc.privateKey });
}
export function readSub(v) {
  let host = ""; try { const u = new URL(v?.endpoint); if (u.protocol === "https:" && !u.port && !u.username) host = u.hostname; } catch { /* not an address */ }
  const ok = (s, n) => typeof s === "string" && /^[A-Za-z0-9_=-]+$/.test(s) && s.length <= n;
  return HOSTS.test(host) && v.endpoint.length < 1000 && ok(v.keys?.p256dh, 120) && ok(v.keys?.auth, 60) ? { endpoint: v.endpoint, keys: { p256dh: v.keys.p256dh, auth: v.keys.auth } } : null;
}

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const dayOf = (t) => new Date(t + IST).toISOString().slice(0, 10);
/** Pure: what to say to one person, or null. */
export function reminder(slot, data = {}, now = Date.now(), lang = "en") {
  const hi = lang === "hi", today = dayOf(now);
  const due = list(data.cards).filter((c) => c.due <= now + (slot === "morning" ? 12 * 36e5 : 0)).length;
  const open = list(data.tasks).filter((t) => !t.done).length;
  const exam = list(data.exams).filter((e) => typeof e.date === "string" && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const days = exam ? Math.round((Date.parse(exam.date) - Date.parse(today)) / DAY) : -1, name = String(exam?.name || "").slice(0, 40);
  const examSay = !exam ? "" : days === 0 ? (hi ? `आज ${name} है। शुभकामनाएँ!` : `${name} is today. All the best!`) : days === 1 ? (hi ? `${name} कल है।` : `${name} is tomorrow.`) : days <= 60 ? (hi ? `${name} में ${days} दिन बाकी।` : `${days} days to ${name}.`) : "";
  if (slot === "morning") {
    const bits = [examSay, due && (hi ? `${due} कार्ड दोहराने हैं।` : `${due} ${due === 1 ? "card" : "cards"} to revise.`), open && (hi ? `${open} काम बाकी हैं।` : `${open} ${open === 1 ? "task" : "tasks"} on your list.`)].filter(Boolean);
    return bits.length ? { title: hi ? "आज का प्लान" : "Your plan for today", body: bits.join(" "), url: exam && days <= 60 ? "/?go=planner" : due ? "/?go=revise" : "/?go=planner" } : null;
  }
  const studied = list(data.sessions).some((s) => Number(s.ts) > now - 2 * DAY && dayOf(Number(s.ts)) === today) || list(data.review_log).slice(-200).some((r) => dayOf(Number(r.t) || 0) === today);
  const lately = list(data.sessions).some((s) => Number(s.ts) > now - 7 * DAY);
  if (studied || (!lately && !examSay && !due)) return null;
  return { title: hi ? "आज अभी पढ़ाई नहीं हुई" : "No study round yet today", body: [examSay, hi ? "25 मिनट काफ़ी हैं।" : "25 minutes is enough."].filter(Boolean).join(" "), url: due ? "/?go=revise" : "/?go=study" };
}

/** Called by the schedule. Harmless when anyone else calls it: only in its own hours, and once a day. */
router.get("/run", wrap(async (_req, res) => {
  const now = Date.now(), hour = new Date(now + IST).getUTCHours();
  const slot = hour >= 7 && hour < 10 ? "morning" : hour >= 19 && hour < 22 ? "evening" : "";
  if (!slot) return res.json({ sent: 0, why: "not the hour" });
  try { await getDb().collection("push_log").insertOne({ _id: `${dayOf(now)}-${slot}`, at: new Date() }); }
  catch (e) { if (e?.code === 11000) return res.json({ sent: 0, why: "already done" }); throw e; }
  const all = await subs().find({}).limit(5000).toArray(), by = Map.groupBy ? Map.groupBy(all, (s) => String(s.userId)) : all.reduce((m, s) => m.set(String(s.userId), [...(m.get(String(s.userId)) || []), s]), new Map());
  const v = await vapid(), site = (process.env.SITE_URL || "https://arkmaester.vercel.app").replace(/\/$/, ""); let sent = 0;
  const people = [...by.entries()], end = now + 90e3;
  const one = async ([uid, devices]) => {
    const docs = await getDb().collection("appdata").find({ userId: `acct:${uid}`, key: { $in: ["cards", "tasks", "exams", "sessions", "review_log"] } }).toArray(), data = Object.fromEntries(docs.map((d) => [d.key, d.value]));
    for (const d of devices) {
      const say = reminder(slot, data, now, d.lang); if (!say) continue;
      try { await webpush.sendNotification({ endpoint: d.endpoint, keys: d.keys }, JSON.stringify(say), { vapidDetails: { subject: site, ...v }, TTL: 4 * 3600, timeout: 8000 }); sent++; }
      catch (e) { if ([404, 410].includes(e?.statusCode)) await subs().deleteOne({ _id: d._id }); else console.error("[arkmaester] push:", e?.statusCode || e?.message); }
    }
  };
  while (people.length && Date.now() < end) await Promise.all(people.splice(0, 10).map((p) => one(p).catch((e) => console.error("[arkmaester] push:", e.message))));
  res.json({ sent });
}));

router.use(wrap(async (req, res, next) => { req.user = await currentUser(req); if (!req.user) return res.status(401).json({ error: "Please log in." }); next(); }));
router.get("/key", wrap(async (_req, res) => res.json({ key: (await vapid()).publicKey })));
router.post("/on", limit("push", 30, 36e5), wrap(async (req, res) => {
  const sub = readSub(req.body?.sub); if (!sub) return res.status(400).json({ error: "This browser cannot get reminders." });
  await subs().updateOne({ _id: sub.endpoint }, { $set: { ...sub, userId: req.user._id, lang: req.body.lang === "hi" ? "hi" : "en", at: new Date() } }, { upsert: true });
  const old = await subs().find({ userId: req.user._id }).sort({ at: -1 }).skip(5).toArray(); if (old.length) await subs().deleteMany({ _id: { $in: old.map((o) => o._id) } });
  const hi = req.body.lang === "hi";
  await webpush.sendNotification(sub, JSON.stringify({ title: hi ? "रिमाइंडर चालू हैं" : "Reminders are on", body: hi ? "सुबह दिन का प्लान, और शाम को तभी जब पढ़ाई न हुई हो।" : "Your plan in the morning, and in the evening only if you have not studied.", url: "/" }), { vapidDetails: { subject: "https://arkmaester.vercel.app", ...(await vapid()) }, TTL: 600, timeout: 8000 }).catch((e) => console.error("[arkmaester] push:", e?.statusCode || e?.message));
  res.json({ ok: true });
}));
router.post("/off", wrap(async (req, res) => { await subs().deleteOne({ _id: String(req.body?.endpoint || ""), userId: req.user._id }); res.json({ ok: true }); }));
export default router;
