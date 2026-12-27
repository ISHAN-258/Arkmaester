// @vitest-environment node
import { describe, expect, it } from "vitest";
import { limit } from "../../server/security.js";

const call = (mw, uid, ip = "1.1.1.1") => new Promise((ok, no) => {
  const res = { set() {}, status(s) { this.s = s; return this; }, json() { ok(this.s); } };
  mw({ uid, get: () => "", socket: { remoteAddress: ip } }, res, (e) => (e ? no(e) : ok(200)));
});
const who = async (req) => req.uid;

describe("limits behind one shared address", () => {
  it("one person using up theirs does not stop the friend next to them", async () => {
    const mw = limit("c1", 2, 60e3, { who, shared: false });
    expect([await call(mw, "a"), await call(mw, "a"), await call(mw, "a")]).toEqual([200, 200, 429]);
    expect(await call(mw, "b")).toBe(200);
  });
  it("still stops an address that makes account after account, and guests by address", async () => {
    const mw = limit("c2", 1, 60e3, { who, crowd: 3, shared: false }), got = [];
    for (const u of ["a", "b", "c", "d"]) got.push(await call(mw, u));
    expect(got).toEqual([200, 200, 200, 429]);
    const guest = limit("c3", 1, 60e3, { who, shared: false });
    expect([await call(guest, ""), await call(guest, "")]).toEqual([200, 429]);
  });
});
