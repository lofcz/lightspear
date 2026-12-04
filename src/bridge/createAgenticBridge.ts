import type { GgbApi } from "../engine/types";
import type {
  LightspearAgentCommand,
  LightspearAxesVisible,
  LightspearBatchOptions,
  LightspearBridgeEvent,
  LightspearCommandDescriptor,
  LightspearCommandError,
  LightspearCommandResult,
  LightspearCommandType,
  LightspearController,
  LightspearObjectPatch,
  LightspearSceneObject,
  LightspearSceneSnapshot,
  LightspearSliderInfo,
  LightspearViewBounds,
} from "./types";

const COMMAND_DOCS: LightspearCommandDescriptor[] = [
  {
    type: "scene.get",
    domain: "scene",
    description: "Returns a compact JSON snapshot of all math objects, view mode, and slider bounds.",
    mutates: false,
  },
  {
    type: "scene.clear",
    domain: "scene",
    description: "Clears all objects and starts a fresh empty construction.",
    mutates: true,
  },
  {
    type: "objects.eval",
    domain: "objects",
    description: "Evaluates one or more GeoGebra commands (e.g. 'f(x) = a*x^2', 'A = (1, 2)', 'Circle(A, 3)').",
    mutates: true,
    payloadExample: { command: "f(x) = sin(x)" },
  },
  {
    type: "objects.evalLatex",
    domain: "objects",
    description: "Evaluates a LaTeX math expression using the engine's native TeXFormula/TeXAtomSerializer parser.",
    mutates: true,
    payloadExample: { latex: "f(x) = \\frac{1}{2}x^{2} + \\sin\\left(x\\right)" },
  },
  {
    type: "objects.evalMathml",
    domain: "objects",
    description: "Evaluates a Presentation MathML expression using the engine's native MathMLParser.",
    mutates: true,
    payloadExample: { mathml: "<mrow><mi>x</mi><mo>+</mo><mn>1</mn></mrow>" },
  },
  {
    type: "objects.update",
    domain: "objects",
    description: "Updates an existing object's coordinates, numeric value, color, visibility, or styling.",
    mutates: true,
    payloadExample: { name: "A", patch: { coords: [2, 3], color: "#2563eb" } },
  },
  {
    type: "objects.delete",
    domain: "objects",
    description: "Deletes one or more objects by label.",
    mutates: true,
    payloadExample: { name: "A" },
  },
  {
    type: "objects.rename",
    domain: "objects",
    description: "Renames an existing object.",
    mutates: true,
    payloadExample: { oldName: "A", newName: "P" },
  },
  {
    type: "sliders.create",
    domain: "sliders",
    description: "Creates a numeric slider with explicit min, max, step, and initial value.",
    mutates: true,
    payloadExample: { name: "a", min: -5, max: 5, step: 0.1, value: 1 },
  },
  {
    type: "sliders.update",
    domain: "sliders",
    description: "Updates an existing slider's min, max, or step bounds without breaking dependent objects.",
    mutates: true,
    payloadExample: { name: "a", min: -10, max: 10, step: 0.25 },
  },
  {
    type: "sliders.animate",
    domain: "sliders",
    description: "Starts or stops animation on a slider or free point.",
    mutates: true,
    payloadExample: { name: "a", animating: true, speed: 1 },
  },
  {
    type: "tools.setMode",
    domain: "tools",
    description: "Switches the active interactive mouse tool on the canvas (EuclidianMode constant).",
    mutates: false,
    payloadExample: { mode: 10 },
  },
  {
    type: "view.getBounds",
    domain: "view",
    description: "Returns the live visible 2D coordinate window [xmin, xmax] x [ymin, ymax].",
    mutates: false,
  },
  {
    type: "view.setBounds",
    domain: "view",
    description: "Sets the visible 2D coordinate window [xmin, xmax] x [ymin, ymax].",
    mutates: true,
    payloadExample: { xmin: -10, xmax: 10, ymin: -6, ymax: 6 },
  },
  {
    type: "view.setAxes",
    domain: "view",
    description: "Shows or hides the X and Y coordinate axes.",
    mutates: true,
    payloadExample: { x: true, y: true },
  },
  {
    type: "view.setGrid",
    domain: "view",
    description: "Shows or hides the coordinate grid.",
    mutates: true,
    payloadExample: { visible: true },
  },
  {
    type: "view.reset",
    domain: "view",
    description: "Resets the coordinate window to the default viewport.",
    mutates: true,
  },
  {
    type: "view.screenshot",
    domain: "view",
    description: "Captures the live canvas as a PNG data URL for visual inspection.",
    mutates: false,
    payloadExample: { scale: 1.5, transparent: false },
  },
  {
    type: "history.undo",
    domain: "history",
    description: "Undoes the last construction checkpoint.",
    mutates: true,
  },
  {
    type: "history.redo",
    domain: "history",
    description: "Redoes the last undone checkpoint.",
    mutates: true,
  },
  {
    type: "io.exportXml",
    domain: "io",
    description: "Exports the full construction XML.",
    mutates: false,
  },
  {
    type: "io.importXml",
    domain: "io",
    description: "Replaces the construction from raw GeoGebra XML.",
    mutates: true,
  },
  {
    type: "io.exportGgb",
    domain: "io",
    description: "Exports the construction as a base64-encoded .ggb archive.",
    mutates: false,
  },
  {
    type: "io.importGgb",
    domain: "io",
    description: "Replaces the construction from a base64-encoded .ggb archive.",
    mutates: true,
  },
];

const COMMAND_MAP = new Map<string, LightspearCommandDescriptor>(
  COMMAND_DOCS.map((d) => [d.type, d]),
);

function parseHexColor(color: string): [number, number, number] | null {
  const m = color.trim().match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  const hex = m[1];
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

const DEFAULT_BOUNDS: LightspearViewBounds = { xmin: -10, xmax: 10, ymin: -6, ymax: 6 };

const SUPERSCRIPT_MAP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
};

const COLON_NOTATION_TYPES = new Set([
  "line",
  "conic",
  "circle",
  "parabola",
  "ellipse",
  "hyperbola",
  "conicpart",
]);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getXmlAttr(attrs: string, key: string): string | undefined {
  const match = attrs.match(new RegExp(`\\b${key}="([^"]*)"`));
  return match ? match[1] : undefined;
}

function upsertXmlAttr(tag: string, attr: string, value: string): string {
  const attrRegex = new RegExp(`\\b${attr}="[^"]*"`);
  if (attrRegex.test(tag)) {
    return tag.replace(attrRegex, `${attr}="${value}"`);
  }
  return tag.replace(/\s*\/>$/, ` ${attr}="${value}"/>`);
}

function parseSliderFromXml(xml: string): LightspearSliderInfo | undefined {
  const sliderTagMatch = xml.match(/<slider\b([^>]*)\/>/);
  if (!sliderTagMatch) return undefined;
  const sliderAttrs = sliderTagMatch[1];
  const animTagMatch = xml.match(/<animation\b([^>]*)\/>/);
  const animAttrs = animTagMatch ? animTagMatch[1] : "";

  const minRaw = getXmlAttr(sliderAttrs, "min");
  const maxRaw = getXmlAttr(sliderAttrs, "max");
  const stepRaw = getXmlAttr(animAttrs, "step");
  const playingRaw = getXmlAttr(animAttrs, "playing");

  const min = minRaw !== undefined ? Number(minRaw) : -5;
  const max = maxRaw !== undefined ? Number(maxRaw) : 5;
  const step = stepRaw !== undefined ? Number(stepRaw) : 0.1;
  return {
    min: Number.isFinite(min) ? min : -5,
    max: Number.isFinite(max) ? max : 5,
    step: Number.isFinite(step) && step > 0 ? step : 0.1,
    animating: playingRaw === "true",
  };
}

function patchSliderXml(
  rawXml: string,
  params: { min: number; max: number; step: number },
): string {
  const elementMatch = rawXml.match(/<element\b[\s\S]*<\/element>/);
  let xml = elementMatch ? elementMatch[0] : rawXml;

  if (/<slider\b[^>]*\/>/.test(xml)) {
    xml = xml.replace(/<slider\b[^>]*\/>/, (tag) => {
      let next = upsertXmlAttr(tag, "min", String(params.min));
      next = upsertXmlAttr(next, "max", String(params.max));
      return next;
    });
  } else {
    const sliderTag = `\t<slider min="${params.min}" max="${params.max}" absoluteScreenLocation="true" width="200" x="38" y="58" fixed="false" horizontal="true" showAlgebra="true"/>\n`;
    xml = xml.replace(/<\/element>/, `${sliderTag}</element>`);
  }

  if (/<animation\b[^>]*\/>/.test(xml)) {
    xml = xml.replace(/<animation\b[^>]*\/>/, (tag) =>
      upsertXmlAttr(tag, "step", String(params.step)),
    );
  } else {
    const animTag = `\t<animation step="${params.step}" type="0" playing="false"/>\n`;
    xml = xml.replace(/<\/element>/, `${animTag}</element>`);
  }

  return xml;
}

function parseEuclidianViewFromXml(xml: string): {
  bounds: LightspearViewBounds;
  axesVisible: LightspearAxesVisible;
} {
  let bounds: LightspearViewBounds = { ...DEFAULT_BOUNDS };
  let axesX: boolean | undefined;
  let axesY: boolean | undefined;

  const evMatch = xml.match(/<euclidianView\b[^>]*>([\s\S]*?)<\/euclidianView>/);
  if (!evMatch) {
    return { bounds, axesVisible: { x: true, y: true } };
  }
  const evBody = evMatch[1];

  const sizeMatch = evBody.match(/<size\b([^>]*)\/?>/);
  const coordMatch = evBody.match(/<coordSystem\b([^>]*)\/?>/);
  if (sizeMatch && coordMatch) {
    const width = Number(getXmlAttr(sizeMatch[1], "width"));
    const height = Number(getXmlAttr(sizeMatch[1], "height"));
    const xZero = Number(getXmlAttr(coordMatch[1], "xZero"));
    const yZero = Number(getXmlAttr(coordMatch[1], "yZero"));
    const scale = Number(getXmlAttr(coordMatch[1], "scale"));
    const yscaleAttr = getXmlAttr(coordMatch[1], "yscale");
    const yscale = yscaleAttr !== undefined ? Number(yscaleAttr) : scale;

    if (
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      Number.isFinite(xZero) &&
      Number.isFinite(yZero) &&
      Number.isFinite(scale) &&
      scale > 0 &&
      Number.isFinite(yscale) &&
      yscale > 0
    ) {
      bounds = {
        xmin: -xZero / scale,
        xmax: (width - xZero) / scale,
        ymin: -(height - yZero) / yscale,
        ymax: yZero / yscale,
      };
    }
  }

  const evSettingsMatch = evBody.match(/<evSettings\b([^>]*)\/?>/);
  const fallbackAxes = evSettingsMatch
    ? getXmlAttr(evSettingsMatch[1], "axes") !== "false"
    : true;

  const axisRegex = /<axis\b([^>]*)\/?>/g;
  let axisMatch: RegExpExecArray | null;
  while ((axisMatch = axisRegex.exec(evBody)) !== null) {
    const attrs = axisMatch[1];
    const id = getXmlAttr(attrs, "id");
    const show = getXmlAttr(attrs, "show");
    if (id === "0" && show !== undefined) {
      axesX = show !== "false";
    } else if (id === "1" && show !== undefined) {
      axesY = show !== "false";
    }
  }

  return {
    bounds,
    axesVisible: {
      x: axesX ?? fallbackAxes,
      y: axesY ?? fallbackAxes,
    },
  };
}

function readEuclidianViewState(api: GgbApi): {
  bounds: LightspearViewBounds;
  axesVisible: LightspearAxesVisible;
} {
  try {
    return parseEuclidianViewFromXml(api.getXML() || "");
  } catch {
    return { bounds: { ...DEFAULT_BOUNDS }, axesVisible: { x: true, y: true } };
  }
}

function convertCommandBrackets(expr: string): string {
  let out = "";
  const stack: boolean[] = [];
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "[") {
      const prevChar = i > 0 ? expr[i - 1] : "";
      const isCommandCall = /[A-Za-z0-9_]/.test(prevChar);
      stack.push(isCommandCall);
      out += isCommandCall ? "(" : "[";
    } else if (ch === "]") {
      const wasCommandCall = stack.pop();
      out += wasCommandCall ? ")" : "]";
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeGeoGebraFormula(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const withCarets = trimmed.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (seq) => {
    const digits = [...seq].map((c) => SUPERSCRIPT_MAP[c] ?? c).join("");
    return digits.length > 1 ? `^{${digits}}` : `^${digits}`;
  });
  return convertCommandBrackets(withCarets);
}

function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n) < 1e-12) return "0";
  const rounded = Number(n.toFixed(4));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function startsWithNamePrefix(expr: string, name: string): boolean {
  return new RegExp(`^${escapeRegex(name)}\\s*(?:\\([^)]*\\))?\\s*[:=]`).test(expr);
}

function extractLhsLabel(expr: string): string | null {
  const trimmed = expr.trim();
  const match = trimmed.match(
    /^([a-zA-Z](?:[a-zA-Z0-9_]*|_\{[a-zA-Z0-9]+\})?)\s*(?:\([^)]*\))?\s*[:=]/,
  );
  if (!match) return null;
  return match[1].replace(/^([a-zA-Z]+)_\{([a-zA-Z0-9]+)\}$/, "$1_$2");
}

function shouldStoreSymbolicLatex(api: GgbApi, label: string): boolean {
  if (!api.exists(label)) return false;
  const type = api.getObjectType(label);
  const independent = api.isIndependent(label);
  if (independent && (type === "numeric" || type === "point" || type === "angle")) {
    return false;
  }
  return true;
}

function renameSymbolicLatexKey(map: Map<string, string>, oldName: string, newName: string) {
  const prev = map.get(oldName);
  if (prev === undefined) return;
  map.delete(oldName);
  const prefixRe = new RegExp(`^${escapeRegex(oldName)}(?=\\s*(?:\\(|[:=]|$))`);
  const updated = prefixRe.test(prev) ? prev.replace(prefixRe, newName) : prev;
  map.set(newName, updated);
}

function buildExpressionInput(params: {
  name: string;
  type: string;
  definition: string;
  command: string;
  valueString: string;
  independent: boolean;
  value?: number;
  coords?: { x: number; y: number };
}): string {
  const { name, type, definition, command, valueString, independent, value, coords } = params;

  if (independent && type === "numeric" && value !== undefined && Number.isFinite(value)) {
    return `${name} = ${formatCompactNumber(value)}`;
  }

  if (
    independent &&
    type === "point" &&
    coords &&
    Number.isFinite(coords.x) &&
    Number.isFinite(coords.y)
  ) {
    return `${name} = (${formatCompactNumber(coords.x)}, ${formatCompactNumber(coords.y)})`;
  }

  const rawFormula = command.trim() || definition.trim();
  if (rawFormula) {
    const formula = normalizeGeoGebraFormula(rawFormula);
    if (startsWithNamePrefix(formula, name)) {
      return formula;
    }
    if (type === "function") {
      return `${name}(x) = ${formula}`;
    }
    if (COLON_NOTATION_TYPES.has(type)) {
      return `${name}: ${formula}`;
    }
    return `${name} = ${formula}`;
  }

  const normalizedVal = normalizeGeoGebraFormula(valueString);
  if (normalizedVal) {
    return normalizedVal;
  }

  return name;
}

function buildEvaluatedValue(params: {
  type: string;
  definition: string;
  command: string;
  independent: boolean;
  defined: boolean;
  value?: number;
  coords?: { x: number; y: number };
}): string | undefined {
  const { type, definition, command, independent, defined, value, coords } = params;
  if (independent || !defined) return undefined;

  const rawDef = (definition || command).trim();
  if (!rawDef) return undefined;

  if (type === "point" && coords && Number.isFinite(coords.x) && Number.isFinite(coords.y)) {
    const formatted = `(${formatCompactNumber(coords.x)}, ${formatCompactNumber(coords.y)})`;
    if (formatted.replace(/\s+/g, "") !== rawDef.replace(/\s+/g, "")) {
      return formatted;
    }
    return undefined;
  }

  if (type === "numeric" && value !== undefined && Number.isFinite(value)) {
    const formatted = formatCompactNumber(value);
    if (formatted !== rawDef) {
      return formatted;
    }
    return undefined;
  }

  if (type === "angle" && value !== undefined && Number.isFinite(value)) {
    const deg = `${formatCompactNumber((value * 180) / Math.PI)}°`;
    if (deg !== rawDef) {
      return deg;
    }
    return undefined;
  }

  return undefined;
}

function inspectObject(
  api: GgbApi,
  name: string,
  symbolicLatexMap?: Map<string, string>,
): LightspearSceneObject {
  const type = api.getObjectType(name) || "unknown";
  const xml = api.getXML(name) || "";
  const isPoint = type === "point";
  const isNumeric = type === "numeric" || type === "angle";
  const rawVal = isNumeric ? api.getValue(name) : undefined;
  const value = rawVal !== undefined && Number.isFinite(rawVal) ? rawVal : undefined;
  const coords = isPoint ? { x: api.getXcoord(name), y: api.getYcoord(name) } : undefined;
  const slider = type === "numeric" ? parseSliderFromXml(xml) : undefined;
  const definition = api.getDefinitionString(name, false) || "";
  const command = api.getCommandString(name, false) || "";
  const valueString = api.getValueString(name, false) || "";
  const independent = api.isIndependent(name);
  const defined = api.isDefined(name);
  const caption = api.getCaption(name, false) || "";
  const lineStyle = api.getLineStyle(name) ?? 0;

  const expressionInput = buildExpressionInput({
    name,
    type,
    definition,
    command,
    valueString,
    independent,
    value,
    coords,
  });

  const evaluatedValue = buildEvaluatedValue({
    type,
    definition,
    command,
    independent,
    defined,
    value,
    coords,
  });

  const symbolicLatex = symbolicLatexMap?.get(name);

  return {
    name,
    type,
    definition,
    command,
    valueString,
    latex: api.getLaTeXString(name) || "",
    symbolicLatex,
    expressionInput,
    evaluatedValue,
    value,
    coords,
    visible: api.getVisible(name),
    labelVisible: api.getLabelVisible(name),
    caption,
    color: api.getColor(name) || "#1d4ed8",
    lineThickness: api.getLineThickness(name) || 2,
    lineStyle,
    pointSize: api.getPointSize(name) || 4,
    independent,
    defined,
    slider,
  };
}

function evalSingleCommand(api: GgbApi, cmd: string): { ok: boolean; labels: string[] } {
  const trimmed = cmd.trim();
  if (!trimmed) return { ok: false, labels: [] };
  const labelResult =
    typeof api.evalCommandGetLabelsNoException === "function"
      ? api.evalCommandGetLabelsNoException(trimmed)
      : api.evalCommandGetLabels(trimmed);

  if (labelResult === null || labelResult === undefined) {
    // Some commands (e.g. SetCoords / Delete) return null labels even when evalCommand succeeds
    const boolResult =
      typeof api.evalCommandNoException === "function"
        ? api.evalCommandNoException(trimmed)
        : api.evalCommand(trimmed);
    return { ok: Boolean(boolResult), labels: [] };
  }

  const labels = labelResult
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return { ok: true, labels };
}

export function createAgenticBridge(
  api: GgbApi,
  onDestroy: () => void,
): LightspearController {
  let destroyed = false;
  let sceneVersion = 0;
  let suppressNativeEvents = false;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(event: LightspearBridgeEvent) => void>();
  const symbolicLatexMap = new Map<string, string>();

  function restoreSymbolicLatexMap(saved: Map<string, string>) {
    symbolicLatexMap.clear();
    for (const [k, v] of saved) {
      symbolicLatexMap.set(k, v);
    }
  }

  function recordSymbolicExpression(label: string, rawExpression: string) {
    if (shouldStoreSymbolicLatex(api, label)) {
      symbolicLatexMap.set(label, rawExpression.trim());
    } else {
      symbolicLatexMap.delete(label);
    }
  }

  function emit(event: LightspearBridgeEvent) {
    for (const listener of listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("[lightspear] Bridge listener error:", err);
      }
    }
  }

  function snapshot(): LightspearSceneSnapshot {
    const names = api.getAllObjectNames() ?? [];
    const objects = names.map((name) => inspectObject(api, name, symbolicLatexMap));
    let mode = 0;
    try {
      mode = api.getMode();
    } catch {
      mode = 0;
    }
    let gridVisible = true;
    try {
      gridVisible = api.getGridVisible(1);
    } catch {
      gridVisible = true;
    }
    const { bounds, axesVisible } = readEuclidianViewState(api);
    return {
      sceneVersion,
      mode,
      gridVisible,
      axesVisible,
      bounds,
      objectCount: objects.length,
      objects,
    };
  }

  // Native GeoGebra listeners -> bridge events
  const onAdd = (name: string) => {
    if (suppressNativeEvents || destroyed) return;
    sceneVersion++;
    emit({ type: "objectAdded", sceneVersion, objectName: name });
    emit({ type: "sceneChanged", sceneVersion, objectName: name });
  };
  const onRemove = (name: string) => {
    if (suppressNativeEvents || destroyed) return;
    symbolicLatexMap.delete(name);
    sceneVersion++;
    emit({ type: "objectRemoved", sceneVersion, objectName: name });
    emit({ type: "sceneChanged", sceneVersion, objectName: name });
  };
  const onUpdate = (name: string) => {
    if (suppressNativeEvents || destroyed) return;
    if (!shouldStoreSymbolicLatex(api, name)) {
      symbolicLatexMap.delete(name);
    }
    sceneVersion++;
    emit({ type: "objectUpdated", sceneVersion, objectName: name });
  };
  const onRename = (oldName: string, newName: string) => {
    if (suppressNativeEvents || destroyed) return;
    renameSymbolicLatexKey(symbolicLatexMap, oldName, newName);
    sceneVersion++;
    emit({ type: "objectRenamed", sceneVersion, oldName, objectName: newName });
    emit({ type: "sceneChanged", sceneVersion, objectName: newName });
  };
  const onClear = () => {
    if (suppressNativeEvents || destroyed) return;
    symbolicLatexMap.clear();
    sceneVersion++;
    emit({ type: "sceneChanged", sceneVersion });
  };
  const onClient = (raw: Record<string, unknown>) => {
    if (suppressNativeEvents || destroyed) return;
    emit({ type: "clientEvent", sceneVersion, raw });
    if (raw && raw[0] === "setMode") {
      const modeNum = Number(raw[2]);
      if (Number.isFinite(modeNum)) {
        emit({ type: "modeChanged", sceneVersion, mode: modeNum });
      }
    }
  };

  api.registerAddListener(onAdd);
  api.registerRemoveListener(onRemove);
  api.registerUpdateListener(onUpdate);
  api.registerRenameListener(onRename);
  api.registerClearListener(onClear);
  api.registerClientListener(onClient);

  function canExecute(command: { type: string }): { ok: boolean; reason?: string } {
    if (destroyed) return { ok: false, reason: "Controller has been destroyed" };
    if (!COMMAND_MAP.has(command.type)) {
      return { ok: false, reason: `Unsupported command type: ${command.type}` };
    }
    return { ok: true };
  }

  function makeError(
    cmd: LightspearAgentCommand,
    code: string,
    message: string,
    path?: string,
  ): LightspearCommandResult {
    return {
      ok: false,
      commandId: cmd.id,
      type: cmd.type,
      changed: false,
      sceneVersion,
      errors: [{ code, message, path, recoverable: true }],
    };
  }

  async function runSingle(
    command: LightspearAgentCommand,
    opts: { commit: boolean; dryRun: boolean; emitEvents: boolean },
  ): Promise<LightspearCommandResult> {
    const cap = canExecute(command);
    if (!cap.ok) {
      const errRes = makeError(command, "UNSUPPORTED_COMMAND", cap.reason ?? "Cannot execute");
      if (opts.emitEvents) emit({ type: "commandFailed", sceneVersion, command, result: errRes });
      return errRes;
    }

    const descriptor = COMMAND_MAP.get(command.type)!;
    const payload = (command.payload ?? {}) as Record<string, unknown>;
    const beforeXml = descriptor.mutates ? api.getXML() : null;
    const beforeSymbolicLatex = descriptor.mutates ? new Map(symbolicLatexMap) : null;

    let result: LightspearCommandResult;

    try {
      suppressNativeEvents = true;
      result = await dispatchCommand(command, payload);
    } catch (err) {
      result = makeError(
        command,
        "EXECUTION_ERROR",
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      suppressNativeEvents = false;
    }

    if (descriptor.mutates && beforeXml !== null) {
      if (!result.ok || opts.dryRun) {
        suppressNativeEvents = true;
        try {
          api.setXML(beforeXml);
          if (beforeSymbolicLatex) restoreSymbolicLatexMap(beforeSymbolicLatex);
        } finally {
          suppressNativeEvents = false;
        }
        result.changed = false;
      } else if (result.changed) {
        if (opts.commit) {
          try {
            api.setUndoPoint();
          } catch {
            // Undo point is best-effort
          }
        }
        sceneVersion++;
        result.sceneVersion = sceneVersion;
      }
    }

    if (opts.emitEvents) {
      if (result.ok) {
        emit({ type: "commandApplied", sceneVersion, command, result });
        if (result.changed) emit({ type: "sceneChanged", sceneVersion });
      } else {
        emit({ type: "commandFailed", sceneVersion, command, result });
      }
    }

    return result;
  }

  async function dispatchCommand(
    cmd: LightspearAgentCommand,
    payload: Record<string, unknown>,
  ): Promise<LightspearCommandResult> {
    switch (cmd.type as LightspearCommandType) {
      case "scene.get":
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: snapshot(),
        };

      case "scene.clear":
        api.newConstruction();
        symbolicLatexMap.clear();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };

      case "objects.eval": {
        const rawList = Array.isArray(payload.commands)
          ? payload.commands
          : typeof payload.command === "string"
            ? [payload.command]
            : null;
        if (!rawList || rawList.length === 0) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "objects.eval requires 'command' (string) or 'commands' (string[])",
            "command",
          );
        }

        const allLabels: string[] = [];
        for (const item of rawList) {
          if (typeof item !== "string" || !item.trim()) {
            return makeError(cmd, "INVALID_COMMAND", "Each command must be a non-empty string");
          }
          const evalRes = evalSingleCommand(api, item);
          if (!evalRes.ok) {
            return makeError(
              cmd,
              "EVAL_FAILED",
              `GeoGebra could not evaluate command: ${item}`,
              "command",
            );
          }
          if (evalRes.labels.length === 1) {
            recordSymbolicExpression(evalRes.labels[0], item);
          } else if (evalRes.labels.length > 1) {
            const lhsLabel = extractLhsLabel(item);
            if (lhsLabel && evalRes.labels.includes(lhsLabel)) {
              recordSymbolicExpression(lhsLabel, item);
            }
          }
          allLabels.push(...evalRes.labels);
        }

        const uniqueLabels = [...new Set(allLabels)];
        const objects = uniqueLabels
          .filter((l) => api.exists(l))
          .map((l) => inspectObject(api, l, symbolicLatexMap));

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { labels: uniqueLabels, objects },
        };
      }

      case "objects.evalLatex": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.evalLatex requires non-empty 'latex'", "latex");
        }
        const beforeNamesList = api.getAllObjectNames() ?? [];
        const beforeNames = new Set(beforeNamesList);
        const beforeDefs = new Map<string, string>();
        for (const n of beforeNamesList) {
          beforeDefs.set(
            n,
            `${api.getDefinitionString(n, false) || ""}\0${api.getCommandString(n, false) || ""}`,
          );
        }
        const beforeXml = api.getXML();
        api.evalLaTeX(latex, typeof payload.mode === "number" ? payload.mode : 0);
        const afterXml = api.getXML();
        const afterNames = api.getAllObjectNames() ?? [];
        const addedLabels = afterNames.filter((n) => !beforeNames.has(n));
        if (addedLabels.length === 0 && afterXml === beforeXml) {
          return makeError(cmd, "EVAL_LATEX_FAILED", `Engine could not evaluate LaTeX: ${latex}`, "latex");
        }

        const lhsLabel = extractLhsLabel(latex);
        let resultLabels = addedLabels;
        if (addedLabels.length === 1) {
          recordSymbolicExpression(addedLabels[0], latex);
        } else if (addedLabels.length > 1 && lhsLabel && addedLabels.includes(lhsLabel)) {
          recordSymbolicExpression(lhsLabel, latex);
        } else if (addedLabels.length === 0) {
          // Existing object was redefined in-place
          if (lhsLabel && api.exists(lhsLabel)) {
            recordSymbolicExpression(lhsLabel, latex);
            resultLabels = [lhsLabel];
          } else {
            const changedDefs = afterNames.filter((n) => {
              const prev = beforeDefs.get(n);
              if (prev === undefined) return false;
              const curr = `${api.getDefinitionString(n, false) || ""}\0${api.getCommandString(n, false) || ""}`;
              return curr !== prev;
            });
            if (changedDefs.length === 1) {
              recordSymbolicExpression(changedDefs[0], latex);
              resultLabels = changedDefs;
            }
          }
        }

        const objects = resultLabels
          .filter((l) => api.exists(l))
          .map((l) => inspectObject(api, l, symbolicLatexMap));
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { labels: resultLabels, objects },
        };
      }

      case "objects.evalMathml": {
        const mathml = typeof payload.mathml === "string" ? payload.mathml.trim() : "";
        if (!mathml) {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.evalMathml requires non-empty 'mathml'", "mathml");
        }
        const beforeNames = new Set(api.getAllObjectNames() ?? []);
        const ok = api.evalMathML(mathml);
        if (!ok) {
          return makeError(cmd, "EVAL_MATHML_FAILED", "Engine could not evaluate MathML", "mathml");
        }
        const afterNames = api.getAllObjectNames() ?? [];
        const addedLabels = afterNames.filter((n) => !beforeNames.has(n));
        const objects = addedLabels
          .filter((l) => api.exists(l))
          .map((l) => inspectObject(api, l, symbolicLatexMap));
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { labels: addedLabels, objects },
        };
      }

      case "objects.update": {
        const name = payload.name;
        const patch = payload.patch as LightspearObjectPatch | undefined;
        if (typeof name !== "string" || !name) {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.update requires 'name'", "name");
        }
        if (!api.exists(name)) {
          return makeError(cmd, "NOT_FOUND", `Object '${name}' does not exist`, "name");
        }
        if (!patch || typeof patch !== "object") {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.update requires 'patch'", "patch");
        }

        if (patch.coords) {
          const [x, y] = Array.isArray(patch.coords)
            ? patch.coords
            : [patch.coords.x, patch.coords.y];
          api.setCoords(name, x, y);
          if (!shouldStoreSymbolicLatex(api, name)) symbolicLatexMap.delete(name);
        }
        if (typeof patch.value === "number") {
          api.setValue(name, patch.value);
          if (!shouldStoreSymbolicLatex(api, name)) symbolicLatexMap.delete(name);
        }
        if (typeof patch.color === "string") {
          const rgb = parseHexColor(patch.color);
          if (!rgb) {
            return makeError(cmd, "INVALID_COLOR", `Invalid hex color: ${patch.color}`, "patch.color");
          }
          api.setColor(name, rgb[0], rgb[1], rgb[2]);
        }
        if (typeof patch.lineThickness === "number") {
          api.setLineThickness(name, patch.lineThickness);
        }
        if (typeof patch.lineStyle === "number") {
          api.setLineStyle(name, patch.lineStyle);
        }
        if (typeof patch.pointSize === "number") {
          api.setPointSize(name, patch.pointSize);
        }
        if (typeof patch.visible === "boolean") {
          api.setVisible(name, patch.visible);
        }
        if (typeof patch.labelVisible === "boolean") {
          api.setLabelVisible(name, patch.labelVisible);
        }
        if (typeof patch.caption === "string") {
          api.setCaption(name, patch.caption);
        }
        if (typeof patch.fixed === "boolean") {
          api.setFixed(name, patch.fixed, !patch.fixed);
        }
        if (typeof patch.animationSpeed === "number") {
          api.setAnimationSpeed(name, patch.animationSpeed);
        }
        if (typeof patch.animating === "boolean") {
          api.setAnimating(name, patch.animating);
          if (patch.animating) api.startAnimation();
        }

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: inspectObject(api, name, symbolicLatexMap),
        };
      }

      case "objects.delete": {
        const names = Array.isArray(payload.names)
          ? payload.names
          : typeof payload.name === "string"
            ? [payload.name]
            : null;
        if (!names || names.length === 0) {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.delete requires 'name' or 'names'", "name");
        }
        const deleted: string[] = [];
        for (const n of names) {
          if (typeof n === "string" && api.exists(n)) {
            api.deleteObject(n);
            symbolicLatexMap.delete(n);
            deleted.push(n);
          }
        }
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: deleted.length > 0,
          sceneVersion,
          data: { deleted },
        };
      }

      case "objects.rename": {
        const oldName = payload.oldName;
        const newName = payload.newName;
        if (typeof oldName !== "string" || typeof newName !== "string") {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.rename requires 'oldName' and 'newName'");
        }
        if (!api.exists(oldName)) {
          return makeError(cmd, "NOT_FOUND", `Object '${oldName}' does not exist`, "oldName");
        }
        const ok = api.renameObject(oldName, newName);
        if (!ok) {
          return makeError(cmd, "RENAME_FAILED", `Could not rename '${oldName}' to '${newName}'`);
        }
        renameSymbolicLatexKey(symbolicLatexMap, oldName, newName);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { oldName, newName },
        };
      }

      case "sliders.create": {
        const name = payload.name;
        if (typeof name !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) {
          return makeError(cmd, "INVALID_PAYLOAD", "sliders.create requires a valid identifier 'name'", "name");
        }
        const min = typeof payload.min === "number" ? payload.min : -5;
        const max = typeof payload.max === "number" ? payload.max : 5;
        const step = typeof payload.step === "number" ? payload.step : 0.1;
        const value = typeof payload.value === "number" ? payload.value : (min + max) / 2;

        const createRes = evalSingleCommand(api, `${name} = Slider(${min}, ${max}, ${step})`);
        if (!createRes.ok) {
          return makeError(cmd, "SLIDER_CREATE_FAILED", `Failed to create slider '${name}'`);
        }
        symbolicLatexMap.delete(name);
        api.setValue(name, value);
        // Hide GeoGebra's on-canvas slider overlay by default; React sidebar controls it cleanly
        api.setVisible(name, false);

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: inspectObject(api, name, symbolicLatexMap),
        };
      }

      case "sliders.update": {
        const name = payload.name;
        if (typeof name !== "string" || !name) {
          return makeError(cmd, "INVALID_PAYLOAD", "sliders.update requires 'name'", "name");
        }
        if (!api.exists(name)) {
          return makeError(cmd, "NOT_FOUND", `Slider '${name}' does not exist`, "name");
        }
        const objType = api.getObjectType(name);
        if ((objType !== "numeric" && objType !== "angle") || !api.isIndependent(name)) {
          return makeError(
            cmd,
            "INVALID_TARGET",
            `Object '${name}' is not an independent numeric slider`,
            "name",
          );
        }

        const hasMin = payload.min !== undefined;
        const hasMax = payload.max !== undefined;
        const hasStep = payload.step !== undefined;
        if (!hasMin && !hasMax && !hasStep) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "sliders.update requires at least one of 'min', 'max', or 'step'",
          );
        }

        if (hasMin && (typeof payload.min !== "number" || !Number.isFinite(payload.min))) {
          return makeError(cmd, "INVALID_PAYLOAD", "sliders.update 'min' must be a finite number", "min");
        }
        if (hasMax && (typeof payload.max !== "number" || !Number.isFinite(payload.max))) {
          return makeError(cmd, "INVALID_PAYLOAD", "sliders.update 'max' must be a finite number", "max");
        }
        if (
          hasStep &&
          (typeof payload.step !== "number" || !Number.isFinite(payload.step) || payload.step <= 0)
        ) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "sliders.update 'step' must be a positive finite number",
            "step",
          );
        }

        const currentXml = api.getXML(name) || "";
        const existingSlider = parseSliderFromXml(currentXml);
        const nextMin = hasMin ? (payload.min as number) : (existingSlider?.min ?? -5);
        const nextMax = hasMax ? (payload.max as number) : (existingSlider?.max ?? 5);
        const nextStep = hasStep ? (payload.step as number) : (existingSlider?.step ?? 0.1);

        if (nextMin >= nextMax) {
          return makeError(
            cmd,
            "INVALID_BOUNDS",
            `Slider min (${nextMin}) must be strictly less than max (${nextMax})`,
          );
        }

        const updatedXml = patchSliderXml(currentXml, {
          min: nextMin,
          max: nextMax,
          step: nextStep,
        });
        api.evalXML(updatedXml);

        const currentVal = api.getValue(name);
        if (Number.isFinite(currentVal)) {
          if (currentVal < nextMin) {
            api.setValue(name, nextMin);
          } else if (currentVal > nextMax) {
            api.setValue(name, nextMax);
          }
        }

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: inspectObject(api, name, symbolicLatexMap),
        };
      }

      case "sliders.animate": {
        const name = payload.name;
        const animating = Boolean(payload.animating);
        if (typeof name !== "string" || !api.exists(name)) {
          return makeError(cmd, "NOT_FOUND", `Slider '${String(name)}' does not exist`, "name");
        }
        if (typeof payload.speed === "number") {
          api.setAnimationSpeed(name, payload.speed);
        }
        api.setAnimating(name, animating);
        if (animating) api.startAnimation();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { name, animating },
        };
      }

      case "tools.setMode": {
        const mode = Number(payload.mode);
        if (!Number.isFinite(mode)) {
          return makeError(cmd, "INVALID_PAYLOAD", "tools.setMode requires numeric 'mode'", "mode");
        }
        api.setMode(mode);
        emit({ type: "modeChanged", sceneVersion, mode });
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: { mode },
        };
      }

      case "view.getBounds": {
        const { bounds } = readEuclidianViewState(api);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: bounds,
        };
      }

      case "view.setBounds": {
        const { xmin, xmax, ymin, ymax } = payload as Record<string, number>;
        if (![xmin, xmax, ymin, ymax].every((n) => typeof n === "number" && Number.isFinite(n))) {
          return makeError(cmd, "INVALID_PAYLOAD", "view.setBounds requires numeric xmin, xmax, ymin, ymax");
        }
        if (xmin >= xmax || ymin >= ymax) {
          return makeError(cmd, "INVALID_BOUNDS", "xmin < xmax and ymin < ymax required");
        }
        api.setCoordSystem(xmin, xmax, ymin, ymax);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { xmin, xmax, ymin, ymax },
        };
      }

      case "view.setAxes": {
        const x = payload.x !== undefined ? Boolean(payload.x) : true;
        const y = payload.y !== undefined ? Boolean(payload.y) : x;
        api.setAxesVisible(x, y);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { x, y },
        };
      }

      case "view.setGrid": {
        const visible = Boolean(payload.visible);
        api.setGridVisible(visible);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { visible },
        };
      }

      case "view.reset":
        api.setCoordSystem(-10, 10, -6, 6);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { xmin: -10, xmax: 10, ymin: -6, ymax: 6 },
        };

      case "view.screenshot": {
        const scale = typeof payload.scale === "number" ? payload.scale : 1.5;
        const transparent = Boolean(payload.transparent);
        const base64 = api.getPNGBase64(scale, transparent, 144);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: {
            base64,
            dataUrl: `data:image/png;base64,${base64}`,
          },
        };
      }

      case "history.undo":
        api.undo();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };

      case "history.redo":
        api.redo();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };

      case "io.exportXml":
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: { xml: api.getXML() },
        };

      case "io.importXml": {
        if (typeof payload.xml !== "string" || !payload.xml.trim()) {
          return makeError(cmd, "INVALID_PAYLOAD", "io.importXml requires non-empty 'xml'", "xml");
        }
        api.setXML(payload.xml);
        symbolicLatexMap.clear();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };
      }

      case "io.exportGgb":
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: { base64: api.getBase64(false) },
        };

      case "io.importGgb": {
        if (typeof payload.base64 !== "string" || !payload.base64.trim()) {
          return makeError(cmd, "INVALID_PAYLOAD", "io.importGgb requires non-empty 'base64'", "base64");
        }
        await new Promise<void>((resolve) => {
          api.setBase64(payload.base64 as string, () => resolve());
        });
        symbolicLatexMap.clear();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };
      }
    }
  }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task, task);
    queue = next.catch(() => {});
    return next;
  }

  function execute<TData = unknown>(
    command: LightspearAgentCommand,
  ): Promise<LightspearCommandResult<TData>> {
    return enqueue(
      () =>
        runSingle(command, {
          commit: command.meta?.commit !== false,
          dryRun: Boolean(command.meta?.dryRun),
          emitEvents: true,
        }) as Promise<LightspearCommandResult<TData>>,
    );
  }

  function executeBatch(
    commands: LightspearAgentCommand[],
    options: LightspearBatchOptions = {},
  ): Promise<LightspearCommandResult[]> {
    const atomic = options.atomic !== false;
    const commit = options.commit !== false;
    const dryRun = Boolean(options.dryRun);

    return enqueue(async () => {
      const preBatchXml = api.getXML();
      const preBatchVersion = sceneVersion;
      const preBatchSymbolicLatex = new Map(symbolicLatexMap);
      const results: LightspearCommandResult[] = [];
      let anyChanged = false;
      let failed = false;

      for (let i = 0; i < commands.length; i++) {
        const cmd = commands[i];
        if (failed && atomic) {
          results.push(makeError(cmd, "BATCH_SKIPPED", "Skipped because an earlier command in the atomic batch failed"));
          continue;
        }
        const res = await runSingle(cmd, {
          commit: false,
          dryRun: false,
          emitEvents: false,
        });
        results.push(res);
        if (res.changed) anyChanged = true;
        if (!res.ok) {
          failed = true;
        }
      }

      if ((failed && atomic) || dryRun) {
        suppressNativeEvents = true;
        try {
          api.setXML(preBatchXml);
          restoreSymbolicLatexMap(preBatchSymbolicLatex);
        } finally {
          suppressNativeEvents = false;
        }
        sceneVersion = preBatchVersion;
        for (const r of results) {
          if (r.ok && r.changed) {
            r.changed = false;
            r.sceneVersion = sceneVersion;
            if (failed && atomic) {
              r.warnings = [
                ...(r.warnings ?? []),
                {
                  code: "BATCH_ROLLED_BACK",
                  message: "Rolled back because another command in the atomic batch failed",
                },
              ];
            }
          }
        }
        if (failed) {
          emit({ type: "commandFailed", sceneVersion, result: results.find((r) => !r.ok) });
        }
      } else if (anyChanged) {
        if (commit) {
          try {
            api.setUndoPoint();
          } catch {
            // Best-effort undo checkpoint
          }
        }
        emit({ type: "sceneChanged", sceneVersion });
      }

      return results;
    });
  }

  const controller: LightspearController = {
    api,
    getState: snapshot,
    execute,
    executeBatch,
    canExecute,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    domains: () => [...new Set(COMMAND_DOCS.map((d) => d.domain))],
    describe: (type) => COMMAND_MAP.get(type),
    docs: () => COMMAND_DOCS.slice(),

    scene: {
      get: () => execute({ type: "scene.get" }),
      clear: () => execute({ type: "scene.clear" }),
    },
    objects: {
      eval: (command, meta) =>
        execute({
          type: "objects.eval",
          payload: Array.isArray(command) ? { commands: command } : { command },
          meta,
        }),
      evalLatex: (latex, meta) =>
        execute({
          type: "objects.evalLatex",
          payload: { latex },
          meta,
        }),
      evalMathml: (mathml, meta) =>
        execute({
          type: "objects.evalMathml",
          payload: { mathml },
          meta,
        }),
      update: (name, patch, meta) =>
        execute({ type: "objects.update", payload: { name, patch }, meta }),
      delete: (name, meta) =>
        execute({
          type: "objects.delete",
          payload: Array.isArray(name) ? { names: name } : { name },
          meta,
        }),
      rename: (oldName, newName, meta) =>
        execute({ type: "objects.rename", payload: { oldName, newName }, meta }),
    },
    sliders: {
      create: (params, meta) => execute({ type: "sliders.create", payload: params, meta }),
      update: (params, meta) => execute({ type: "sliders.update", payload: params, meta }),
      animate: (name, animating, speed, meta) =>
        execute({ type: "sliders.animate", payload: { name, animating, speed }, meta }),
    },
    tools: {
      setMode: (mode, meta) => execute({ type: "tools.setMode", payload: { mode }, meta }),
    },
    view: {
      getBounds: () => execute({ type: "view.getBounds" }),
      setBounds: (bounds, meta) => execute({ type: "view.setBounds", payload: bounds, meta }),
      setAxes: (x, y, meta) => execute({ type: "view.setAxes", payload: { x, y }, meta }),
      setGrid: (visible, meta) => execute({ type: "view.setGrid", payload: { visible }, meta }),
      reset: (meta) => execute({ type: "view.reset", meta }),
      screenshot: (options) => execute({ type: "view.screenshot", payload: options }),
    },
    history: {
      undo: () => execute({ type: "history.undo" }),
      redo: () => execute({ type: "history.redo" }),
    },
    io: {
      exportXml: () => execute({ type: "io.exportXml" }),
      importXml: (xml) => execute({ type: "io.importXml", payload: { xml } }),
      exportGgb: () => execute({ type: "io.exportGgb" }),
      importGgb: (base64) => execute({ type: "io.importGgb", payload: { base64 } }),
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      try {
        api.unregisterAddListener(onAdd);
        api.unregisterRemoveListener(onRemove);
        api.unregisterUpdateListener(onUpdate);
        api.unregisterRenameListener(onRename);
        api.unregisterClearListener(onClear);
        api.unregisterClientListener(onClient);
      } catch {
        // Ignore teardown unregister errors
      }
      emit({ type: "destroyed", sceneVersion });
      listeners.clear();
      symbolicLatexMap.clear();
      onDestroy();
    },
  };

  return controller;
}
