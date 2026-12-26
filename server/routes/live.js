import { Router } from "express";
import { getDb } from "../db.js";
import { currentUser } from "../auth.js";

// Joins one person's laptop and phone during a focus round. One small record per account, kept with their other data,
// so it goes away with the account. Times are kept by the server clock: two devices rarely agree on the time.
const MODES = ["focus", "short", "long"], STATES = ["placing", "down", "up", "off"];
const int = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));

/** What a device sent, reduced to exactly what we keep. */
export function toSet(body, now = Date.now()) {
  const set = {}, { timer: t, phone: p } = body ?? {};
  if (t && MODES.includes(t.mode)) set["value.timer"] = { mode: t.mode, running: t.running === true, left: int(t.left, 86400), at: now };
  if (p && STATES.includes(p.state)) set["value.phone"] = { state: p.state, count: int(p.count, 999), at: now };
  return set;
}
/** What the other device gets to see now. */
export function view(value, now = Date.now()) {
  const t = value?.timer, p = value?.phone;
  const left = t ? (t.running ? Math.round(t.left - (now - t.at) / 1000) : t.left) : 0;
  return {
    timer: t ? { mode: t.mode, running: t.running && left > 0, left: Math.max(0, left), age: Math.round((now - t.at) / 1000) } : null,
    phone: p ? { state: p.state, count: p.count, age: Math.round((now - p.at) / 1000) } : null,
  };
}

const router = Router();
router.post("/", async (req, res, next) => {
  try {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Please log in." });
    const id = { userId: `acct:${user._id}`, key: "live" }, set = toSet(req.body), rows = getDb().collection("appdata");
    if (Object.keys(set).length) await rows.updateOne(id, { $set: { ...id, ...set, updatedAt: new Date() } }, { upsert: true });
    res.json(view((await rows.findOne(id))?.value));
  } catch (err) { next(err); }
});
export default router;
