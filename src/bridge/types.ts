import type { EuclidianModeValue, GgbApi } from "../engine/types";

export type LightspearCommandType =
  | "scene.get"
  | "scene.summary"
  | "scene.clear"
  | "objects.get"
  | "objects.list"
  | "objects.eval"
  | "objects.evalLatex"
  | "objects.evalMathml"
  | "objects.update"
  | "objects.delete"
  | "objects.rename"
  | "geometry.construct"
  | "geometry.measure"
  | "geometry.stabilize"
  | "sliders.create"
  | "sliders.update"
  | "sliders.animate"
  | "tools.setMode"
  | "view.getBounds"
  | "view.setBounds"
  | "view.zoom"
  | "view.fitObjects"
  | "view.setAxes"
  | "view.setGrid"
  | "view.reset"
  | "view.screenshot"
  | "history.undo"
  | "history.redo"
  | "io.exportXml"
  | "io.importXml"
  | "io.exportGgb"
  | "io.importGgb"
  | "io.importGgt"
  | "io.exportSvg"
  | "cas.simplify"
  | "cas.expand"
  | "cas.factor"
  | "cas.solve"
  | "cas.differentiate"
  | "cas.evaluate";

export interface LightspearCommandMeta {
  commit?: boolean;
  dryRun?: boolean;
  source?: "agent" | "host" | "ui";
  label?: string;
}

export interface LightspearAgentCommand<TPayload = unknown> {
  id?: string;
  type: LightspearCommandType | `${string}.${string}`;
  payload?: TPayload;
  meta?: LightspearCommandMeta;
}

export interface LightspearCommandError {
  code: string;
  message: string;
  path?: string;
  recoverable?: boolean;
}

export interface LightspearCommandResult<TData = unknown> {
  ok: boolean;
  commandId?: string;
  type: string;
  changed: boolean;
  sceneVersion: number;
  data?: TData;
  errors?: LightspearCommandError[];
  warnings?: LightspearCommandError[];
}

export interface LightspearBatchOptions {
  atomic?: boolean;
  commit?: boolean;
  dryRun?: boolean;
}

export interface LightspearSliderInfo {
  min: number;
  max: number;
  /** Undefined means continuous (smooth, unquantized) slider */
  step?: number;
  animating: boolean;
}

export interface LightspearSliderUpdateParams {
  name: string;
  min?: number;
  max?: number;
  /** Positive number sets discrete step; null or 0 resets to continuous */
  step?: number | null;
}

export interface LightspearViewBounds {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface LightspearGeometryStabilizeParams {
  /** Fix points whose drag would break an incidence that holds now. Default `true`. */
  lock?: boolean;
  /** Move a point on a path off another point it sits on. Default `true`. */
  separate?: boolean;
}

export interface LightspearGeometryStabilizeResult {
  /** Movable points whose drag was tried. */
  checked: string[];
  /** Points fixed in place. */
  fixed: string[];
  /** Points moved along their path. */
  moved: string[];
}

export interface LightspearSetBoundsParams extends LightspearViewBounds {
  lockAspect?: boolean;
  /**
   * Grow the window so every visible point and circle is inside it (with a small margin). For a
   * view chosen without seeing the construction, e.g. by a generator. Ignored with `lockAspect: false`.
   */
  includeObjects?: boolean;
}

export interface LightspearViewZoomParams {
  factor: number;
  centerX?: number;
  centerY?: number;
}

export interface LightspearViewFitParams {
  names?: string[];
  padding?: number;
}

export interface LightspearViewFitResult {
  bounds: LightspearViewBounds;
  fittedCount: number;
}

export interface LightspearAxesVisible {
  x: boolean;
  y: boolean;
}

export interface LightspearSceneObject {
  name: string;
  type: string;
  definition: string;
  command: string;
  valueString: string;
  latex: string;
  symbolicLatex?: string;
  expressionInput: string;
  evaluatedValue?: string;
  value?: number;
  coords?: { x: number; y: number };
  visible: boolean;
  labelVisible: boolean;
  caption: string;
  color: string;
  lineThickness: number;
  lineStyle: number;
  pointSize: number;
  independent: boolean;
  defined: boolean;
  fixed: boolean;
  slider?: LightspearSliderInfo;
}

export interface LightspearMacroTool {
  index: number;
  mode: number;
  cmdName: string;
  toolName: string;
  toolHelp: string;
  showInToolBar: boolean;
  iconFile?: string;
  iconDataUrl?: string;
}

export interface LightspearImportGgtResult {
  macros: LightspearMacroTool[];
  addedCount: number;
}

export interface LightspearSceneSnapshot {
  sceneVersion: number;
  mode: number;
  gridVisible: boolean;
  axesVisible: LightspearAxesVisible;
  bounds: LightspearViewBounds;
  objectCount: number;
  objects: LightspearSceneObject[];
  macros: LightspearMacroTool[];
}

export interface LightspearSceneSummarySlider {
  min: number;
  max: number;
  step?: number;
  value: number;
  animating: boolean;
}

export interface LightspearSceneSummaryObject {
  name: string;
  type: string;
  expression: string;
  value?: number;
  coords?: { x: number; y: number };
  visible: boolean;
  color: string;
  slider?: LightspearSceneSummarySlider;
}

export interface LightspearSceneSummary {
  sceneVersion: number;
  mode: number;
  bounds: LightspearViewBounds;
  gridVisible: boolean;
  axesVisible: LightspearAxesVisible;
  objectCount: number;
  objects: LightspearSceneSummaryObject[];
  macros: LightspearMacroTool[];
}

export interface LightspearObjectListFilter {
  type?: string;
  visible?: boolean;
  independent?: boolean;
}

export interface LightspearEvalLatexParams {
  latex: string;
  targetName?: string;
  mode?: number;
}

export type LightspearGeometryConstructKind =
  | "point"
  | "segment"
  | "line"
  | "ray"
  | "vector"
  | "midpoint"
  | "perpendicular"
  | "parallel"
  | "bisector"
  | "angleBisector"
  | "tangent"
  | "circle"
  | "circumcircle"
  | "polygon"
  | "regularPolygon"
  | "intersect"
  | "reflect"
  | "translate"
  | "rotate"
  | "extremum"
  | "roots";

export type LightspearGeometryArg = string | number | [number, number] | { x: number; y: number };

export interface LightspearGeometryConstructParams {
  kind: LightspearGeometryConstructKind;
  args: LightspearGeometryArg[];
  name?: string;
  color?: string;
  lineThickness?: number;
  labelVisible?: boolean;
}

export type LightspearGeometryMeasureKind = "distance" | "angle" | "area" | "slope";

export interface LightspearGeometryMeasureParams {
  kind: LightspearGeometryMeasureKind;
  targets: string[];
  keepObject?: boolean;
}

export interface LightspearGeometryMeasureResult {
  kind: LightspearGeometryMeasureKind;
  targets: string[];
  value: number;
  valueString: string;
  objectName?: string;
}

export interface LightspearCasSimplifyParams {
  latex: string;
}

export interface LightspearCasSimplifyResult {
  input: string;
  latex: string;
  json: unknown;
  numeric?: number;
  displayText?: string;
  ggbLatex?: string;
}

export interface LightspearCasExpandParams {
  latex: string;
}

export interface LightspearCasExpandResult {
  input: string;
  latex: string;
  json: unknown;
  displayText?: string;
  ggbLatex?: string;
}

export interface LightspearCasFactorParams {
  latex: string;
}

export interface LightspearCasFactorResult {
  input: string;
  latex: string;
  json: unknown;
  displayText?: string;
  ggbLatex?: string;
}

export interface LightspearCasSolveParams {
  latex: string;
  variable?: string;
  plotSolutions?: boolean;
}

export interface LightspearCasSolveResult {
  input: string;
  variable: string;
  solutions: string[];
  numericSolutions: number[];
  solutionJsons?: unknown[];
  displaySolutions?: string[];
  isScalarEvaluation?: boolean;
  plottedLabels?: string[];
  objects?: LightspearSceneObject[];
}

export interface LightspearCasDifferentiateParams {
  latex: string;
  variable?: string;
  order?: number;
  plot?: boolean;
  name?: string;
}

export interface LightspearCasDifferentiateResult {
  input: string;
  variable: string;
  order: number;
  latex: string;
  json: unknown;
  displayText?: string;
  ggbLatex?: string;
  plottedLabels?: string[];
  objects?: LightspearSceneObject[];
}

export interface LightspearCasEvaluateParams {
  latex: string;
}

export interface LightspearCasEvaluateResult {
  input: string;
  latex: string;
  numeric?: number;
  json: unknown;
  displayText?: string;
  ggbLatex?: string;
}

export interface LightspearManifest {
  name: "lightspear";
  version: string;
  domains: string[];
  commands: LightspearCommandDescriptor[];
}

export interface LightspearBridgeEvent {
  type:
    | "sceneChanged"
    | "objectAdded"
    | "objectRemoved"
    | "objectUpdated"
    | "objectRenamed"
    | "modeChanged"
    /** The live graphics view moved (pan, zoom, resize). Exported XML changes only when the user moved it. */
    | "viewChanged"
    | "clientEvent"
    | "commandApplied"
    | "commandFailed"
    | "destroyed";
  sceneVersion: number;
  objectName?: string;
  oldName?: string;
  mode?: number;
  command?: LightspearAgentCommand;
  result?: LightspearCommandResult;
  raw?: unknown;
}

export interface LightspearCommandDescriptor {
  type: LightspearCommandType;
  domain: string;
  description: string;
  mutates: boolean;
  payloadExample?: Record<string, unknown>;
}

export interface LightspearObjectPatch {
  coords?: [number, number] | { x: number; y: number };
  value?: number;
  color?: string;
  lineThickness?: number;
  lineStyle?: number;
  pointSize?: number;
  visible?: boolean;
  labelVisible?: boolean;
  /** Text the label shows instead of the name (an empty string shows the name again); `labelVisible` decides whether the label is drawn. */
  caption?: string;
  fixed?: boolean;
  animating?: boolean;
  animationSpeed?: number;
  /**
   * Interval of a dependent angle. New angles measure the non-reflex angle between the arms
   * (0–180°, `"notReflex"`); `"anticlockwise"` measures counterclockwise 0–360°, `"reflex"` 180–360°.
   */
  angleStyle?: LightspearAngleStyle;
}

export type LightspearAngleStyle = "notReflex" | "anticlockwise" | "reflex";

export interface LightspearController {
  readonly api: GgbApi;
  /**
   * Construction XML for persistence. Its graphics view is the authored one (from loaded XML or a
   * deliberate pan, zoom or view command), so canvas resizes never change it. `api.getXML()` keeps
   * returning the live, canvas-dependent view.
   */
  getXml(): string;
  getState(): LightspearSceneSnapshot;
  inspectObjectFast(name: string): LightspearSceneObject | null;
  inspectObjectsFast(names?: string[]): LightspearSceneObject[];
  setNumericValueFast(name: string, value: number): boolean;
  commitUndoPoint(): void;
  execute<TData = unknown>(command: LightspearAgentCommand): Promise<LightspearCommandResult<TData>>;
  executeBatch(
    commands: LightspearAgentCommand[],
    options?: LightspearBatchOptions,
  ): Promise<LightspearCommandResult[]>;
  canExecute(command: { type: string }): { ok: boolean; reason?: string };
  subscribe(listener: (event: LightspearBridgeEvent) => void): () => void;
  domains(): string[];
  describe(type: string): LightspearCommandDescriptor | undefined;
  docs(): LightspearCommandDescriptor[];
  manifest(): LightspearManifest;

  // Typed domain convenience wrappers
  scene: {
    get(): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
    summary(): Promise<LightspearCommandResult<LightspearSceneSummary>>;
    clear(): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
  };
  objects: {
    get(name: string): Promise<LightspearCommandResult<LightspearSceneObject>>;
    list(filter?: LightspearObjectListFilter): Promise<LightspearCommandResult<LightspearSceneObject[]>>;
    eval(
      command: string | string[],
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ labels: string[]; objects: LightspearSceneObject[] }>>;
    evalLatex(
      latex: string | LightspearEvalLatexParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ labels: string[]; objects: LightspearSceneObject[] }>>;
    evalMathml(
      mathml: string,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ labels: string[]; objects: LightspearSceneObject[] }>>;
    update(
      name: string,
      patch: LightspearObjectPatch,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearSceneObject>>;
    delete(
      name: string | string[],
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ deleted: string[] }>>;
    rename(
      oldName: string,
      newName: string,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ oldName: string; newName: string }>>;
  };
  geometry: {
    construct(
      params: LightspearGeometryConstructParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ labels: string[]; objects: LightspearSceneObject[] }>>;
    measure(
      params: LightspearGeometryMeasureParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearGeometryMeasureResult>>;
    stabilize(
      params?: LightspearGeometryStabilizeParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearGeometryStabilizeResult>>;
  };
  sliders: {
    create(
      params: { name: string; min?: number; max?: number; step?: number; value?: number },
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearSceneObject>>;
    update(
      params: LightspearSliderUpdateParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearSceneObject>>;
    animate(
      name: string,
      animating: boolean,
      speed?: number,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ name: string; animating: boolean }>>;
  };
  tools: {
    setMode(
      mode: EuclidianModeValue | number,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ mode: number }>>;
  };
  view: {
    getBounds(): Promise<LightspearCommandResult<LightspearViewBounds>>;
    setBounds(
      bounds: LightspearSetBoundsParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearViewBounds>>;
    zoom(
      params: LightspearViewZoomParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearViewBounds>>;
    fitObjects(
      params?: LightspearViewFitParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearViewFitResult>>;
    setAxes(x: boolean, y?: boolean, meta?: LightspearCommandMeta): Promise<LightspearCommandResult>;
    setGrid(visible: boolean, meta?: LightspearCommandMeta): Promise<LightspearCommandResult>;
    reset(meta?: LightspearCommandMeta): Promise<LightspearCommandResult<LightspearViewBounds>>;
    screenshot(options?: {
      scale?: number;
      transparent?: boolean;
    }): Promise<LightspearCommandResult<{ dataUrl: string; base64: string }>>;
  };
  history: {
    undo(): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
    redo(): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
  };
  io: {
    exportXml(): Promise<LightspearCommandResult<{ xml: string }>>;
    importXml(xml: string): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
    exportGgb(): Promise<LightspearCommandResult<{ base64: string }>>;
    importGgb(base64: string): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
    importGgt(
      base64: string,
    ): Promise<LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }>>;
    exportSvg(): Promise<LightspearCommandResult<{ svg: string }>>;
  };
  cas: {
    simplify(
      latexOrParams: string | LightspearCasSimplifyParams,
    ): Promise<LightspearCommandResult<LightspearCasSimplifyResult>>;
    expand(
      latexOrParams: string | LightspearCasExpandParams,
    ): Promise<LightspearCommandResult<LightspearCasExpandResult>>;
    factor(
      latexOrParams: string | LightspearCasFactorParams,
    ): Promise<LightspearCommandResult<LightspearCasFactorResult>>;
    solve(
      latexOrParams: string | LightspearCasSolveParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearCasSolveResult>>;
    differentiate(
      latexOrParams: string | LightspearCasDifferentiateParams,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearCasDifferentiateResult>>;
    evaluate(
      latexOrParams: string | LightspearCasEvaluateParams,
    ): Promise<LightspearCommandResult<LightspearCasEvaluateResult>>;
  };
  destroy(): void;
}
