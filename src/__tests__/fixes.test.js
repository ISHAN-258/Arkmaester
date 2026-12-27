import { describe, expect, it } from "vitest";
import { applyTodo, listDiff } from "../utils/storage.js";
import { currentStreak } from "../utils/helpers.js";
import { calcHealthScore, generateRoutine } from "../utils/analytics.js";
import { entryOf, leftOf } from "../hooks/useTimer.js";
import { daysTo, examPlan, nextExam, readTopics, weakChapters } from "../utils/exam.js";

const on = (s) => new Date(`${s}T10:00:00`);
describe("nothing gets lost", () => {
  it("sends only what changed and puts waiting changes into what the account has", () => {
    const a = { id: 1, t: "a" }, b = { id: 2, t: "b" }, b2 = { id: 2, t: "B" }, c = { id: 3, t: "c" };
    expect(listDiff([a, b], [b2, c])).toEqual({ set: [b2, c], remove: [1] });
    expect(applyTodo([a, b, { id: 9, t: "other device" }], { set: { 2: b2, 3: c }, remove: [1] })).toEqual([b2, { id: 9, t: "other device" }, c]);
  });
  it("counts a round by its end time and gives it one id", () => {
    expect(leftOf(61_000, 1000)).toBe(60); expect(leftOf(1000, 9e9)).toBe(0);
    const end = on("2026-12-28").getTime(); expect(entryOf({ end, secs: 1500, subjId: 3 })).toMatchObject({ id: end, ts: end, date: "2026-12-28", hour: 10, secs: 1500, subjId: 3 });
  });
});
describe("honest numbers", () => {
  it("streak: ten days in November are not a streak in December", () => {
    const nov = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    expect(currentStreak(nov, on("2026-12-28"))).toBe(0); expect(currentStreak(nov, on("2026-11-10"))).toBe(10); expect(currentStreak(nov, on("2026-11-11"))).toBe(10);
    expect(currentStreak(["2026-12-31", "2027-01-01"], on("2027-01-01"))).toBe(2);
  });
  it("health: a perfect week can reach 100, unknown posture is not half", () => {
    expect(calcHealthScore({ streak: 12, distractionsToday: 0 })).toBe(100); expect(calcHealthScore({ streak: 0, distractionsToday: 0 })).toBe(43);
    expect(calcHealthScore({ avgPosture: 60, avgFocus: 80, streak: 10, distractionsToday: 0 })).toBe(80);
  });
  it("routine: works at night, never shows 26:00 and keeps the minutes", () => {
    const tasks = Array.from({ length: 9 }, (_, i) => ({ id: i, text: `t${i}`, priority: "high" }));
    const r = generateRoutine(tasks, 6, 23, new Date(2026, 11, 28, 22, 50)).map((x) => x.label);
    expect(r.slice(0, 3)).toEqual(["23:00", "23:35", "00:10"]); for (const l of r) expect(l).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    expect(generateRoutine(tasks, 2, 10, new Date(2026, 11, 28, 6, 0))[0].label).toBe("08:00");
  });
});
describe("exam mode", () => {
  const topics = (n) => Array.from({ length: n }, (_, i) => ({ id: i, t: `T${i}` }));
  it("reads a syllabus with numbers, bullets, lines or commas", () => {
    expect(readTopics("1. Sets\n2) Relations, functions\n- Sets\n\n• Matrices").map((t) => t.t)).toEqual(["Sets", "Relations, functions", "Matrices"]);
    expect(readTopics("Algebra, Calculus; Vectors").map((t) => t.t)).toEqual(["Algebra", "Calculus", "Vectors"]);
  });
  it("covers every topic before the exam and leaves time to revise", () => {
    const p = examPlan({ date: "2027-01-07", topics: topics(16) }, on("2026-12-28"));
    expect(p).toHaveLength(10); expect(p.flatMap((d) => d.learn)).toHaveLength(16); expect(p.slice(0, 8).every((d) => d.learn.length === 2)).toBe(true); expect(p.slice(8).every((d) => d.revise === "all")).toBe(true);
  });
  it("spreads a missed day over the days that are left, and does not pull work forward when today is done", () => {
    const exam = { date: "2027-01-07", topics: topics(16) }, later = examPlan(exam, on("2026-12-31")); expect(later.flatMap((d) => d.learn)).toHaveLength(16); expect(later[0].learn).toHaveLength(3);
    const done = { ...exam, topics: exam.topics.map((t, i) => (i < 2 ? { ...t, done: "2026-12-28" } : t)) }; expect(examPlan(done, on("2026-12-28"))[0].learn).toHaveLength(0);
    expect(examPlan({ date: "2026-12-29", topics: topics(4) }, on("2026-12-28"))[0].learn).toHaveLength(4); expect(examPlan(exam, on("2027-01-07"))).toEqual([]);
  });
  it("knows the next exam", () => { expect(daysTo("2027-01-01", on("2026-12-28"))).toBe(4); expect(nextExam([{ date: "2026-12-01" }, { date: "2027-02-01", id: 2 }, { date: "2027-01-01", id: 1 }], on("2026-12-28")).id).toBe(1); });
  it("finds weak chapters by the latest try", () => {
    const log = [...Array(6)].map((_, i) => ({ id: `a${i}`, ch: "Optics", t: 1, ok: i < 2 })), fixed = [...Array(6)].map((_, i) => ({ id: `b${i}`, ch: "Heat", t: 1, ok: false, last: true, lt: 2 }));
    expect(weakChapters([...log, ...fixed, { id: "x", ok: false, t: 1 }])).toMatchObject([{ ch: "Optics", pct: 33, n: 6 }]);
  });
});
