import { describe, it, expect } from "vitest";
import { generate, MODELS } from "../../server/gemini.js";

const busyErr = () => Object.assign(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}'), { status: 503 });
const fake = (plan) => { const calls = []; return { calls, models: { generateContent: async (p) => { calls.push(p.model); const r = plan(calls.length, p.model); if (r instanceof Error) throw r; return r; } } }; };

describe("gemini retry + fallback", () => {
  it("retries after a 503 and succeeds", async () => {
    const ai = fake((n) => (n === 1 ? busyErr() : { text: "hi" }));
    expect((await generate(ai, {}, { waits: [1] })).text).toBe("hi");
    expect(ai.calls).toEqual([MODELS[0], MODELS[0]]);
  });
  it("moves to a backup model when the main one stays busy", async () => {
    const ai = fake((_n, m) => (m === MODELS[0] ? busyErr() : { text: "backup" }));
    expect((await generate(ai, {}, { waits: [1] })).text).toBe("backup");
    expect(ai.calls[2]).toBe(MODELS[1]);
  });
  it("gives a friendly 503 when every model is busy", async () => {
    const ai = fake(() => busyErr());
    await expect(generate(ai, {}, { waits: [] })).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/busy/) });
  });
});

describe("thinking setting fallback", () => {
  it("drops thinkingConfig if a model rejects it", async () => {
    const seen = [];
    const ai = { models: { generateContent: async (p) => { seen.push(!!p.config.thinkingConfig); if (p.config.thinkingConfig) throw Object.assign(new Error("thinking_level is not supported"), { status: 400 }); return { text: "ok" }; } } };
    expect((await generate(ai, { config: { thinkingConfig: { thinkingLevel: "LOW" } } })).text).toBe("ok");
    expect(seen).toEqual([true, false]);
  });
});
