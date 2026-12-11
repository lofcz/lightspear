import { createContext, useContext } from "react";

/**
 * Where the expression list sits: beside the canvas, or docked under it when the workbench is
 * narrow and upright (a phone held upright), so the graph keeps the full width.
 */
export type WorkbenchDock = "side" | "bottom";

/**
 * UI capabilities shared by every workbench component.
 * `readOnly` keeps exploration (pan, zoom, slider drag/play, visibility toggles)
 * but hides every control that adds, edits, imports, or deletes construction content.
 */
export interface LightspearWorkbenchUiOptions {
  readOnly: boolean;
  dock: WorkbenchDock;
}

export const LightspearWorkbenchUiContext = createContext<LightspearWorkbenchUiOptions>({
  readOnly: false,
  dock: "side",
});

export function useWorkbenchReadOnly(): boolean {
  return useContext(LightspearWorkbenchUiContext).readOnly;
}

export function useWorkbenchDock(): WorkbenchDock {
  return useContext(LightspearWorkbenchUiContext).dock;
}

/** Widest workbench that docks the expression list under the canvas (when not wider than tall). */
export const BOTTOM_DOCK_MAX_WIDTH_PX = 720;

export function dockForSize(width: number, height: number): WorkbenchDock {
  return width > 0 && width < BOTTOM_DOCK_MAX_WIDTH_PX && height >= width ? "bottom" : "side";
}
