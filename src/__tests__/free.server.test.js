import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../server/db.js", () => ({ connectDb: async () => { throw new Error("no database"); }, getDb: () => { throw new Error("no database"); } }));
const { daily } = await import("../../server/security.js");
const { pagesOf } = await import("../../server/routes/study.js");
const { GUARD } = await import("../../server/routes/chat.js");
const { nonsense, pageKind, clearUp } = await import("../utils/pdfText.js");

describe("the free plan", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-01-02T10:00:00+05:30")); }); afterEach(() => vi.useRealTimers());
  it("gives five a day, gives a failed try back, and starts again at midnight in India", async () => {
    const left = []; for (let i = 0; i < 6; i++) left.push(await daily.take("notes", "u:1", 5));
    expect(left).toEqual([4, 3, 2, 1, 0, -1]); expect(await daily.left("notes", "u:1", 5)).toBe(0);
    await daily.back("notes", "u:1"); expect(await daily.take("notes", "u:1", 5)).toBe(0); expect(await daily.left("notes", "u:2", 5)).toBe(5);
    vi.setSystemTime(new Date("2027-01-02T23:59:00+05:30")); expect(await daily.take("notes", "u:1", 5)).toBe(-1);
    vi.setSystemTime(new Date("2027-01-03T00:01:00+05:30")); expect(await daily.take("notes", "u:1", 5)).toBe(4);
  });
  it("counts pages of text, photos and a PDF sent as it is", () => {
    const pdf = Buffer.from("%PDF /Type /Pages /Type /Page /Type/Page\n").toString("base64");
    expect(pagesOf([{ mime: "image/jpeg", data: "a" }, { mime: "application/pdf", data: pdf }, { mime: "audio/mp4", data: "a" }], "<!-- page 1 -->\nx\n<!-- page 2 -->\ny")).toBe(5);
  });
  it("Ask is told to stay with the person's data and the app", () => { expect(GUARD).toMatch(/general knowledge/); expect(GUARD).not.toMatch(/solving and checking/); });
});

describe("a PDF page: its text or its picture", () => {
  const real = "Normalization arranges the columns of a relation so that each fact is stored once. ".repeat(8);
  it("reads scans, pages with one big picture, hidden text over a scan and old Hindi fonts as pictures", () => {
    expect(pageKind("", { pictures: 1 })).toBe("photo"); expect(pageKind("12", {})).toBe("photo"); expect(pageKind("Figure 3: The life cycle of a butterfly, drawn from the specimen in the college laboratory museum.", { pictures: 1 })).toBe("photo");
    expect(pageKind(real, { pictures: 1, hidden: true })).toBe("photo");
    expect(nonsense("izdk'k la'ys\"k.k og çfØ;k gS ftlesa gjs ikS/ks lw;Z ds çdk'k dh mifLFkfr esa dkcZu Mkb vkWDlkbM vkSj ty ls viuk Hkkstu cukrs gSa vkSj vkWDlhtu NksM+rs gSa ;g fØ;k gfjryod esa gksrh gS")).toBe(true);
    expect(nonsense("\uE001\uE002\uE003 ".repeat(40))).toBe(true);
  });
  it("leaves ordinary text, Hindi and formulas as text", () => {
    expect(pageKind(real, { pictures: 1 })).toBe("text"); expect(pageKind("Chapter 4: Deadlocks", {})).toBe("text");
    for (const t of [real, "प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे सूर्य के प्रकाश में अपना भोजन बनाते हैं। ".repeat(5), "for (int i = 0; i < n; i++) { sum += a[i]; } return sum / n; // the average of all the numbers in the array, or 0 when it is empty", "If A -> B and B -> C then A -> C (transitivity). x^2 + y^2 = r^2, F = ma, E = mc^2, so v = u + at and s = ut + (1/2)at^2 hold."]) expect(nonsense(t)).toBe(false);
  });
  it("makes pale pencil dark and paper white", () => {
    const px = new Uint8ClampedArray(4000); for (let i = 0; i < 1000; i++) { const v = i % 10 ? 205 : 140; px.set([v, v, v, 255], i * 4); }
    clearUp(px); expect(px[0]).toBeLessThan(20); expect(px[4]).toBeGreaterThan(240); expect(px[3]).toBe(255);
  });
});
