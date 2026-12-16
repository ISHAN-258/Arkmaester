// Student Mode / Office Mode — one engine, packaged for two buyers.
import { useEffect, useState } from "react";

const KEY = "ark:mode";
const EVT = "ark-mode-change";

export const MODES = {
  student: {
    id: "student",
    label: "Student Mode",
    engineName: "Study AI",
    engineTitle: "AI Study Material Engine",
    engineSub: "Upload a chapter PDF or photos of the pages. ARKMaester does the prompting and gives you notes, a mind map, key terms and 10 practice questions.",
    reportName: "Parent Report",
    reportTo: "parent",
    personWord: "student",
    workWord: "studied",
  },
  office: {
    id: "office",
    label: "Office Mode",
    engineName: "Doc Reader",
    engineTitle: "AI Document Reader",
    engineSub: "Upload a contract, report, tender or letter. Get a plain summary, key points, important dates, action items and risks.",
    reportName: "Owner Report",
    reportTo: "owner",
    personWord: "employee",
    workWord: "worked",
  },
};

export function getMode() {
  try { return localStorage.getItem(KEY) === "office" ? "office" : "student"; } catch { return "student"; }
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
