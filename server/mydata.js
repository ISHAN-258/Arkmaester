import { getDb } from "./db.js";

// What Ask can look up about the person who is asking. READ ONLY, on purpose in three ways:
//  - reader() hands out one function that can only find; nothing in this file writes to the database.
//  - whose data it is comes from the login cookie, never from the AI or the browser: the tool has no field for a person.
//  - only the kinds below can be read. Passwords, sessions, two-step secrets and other people's data cannot.
const IST = 5.5 * 36e5, DAY = 864e5, MOST = 9000;
export const istDay = (t = Date.now()) => new Date(t + IST).toISOString().slice(0, 10);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const s = (v, n = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const mins = (secs) => Math.round((Number(secs) || 0) / 60);
const count = (a, key) => a.reduce((m, x) => { const k = key(x); m[k] = (m[k] || 0) + 1; return m; }, {});

export const KINDS = {
  account: [], study_sessions: ["sessions", "subjects"], tasks: ["tasks", "subjects"], exams: ["exams"], practice_results: ["quiz_log"], flashcards: ["cards", "review_log"],
  chapter_notes: ["notes_student", "notes_office", "notes_meeting"], voice_notes: ["round_notes", "subjects"], distractions: ["distractions"], focus_tracker: ["tracker_log"], goals_and_subjects: ["subjects", "daily_goal", "weekly_goal", "sessions"],
};
export const TOOL = { functionDeclarations: [{
  name: "read_my_data",
  description: "Reads the saved ARKMaester data of the person you are talking to, and only theirs. Use it whenever they ask about themselves: what they studied, on which day, how long, tasks (open or finished), exams, marks in practice, flashcards, their notes, distractions, posture and what the camera tracker noticed (posture = slouching, focus = looking away, down/up = head), goals, their account. It cannot change anything. Call it more than once for more than one kind.",
  parameters: { type: "OBJECT", properties: {
    kind: { type: "STRING", enum: Object.keys(KINDS), description: "What to read." },
    from: { type: "STRING", description: "First day, YYYY-MM-DD. Leave out for no limit." },
    to: { type: "STRING", description: "Last day, YYYY-MM-DD. Leave out for today." },
    search: { type: "STRING", description: "Only items with these words, for example a chapter or subject name." },
  }, required: ["kind"] },
}] };

/** Reads some keys of one person. The only way from this file to the database. */
export const reader = (userId) => async (keys) => {
  const docs = await getDb().collection("appdata").find({ userId, key: { $in: keys } }, { projection: { _id: 0, key: 1, value: 1 } }).toArray();
  return Object.fromEntries(docs.map((d) => [d.key, d.value]));
};

/** Pure: saved data → a short answer for the AI. */
export function look(kind, data, { from = "", to = "", search = "", user = null, now = Date.now() } = {}) {
  const a = ISO.test(from) ? from : "", b = ISO.test(to) ? to : "", words = s(search, 80).toLowerCase().split(" ").filter((w) => w.length > 1);
  const day = (t) => (Number(t) > 0 ? istDay(Number(t)) : ""), within = (d) => (!a || d >= a) && (!b || d <= b), has = (...t) => !words.length || words.some((w) => t.join(" ").toLowerCase().includes(w));
  const subj = new Map(list(data.subjects).map((x) => [String(x.id), s(x.name, 60)])), nameOf = (id) => subj.get(String(id)) || "No subject";
  if (kind === "account") return { name: s(user?.name, 80), email: s(user?.email, 120), member_since: user?.createdAt ? istDay(new Date(user.createdAt).getTime()) : "unknown", in_an_organisation: !!user?.orgId, two_step_login: !!(user?.twoStep?.on) };
  if (kind === "study_sessions") {
    const all = list(data.sessions).map((x) => ({ x, d: ISO.test(x.date) ? x.date : day(x.ts) })).filter(({ x, d }) => within(d) && has(nameOf(x.subjId), x.notes || "")).sort((p, q) => q.x.ts - p.x.ts);
    const sum = (f) => Object.fromEntries([...all.reduce((m, e) => m.set(f(e), (m.get(f(e)) || 0) + (Number(e.x.secs) || 0)), new Map())].map(([k, v]) => [k, mins(v)]));
    return { sessions: all.length, total_minutes: mins(all.reduce((n, { x }) => n + (Number(x.secs) || 0), 0)), minutes_by_subject: sum(({ x }) => nameOf(x.subjId)), minutes_by_day: Object.fromEntries(Object.entries(sum(({ d }) => d)).slice(0, 45)),
      latest: all.slice(0, 15).map(({ x, d }) => ({ day: d, time: new Date(Number(x.ts) + IST).toISOString().slice(11, 16), minutes: mins(x.secs), subject: nameOf(x.subjId), ...(x.notes ? { notes: s(x.notes, 160) } : {}), ...(x.avgPosture != null ? { posture: x.avgPosture } : {}), ...(x.avgFocus != null ? { facing_screen: x.avgFocus } : {}) })) };
  }
  if (kind === "tasks") {
    const all = list(data.tasks).filter((x) => has(x.text, nameOf(x.subjId))), out = (x) => ({ task: s(x.text, 160), priority: x.priority, ...(x.dueDate ? { due: x.dueDate, ...(x.dueDate < istDay(now) && !x.done ? { late: true } : {}) } : {}), ...(x.subjId ? { subject: nameOf(x.subjId) } : {}), ...(x.done && x.doneAt ? { finished: day(x.doneAt) } : {}) });
    const done = all.filter((x) => x.done && (!(a || b) || (x.doneAt && within(day(x.doneAt))))).sort((p, q) => (q.doneAt || 0) - (p.doneAt || 0)), open = all.filter((x) => !x.done);
    return { open_count: open.length, open: open.slice(0, 40).map(out), finished_count: done.length, finished: done.slice(0, 25).map(out) };
  }
  if (kind === "exams") return { exams: list(data.exams).filter((x) => has(x.name)).map((x) => ({ name: s(x.name, 90), date: x.date, days_left: Math.round((Date.parse(x.date) - Date.parse(istDay(now))) / DAY), topics: list(x.topics).length, done: list(x.topics).filter((t) => t.done).length, open_topics: list(x.topics).filter((t) => !t.done).slice(0, 40).map((t) => s(t.t, 90)) })) };
  if (kind === "practice_results") {
    const by = new Map(); for (const q of list(data.quiz_log)) { const t = q.lt || q.t; if (!within(day(t)) || !has(q.ch || "")) continue; const c = by.get(q.ch || "Other") || { answered: 0, right: 0, last: 0 }; c.answered++; if (q.last ?? q.ok) c.right++; c.last = Math.max(c.last, t || 0); by.set(q.ch || "Other", c); }
    return { chapters: [...by].map(([ch, c]) => ({ chapter: s(ch, 90), answered: c.answered, right: c.right, percent: Math.round((c.right / c.answered) * 100), last_practised: day(c.last) })).sort((p, q) => p.percent - q.percent).slice(0, 40) };
  }
  if (kind === "flashcards") {
    const all = list(data.cards).filter((c) => has(c.deck, c.front)), log = list(data.review_log).filter((r) => within(day(r.t)));
    return { cards: all.length, due_now: all.filter((c) => Number(c.due) <= now).length, by_deck: Object.entries(count(all, (c) => s(c.deck, 60))).slice(0, 30).map(([deck, cards]) => ({ deck, cards })), hardest: all.filter((c) => c.lapses > 0).sort((p, q) => q.lapses - p.lapses).slice(0, 10).map((c) => ({ card: s(c.front, 140), forgotten: c.lapses })), reviews: log.length, answers: count(log, (r) => s(r.grade, 10)) };
  }
  if (kind === "chapter_notes") {
    const all = ["notes_student", "notes_office", "notes_meeting"].flatMap((k) => list(data[k])).filter((n) => n.result && within(day(Date.parse(n.createdAt) || n.id))).sort((p, q) => q.id - p.id);
    const text = (n) => `${n.result.title || ""} ${list(n.result.sections).map((x) => x.h).join(" ")}`, hit = words.length ? all.filter((n) => has(text(n))) : [];
    return { count: all.length, titles: all.slice(0, 30).map((n) => ({ title: s(n.result.title, 90), day: day(Date.parse(n.createdAt) || n.id) })), ...(hit[0] ? { opened: { title: s(hit[0].result.title, 90), ...(hit[0].result.summary ? { summary: s(hit[0].result.summary, 1200) } : {}), topics: list(hit[0].result.sections).slice(0, 16).map((x) => ({ topic: s(x.h, 90), points: list(x.points).slice(0, 14).map((p) => `${s(p.k, 60)}: ${s(p.t, 260)}`) })) } } : {}) };
  }
  if (kind === "voice_notes") {
    const all = list(data.round_notes).filter((n) => within(day(n.ts)) && has(n.notes?.title || "", list(n.notes?.sections).map((x) => `${x.h} ${(x.points || []).join(" ")}`).join(" "), nameOf(n.subjId))).sort((p, q) => q.ts - p.ts);
    return { count: all.length, notes: all.slice(0, 8).map((n) => ({ title: s(n.notes?.title, 90), day: day(n.ts), minutes: n.mins, subject: nameOf(n.subjId), points: list(n.notes?.sections).flatMap((x) => (Array.isArray(x.points) ? x.points : []).map((p) => `${s(x.h, 50)}: ${s(p, 240)}`)).slice(0, 14) })) };
  }
  if (kind === "distractions") { const all = list(data.distractions).filter((x) => within(day(x.ts))); return { count: all.length, by_type: count(all, (x) => s(x.type, 20)), by_day: Object.fromEntries(Object.entries(count(all, (x) => day(x.ts))).slice(-30)) }; }
  if (kind === "focus_tracker") { const all = list(data.tracker_log).filter((x) => within(day(x.ts))).sort((p, q) => q.ts - p.ts); return { sessions: all.length, latest: all.slice(0, 8).map((x) => ({ day: day(x.ts), time: new Date(Number(x.ts) + IST).toISOString().slice(11, 16), seconds_watched: x.secs, posture_percent: x.posture, facing_screen_percent: x.focus, focused_percent: x.kept ?? null, noticed: list(x.events).slice(0, 15).map((e) => ({ what: s(e.k, 12), time: new Date(Number(e.ts) + IST).toISOString().slice(11, 19), seconds: e.secs })) })) }; }
  if (kind === "goals_and_subjects") {
    const week = list(data.sessions).filter((x) => now - x.ts < 7 * DAY);
    return { daily_goal_hours: Number(data.daily_goal) || 4, weekly_goal_hours: Number(data.weekly_goal) || 20, minutes_today: mins(list(data.sessions).filter((x) => day(x.ts) === istDay(now)).reduce((n, x) => n + (Number(x.secs) || 0), 0)), minutes_last_7_days: mins(week.reduce((n, x) => n + (Number(x.secs) || 0), 0)), subjects: list(data.subjects).slice(0, 30).map((x) => ({ name: s(x.name, 60), target_hours: x.target })) };
  }
  return { error: "Unknown kind" };
}

/** Runs one call of the tool for this person. */
export async function readMyData(user, args = {}, read = reader(`acct:${user._id}`)) {
  const kind = String(args.kind || ""); if (!Object.hasOwn(KINDS, kind)) return { error: "Unknown kind" };
  const out = look(kind, KINDS[kind].length ? await read(KINDS[kind]) : {}, { from: String(args.from || ""), to: String(args.to || ""), search: String(args.search || ""), user });
  const text = JSON.stringify(out); return text.length <= MOST ? out : { cut: true, data: text.slice(0, MOST) };
}

/** The AI asks for data, gets it, and answers. At most three rounds of looking up. */
export async function answerWithData(gen, { contents, config }, user, read) {
  const talk = [...contents], seen = [];
  for (let i = 0; i < 3; i++) {
    const r = await gen({ contents: talk, config: { ...config, tools: [TOOL], ...(i === 2 ? { toolConfig: { functionCallingConfig: { mode: "NONE" } } } : {}) } });
    const calls = (r.functionCalls || []).slice(0, 5); if (!calls.length) return { text: r.text || "", seen };
    talk.push(r.candidates[0].content);                        // kept as it came: it carries the model's own signature
    const answers = await Promise.all(r.functionCalls.map(async (c, k) => { const found = k < 5 && c.name === "read_my_data" ? await readMyData(user, c.args, read).catch((e) => { console.error("[arkmaester] read_my_data:", e.message); return { error: "Could not be read right now" }; }) : { error: "Not available" }; if (!found.error) seen.push(c.args.kind); return { functionResponse: { ...(c.id ? { id: c.id } : {}), name: c.name, response: { result: found } } }; }));
    talk.push({ role: "user", parts: answers });
  }
  return { text: "", seen };
}
