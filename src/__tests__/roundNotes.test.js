// @vitest-environment node
import { describe, expect, it } from "vitest";
import { arrange, cleanRound, cleanWords, hear } from "../../server/routes/round.js";
import { createApp } from "../../server/app.js";
import { asText, roundOf } from "../utils/roundNotes.js";

const ai = (text, seen = []) => ({ models: { generateContentStream: async (p) => { seen.push(p); return (async function* () { yield { text }; })(); } } });
describe("notes by voice", () => {
  it("writes the words down, and knows silence", async () => {
    const seen = [];
    expect(await hear(ai("आज मैंने stack पढ़ा।", seen), { mime: "audio/webm", data: "AAAA" })).toBe("आज मैंने stack पढ़ा।");
    expect(seen[0].contents[0].parts[0].inlineData).toEqual({ mimeType: "audio/webm", data: "AAAA" });
    expect(await hear(ai("[none]"), { mime: "audio/webm", data: "AAAA" })).toBe("");
    expect(cleanWords("None.")).toBe(""); expect(cleanWords("None of the keys repeat.")).toBe("None of the keys repeat.");
  });
  it("makes clean notes from the words", async () => {
    const n = await arrange(ai(JSON.stringify({ title: " Stack ", sections: [{ h: "Rules", points: ["Last in,  first out.", "", 5] }, { h: "Empty", points: [] }], check: ["Overflow"] })), { words: "x", lang: "en" });
    expect(n).toEqual({ title: "Stack", sections: [{ h: "Rules", points: ["Last in, first out."] }], check: ["Overflow"] });
    expect(asText(n)).toBe("Stack\n\nRules\n• Last in, first out.\n\nCheck in the book\n• Overflow");
    expect(cleanRound(null)).toEqual({ title: "", sections: [], check: [] });
  });
  it("finds the round the talk belongs to", () => {
    const M = 60e3, log = [{ id: 1, ts: 100 * M, secs: 1500 }, { id: 2, ts: 200 * M, secs: 1500 }];
    expect(roundOf(log, 201 * M, 204 * M).id).toBe(2);         // right after it
    expect(roundOf(log, 90 * M, 101 * M).id).toBe(1);          // during it
    expect(roundOf(log, 240 * M, 241 * M)).toBe(null);
  });
  it("refuses wrong input before it reaches the AI", async () => {
    const srv = createApp().listen(0), url = `http://127.0.0.1:${srv.address().port}/api/study/round`;
    const send = (b) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status);
    expect(await send({})).toBe(400); expect(await send({ audio: { mime: "video/mp4", data: "AAAA" } })).toBe(400); expect(await send({ audio: { mime: "audio/webm", data: "<b>" } })).toBe(400);
    srv.close();
  });
});
