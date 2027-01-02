// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

let me = null; const calls = [];
const one = { id: "a1", name: "Asha", role: "", text: "Helps me plan", rating: 4, kind: "review" };
vi.mock("../utils/auth.js", () => ({ getAuthUser: () => me, refreshMe: async () => me, authFetch: async (url, o) => { calls.push(`${o?.method || "GET"} ${url}`); return { ok: url !== "/usage", json: async () => ({ reviews: [one] }) }; } }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.fetch = async () => ({ json: async () => ({ reviews: [one] }) });
const { default: AdminBar } = await import("../components/home/AdminBar.jsx");
const { default: Reviews } = await import("../components/landing/Reviews.jsx");
const show = async (el) => { const box = document.body.appendChild(document.createElement("div")); await act(async () => createRoot(box).render(el)); await act(async () => {}); await act(async () => {}); return box; };
const press = (box, t) => act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === t).click());

it("only the admin sees the panel and the delete button", async () => {
  me = { id: "1", isAdmin: false };
  expect((await show(<AdminBar />)).textContent).toBe("");
  const box = await show(<Reviews />); expect(box.textContent).toContain("Helps me plan");
  expect([...box.querySelectorAll("button")].some((b) => b.textContent === "Delete")).toBe(false);
});
it("the admin opens the panel and deletes a review on its card", async () => {
  me = { id: "1", isAdmin: true };
  const bar = await show(<AdminBar />); await press(bar, "Open panel (1)"); expect(document.querySelector(".modal").textContent).toContain("Admin panel");
  const box = await show(<Reviews />); await press(box, "Delete"); expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  await press(box, "Yes, delete it"); expect(calls).toContain("DELETE /reviews/a1"); expect(box.textContent).not.toContain("Helps me plan");
});
