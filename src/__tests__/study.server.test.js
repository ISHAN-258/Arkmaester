// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseJson } from "../../server/json.js";
import { alike, cleanPractice, headings, joinNotes, moreQuestions, splitText, studyMaterial } from "../../server/routes/study.js";
import { buildTree, layout, startFolded } from "../utils/mindmap.js";

const note = (h, n = 5) => ({ h, about: "About.", points: Array.from({ length: n }, (_, i) => ({ k: `${h} point ${i}`, t: "Long text.", sub: i === 0 ? ["one", "two", "three"] : [] })) });
const measure = (t, st) => t.length * st.size * 0.55;

describe("AI answers", () => {
  it("keeps everything complete when the answer is cut anywhere", () => {
    const full = JSON.stringify({ title: "T", sections: [note("A"), note("B", 3)] });
    expect(parseJson("```json\n" + full + "\n```").sections).toHaveLength(2);
    for (let cut = 40; cut < full.length; cut += 7) expect(joinNotes([parseJson(full.slice(0, cut))]).length).toBeLessThanOrEqual(2);
    expect(joinNotes([parseJson(full.slice(0, full.length - 60))]).length).toBe(2);
    expect(() => parseJson("sorry")).toThrow();
  });
  it("splits a long chapter without losing text", () => {
    const text = Array.from({ length: 60 }, (_, i) => `## Topic ${i}\n${"word ".repeat(200)}`).join("\n"), parts = splitText(text);
    expect(parts.length).toBe(4);
    expect(parts.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
    for (const p of parts) expect(p.startsWith("## ")).toBe(true);
    expect(splitText("short")).toEqual(["short"]);
    expect(headings(text)).toHaveLength(40);
  });
  it("joins the same topic from two parts and drops broken questions", () => {
    const s = joinNotes([{ sections: [note("Heat", 2)] }, { sections: [note("heat ", 3), { h: "Empty", points: [] }] }]);
    expect(s).toHaveLength(1); expect(s[0].points).toHaveLength(3);
    expect(cleanPractice({ questions: [{ q: "a", options: ["1", "2"], answer: 5 }, { q: "b", options: ["1", "2"], answer: 1 }] }).questions).toHaveLength(1);
  });
  it("still gives notes when the questions fail, and an error only when all notes fail", async () => {
    const ai = (bad) => ({ models: { generateContentStream: async ({ contents }) => {
      const isPractice = contents[0].parts.at(-1).text.includes("practice for a student");
      if (bad || isPractice) throw Object.assign(new Error("nope"), { status: 400 });
      return (async function* () { yield { text: JSON.stringify({ title: "T", subject: "S", sections: [note("A")] }) }; })();
    } } });
    const r = await studyMaterial(ai(false), { files: [], text: "x".repeat(50), lang: "en" }, 5000);
    expect(r.sections).toHaveLength(1); expect(r.questions).toEqual([]);
    await expect(studyMaterial(ai(true), { files: [], text: "x", lang: "en" }, 5000)).rejects.toThrow();
  });
});

describe("more questions", () => {
  const q = (t, answer = 0) => ({ q: t, options: ["a", "b", "c", "d"], answer, explain: "e" });
  it("drops repeats, old ones in nearly the same words, and broken ones", async () => {
    let seen;
    const ai = { models: { generateContentStream: async ({ contents }) => { seen = contents[0].parts; return (async function* () { yield { text: JSON.stringify({ questions: [q("What is the unit of force?"), q("Why does a boat float on water?"), q("Why does a boat float on the water?"), q("Broken?", 9), q("किस गैस से पौधे भोजन बनाते हैं?")] }) }; })(); } } };
    const r = await moreQuestions(ai, { files: [], text: "Chapter text", lang: "hi", asked: ["What is the unit of force"] }, 5000);
    expect(r.questions.map((x) => x.q)).toEqual(["Why does a boat float on water?", "किस गैस से पौधे भोजन बनाते हैं?"]);
    expect(seen[0].text).toContain("Chapter text"); expect(seen.at(-1).text).toContain("1. What is the unit of force"); expect(seen.at(-1).text).toContain("Devanagari");
  });
  it("keeps different questions about the same topic", () => expect(alike("Why does ice float on water?", "At what temperature does water boil?")).toBe(false));
});

describe("mind map", () => {
  it("shows exactly what the notes have, and no two boxes overlap", () => {
    for (const n of [1, 2, 5, 9, 16]) for (const sides of [1, 2]) {
      const tree = buildTree({ title: "A long chapter title about many things", sections: Array.from({ length: n }, (_, i) => note(`Section number ${i}`, 3 + (i % 5))) });
      for (const folded of [new Set(), startFolded(tree)]) {
        const { boxes, lines } = layout(tree, folded, measure, sides);
        expect(lines).toHaveLength(boxes.length - 1);
        for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
          const p = boxes[a], q = boxes[b];
          expect(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `${p.id} over ${q.id}`).toBe(true);
        }
      }
      expect(tree.kids).toHaveLength(n);
    }
  });
  it("opens results saved by older versions", () => {
    const t = buildTree({ title: "Old", mindmap: { center: "Old", branches: [{ label: "B", children: ["one", "two"] }] } });
    expect(t.kids[0].kids).toHaveLength(2);
  });
});

it("asks again when an answer stops in the middle, and keeps the complete one", async () => {
  let n = 0; const full = JSON.stringify({ title: "T", subject: "S", sections: [note("A"), note("B"), note("C")] });
  const ai = { models: { generateContentStream: async ({ contents }) => {
    const practice = contents[0].parts.at(-1).text.includes("practice for a student"), text = practice ? '{"key_terms":[],"questions":[]}' : n++ ? full : full.slice(0, 300);
    return (async function* () { yield { text }; })();
  } } };
  const r = await studyMaterial(ai, { files: [], text: "x", lang: "en" }, 40_000);
  expect(r.sections).toHaveLength(3); expect(n).toBe(2);
});
