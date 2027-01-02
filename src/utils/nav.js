import { isHandheld } from "./device.js";
// Five places in the menu. Everything else is a part of one of them and stands in that page's title line.
const PARENT = { tracker: "study", revise: "engine", meeting: "engine", insights: "report", history: "report", rank: "report" };
export const parentOf = (page) => PARENT[page] || page;
export const FAMILY = {
  study: () => [["study", "Timer"], ["tracker", isHandheld() ? "Phone down" : "Camera"]],
  engine: (mode) => (mode === "office" ? [["engine", "Documents"], ["meeting", "Meetings"]] : [["engine", "Notes"], ["revise", "Flashcards"]]),
  report: () => [["report", "Week"], ["insights", "Habits"], ["history", "Sessions"], ["rank", "Rank"]],
};
