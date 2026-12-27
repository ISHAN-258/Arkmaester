// 20 people at the same time. Part 1: the real server with a real (empty) MongoDB, every step a person takes.
// Part 2: the live site, reading only. Run by .github/workflows/load.yml, started by hand.
const N = Number(process.env.USERS || 20), T = {}, bad = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function go(name, url, opts = {}) {
  const t = performance.now();
  try {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(30000) }), body = await r.text();
    (T[name] ??= []).push(performance.now() - t);
    if (!r.ok) bad.push(`${name} ${r.status} ${body.slice(0, 100)}`);
    return { r, body };
  } catch (e) { (T[name] ??= []).push(performance.now() - t); bad.push(`${name} ${e.name}`); return {}; }
}
const report = (title) => {
  console.log(`\n== ${title}`);
  for (const [k, v] of Object.entries(T)) { v.sort((a, b) => a - b); console.log(`${k.padEnd(12)} ${String(v.length).padStart(5)} requests   middle ${Math.round(v[v.length >> 1])} ms   95% under ${Math.round(v[Math.floor((v.length - 1) * 0.95)])} ms   slowest ${Math.round(v.at(-1))} ms`); delete T[k]; }
  console.log(bad.length ? `FAILED ${bad.length}: ${[...new Set(bad)].slice(0, 6).join(" | ")}` : "failed 0");
  const n = bad.length; bad.length = 0; return n;
};
const KEYS = ["tasks", "subjects", "sessions", "studied_days", "pomo_mins", "sound", "daily_goal", "weekly_goal", "distractions", "onboarded", "cards", "review_log"];

async function person(i) {
  const A = "http://localhost:3001/api", h = { "Content-Type": "application/json" };
  const s = await go("signup", `${A}/auth/signup`, { method: "POST", headers: h, body: JSON.stringify({ name: `Load ${i}`, email: `load${i}@example.com`, password: `river-lamp-${i}-${crypto.randomUUID()}`, agree: true, accountType: "individual", role: "student" }) });
  h.Cookie = (s.r?.headers.get("set-cookie") || "").split(";")[0];
  await go("who am i", `${A}/auth/me`, { headers: h });
  await Promise.all(KEYS.map((k) => go("load data", `${A}/data/${k}`, { headers: h })));
  const mine = [];
  for (let n = 0; n < 15; n++) {
    mine.push({ id: `${i}-${n}`, text: `Task ${n} of person ${i}`, done: false, priority: "medium" });
    await go("save", `${A}/data/tasks`, { method: "PUT", headers: h, body: JSON.stringify({ value: mine }) });
    await go("live", `${A}/live`, { method: "POST", headers: h, body: JSON.stringify({ timer: { mode: "focus", running: true, left: 1500 - n } }) });
    await sleep(200 + Math.random() * 300);
  }
  const back = JSON.parse((await go("read back", `${A}/data/tasks`, { headers: h })).body || "{}").value;
  if (JSON.stringify(back) !== JSON.stringify(mine)) bad.push(`person ${i} got the wrong tasks back`);
}
await Promise.all(Array.from({ length: N }, (_, i) => person(i)));
let failed = report(`${N} people at once: own account, own data`);

const L = "https://arkmaester.vercel.app";
await Promise.all(Array.from({ length: N }, async () => {
  for (let n = 0; n < 3; n++) {
    const { body = "" } = await go("page", L);
    await Promise.all([...body.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => go("files", L + m[1])));
    await Promise.all([go("database", `${L}/api/health`), go("reviews", `${L}/api/reviews`)]);
    await sleep(1000);
  }
}));
failed += report(`live site, ${N} visitors at once`);
process.exit(failed ? 1 : 0);
