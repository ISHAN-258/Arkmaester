// Temporary: measures how many tokens each feature really uses on each Gemini model. Made-up input, nothing is stored.
import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { generate } from "../gemini.js";
import { hit } from "../security.js";
import { GUARD, LOOKUP } from "./chat.js";
import { planTasks } from "./plan.js";
import { moreQuestions, studyMaterial, buildPrompt } from "./study.js";
import { arrange, hear } from "./round.js";
import { PROMPT, SAMPLE, rowsText } from "./track.js";
import { answerWithData } from "../mydata.js";

const router = Router();
const OK = /^gemini-[a-z0-9.-]{3,40}$/;
function counting(real, model, log, think) {
  const low = (p) => (think && p.config?.thinkingConfig ? { ...p, config: { ...p.config, thinkingConfig: { thinkingLevel: think } } } : p);
  const note = (u, t) => u && log.push({ in: u.promptTokenCount || 0, audio: u.promptTokensDetails?.find((d) => d.modality === "AUDIO")?.tokenCount || 0, image: u.promptTokensDetails?.find((d) => d.modality === "IMAGE")?.tokenCount || 0, tool: u.toolUsePromptTokenCount || 0, cached: u.cachedContentTokenCount || 0, think: u.thoughtsTokenCount || 0, out: u.candidatesTokenCount || 0, ms: Date.now() - t });
  return { models: {
    generateContent: async (p) => { const t = Date.now(), r = await real.models.generateContent({ ...low(p), model }); note(r.usageMetadata, t); return r; },
    generateContentStream: async function (p) { const t = Date.now(), s = await real.models.generateContentStream({ ...low(p), model }); return (async function* () { let u; for await (const c of s) { u = c.usageMetadata || u; yield c; } note(u, t); })(); },
  } };
}
const text = (t) => [{ role: "user", parts: [{ text: t }] }];
const chatConfig = { systemInstruction: `${GUARD}\n\nToday is 2027-01-01 (Friday) in India.`, maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "LOW" } };
const opts = { waits: [3000], budgetMs: 55_000 };
const RUN = {
  plan: (ai, b) => planTasks(ai, { text: b.text, today: "2027-01-01", mode: "student", subjects: ["DBMS", "Operating Systems", "Maths", "Java"] }, opts),
  chat: async (ai, b) => { const contents = []; for (const q of b.turns.slice(0, 8)) { contents.push({ role: "user", parts: [{ text: q }] }); if (contents.length === 1) contents[0].parts.unshift({ text: b.page || "" }); const r = await generate(ai, { contents: structuredClone(contents), config: chatConfig }, opts); contents.push({ role: "model", parts: [{ text: r.text || "" }] }); } return contents.length; },
  mydata: (ai, b) => answerWithData((p) => generate(ai, p, opts), { contents: text(b.text), config: { ...chatConfig, systemInstruction: `${chatConfig.systemInstruction}\n\n${LOOKUP}` } }, { _id: "demo" }, async () => b.data),
  photo: (ai, b) => generate(ai, { contents: [{ role: "user", parts: [{ text: b.text }, { inlineData: { mimeType: "image/jpeg", data: b.data } }] }], config: chatConfig }, opts),
  study: async (ai, b) => { const r = await studyMaterial(ai, { files: [], text: b.text, lang: "en" }, 100_000); return { sections: r.sections.length, points: r.sections.reduce((a, s) => a + s.points.length, 0), questions: r.questions.length, missing: r.missing }; },
  more: async (ai, b) => (await moreQuestions(ai, { files: [], text: b.text, lang: "en", asked: b.asked || [] }, 80_000)).questions.length,
  document: async (ai, b) => (await generate(ai, { stream: true, contents: [{ role: "user", parts: [{ text: b.text }, { text: buildPrompt("material", "office", "en") }] }], config: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "LOW" }, maxOutputTokens: 32_000 } }, opts)).text.length,
  meeting: async (ai, b) => (await generate(ai, { stream: true, contents: [{ role: "user", parts: [{ inlineData: { mimeType: "audio/webm", data: b.data } }, { text: buildPrompt("meeting", "office", "en") }] }], config: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "LOW" }, maxOutputTokens: 32_000 } }, opts)).text.length,
  hear: async (ai, b) => (await hear(ai, { mime: "audio/webm", data: b.data }, opts)).length,
  arrange: async (ai, b) => (await arrange(ai, { words: b.text, lang: "en", subject: "", mins: 25 }, opts)).sections.length,
  track: async (ai, b) => { const all = SAMPLE.flatMap(([, r]) => r), rows = Array.from({ length: 30 }, (_, i) => all[i % all.length]); return (await generate(ai, { contents: text(rowsText(rows)), config: { systemInstruction: PROMPT, responseMimeType: "application/json", temperature: 0, maxOutputTokens: 3000, thinkingConfig: { thinkingLevel: "LOW" } } }, opts)).text.length; },
};
router.get("/models", async (_q, res, next) => { try { if (await hit("tok-list", "all", 10, 864e5)) return res.sendStatus(429); const l = []; for await (const m of await new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }).models.list()) l.push(m.name.replace("models/", "")); res.json(l); } catch (e) { next(e); } });
router.post("/:what", async (req, res) => {
  const run = RUN[req.params.what], model = String(req.body?.model || ""), log = [], t = Date.now();
  if (!run || !OK.test(model)) return res.status(400).json({ error: "bad" });
  if (await hit("tok-probe", "all", 260, 864e5)) return res.status(429).json({ error: "enough" });
  try { const made = await run(counting(new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }), model, log, ["MINIMAL", "LOW"].includes(req.body.think) ? req.body.think : ""), req.body); res.json({ what: req.params.what, model, made: typeof made === "object" ? made?.text ? made.text.length : made?.sections ? made : Array.isArray(made) ? made.length : null : made, calls: log, ms: Date.now() - t }); }
  catch (e) { res.json({ what: req.params.what, model, failed: e.status || e.name, why: String(e.message).slice(0, 120), calls: log, ms: Date.now() - t }); }
});
export default router;
