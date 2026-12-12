import type { EngineViewport, ViewportResizeAnchor } from "./viewport";

/**
 * EuclidianView tool mode constants verified directly against
 * upstream EuclidianConstants.java.
 */
export const EuclidianMode = {
  MOVE: 0,
  POINT: 1,
  JOIN: 2, // Line through two points
  PARALLEL: 3,
  ORTHOGONAL: 4, // Perpendicular line
  INTERSECT: 5,
  DELETE: 6,
  VECTOR: 7,
  LINE_BISECTOR: 8, // Perpendicular bisector
  ANGULAR_BISECTOR: 9,
  CIRCLE_TWO_POINTS: 10,
  CIRCLE_THREE_POINTS: 11,
  TANGENTS: 13,
  SEGMENT: 15,
  POLYGON: 16,
  TEXT: 17,
  RAY: 18,
  MIDPOINT: 19,
  SLIDER: 25,
  MIRROR_AT_POINT: 29,
  MIRROR_AT_LINE: 30,
  TRANSLATE_BY_VECTOR: 31,
  ROTATE_BY_ANGLE: 32,
  CIRCLE_POINT_RADIUS: 34,
  ANGLE: 36,
  DISTANCE: 38,
  TRANSLATE_VIEW: 40,
  ZOOM_IN: 41,
  ZOOM_OUT: 42,
  AREA: 49,
  SLOPE: 50,
  REGULAR_POLYGON: 51,
  COMPASSES: 53,
  FREEHAND_SHAPE: 73,
  EXTREMUM: 75,
  ROOTS: 76,
  MACRO_MODE_ID_OFFSET: 100001,
} as const;

export type EuclidianModeValue = (typeof EuclidianMode)[keyof typeof EuclidianMode];

/**
 * Runtime JavaScript API exposed by GgbAPIW.
 */
export interface GgbApi {
  // Command evaluation
  evalCommand(cmdString: string): boolean;
  evalCommandGetLabels(cmdString: string): string | null;
  evalCommandNoException?(cmdString: string): boolean;
  evalCommandGetLabelsNoException?(cmdString: string): string | null;
  evalLaTeX(latex: string, mode?: number): void;
  evalMathML(mathml: string): boolean;
  setErrorDialogsActive(flag: boolean): void;

  // Object inspection
  getAllObjectNames(type?: string): string[];
  getObjectNumber(): number;
  getObjectName(i: number): string;
  getObjectType(objName: string): string;
  exists(objName: string): boolean;
  isDefined(objName: string): boolean;
  isIndependent(objName: string): boolean;
  /** True when the user can drag the object (free or on a path, and not fixed). */
  isMoveable?(objName: string): boolean;
  /** Numeric element of a list object; `index` is 1-based. */
  getListValue?(objName: string, index: number): number;
  getDefinitionString(objName: string, localized?: boolean): string;
  getCommandString(objName: string, localized?: boolean): string;
  getValueString(objName: string, localized?: boolean): string;
  getLaTeXString(objName: string): string;
  getValue(objName: string): number;
  getXcoord(objName: string): number;
  getYcoord(objName: string): number;
  getColor(objName: string): string;
  getVisible(objName: string, view?: number): boolean;
  getLabelVisible(objName: string): boolean;
  getCaption(objName: string, substitutePlaceholders?: boolean): string;
  getLineThickness(objName: string): number;
  getLineStyle(objName: string): number;
  getPointSize(objName: string): number;
  isFixed?(objName: string): boolean;

  // Object mutation
  deleteObject(objName: string): void;
  renameObject(oldName: string, newName: string): boolean;
  setValue(objName: string, value: number): void;
  setCoords(objName: string, x: number, y: number): void;
  setColor(objName: string, r: number, g: number, b: number): void;
  setVisible(objName: string, visible: boolean): void;
  setLabelVisible(objName: string, visible: boolean): void;
  setCaption(objName: string, caption: string): void;
  /** 0 name, 1 name + value, 2 value, 3 caption, 9 caption + value. */
  setLabelStyle(objName: string, style: number): void;
  getLabelStyle(objName: string): number;
  setLineThickness(objName: string, thickness: number): void;
  setLineStyle(objName: string, style: number): void;
  setPointSize(objName: string, size: number): void;
  setFixed(objName: string, flag: boolean, selectionAllowed?: boolean): void;
  setAnimating(objName: string, animate: boolean): void;
  setAnimationSpeed(objName: string, speed: number): void;
  startAnimation(): void;
  stopAnimation(): void;
  isAnimationRunning(): boolean;

  // View & modes
  setMode(mode: number): void;
  getMode(): number;
  setCoordSystem(xmin: number, xmax: number, ymin: number, ymax: number): void;
  setAxesVisible(xAxis: boolean, yAxis: boolean): void;
  setGridVisible(visible: boolean): void;
  getGridVisible(view?: number): boolean;
  setSize(width: number, height: number): void;
  refreshViews(): void;
  recalculateEnvironments(): void;
  reset(): void;
  newConstruction(): void;

  // History
  undo(): void;
  redo(): void;
  setUndoPoint(): void;

  // Serialization & export
  getXML(objName?: string): string;
  setXML(xml: string): void;
  evalXML(xml: string): void;
  addMacroXML?: (xml: string) => boolean;
  getMacroXML?: () => string;
  removeAllMacros?: () => void;
  getBase64(includeThumbnail?: boolean): string;
  setBase64(base64: string, callback?: () => void): void;
  getPNGBase64(exportScale?: number, transparent?: boolean, dpi?: number): string;
  exportSVG?(callback: (svg: string) => void): void;

  // Events
  registerAddListener(listener: (name: string) => void): void;
  unregisterAddListener(listener: (name: string) => void): void;
  registerRemoveListener(listener: (name: string) => void): void;
  unregisterRemoveListener(listener: (name: string) => void): void;
  registerUpdateListener(listener: (name: string) => void): void;
  unregisterUpdateListener(listener: (name: string) => void): void;
  registerRenameListener(listener: (oldName: string, newName: string) => void): void;
  unregisterRenameListener(listener: (oldName: string, newName: string) => void): void;
  registerClearListener(listener: () => void): void;
  unregisterClearListener(listener: () => void): void;
  registerClientListener(listener: (event: Record<string, unknown>) => void): void;
  unregisterClientListener(listener: (event: Record<string, unknown>) => void): void;

  remove(): void;
}

export type LightspearBootStage =
  | "preload"
  | "runtime-script"
  | "runtime-bundle"
  | "applet-init"
  | "scene-load"
  | "ready"
  | "retrying";

export interface LightspearProgressEvent {
  stage: LightspearBootStage;
  /** Normalized boot progress in [0, 1]. */
  fraction: number;
  /** Optional stage detail (e.g. asset name, fallback source, retry reason). */
  detail?: string;
  /** Completed item count during multi-step scene loading. */
  completed?: number;
  /** Total item count during multi-step scene loading. */
  total?: number;
  /** Current attempt number (1-based) when `stage === "retrying"`. */
  attempt?: number;
  /** Maximum attempts when `stage === "retrying"`. */
  maxAttempts?: number;
}

export interface EngineMountOptions {
  /**
   * Decides how the next canvas resize treats the visible region: `"fit"` (default) fits the
   * authored view into the new canvas, `"left"` keeps everything pixel-locked to the moved left
   * edge (a host's own sidebar sliding in or out).
   */
  resizeAnchor?: () => ViewportResizeAnchor;
  /** Base URL serving the compiled WebSimple folder (default: '/engine/webSimple'). */
  assetBaseUrl?: string;
  width?: number;
  height?: number;
  showAxes?: boolean;
  showGrid?: boolean;
  enableRightClick?: boolean;
  enableShiftDragZoom?: boolean;
  enableLabelDrags?: boolean;
  xml?: string;
  ggbBase64?: string;
  /** Optional progress callback for engine boot stages. */
  onProgress?: (event: LightspearProgressEvent) => void;
  /** Optional abort signal to cancel an in-flight mount cleanly. */
  signal?: AbortSignal;
  /** Timeout per WebSimple runtime load attempt in ms. Default `18000`. */
  runtimeTimeoutMs?: number;
  /** Timeout for `renderGGBElement` applet initialization in ms. Default `15000`. */
  appletTimeoutMs?: number;
  /** Automatic cache-busted retries if the WebSimple runtime script fails or stalls. Default `1`. */
  maxRuntimeRetries?: number;
}

export interface MountedEngine {
  api: GgbApi;
  /** Authored view vs. canvas-dependent live viewport (see {@link EngineViewport}). */
  viewport: EngineViewport;
  destroy(): void;
}
