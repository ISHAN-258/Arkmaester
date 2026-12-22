import { useState, useEffect } from "react";
import { storageGet, storageSet, KEYS } from "../utils/storage.js";

export const THEMES = [
  { id:"system", label:"🖥 System", cls:null   },
  { id:"dark",  label:"🌙 Dark",  cls:""      },
  { id:"oled",  label:"⚫ OLED",  cls:"oled"  },
  { id:"light", label:"☀ Light", cls:"light" },
];

const darkQuery = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null);

function applyTheme(t) {
  if (t === "system") {
    document.body.className = darkQuery()?.matches === false ? "light" : "";
    return;
  }
  document.body.className = THEMES.find((x) => x.id === t)?.cls ?? "";
}

export function useTheme() {
  const [theme, setThemeState] = useState("system");

  useEffect(() => {
    storageGet(KEYS.THEME, "system").then((t) => {
      setThemeState(t);
      applyTheme(t);
    });
  }, []);

  // Follow the phone / laptop setting live while "System" is chosen
  useEffect(() => {
    if (theme !== "system") return;
    const q = darkQuery();
    if (!q) return;
    const on = () => applyTheme("system");
    q.addEventListener?.("change", on);
    return () => q.removeEventListener?.("change", on);
  }, [theme]);

  const setTheme = (t) => {
    setThemeState(t);
    applyTheme(t);
    void storageSet(KEYS.THEME, t);
  };

  const cycleTheme = () => {
    setThemeState((prev) => {
      const idx  = THEMES.findIndex((x) => x.id === prev);
      const next = THEMES[(idx + 1) % THEMES.length].id;
      applyTheme(next);
      void storageSet(KEYS.THEME, next);
      return next;
    });
  };

  return { theme, setTheme, cycleTheme, THEMES };
}
