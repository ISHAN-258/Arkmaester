// Free AIs for short text questions, one after the other, so that no single free limit carries everything.
// Each one is used only when its key is set in Vercel. An AI that says "too many" rests for a while and the next one answers.
import { GoogleGenAI } from "@google/genai";
import { generate } from "./gemini.js";

const env = (k) => (process.env[k] || "").trim(), names = (k, d) => (env(k) || d).split(",").map((s) => s.trim()).filter(Boolean);
/** Every model has a daily limit of its own. */
export function helpers() {
  const l = [];
  if (env("GROQ_API_KEY")) for (const model of names("GROQ_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b")) l.push({ by: "groq", model, url: "https://api.groq.com/openai/v1/chat/completions", key: env("GROQ_API_KEY") });
  if (env("CLOUDFLARE_API_TOKEN") && /^[a-f0-9]{32}$/i.test(env("CLOUDFLARE_ACCOUNT_ID"))) for (const model of names("CLOUDFLARE_MODELS", "@cf/openai/gpt-oss-120b")) l.push({ by: "cloudflare", model, url: `https://api.cloudflare.com/client/v4/accounts/${env("CLOUDFLARE_ACCOUNT_ID")}/ai/v1/chat/completions`, key: env("CLOUDFLARE_API_TOKEN") });
  if (env("OPENROUTER_API_KEY")) for (const model of names("OPENROUTER_MODELS", "openrouter/free")) l.push({ by: "openrouter", model, url: "https://openrouter.ai/api/v1/chat/completions", key: env("OPENROUTER_API_KEY") });
  return l;
}
const rest = new Map();
export const _rested = () => rest.clear();

async function one(h, { system, text, max, ms, get }) {
  const ask = (extra) => get(h.url, { method: "POST", signal: AbortSignal.timeout(ms), headers: { "Content-Type": "application/json", Authorization: `Bearer ${h.key}` },
    body: JSON.stringify({ model: h.model, temperature: 0, max_tokens: max, messages: [{ role: "system", content: system }, { role: "user", content: text }], ...extra }) });
  let r = await ask({ response_format: { type: "json_object" }, ...(/gpt-oss/.test(h.model) ? { reasoning_effort: "low" } : {}) });
  if (r.status === 400) r = await ask({});                                       // this model does not know one of the two settings
  if (!r.ok) throw Object.assign(new Error(`${h.by} ${r.status}`), { status: r.status, wait: Number(r.headers.get("retry-after")) || 0 });
  return String((await r.json())?.choices?.[0]?.message?.content || "");
}

/**
 * Asks until `read` accepts an answer (it returns null for an unusable one). Google comes last and only if `google` allows it,
 * because chat, notes and the planner live from its limit. Returns { value, by }.
 */
export async function askAny({ system, text, max = 3000 }, read, { get = fetch, google = async () => true, ai, budgetMs = 40_000 } = {}) {
  const end = Date.now() + budgetMs; let last;
  for (const h of helpers()) {
    const id = `${h.by}:${h.model}`, left = end - Date.now();
    if ((rest.get(id) || 0) > Date.now() || left < 12_000) continue;
    try { const value = read(await one(h, { system, text, max, ms: Math.min(12_000, left), get })); if (value) return { value, by: h.by, model: h.model }; }
    catch (e) { last = e; console.warn(`[arkmaester] ${id}: ${e.status || e.name}`); rest.set(id, Date.now() + Math.min(36e5, e.status === 429 ? Math.max(60, e.wait || 600) * 1000 : [401, 403, 404].includes(e.status) ? 36e5 : 60e3)); }
  }
  if ((ai || env("GEMINI_API_KEY")) && (await google())) {
    const r = await generate(ai || new GoogleGenAI({ apiKey: env("GEMINI_API_KEY") }), { contents: [{ role: "user", parts: [{ text }] }], config: { systemInstruction: system, responseMimeType: "application/json", temperature: 0, maxOutputTokens: max, thinkingConfig: { thinkingLevel: "LOW" } } }, { waits: [800], budgetMs: Math.max(8000, Math.min(20_000, end - Date.now())) });
    const value = read(r.text); if (value) return { value, by: "google" };
  }
  throw Object.assign(new Error("The AI could not check this right now."), { status: 503, cause: last });
}
