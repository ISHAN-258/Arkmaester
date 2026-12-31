// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KINDS, TOOL, answerWithData, look, readMyData } from "../../server/mydata.js";

const now = Date.parse("2026-12-31T06:00:00Z"), H = 36e5;
const data = {
  subjects: [{ id: 1, name: "DBMS", target: 10 }], sessions: [{ id: 1, ts: now - H, date: "2026-12-31", secs: 1500, subjId: 1, notes: "Joins" }, { id: 2, ts: now - 72 * H, date: "2026-12-28", secs: 3000, subjId: null }],
  tasks: [{ id: 1, text: "Viva", priority: "high", dueDate: "2026-12-30", done: false }, { id: 2, text: "Lab file", done: true, doneAt: now - H }], exams: [{ id: 1, name: "OS", date: "2027-01-05", topics: [{ t: "Paging", done: "2026-12-30" }, { t: "Deadlock" }] }],
};
describe("Ask reads a person's own data", () => {
  it("answers from what is saved", () => {
    const s = look("study_sessions", data, { from: "2026-12-31", now }); expect(s.total_minutes).toBe(25); expect(s.minutes_by_subject).toEqual({ DBMS: 25 });
    const t = look("tasks", data, { now }); expect(t.open[0]).toMatchObject({ task: "Viva", late: true }); expect(t.finished[0].finished).toBe("2026-12-31");
    expect(look("exams", data, { now }).exams[0]).toMatchObject({ days_left: 5, done: 1, open_topics: ["Deadlock"] });
    for (const k of Object.keys(KINDS)) expect(look(k, {}, { now }).error).toBeUndefined();
  });
  it("is asked only for the person who is logged in, and gives no secrets", async () => {
    const asked = [], user = { _id: "u1", name: "A", email: "a@b.c", passwordHash: "HASH", salt: "SALT", sessionVersion: 3 };
    const read = async (keys) => { asked.push(...keys); return data; };
    let turn = 0;
    const gen = async (p) => (turn++ === 0 ? { functionCalls: [{ name: "read_my_data", args: { kind: "tasks", userId: "acct:u2" } }, { name: "read_my_data", args: { kind: "account" } }, { name: "read_my_data", args: { kind: "users" } }], candidates: [{ content: { role: "model", parts: [] } }] } : { text: JSON.stringify(p.contents.at(-1)) });
    const { text, seen } = await answerWithData(gen, { contents: [{ role: "user", parts: [{ text: "mera kya chal raha hai" }] }], config: {} }, user, read);
    expect([...seen].sort()).toEqual(["account", "tasks"]); expect(asked).toEqual(["tasks", "subjects"]);
    expect(text).toContain("Viva"); expect(text).not.toMatch(/HASH|SALT/); expect(text).toContain("Unknown kind");
    expect(Object.keys(TOOL.functionDeclarations[0].parameters.properties)).toEqual(["kind", "from", "to", "search"]);
    expect(await readMyData(user, { kind: "constructor" }, read)).toEqual({ error: "Unknown kind" });
  });
  it("cannot write", () => { expect(readFileSync("server/mydata.js", "utf8")).not.toMatch(/\b(insert|update|replaceOne|delete|bulkWrite|findOneAnd|drop|aggregate)\w*\(/); });
});
