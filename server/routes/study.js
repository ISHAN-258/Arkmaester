import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { generate, MODELS, THINK } from "../gemini.js";
import { parseJson } from "../json.js";
import { answerWithData } from "../mydata.js";
import { FREE } from "../free.js";
import { daily, whose } from "../whose.js";

// AI engine shared by both modes:
//   kind "material" + mode "student" → Study AI. Several small requests at the same time (see studyMaterial):
//     detailed notes per part of the chapter, and key terms with 10 questions. The mind map is not asked
//     for at all: src/utils/mindmap.js builds it from the notes, so it always matches them.
//   kind "material" + mode "office"  → Document Reader (summary, key points, action items)
//   kind "meeting"  (office)         → Meeting to Tasks (tasks with owner + deadline)
// The user never writes a prompt: ARKMaester writes it for them.

const router = Router();
const MAX_TOTAL_B64 = 4_200_000; // Vercel request cap is ~4.5 MB
const MAX_TEXT = 80_000; // extracted PDF text arrives as Markdown; 20 full pages are about 60,000
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|audio\/(mpeg|mp3|mp4|m4a|x-m4a|wav|webm|ogg|aac))$/;

const LANG = {
  hi: "Write every text value in simple Hindi (Devanagari). Keep technical terms, formulas and names as they are, adding the English term in brackets where it helps.",
  en: "Write every text value in simple, clear English for an Indian student or office worker.",
  hinglish: "Write every text value in easy Hinglish (Hindi in Latin script mixed with English), the way Indian students talk.",
};

const SCHEMAS = {
  office: `{
  "title": "document title",
  "doc_type": "contract / report / tender / letter / other",
  "summary": "4 to 6 sentence plain summary",
  "key_points": ["6 to 12 key points"],
  "important_dates": [ { "date": "as written", "what": "what happens" } ],
  "action_items": [ { "task": "what to do", "owner": "who, if stated, else empty", "deadline": "if stated, else empty" } ],
  "risks": ["clauses, penalties or red flags to check"],
  "weak_pages": [ { "page": 1, "reason": "why this page could not be read well" } ]
}`,
  meeting: `{
  "title": "short meeting title",
  "summary": "3 to 5 sentence summary",
  "decisions": ["decisions taken"],
  "tasks": [ { "task": "clear action", "owner": "person's name if said, else empty", "deadline": "date/day if said, else empty", "priority": "high | medium | low" } ],
  "open_questions": ["things left unclear"]
}
Rules: every task must start with a verb. Never invent owners or deadlines that were not said.`,
};

const HONEST = "Use ONLY what is in the material; do not add outside facts. If a page is blurry, cut off or unreadable, do NOT guess its content: list it in weak_pages.";

function buildPrompt(kind, mode, lang) {
  const which = kind === "meeting" ? "meeting" : "office";
  const intro = {
    office:
      "You are ARKMaester's Document Reader for small Indian offices. Read EVERY page of the attached document and extract what a busy owner or employee needs.",
    meeting:
      "You are ARKMaester's Meeting-to-Tasks assistant. From the meeting recording or notes, extract what was decided and who must do what by when.",
  }[which];
  return `${intro}
${LANG[lang] || LANG.en}
${HONEST}
Return ONLY valid JSON in exactly this shape:
${SCHEMAS[which]}`;
}

// ── study material ──
const S = { type: "STRING" }, list = (items, least) => ({ type: "ARRAY", items, ...(least ? { minItems: String(least) } : {}) }), obj = (properties, required = Object.keys(properties)) => ({ type: "OBJECT", properties, required, propertyOrdering: Object.keys(properties) });
const NOTES = obj({
  title: S, subject: S,
  sections: list(obj({ h: S, about: S, points: list(obj({ k: S, t: S, sub: list(S) }, ["k", "t"]), 3), formulas: list(S), example: S }, ["h", "about", "points"])),
  weak_pages: list(obj({ page: { type: "INTEGER" }, reason: S })),
}, ["title", "subject", "sections"]);
const PRACTICE = obj({
  key_terms: list(obj({ term: S, meaning: S }), 8),
  questions: list(obj({ q: S, options: list(S, 4), answer: { type: "INTEGER" }, explain: S }), 10),
});

/** The headings the PDF itself has (our PDF reader marks big text with ##). They guide the AI, so sections are real topics. */
export function headings(text) {
  const seen = new Set(), out = [];
  for (const m of text.matchAll(/^#{2,4} +(.{3,90})$/gm)) {
    const h = m[1].replace(/\s+/g, " ").trim(), key = h.toLowerCase();
    if (!seen.has(key) && /\p{L}{3}/u.test(h)) { seen.add(key); out.push(h); }
  }
  return out.slice(0, 40);
}

/** Cut a long chapter into parts at a heading, page or paragraph, so every part gets notes of its own. */
export function splitText(text, size = 16_000, most = 4) {
  const n = Math.min(most, Math.max(1, Math.ceil(text.length / size))), out = [];
  let from = 0;
  for (let i = n; i > 1; i--) {
    const aim = from + Math.round((text.length - from) / i), lo = aim - 2500, near = text.slice(lo, aim + 2500);
    let cut = -1;
    for (const mark of ["\n## ", "\n<!-- page", "\n\n", "\n", ". "]) {
      let best = -1;
      for (let p = near.indexOf(mark); p !== -1; p = near.indexOf(mark, p + 1)) if (best === -1 || Math.abs(lo + p - aim) < Math.abs(lo + best - aim)) best = p;
      if (best !== -1) { cut = lo + best + 1; break; }
    }
    if (cut <= from) cut = aim;
    out.push(text.slice(from, cut)); from = cut;
  }
  out.push(text.slice(from));
  return out.map((p) => p.trim()).filter(Boolean);
}

export function notesPrompt(lang, { part = 1, parts = 1, heads = [] } = {}) {
  return `You write the revision notes a student studies from the night before an exam, so that the chapter does not have to be opened again. Read EVERY line of the material${parts > 1 ? ` (this is part ${part} of ${parts} of one chapter; cover only this part)` : ""}.
${LANG[lang] || LANG.en}
${HONEST}

sections: one for each real topic, in the order of the material, ${parts > 1 ? "2 to 6" : "3 to 8"} in all.${heads.length ? ` The material has these headings; use them where they are real topics and leave out page headers, exercises and book names: ${heads.join(" | ")}.` : ""}
For each section:
- h: the topic name, 1 to 6 words.
- about: 2 or 3 sentences that explain the topic in plain words.
- points: 4 to 10 points that together cover EVERY fact of the topic: definitions, units, reasons, steps, differences, conditions, dates, numbers, uses, exceptions. Give each separate idea its own point (a definition, a use and a comparison are three points). Before you finish, go through the material line by line: a fact that is in it and not in your notes is a mistake.
  - k: the name of the point in 1 to 5 words, as you would write it on a mind map. Never a full sentence, never "Introduction" or "Important point".
  - t: the full explanation, 2 to 4 sentences: what it is, why or how, and the example or number the material gives.
  - sub: only if the point has types, parts or steps: each one in 1 to 7 words. Otherwise leave it out.
- formulas: every formula or reaction of this topic, with the meaning of its symbols. Leave out if there are none.
- example: one worked example or real case from the material, with its steps. Leave out if there is none.
Do not repeat a point in two sections. title: the chapter name. subject: the school or college subject.`;
}
const practicePrompt = (lang) => `From this chapter make practice for a student.
${LANG[lang] || LANG.en}
${HONEST}
key_terms: 10 to 16 important words, each with a clear meaning in one or two sentences.
questions: exactly 10 multiple-choice questions from different parts of the chapter: 3 easy, 4 medium, 3 hard that need thinking. Each has 4 options with one right answer. answer is the 0-based position of the right option; spread the right answers over all positions. explain says in one or two sentences why it is right.`;

const MORE = obj({ questions: list(obj({ q: S, options: list(S, 4), answer: { type: "INTEGER" }, explain: S })) });
export const morePrompt = (lang, asked) => `A student has finished the practice questions of this chapter and wants new ones.
${LANG[lang] || LANG.en}
${HONEST}
questions: up to 10 NEW multiple-choice questions, a little harder than the ones already asked.
- First look for facts, reasons, steps, numbers, differences and examples of the chapter that the old questions do not touch, and ask about those. Cover different parts of the chapter.
- Prefer questions that make the student think: why, what happens if, which statement is wrong, compare two things, apply it to a small real case, a short calculation if the chapter has formulas. Not more than 2 plain definition questions.
- Never repeat an old question, not in other words and not turned around.
- Each has 4 options with exactly one right answer. The wrong options are mistakes a student really makes. Never "all of the above" or "none of these". answer is the 0-based position of the right option; spread the right answers over all positions. Before you write answer, check it against the chapter. explain says in one or two sentences why it is right.
- If the chapter does not have enough for 10 good ones, give fewer. An empty list is right when everything has been asked.

Already asked:
${asked.map((q, i) => `${i + 1}. ${q}`).join("\n") || "(none)"}`;

const words = (s) => new Set(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) || []);
/** The same question in nearly the same words. */
export function alike(a, b) {
  const x = words(a), y = words(b); if (!x.size || !y.size) return same(a) === same(b);
  let n = 0; for (const w of x) if (y.has(w)) n++;
  return n / (x.size + y.size - n) > 0.75;
}
export function onlyNew(list, asked) {
  const out = [];
  for (const q of list) if (![...asked, ...out.map((o) => o.q)].some((o) => alike(o, q.q))) out.push(q);
  return out.slice(0, 10);
}
export async function moreQuestions(ai, { files, text, lang, asked }, budgetMs) {
  const got = await ask(ai, [...files, ...(text ? [{ text: `Material (Markdown text of the chapter):\n${text}` }] : [])], morePrompt(lang, asked), MORE, budgetMs);
  return { questions: onlyNew(cleanPractice(got).questions, asked) };
}

const txt = (v, max = 1500) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const texts = (v, n, max) => (Array.isArray(v) ? v.map((x) => txt(x, max)).filter(Boolean).slice(0, n) : []);
const same = (v) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Put the parts together: clean, without empty or repeated topics. */
export function joinNotes(parts) {
  const out = [], at = new Map();
  for (const part of parts) for (const s of Array.isArray(part?.sections) ? part.sections : []) {
    const h = txt(s?.h, 90), points = (Array.isArray(s?.points) ? s.points : []).map((p) => ({ k: txt(p?.k, 70), t: txt(p?.t), sub: texts(p?.sub, 8, 90) })).filter((p) => p.t || p.sub.length).map((p) => ({ ...p, k: p.k || p.t.split(" ").slice(0, 5).join(" ") }));
    if (!h || !points.length) continue;
    const old = at.get(same(h));
    if (old) {
      const have = new Set(old.points.map((p) => same(p.k)));
      old.points.push(...points.filter((p) => !have.has(same(p.k)))); old.formulas = [...new Set([...old.formulas, ...texts(s.formulas, 12, 300)])]; old.example ||= txt(s.example, 1500);
    } else { const sec = { h, about: txt(s.about), points, formulas: texts(s.formulas, 12, 300), example: txt(s.example, 1500) }; at.set(same(h), sec); out.push(sec); }
  }
  return out;
}
export function cleanPractice(p) {
  return {
    key_terms: (Array.isArray(p?.key_terms) ? p.key_terms : []).map((t) => ({ term: txt(t?.term, 90), meaning: txt(t?.meaning, 500) })).filter((t) => t.term && t.meaning),
    questions: (Array.isArray(p?.questions) ? p.questions : []).map((q) => ({ q: txt(q?.q, 600), options: texts(q?.options, 6, 300), answer: Number(q?.answer), explain: txt(q?.explain, 600) }))
      .filter((q) => q.q && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length),
  };
}

/** One request. If the answer stops in the middle, it is asked once more and the longer one is used. */
const ask = async (ai, parts, prompt, schema, budgetMs, thinking = THINK) => {
  const end = Date.now() + budgetMs; let best = null, failed = null;
  for (let i = 0; i < 2 && (i === 0 || end - Date.now() > 15_000); i++) {
    const info = {};
    try {
      const r = await once(ai, parts, prompt, schema, end - Date.now(), thinking, i ? 0.6 : 0.3), data = parseJson(r.text, info);
      if (!best || r.text.length > best.size) best = { data, size: r.text.length };
      if (!info.cut) break;
      console.warn("[arkmaester] study answer cut:", r.reason, r.text.length);
    } catch (e) { failed = e; if (e.status !== 503 || /busy|many/.test(e.message)) break; }
  }
  if (!best) throw failed;
  return best.data;
};
const once = (ai, parts, prompt, schema, budgetMs, thinking, temperature) => generate(ai, {
    stream: true,
    contents: [{ role: "user", parts: [...parts, { text: prompt }] }],
    config: { responseMimeType: "application/json", ...(schema ? { responseSchema: schema } : {}), temperature, thinkingConfig: { thinkingLevel: thinking }, maxOutputTokens: 32_000 },
  }, { budgetMs });

/** Notes for each part and the practice questions, all at the same time. Whatever succeeds is returned. */
export async function studyMaterial(ai, { files, text, lang }, budgetMs) {
  const chunks = text ? splitText(text) : [""], doc = (t) => (t ? [{ text: `Material (Markdown text of the chapter):\n${t}` }] : []);
  const jobs = chunks.map((t, i) => ask(ai, [...(i === 0 ? files : []), ...doc(t)], notesPrompt(lang, { part: i + 1, parts: chunks.length, heads: headings(t) }), NOTES, budgetMs));
  jobs.push(ask(ai, [...files, ...doc(text.slice(0, 70_000))], practicePrompt(lang), PRACTICE, budgetMs));
  const done = await Promise.allSettled(jobs), practice = done.pop();
  const notes = done.filter((d) => d.status === "fulfilled").map((d) => d.value), sections = joinNotes(notes);
  for (const d of [...done, practice]) if (d.status === "rejected") console.error("[arkmaester] study part:", d.reason?.status || "", d.reason?.message);
  if (!sections.length) throw done.find((d) => d.status === "rejected")?.reason || Object.assign(new Error("No readable text was found. Upload a clearer PDF or photos."), { status: 422 });
  return {
    title: txt(notes[0]?.title, 140) || sections[0].h, subject: txt(notes[0]?.subject, 60), sections, ...cleanPractice(practice.value),
    weak_pages: notes.flatMap((n) => (Array.isArray(n.weak_pages) ? n.weak_pages : [])).slice(0, 20),
    missing: done.some((d) => d.status === "rejected"),
  };
}

/** GET /api/study/status — does each AI model answer right now? Only a word or a status code per model, asked at most once in 5 minutes. */
let seen = null;
router.get("/status", async (_req, res) => {
  if (!process.env.GEMINI_API_KEY) return res.json({ key: false });
  if (!seen || Date.now() - seen.at > 5 * 60e3) {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const one = async (model) => {
      const t = Date.now();
      try { await ai.models.generateContent({ model, contents: "Reply with: ok", config: { maxOutputTokens: 200, abortSignal: AbortSignal.timeout(15e3) } }); return `ok ${Date.now() - t} ms`; }
      catch (e) { const m = String(e?.message || ""); return `${e?.status || e?.name || "error"}${/API key/i.test(m) ? " key" : /quota|exhaust/i.test(m) ? ` quota${/PerDay/i.test(m) ? " per day" : ""}` : ""}`; }
    };
    // Ask with looking things up, on made-up data: does the whole way work with the real model?
    const lookup = async () => {
      const t = Date.now(), demo = { subjects: [{ id: 1, name: "DBMS" }], tasks: [{ id: 1, text: "Zebra worksheet", priority: "high", subjId: 1 }] };
      try {
        const r = await answerWithData((p) => generate(ai, p, { waits: [1000], budgetMs: 20_000 }), { contents: [{ role: "user", parts: [{ text: "Which tasks do I have open? Look them up." }] }], config: { maxOutputTokens: 1000, thinkingConfig: { thinkingLevel: THINK } } }, { _id: "demo" }, async () => demo);
        return `${r.seen.includes("tasks") && /zebra/i.test(r.text) ? "ok" : "wrong answer"} ${Date.now() - t} ms`;
      } catch (e) { return `${e?.status || e?.name || "error"}`; }
    };
    seen = { at: Date.now(), lookup: await lookup(), models: Object.fromEntries(await Promise.all(MODELS.map(async (m) => [m, await one(m)]))) };
  }
  res.json(seen);
});

/** Pages in what was sent: page marks in the text, photos, and pages of a PDF that came as it is. */
export function pagesOf(files, text) {
  const pdf = (d) => (Buffer.from(d, "base64").toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length || 1;
  return (String(text || "").match(/<!-- page \d+ -->/g) || []).length + files.reduce((n, f) => n + (/pdf/.test(f?.mime) ? pdf(String(f.data || "")) : /^image/.test(f?.mime) ? 1 : 0), 0);
}
/** GET /api/study/left — how many notes this person can still make today. */
router.get("/left", async (req, res, next) => { try { res.json({ left: await daily.left("notes", await whose(req), FREE.notes), of: FREE.notes, pages: FREE.pages }); } catch (e) { next(e); } });

/** POST /api/study — { kind, mode, lang, files:[{mime,data}], text } */
router.post("/", async (req, res, next) => {
  let taken = null;
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: "The AI is not set up yet." });

    const { kind = "material", mode = "student", lang = "en", files = [], text = "", want = "", asked = [] } = req.body || {};
    if (!["material", "meeting"].includes(kind)) return res.status(400).json({ error: "Unknown kind" });
    if (!Array.isArray(files) || files.length > FREE.pages) return res.status(400).json({ error: `Up to ${FREE.pages} pages at once.` });

    let total = 0;
    const parts = [];
    for (const f of files) {
      const mime = String(f?.mime || "").toLowerCase();
      const data = String(f?.data || "");
      if (!ALLOWED.test(mime)) return res.status(400).json({ error: `File type not supported: ${mime || "unknown"}` });
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return res.status(400).json({ error: "A file could not be read." });
      total += data.length;
      parts.push({ inlineData: { mimeType: mime, data } });
    }
    if (total > MAX_TOTAL_B64) return res.status(413).json({ error: "Files too large — keep the upload under about 3 MB." });
    const cleanText = String(text || "").slice(0, MAX_TEXT).trim();
    if (!parts.length && !cleanText) return res.status(400).json({ error: "Upload a file or paste some text." });

    if (kind === "material" && pagesOf(files, text) > FREE.pages) return res.status(413).json({ error: `Up to ${FREE.pages} pages at once. Split the PDF and make notes of one part at a time.` });

    // The free plan: so many a day. A try that fails is given back below.
    const [name, most, full] = want === "questions" ? ["more", FREE.more, `You got more questions ${FREE.more} times today. More tomorrow. Until then, practise the old ones in Flashcards.`] : ["notes", FREE.notes, `You made ${FREE.notes} sets of notes today, that is the free limit. You can make new ones after midnight.`];
    const key = await whose(req), left = await daily.take(name, key, most);
    if (left < 0) return res.status(429).json({ error: full, left: 0, limit: true });
    taken = [name, key];

    const ai = new GoogleGenAI({ apiKey });
    const BUDGET = 52_000; // answer before even a 60 s platform limit (vercel.json asks for 120 s)
    const result = want === "questions"
      ? await moreQuestions(ai, { files: parts, text: cleanText, lang, asked: texts(asked, 60, 300) }, BUDGET)
      : kind === "material" && mode !== "office"
      ? await studyMaterial(ai, { files: parts, text: cleanText, lang }, BUDGET)
      : await ask(ai, [...parts, ...(cleanText ? [{ text: `Material (Markdown text taken from the uploaded files and/or pasted by the user):\n${cleanText}` }] : [])], buildPrompt(kind, mode, lang), null, BUDGET);
    taken = null; res.json({ kind, mode, lang, result, createdAt: new Date().toISOString(), ...(name === "notes" ? { left } : {}) });
  } catch (err) {
    if (taken) await daily.back(...taken);
    next(err);
  }
});

export default router;
export { buildPrompt };
