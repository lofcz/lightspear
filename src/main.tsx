import React from "react";
import { createRoot } from "react-dom/client";
import { MathfieldElement } from "mathlive";
import { loadAllLocalesSync } from "./i18n/locale";
import "./ui/styles.css";
import "./ui/components/components.css";
import { App } from "./App";

loadAllLocalesSync();

MathfieldElement.fontsDirectory = new URL("./mathlive-fonts", document.baseURI).href;
MathfieldElement.soundsDirectory = null;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
