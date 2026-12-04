import React from "react";
import { createRoot } from "react-dom/client";
import { MathfieldElement } from "mathlive";
import "./ui/styles.css";
import { App } from "./App";

MathfieldElement.fontsDirectory = new URL("./mathlive-fonts", document.baseURI).href;
MathfieldElement.soundsDirectory = null;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
