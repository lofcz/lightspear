import type { EuclidianModeValue, GgbApi } from "../engine/types";

export type LightspearCommandType =
  | "scene.get"
  | "scene.clear"
  | "objects.eval"
  | "objects.evalLatex"
  | "objects.evalMathml"
  | "objects.update"
  | "objects.delete"
  | "objects.rename"
  | "sliders.create"
  | "sliders.update"
  | "sliders.animate"
  | "tools.setMode"
  | "view.getBounds"
  | "view.setBounds"
  | "view.setAxes"
  | "view.setGrid"
  | "view.reset"
  | "view.screenshot"
  | "history.undo"
  | "history.redo"
  | "io.exportXml"
  | "io.importXml"
  | "io.exportGgb"
  | "io.importGgb";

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
  step: number;
  animating: boolean;
}

export interface LightspearSliderUpdateParams {
  name: string;
  min?: number;
  max?: number;
  step?: number;
}

export interface LightspearViewBounds {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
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
  slider?: LightspearSliderInfo;
}

export interface LightspearSceneSnapshot {
  sceneVersion: number;
  mode: number;
  gridVisible: boolean;
  axesVisible: LightspearAxesVisible;
  bounds: LightspearViewBounds;
  objectCount: number;
  objects: LightspearSceneObject[];
}

export interface LightspearBridgeEvent {
  type:
    | "sceneChanged"
    | "objectAdded"
    | "objectRemoved"
    | "objectUpdated"
    | "objectRenamed"
    | "modeChanged"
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
  caption?: string;
  fixed?: boolean;
  animating?: boolean;
  animationSpeed?: number;
}

export interface LightspearController {
  readonly api: GgbApi;
  getState(): LightspearSceneSnapshot;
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

  // Typed domain convenience wrappers
  scene: {
    get(): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
    clear(): Promise<LightspearCommandResult<LightspearSceneSnapshot>>;
  };
  objects: {
    eval(
      command: string | string[],
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<{ labels: string[]; objects: LightspearSceneObject[] }>>;
    evalLatex(
      latex: string,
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
      bounds: LightspearViewBounds,
      meta?: LightspearCommandMeta,
    ): Promise<LightspearCommandResult<LightspearViewBounds>>;
    setAxes(x: boolean, y?: boolean, meta?: LightspearCommandMeta): Promise<LightspearCommandResult>;
    setGrid(visible: boolean, meta?: LightspearCommandMeta): Promise<LightspearCommandResult>;
    reset(meta?: LightspearCommandMeta): Promise<LightspearCommandResult>;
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
  };
  destroy(): void;
}
