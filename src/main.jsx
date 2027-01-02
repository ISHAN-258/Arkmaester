import Splash from "./components/common/Splash.jsx";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource-variable/anek-latin/standard.css";
import "@fontsource/hind/latin-400.css";
import "@fontsource/hind/latin-500.css";
import "@fontsource/hind/latin-600.css";
import "@fontsource/hind/latin-700.css";
import "@fontsource/hind/devanagari-400.css";
import "@fontsource/hind/devanagari-600.css";
import "./styles/variables.css";
import "./styles/animations.css";
import "./styles/global.css";
import "./styles/refresh.css";
import "./styles/suite.css";
import "./styles/themes.css";
import "./styles/responsive.css";
import "./styles/desk.css";
import "./styles/sheet.css";
import "./styles/scale.css";

import "./utils/install.js";
import { startLang } from "./i18n/lang.js";
import "@fontsource/hind/devanagari-700.css";
import { startPhoneFrame } from "./utils/phoneFrame.js";
import App from "./App.jsx";
import { startUpdates } from "./utils/update.js";

if (!startPhoneFrame(document.getElementById("root"))) {
startUpdates();

startLang().then(() => createRoot(document.getElementById("root")).render(
  <StrictMode>
    <><Splash /><App /></>
  </StrictMode>
));
}
