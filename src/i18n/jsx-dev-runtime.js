import { Fragment, jsxDEV as make } from "react/jsx-dev-runtime";
import { translated } from "./jsx-runtime.js";
export { Fragment };
export const jsxDEV = (type, props, ...rest) => make(type, translated(type, props), ...rest);
