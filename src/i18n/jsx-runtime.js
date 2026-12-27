// Every screen is drawn through here (see jsxImportSource in vite.config.js), so the pages are written once, in English,
// and shown in Hindi when that is chosen. Mark an element translate="no" to leave its text alone.
import { Fragment, jsx as make, jsxs as makes } from "react/jsx-runtime";
import { t, uiLang } from "./lang.js";

const ATTRS = ["placeholder", "title", "aria-label", "alt"];
export function translated(type, props) {
  if (uiLang() !== "hi" || (typeof type !== "string" && type !== Fragment) || !props || props.translate === "no") return props;
  let next = props;
  const put = (k, v) => { if (v !== props[k]) { if (next === props) next = { ...props }; next[k] = v; } };
  const c = props.children;
  if (typeof c === "string") put("children", t(c));
  else if (Array.isArray(c) && c.some((x) => typeof x === "string")) put("children", c.map((x) => t(x)));
  for (const a of ATTRS) if (typeof props[a] === "string") put(a, t(props[a], true));
  return next;
}
export { Fragment };
export const jsx = (type, props, key) => make(type, translated(type, props), key);
export const jsxs = (type, props, key) => makes(type, translated(type, props), key);
