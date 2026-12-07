import { createContext, useContext } from "react";

/**
 * UI capabilities shared by every workbench component.
 * `readOnly` keeps exploration (pan, zoom, slider drag/play, visibility toggles)
 * but hides every control that adds, edits, imports, or deletes construction content.
 */
export interface LightspearWorkbenchUiOptions {
  readOnly: boolean;
}

export const LightspearWorkbenchUiContext = createContext<LightspearWorkbenchUiOptions>({
  readOnly: false,
});

export function useWorkbenchReadOnly(): boolean {
  return useContext(LightspearWorkbenchUiContext).readOnly;
}
