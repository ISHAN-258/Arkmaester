import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/variables.css";
import "./styles/animations.css";
import "./styles/global.css";
import "./styles/refresh.css";
import "./styles/suite.css";
import "./styles/themes.css";
import "./styles/responsive.css";

import "./utils/install.js";
import App from "./App.jsx";
import { registerSW } from "virtual:pwa-register";

// Reload once when a new version is deployed, so visitors never stay on an old cached build
registerSW({ immediate: true, onNeedRefresh() { window.location.reload(); } });
const hadController = !!navigator.serviceWorker?.controller;
let reloaded = false;
navigator.serviceWorker?.addEventListener("controllerchange", () => {
  if (reloaded || !hadController) return; // first install: nothing old to replace
  reloaded = true;
  window.location.reload();
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
