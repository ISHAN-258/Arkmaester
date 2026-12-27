// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readSub, reminder } from "../../server/routes/push.js";
import { changeList } from "../../server/routes/data.js";
const now = Date.parse("2026-12-28T08:10:00+05:30"), night = Date.parse("2026-12-28T20:10:00+05:30");
describe("reminders", () => {
  it("only accepts the browsers' own push addresses", () => {
    const keys = { p256dh: "BAbc_-12", auth: "xy-_1" };
    expect(readSub({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys })).toBeTruthy(); expect(readSub({ endpoint: "https://web.push.apple.com/x", keys })).toBeTruthy();
    for (const endpoint of ["http://fcm.googleapis.com/x", "https://evil.com/x", "https://fcm.googleapis.com.evil.com/x", "https://169.254.169.254/x", "https://a@fcm.googleapis.com/x", "x"]) expect(readSub({ endpoint, keys })).toBeNull();
    expect(readSub({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: { $ne: 1 }, auth: "a" } })).toBeNull(); expect(readSub(null)).toBeNull();
  });
  it("says what waits today, and nothing when nothing waits", () => {
    expect(reminder("morning", {}, now)).toBeNull();
    expect(reminder("morning", { cards: [{ due: now - 1 }, { due: now + 9e9 }], exams: [{ name: "Maths", date: "2027-01-02", topics: [] }, { date: "2026-01-01" }] }, now).body).toBe("5 days to Maths. 1 card to revise.");
    expect(reminder("morning", { exams: [{ name: "Maths", date: "2026-12-29" }] }, now, "hi").body).toBe("Maths कल है।");
  });
  it("leaves people alone in the evening who studied, or who have stopped using it", () => {
    const s = (t) => ({ sessions: [{ ts: t }] });
    expect(reminder("evening", s(night - 36e5), night)).toBeNull(); expect(reminder("evening", s(night - 864e5), night)).toBeTruthy(); expect(reminder("evening", s(night - 30 * 864e5), night)).toBeNull();
  });
});
describe("changing single items", () => {
  it("replaces, adds, removes and keeps the newest", () => {
    expect(changeList([{ id: 1, a: 1 }, { id: 2 }], [{ id: 1, a: 2 }, { id: 3 }], [2])).toEqual([{ id: 1, a: 2 }, { id: 3 }]);
    expect(changeList([{ id: 1 }, { id: 2 }], [{ id: 3 }], [], 2)).toEqual([{ id: 2 }, { id: 3 }]); expect(changeList(null, [{ id: "a" }])).toEqual([{ id: "a" }]);
  });
});
