import { Router } from "express";
import { getDb } from "../db.js";

// How many people use the app, shown to everyone. Straight counts from the database, never rounded up or invented.
// Only totals leave the server: no name, email or account.
const router = Router(), KEEP = 2 * 60e3;
let saved = null, asking = null;

export async function count(db, now = Date.now()) {
  const week = new Date(now - 7 * 864e5), rows = db.collection("appdata"), acct = /^acct:/;
  const [accounts, week7, live] = await Promise.all([
    db.collection("users").countDocuments(),
    rows.distinct("userId", { userId: acct, updatedAt: { $gte: week } }),
    rows.find({ key: "live", updatedAt: { $gte: new Date(now - 4 * 36e5) } }, { projection: { "value.timer": 1 } }).toArray(),
  ]);
  const studying = live.filter(({ value }) => { const t = value?.timer; return t?.running === true && t.mode === "focus" && t.at + t.left * 1000 > now; }).length;
  return { accounts, week: Math.min(week7.length, accounts), studying, at: now };
}
router.get("/", async (_req, res, next) => {
  try {
    if (!saved || Date.now() - saved.at > KEEP) saved = await (asking ||= count(getDb()).finally(() => { asking = null; }));
    res.set("Cache-Control", "public, max-age=60, s-maxage=120, stale-while-revalidate=300").json(saved);
  } catch (e) { next(e); }
});
export default router;
