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
  console.log(bad.length ? `FAILED ${bad.length}: ${[...new Set(bad)].slice(0, 20).join(" | ")}` : "failed 0");
  const n = bad.length; bad.length = 0; return n;
};
const KEYS = ["tasks", "subjects", "sessions", "studied_days", "pomo_mins", "sound", "daily_goal", "weekly_goal", "distractions", "onboarded", "cards", "review_log"];

async function person(i) {
  const A = "http://localhost:3001/api", h = { "Content-Type": "application/json" };
  const s = await go("signup", `${A}/auth/signup`, { method: "POST", headers: h, body: JSON.stringify({ name: `Load ${i}`, email: `load${i}@example.com`, password: `river-lamp-${i}-${crypto.randomUUID()}`, agree: true, accountType: "individual", role: "student" }) });
  h.Cookie = (s.r?.headers.get("set-cookie") || "").split(";")[0];
  cookies[i] = h.Cookie;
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
const cookies = [];
await Promise.all(Array.from({ length: N }, (_, i) => person(i)));

// The leaderboard and the photo: who is seen, by whom, and gone when switched off
const must = (what, ok) => { if (!ok) bad.push(`WRONG: ${what}`); };
const A = "http://localhost:3001/api", as = (i) => ({ "Content-Type": "application/json", Cookie: cookies[i] });
const put = (i, key, value) => go("save", `${A}/data/${key}`, { method: "PUT", headers: as(i), body: JSON.stringify({ value }) });
const board = async (i, by = "week") => JSON.parse((await go("rank", `${A}/rank?by=${by}`, { headers: as(i) })).body || "{}");
const settings = (i, body) => go("rank choice", `${A}/rank/settings`, { method: "POST", headers: as(i), body: JSON.stringify(body) });
const picture = `data:image/jpeg;base64,${Buffer.concat([Buffer.from("ffd8ffe0", "hex"), crypto.getRandomValues(Buffer.alloc(20000)), Buffer.from("ffd9", "hex")]).toString("base64")}`;
const status = async (i, path, opts = {}) => (await fetch(A + path, { headers: as(i), ...opts })).status;
const t = Date.now() - 1000;
await Promise.all(cookies.map((_, i) => put(i, "sessions", [{ id: t, ts: t, secs: (i + 1) * 60 }])));
must("board is empty before anyone agrees", (await board(0)).list.length === 0);
await Promise.all(cookies.map((_, i) => i > 0 && settings(i, { show: true })));
let b = await board(0);
must("everyone who agreed is listed, best first", b.list.length === N - 1 && b.list[0].mins === N && b.list[0].place === 1);
must("someone hidden still learns their place", b.me.place === N && !b.me.show && !b.list.some((p) => p.me));
must("no surname, email or photo given away", !/@|Load \d\d/.test(JSON.stringify(b)) && b.list.every((p) => p.photo === 0));
await put(1, "sessions", [{ id: t, ts: t, secs: 100 * 60 }]);
must("new work moves a person up at once", (b = await board(0)).list[0].points === 150);
const id = b.list[0].id;
must("photo saved", JSON.parse((await go("photo", `${A}/auth/photo`, { method: "POST", headers: as(1), body: JSON.stringify({ image: picture }) })).body).user?.photo > 0);
must("own photo opens", (await status(1, "/auth/photo")) === 200);
must("photo hidden from others", (await status(0, `/rank/photo/${id}`)) === 404);
await settings(1, { show: true, photo: true });
const shown = await fetch(`${A}/rank/photo/${id}`, { headers: as(0) });
must("photo shown after agreeing", shown.status === 200 && Buffer.from(await shown.arrayBuffer()).toString("base64") === picture.split(",")[1] && (await board(0)).list[0].photo > 0);
must("only the maker removes photos", (await status(0, `/rank/photo/${id}/remove`, { method: "POST", body: "{}" })) === 403);
await settings(1, { show: false });
await put(1, "sessions", [{ id: t, ts: t, secs: 100 * 60 }]);
must("gone after switching off", !(await board(0)).list.some((p) => p.id === id) && (await status(0, `/rank/photo/${id}`)) === 404);
must("month board works", (await board(0, "month")).list.length === N - 2);
must("a bad picture is refused", (await status(0, "/auth/photo", { method: "POST", body: JSON.stringify({ image: "data:image/svg+xml;base64,AAAA" }) })) === 400);
must("no login, no board", (await fetch(`${A}/rank`)).status === 401);
// Two devices of one person at the same moment: nothing may be lost
const add = (i, key, body) => go("add", `${A}/data/${key}`, { method: "POST", headers: as(i), body: JSON.stringify(body) });
await Promise.all(Array.from({ length: 12 }, (_, n) => add(2, "sessions", { set: [{ id: t - n * 1000, ts: t - n * 1000, secs: 600 }] })));
const got = JSON.parse((await go("read back", `${A}/data/sessions`, { headers: as(2) })).body).value;
must("twelve rounds saved at once are all there", new Set(got.map((x) => x.id)).size >= 12);
await add(2, "notes_student", { set: [{ id: 1, result: { title: "Optics" } }, { id: 2, result: { title: "Heat" } }] }); await add(2, "notes_student", { set: [{ id: 1, result: { title: "Light" } }], remove: [2] });
must("notes live in the account and change one by one", JSON.stringify(JSON.parse((await go("read back", `${A}/data/notes_student`, { headers: as(2) })).body).value) === '[{"id":1,"result":{"title":"Light"}}]');
must("odd data is refused", (await status(2, "/data/tasks", { method: "POST", body: JSON.stringify({ set: [{ id: 1, $where: 1 }] }) })) === 400 && (await status(2, "/data/theme", { method: "POST", body: '{"set":[]}' })) === 400);

// Friends
const send = async (i, path, body) => { const r = await go("group", `${A}/groups${path}`, { method: "POST", headers: as(i), body: JSON.stringify(body) }); return JSON.parse(r.body || "{}"); };
const { code } = await send(3, "", { name: "Toppers" }); await send(4, "/join", { code }); await send(4, "/studying", { until: Date.now() + 6e5 });
const see = async (i) => JSON.parse((await go("groups", `${A}/groups`, { headers: as(i) })).body).groups;
const g = (await see(3))[0]; must("a friend sees who studies now", g.members.length === 2 && g.members.some((m) => !m.me && m.now === 10) && g.members.some((m) => m.me && m.today === 4));
must("strangers see nothing", (await see(5)).length === 0 && !/@/.test(JSON.stringify(g)));
await send(3, "/leave", { code }); must("the group lives on when its maker leaves", (await see(4))[0].owner === true && (await see(3)).length === 0);

// Reminders and counts
must("reminder key", (JSON.parse((await go("push key", `${A}/push/key`, { headers: as(1) })).body).key || "").length > 80);
must("reminders go only to real push services", (await status(1, "/push/on", { method: "POST", body: JSON.stringify({ sub: { endpoint: "https://example.com/x", keys: { p256dh: "a", auth: "b" } } }) })) === 400);
must("the schedule can be called by anyone without harm", (await status(1, "/push/run")) === 200);
must("counting", (await status(1, "/usage", { method: "POST", body: '{"part":"home"}' })) === 200 && (await status(1, "/usage")) === 403);
let failed = report(`${N} people at once: own account, own data, leaderboard`);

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
