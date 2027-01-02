import { describe, expect, it } from "vitest";
import { hourName, partsOf, startOf } from "../utils/dayScale.js";
import { parentOf } from "../utils/nav.js";

const at = (h, m) => new Date(2027, 0, 3, h, m).getTime(), log = [{ date: "2027-01-03", ts: at(7, 30), secs: 2700 }, { date: "2027-01-03", ts: at(0, 20), secs: 1800 }, { date: "2027-01-02", ts: at(9, 0) - 864e5, secs: 600 }];
describe("the day as a scale", () => {
  it("puts a round where it lay on the clock: it ends at ts and began secs earlier", () => {
    const p = partsOf(log, "2027-01-03"); expect(p).toHaveLength(2); expect(p[0]).toEqual({ from: 6.75, to: 7.5 });
  });
  it("never begins before midnight", () => expect(partsOf(log, "2027-01-03")[1].from).toBe(0));
  it("begins at 5, earlier only when somebody studied earlier", () => { expect(startOf([partsOf(log, "2027-01-02")])).toBe(5); expect(startOf([partsOf(log, "2027-01-03")])).toBe(0); expect(startOf([[]])).toBe(5); });
  it("names the hours", () => expect([6, 9, 12, 15, 18, 21].map(hourName)).toEqual(["6 am", "9", "12", "3 pm", "6", "9"]));
});
it("every page belongs to one of the five places", () => expect(["home", "study", "tracker", "engine", "revise", "meeting", "planner", "report", "insights", "history", "rank"].map(parentOf)).toEqual(["home", "study", "study", "engine", "engine", "engine", "planner", "report", "report", "report", "report"]));
