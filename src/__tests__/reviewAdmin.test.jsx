// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const calls = [];
vi.mock("../utils/auth.js", () => ({ authFetch: async (url, o) => { calls.push(`${o?.method || "GET"} ${url}`); const reviews = url === "/reviews" ? [{ id: "a1", name: "Asha", role: "", text: "Helps me plan", rating: 4, kind: "review" }] : []; return { ok: url !== "/usage", json: async () => ({ reviews }) }; } }));
const { default: ReviewAdmin } = await import("../components/auth/ReviewAdmin.jsx");

it("an approved review can be deleted, after asking once", async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const box = document.body.appendChild(document.createElement("div")), root = createRoot(box);
  await act(async () => root.render(<ReviewAdmin onClose={() => {}} />)); await act(async () => {});
  const press = (t) => act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === t).click());
  expect(box.textContent).toContain("Helps me plan");
  await press("Delete"); expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  await press("Yes, delete it"); expect(calls).toContain("DELETE /reviews/a1"); expect(box.textContent).not.toContain("Helps me plan");
});
