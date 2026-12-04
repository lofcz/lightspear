import React from "react";
import { LightspearWorkbench } from "./ui/LightspearWorkbench";

const engineBaseUrl = new URL("./engine/webSimple", document.baseURI).href;

export function App() {
  return <LightspearWorkbench assetBaseUrl={engineBaseUrl} />;
}
