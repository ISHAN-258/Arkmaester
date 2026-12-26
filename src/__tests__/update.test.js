import { afterEach, expect, test, vi } from "vitest";
vi.mock("virtual:pwa-register", () => ({ registerSW: () => {} }));
const { midWork } = await import("../utils/update.js");
afterEach(() => { document.body.innerHTML = ""; });
test("a new version waits while someone is working", () => {
  expect(midWork()).toBe(false);
  document.body.innerHTML = '<textarea></textarea><input type="checkbox" value="on"><div class="timer-pill">25:00</div>';
  expect(midWork()).toBe(false);
  document.querySelector("textarea").value = "half a sentence"; expect(midWork()).toBe(true);
  document.body.innerHTML = '<div class="timer-pill running">12:00</div>'; expect(midWork()).toBe(true);
  document.body.innerHTML = '<div class="modal-bg"></div>'; expect(midWork()).toBe(true);
});
