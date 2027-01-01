// Gemini calls with retry + fallback. Google sometimes answers 503
// "model is experiencing high demand" (or 429 rate limit). We wait a moment
// and retry, then try backup models, before giving up with a friendly message.
const PRIMARY = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const BACKUPS = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.1-flash-lite,gemini-3.6-flash,gemini-3.5-flash")
  .split(",").map((s) => s.trim()).filter(Boolean);
// How long the model may think before it answers notes, questions and chat. Thinking is paid like answer text. LOW or MEDIUM brings it back.
export const THINK = (process.env.GEMINI_THINKING || "MINIMAL").trim().toUpperCase();
export const MODELS = [...new Set([PRIMARY, ...BACKUPS])];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const statusOf = (e) => Number(e?.status || e?.code || e?.error?.code || /"code":\s*(\d{3})/.exec(String(e?.message))?.[1] || 0);
const busy = (s) => s === 503 || s === 429 || s === 500 || s === 504;

// budgetMs: total time we may spend, so we always answer before Vercel's
// function limit cuts us off with a bare 504.
export async function generate(ai, params, { waits = [1200, 2500], budgetMs = 50_000 } = {}) {
  // stream: keep what has arrived, so a long answer that runs out of time is still useful
  const { stream, ...ask } = params; params = ask;
  let lastErr;
  const end = Date.now() + budgetMs;
  const left = () => end - Date.now();
  for (const model of MODELS) {
    for (let attempt = 0; attempt <= waits.length; attempt++) {
      if (left() < 4000) throw friendly(lastErr || Object.assign(new Error("timeout"), { status: 504 }));
      try {
        let text = "", reason = "";
        const config = { ...(params.config || {}), abortSignal: AbortSignal.timeout(left()) };
        if (!stream) return await ai.models.generateContent({ ...params, config, model });
        try {
          for await (const chunk of await ai.models.generateContentStream({ ...params, config, model })) { text += chunk.text || ""; reason = chunk.candidates?.[0]?.finishReason || reason; }
          return { text, reason };
        } catch (e) { if (text.length > 1200) return { text, reason: e?.name || "error" }; throw e; }
      } catch (e) {
        lastErr = e;
        // A model that does not accept the thinking setting: same model again without it
        if (statusOf(e) === 400 && /think/i.test(String(e?.message)) && params.config?.thinkingConfig) {
          params = { ...params, config: { ...params.config, thinkingConfig: undefined } };
          attempt--; continue;
        }
        if (e?.name === "AbortError" || e?.name === "TimeoutError") throw friendly(Object.assign(e, { status: 504 }));
        const s = statusOf(e);
        if (s === 404 || s === 400 && /model/i.test(String(e?.message))) break; // model not available: next one
        if (!busy(s)) throw e;                                                    // real error: stop
        if (attempt < waits.length && left() > waits[attempt] + 4000) await sleep(waits[attempt]);
      }
    }
  }
  throw friendly(lastErr);
}

export function friendly(e) {
  const s = statusOf(e);
  const err = new Error(
    s === 429 ? "Too many AI requests right now. Please wait a minute and try again."
    : s === 504 ? "The AI took too long to answer. Try again, or use a shorter PDF / fewer pages."
    : busy(s) ? "The AI is very busy right now (Google's servers are overloaded). Please try again in a minute."
    : "The AI could not answer right now. Please try again."
  );
  err.status = s === 429 ? 429 : 503;
  return err;
}
