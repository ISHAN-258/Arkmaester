import { describe, it, expect } from "vitest";
import { DAY, newCard, review, queue, forecast, deckStats, cardsFromResult, parseImport, mergeCards, nextLabel } from "../utils/srs.js";

const T0 = new Date("2026-12-20T10:00:00").getTime();

describe("srs review ladder", () => {
  it("new card is due now, good -> 1 d -> 3 d -> ~7.5 d", () => {
    let c = newCard("Akbar", "1556-1605", { now: T0 });
    expect(c.due).toBe(T0);
    c = review(c, "good", T0);
    expect(c.interval).toBe(1);
    c = review(c, "good", c.due);
    expect(c.interval).toBe(3);
    c = review(c, "good", c.due);
    expect(c.interval).toBe(7.5);
    expect(c.reps).toBe(3);
  });
  it("again resets the ladder, lowers ease and returns in 10 minutes", () => {
    let c = review(review(newCard("a", "b", { now: T0 }), "good", T0), "good", T0 + DAY);
    const before = c.ease;
    c = review(c, "again", T0 + 4 * DAY);
    expect(c.reps).toBe(0);
    expect(c.lapses).toBe(1);
    expect(c.ease).toBeCloseTo(before - 0.2);
    expect(c.due - (T0 + 4 * DAY)).toBe(10 * 60e3);
  });
  it("easy grows faster than good, ease never below 1.3", () => {
    const c = newCard("a", "b", { now: T0 });
    expect(review(c, "easy", T0).interval).toBeGreaterThan(review(c, "good", T0).interval);
    let x = c;
    for (let i = 0; i < 12; i++) x = review(x, "again", T0);
    expect(x.ease).toBe(1.3);
  });
  it("labels the next interval", () => {
    const c = newCard("a", "b", { now: T0 });
    expect(nextLabel(c, "again", T0)).toBe("10 min");
    expect(nextLabel(c, "hard", T0)).toBe("12 h");
    expect(nextLabel(c, "good", T0)).toBe("1 d");
    expect(nextLabel(c, "easy", T0)).toBe("4 d");
  });
});

describe("queue, forecast, stats", () => {
  it("queues overdue reviews before new cards and caps new ones", () => {
    const fresh = Array.from({ length: 5 }, (_, i) => newCard("n" + i, "x", { now: T0 + i }));
    const old = { ...review(newCard("r", "x", { now: T0 - 5 * DAY }), "good", T0 - 5 * DAY) };
    const notYet = review(newCard("later", "x", { now: T0 }), "easy", T0);
    const q = queue([...fresh, old, notYet], T0 + 10, { newLimit: 3 });
    expect(q[0].front).toBe("r");
    expect(q).toHaveLength(4);
    expect(q.find((c) => c.front === "later")).toBeUndefined();
  });
  it("forecast counts overdue in today", () => {
    const a = newCard("a", "x", { now: T0 - DAY });
    const b = review(newCard("b", "x", { now: T0 }), "good", T0);
    const f = forecast([a, b], T0, 3);
    expect(f[0].n).toBe(1);
    expect(f[1].n).toBe(1);
    expect(f[2].n).toBe(0);
  });
  it("streak and retention from the review log", () => {
    const log = [
      { t: T0 - 2 * DAY, grade: "good" },
      { t: T0 - DAY, grade: "again" },
      { t: T0 - DAY + 1000, grade: "good" },
      { t: T0, grade: "easy" },
    ];
    const s = deckStats([newCard("a", "b", { now: T0 })], log, T0);
    expect(s.streak).toBe(3);
    expect(s.retention).toBe(75);
    expect(s.reviewedToday).toBe(1);
    expect(deckStats([], log.slice(0, 3), T0).streak).toBe(2); // today not done yet keeps it
  });
});

describe("making cards", () => {
  it("builds cards from a Study AI result", () => {
    const r = {
      title: "Mughal Empire",
      key_terms: [{ term: "Mansab", meaning: "rank" }, { term: "", meaning: "skip" }],
      questions: [{ q: "Who founded it?", options: ["Babur", "Akbar"], answer: 0, explain: "1526" }, { q: "bad", options: [], answer: 3 }],
    };
    const cs = cardsFromResult(r, T0);
    expect(cs).toHaveLength(2);
    expect(cs[0].deck).toBe("Mughal Empire");
    expect(cs[1].back).toBe("Babur\n\n1526");
  });
  it("parses pasted lines and merges without duplicates", () => {
    const cs = parseImport("Photosynthesis - making food from light\nmitochondria :: powerhouse\n\njunk line\nH2O\twater", "Bio", T0);
    expect(cs.map((c) => c.front)).toEqual(["Photosynthesis", "mitochondria", "H2O"]);
    const m = mergeCards(cs, parseImport("photosynthesis - again\nNew - card", "Bio", T0));
    expect(m.added).toBe(1);
    expect(m.skipped).toBe(1);
  });
});
