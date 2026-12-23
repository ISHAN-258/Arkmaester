import { describe, it, expect } from "vitest";
import { cleanTasks, planTasks, buildPrompt } from "../../server/routes/plan.js";
import { planVoiceTasks, joinFinals, dueLabel } from "../utils/voicePlan.js";

const T = "2026-12-23";
describe("voice plan: server", () => {
  it("orders by priority and keeps the AI's order inside a level", () => {
    const out = cleanTasks('```json\n{"tasks":[{"title":"Buy shoes","priority":"low"},{"title":"Submit DBMS file","priority":"HIGH","dueDate":"2026-12-24","minutes":60,"subject":"dbms"},{"title":"Call mom","priority":"?"},{"title":"Revise OS","priority":"high"}]}\n```', { today: T, subjects: ["DBMS"] });
    expect(out.map((t) => t.title)).toEqual(["Submit DBMS file", "Revise OS", "Call mom", "Buy shoes"]);
    expect(out[0]).toMatchObject({ subject: "DBMS", dueDate: "2026-12-24", minutes: 60 });
    expect(out[2].priority).toBe("medium");
  });
  it("drops empty and repeated tasks, bad dates and unknown subjects", () => {
    const out = cleanTasks({ tasks: [{ title: " " }, { title: "A", dueDate: "2020-01-01", subject: "X", minutes: 9999 }, { title: "a" }] }, { today: T });
    expect(out).toEqual([{ title: "A", priority: "medium", reason: "", dueDate: "", minutes: 240, subject: "" }]);
    expect(() => cleanTasks("sorry")).toThrow();
  });
  it("sends student or office rules, the date and the subjects", async () => {
    let p; const ai = { models: { generateContent: async (x) => { p = x; return { text: '{"tasks":[{"title":"Pay fees","priority":"high"}]}' }; } } };
    expect(await planTasks(ai, { text: "fees bharna hai", today: T, subjects: ["DBMS"] })).toHaveLength(1);
    expect(p.config.systemInstruction).toMatch(/student[\s\S]*2026-12-23 \(Wednesday\)[\s\S]*DBMS/);
    expect(buildPrompt({ mode: "office", today: T, subjects: [] })).toMatch(/works in an office/);
  });
});

describe("voice plan: browser", () => {
  const subjects = [{ id: 7, name: "DBMS" }];
  it("turns the AI answer into board tasks", async () => {
    const f = async () => ({ ok: true, json: async () => ({ tasks: [{ title: "Submit file", priority: "high", reason: "Kal deadline hai", dueDate: "2026-12-24", minutes: 45, subject: "DBMS" }] }) });
    const r = await planVoiceTasks("x", subjects, f);
    expect(r.ai).toBe(true);
    expect(r.tasks[0]).toMatchObject({ text: "Submit file", priority: "high", subjId: 7, estimatedMins: 45, dueDate: "2026-12-24" });
  });
  it("falls back to simple rules when the AI is down, Hindi included", async () => {
    const r = await planVoiceTasks("मार्केट जाना है और urgent असाइनमेंट जमा करना है", subjects, async () => ({ ok: false, status: 503 }));
    expect(r.ai).toBe(false);
    expect(r.tasks).toHaveLength(2);
    expect(r.tasks[0].priority).toBe("high");
  });
  it("removes the repeats Android Chrome adds", () => {
    expect(joinFinals(["call", "call mom", "call mom today", "buy milk"])).toBe("call mom today buy milk");
  });
  it("labels due dates", () => {
    const now = new Date(2026, 11, 23);
    expect([dueLabel("2026-12-23", now), dueLabel("2026-12-24", now), dueLabel("", now)]).toEqual(["Today", "Tomorrow", ""]);
  });
});
