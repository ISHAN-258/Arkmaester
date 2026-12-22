// Gemini calls with retry + fallback. Google sometimes answers 503
// "model is experiencing high demand" (or 429 rate limit). We wait a moment
// and retry, then try backup models, before giving up with a friendly message.
const PRIMARY = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const BACKUPS = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.5-flash,gemini-3-flash,gemini-3-flash-lite")
  .split(",").map((s) => s.trim()).filter(Boolean);
export const MODELS = [...new Set([PRIMARY, ...BACKUPS])];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const statusOf = (e) => Number(e?.status || e?.code || e?.error?.code || /"code":\s*(\d{3})/.exec(String(e?.message))?.[1] || 0);
const busy = (s) => s === 503 || s === 429 || s === 500 || s === 504;

export async function generate(ai, params, { waits = [1200, 2500] } = {}) {
  let lastErr;
  for (const model of MODELS) {
    for (let attempt = 0; attempt <= waits.length; attempt++) {
      try {
        return await ai.models.generateContent({ ...params, model });
      } catch (e) {
        lastErr = e;
        const s = statusOf(e);
        if (s === 404 || s === 400 && /model/i.test(String(e?.message))) break; // model not available: next one
        if (!busy(s)) throw e;                                                    // real error: stop
        if (attempt < waits.length) await sleep(waits[attempt]);
      }
    }
  }
  throw friendly(lastErr);
}

export function friendly(e) {
  const s = statusOf(e);
  const err = new Error(
    s === 429 ? "Too many AI requests right now. Please wait a minute and try again."
    : busy(s) ? "The AI is very busy right now (Google's servers are overloaded). Please try again in a minute."
    : "The AI could not answer right now. Please try again."
  );
  err.status = s === 429 ? 429 : 503;
  return err;
}
