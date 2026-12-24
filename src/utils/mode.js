// Student or office: chosen once, on the first screen. Signed in, the account decides.
import { useEffect, useState } from "react";

const KEY = "ark:mode";
const EVT = "ark-mode-change";

export const MODES = {
  student: {
    id: "student",
    label: "Student",
    engineName: "Study AI",
    engineTitle: "Study AI",
    engineSub: "Give it a chapter. Get detailed notes, a mind map, key terms and 10 questions.",
    reportName: "My week",
    reportTo: "parent",
    personWord: "student",
    workWord: "studied",
  },
  office: {
    id: "office",
    label: "Office",
    engineName: "Doc Reader",
    engineTitle: "Document reader",
    engineSub: "Give it a contract, report or letter. Get a summary, dates, actions and risks.",
    reportName: "My week",
    reportTo: "owner",
    personWord: "employee",
    workWord: "worked",
  },
};

export function getMode() {
  try {
    const role = JSON.parse(localStorage.getItem("ark:auth_user") || "null")?.role;
    if (role) return role;
    return localStorage.getItem(KEY) === "office" ? "office" : "student";
  } catch { return "student"; }
}
export function setMode(m) {
  try { localStorage.setItem(KEY, m); } catch {}
  window.dispatchEvent(new CustomEvent(EVT, { detail: m }));
}
export function useMode() {
  const [mode, set] = useState(getMode);
  useEffect(() => {
    const h = () => set(getMode());
    window.addEventListener(EVT, h);
    window.addEventListener("storage", h);
    return () => { window.removeEventListener(EVT, h); window.removeEventListener("storage", h); };
  }, []);
  return [mode, setMode, MODES[mode]];
}

// Small per-browser list store (saved results, report settings)
export function loadList(key, fallback = []) {
  try { const v = JSON.parse(localStorage.getItem("ark:" + key)); return v ?? fallback; } catch { return fallback; }
}
export function saveList(key, value) {
  try { localStorage.setItem("ark:" + key, JSON.stringify(value)); } catch {}
}
