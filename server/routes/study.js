import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { generate, MODELS } from "../gemini.js";

// AI engine shared by both modes:
//   kind "material" + mode "student" → Study Material Engine (notes, mind map, terms, 10 questions)
//   kind "material" + mode "office"  → Document Reader (summary, key points, action items)
//   kind "meeting"  (office)         → Meeting to Tasks (tasks with owner + deadline)
// The user never writes a prompt: ARKMaester writes it for them.

const router = Router();
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const MAX_FILES = 10;
const MAX_TOTAL_B64 = 4_200_000; // Vercel request cap is ~4.5 MB
const MAX_TEXT = 120_000; // extracted PDF text arrives as Markdown
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|audio\/(mpeg|mp3|mp4|m4a|x-m4a|wav|webm|ogg|aac))$/;

const LANG = {
  hi: "Write every text value in simple Hindi (Devanagari). Keep technical terms, formulas and names as they are, adding the English term in brackets where it helps.",
  en: "Write every text value in simple, clear English for an Indian student or office worker.",
  hinglish: "Write every text value in easy Hinglish (Hindi in Latin script mixed with English), the way Indian students talk.",
};

const SCHEMAS = {
  student: `{
  "title": "chapter title",
  "subject": "subject name",
  "notes": ["8 to 14 short exam-ready bullet notes, most important first"],
  "mindmap": { "center": "main topic", "branches": [ { "label": "sub-topic", "children": ["2 to 4 short points"] } ] },
  "key_terms": [ { "term": "word", "meaning": "one-line meaning" } ],
  "questions": [ { "q": "question", "options": ["A","B","C","D"], "answer": 0, "explain": "one line why" } ],
  "weak_pages": [ { "page": 1, "reason": "why this page could not be read well" } ]
}
Rules: 4 to 6 mindmap branches. 6 to 10 key_terms. Exactly 10 questions, mixed easy/medium/hard, "answer" is the 0-based index of the correct option.`,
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

function buildPrompt(kind, mode, lang) {
  const which = kind === "meeting" ? "meeting" : mode === "office" ? "office" : "student";
  const intro = {
    student:
      "You are ARKMaester's Study Material Engine. Read EVERY page of the attached chapter (PDF, photos of pages, or its text given as Markdown) carefully and turn it into study material for a school/college/coaching student.",
    office:
      "You are ARKMaester's Document Reader for small Indian offices. Read EVERY page of the attached document and extract what a busy owner or employee needs.",
    meeting:
      "You are ARKMaester's Meeting-to-Tasks assistant. From the meeting recording or notes, extract what was decided and who must do what by when.",
  }[which];
  return `${intro}
${LANG[lang] || LANG.en}
Use ONLY what is in the material; do not add outside facts. If a page is blurry, cut off or unreadable, do NOT guess its content: list it in weak_pages.
Return ONLY valid JSON in exactly this shape:
${SCHEMAS[which]}`;
}

function extractJson(text) {
  const t = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a !== -1 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("AI did not return JSON");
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
    seen = { at: Date.now(), models: Object.fromEntries(await Promise.all(MODELS.map(async (m) => [m, await one(m)]))) };
  }
  res.json(seen);
});

/** POST /api/study — { kind, mode, lang, files:[{mime,data}], text } */
router.post("/", async (req, res, next) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: "The AI is not set up yet." });

    const { kind = "material", mode = "student", lang = "en", files = [], text = "" } = req.body || {};
    if (!["material", "meeting"].includes(kind)) return res.status(400).json({ error: "Unknown kind" });
    if (!Array.isArray(files) || files.length > MAX_FILES) return res.status(400).json({ error: `Up to ${MAX_FILES} files` });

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
    if (cleanText) parts.push({ text: `Material (Markdown text taken from the uploaded files and/or pasted by the user):\n${cleanText}` });

    const ai = new GoogleGenAI({ apiKey });
    const prompt = buildPrompt(kind, mode, lang);
    let result = null, lastErr = null;
    const started = Date.now();
    const BUDGET = 52_000; // answer before even a 60 s platform limit (vercel.json asks for 120 s)
    // Retry once if the model returns something that is not valid JSON
    for (let attempt = 0; attempt < 2 && !result; attempt++) {
      const remaining = BUDGET - (Date.now() - started);
      if (attempt && remaining < 20_000) break; // no time for a second try
      try {
        const response = await generate(ai, {
          contents: [{ role: "user", parts: [...parts, { text: prompt }] }],
          config: {
            responseMimeType: "application/json",
            temperature: attempt ? 0.2 : 0.5,
            // Gemini 3 thinks hard by default, which made big chapters take over a
            // minute (Vercel then answered 504). Notes don't need deep reasoning.
            thinkingConfig: { thinkingLevel: "LOW" },
            maxOutputTokens: 8192,
          },
        }, { budgetMs: Math.max(5000, BUDGET - (Date.now() - started)) });
        result = extractJson(response.text);
      } catch (e) {
        lastErr = e;
        if ([503, 504, 429].includes(e.status)) break;
      }
    }
    if (!result) throw lastErr || new Error("No result");
    res.json({ kind, mode, lang, result, createdAt: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

export default router;
export { buildPrompt, extractJson };
