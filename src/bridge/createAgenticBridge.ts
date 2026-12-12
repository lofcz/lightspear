import type { GgbApi } from "../engine/types";
import type { EngineViewport } from "../engine/viewport";
import {
  casDifferentiate,
  casEvaluate,
  casExpand,
  casFactor,
  casSimplify,
  casSolve,
  formatMathJsonForGeoGebra,
  getComputeEngine,
  mightBeCasCall,
  parseCasCall,
  type CasSceneContext,
  type CasSolveResult,
  type ParsedCasCall,
} from "../cas/cortexCas";
import type {
  LightspearAgentCommand,
  LightspearAngleStyle,
  LightspearAxesVisible,
  LightspearBatchOptions,
  LightspearBridgeEvent,
  LightspearCommandDescriptor,
  LightspearCommandError,
  LightspearCommandResult,
  LightspearCommandType,
  LightspearController,
  LightspearGeometryArg,
  LightspearGeometryConstructKind,
  LightspearGeometryMeasureKind,
  LightspearMacroTool,
  LightspearManifest,
  LightspearObjectPatch,
  LightspearSceneObject,
  LightspearSceneSnapshot,
  LightspearSceneSummary,
  LightspearSceneSummaryObject,
  LightspearSliderInfo,
  LightspearViewBounds,
} from "./types";
import {
  inspectGgbArchive,
  normalizeArchiveBase64,
  rewriteArchiveConstructionXml,
  type InspectedGgbArchive,
} from "./ggbArchive";
import {
  DEFAULT_EUCLIDIAN_BOUNDS,
  DEFAULT_EUCLIDIAN_CANVAS_HEIGHT,
  DEFAULT_EUCLIDIAN_CANVAS_WIDTH,
  extractInnerMacrosXml,
  parseEuclidianViewXml,
  parseMacrosXml,
  parseSliderXml,
  parseXmlDocument,
  patchAngleStyleElementXml,
  patchSliderElementXml,
  readAngleStyleXml,
} from "./xmlUtils";

/** GeoGebra label modes (GeoElementND.LABEL_NAME / LABEL_CAPTION). */
const LABEL_MODE_NAME = 0;
const LABEL_MODE_CAPTION = 3;

export { getComputeEngine };

declare const __LIGHTSPEAR_VERSION__: string | undefined;

const BRIDGE_VERSION =
  typeof __LIGHTSPEAR_VERSION__ === "string" ? __LIGHTSPEAR_VERSION__ : "0.0.0-dev";

const COMMAND_DOCS: LightspearCommandDescriptor[] = [
  {
    type: "scene.get",
    domain: "scene",
    description: "Returns a full JSON snapshot of all math objects, view mode, bounds, and slider metadata.",
    mutates: false,
  },
  {
    type: "scene.summary",
    domain: "scene",
    description: "Returns a token-efficient compact overview of the scene optimized for LLM context windows.",
    mutates: false,
  },
  {
    type: "scene.clear",
    domain: "scene",
    description: "Clears all objects and starts a fresh empty construction.",
    mutates: true,
  },
  {
    type: "objects.get",
    domain: "objects",
    description: "Returns full metadata for a single math object by label.",
    mutates: false,
    payloadExample: { name: "f" },
  },
  {
    type: "objects.list",
    domain: "objects",
    description: "Returns all math objects, optionally filtered by type, visibility, or independence.",
    mutates: false,
    payloadExample: { type: "point", visible: true },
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
    description:
      "Evaluates a LaTeX math expression using the engine's native TeXFormula/TeXAtomSerializer parser. Supports optional targetName for clean in-place redefinition.",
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
    description:
      "Updates an existing object's coordinates, numeric value, color, visibility, styling, caption (shown as its label) or angle interval (angleStyle: notReflex 0–180° is the default for new angles, anticlockwise 0–360°, reflex 180–360°).",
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
    type: "geometry.construct",
    domain: "geometry",
    description:
      "Constructs a typed geometric object (point, segment, line, ray, vector, midpoint, perpendicular, parallel, bisector, angleBisector, tangent, circle, circumcircle, polygon, regularPolygon, intersect, reflect, translate, rotate, extremum, roots) with optional name and styling.",
    mutates: true,
    payloadExample: { kind: "circle", args: ["A", 3], name: "c", color: "#2563eb" },
  },
  {
    type: "geometry.measure",
    domain: "geometry",
    description:
      "Measures distance, angle, area, or slope between target objects. Set keepObject: false to measure without leaving a scene object behind.",
    mutates: true,
    payloadExample: { kind: "distance", targets: ["A", "B"], keepObject: false },
  },
  {
    type: "geometry.stabilize",
    domain: "geometry",
    description:
      "Makes the construction hold under dragging: a point on a path that sits on another point is moved along its path, and a movable point whose drag would pull objects apart that touch now (a point off its line or circle, two coinciding points apart) is fixed in place. Properly dependent constructions stay fully draggable.",
    mutates: true,
    payloadExample: {},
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
    description:
      "Sets the visible 2D coordinate window [xmin, xmax] x [ymin, ymax], locking 1:1 equal aspect ratio by default unless lockAspect is false. With includeObjects: true the window also grows to hold every visible point and circle.",
    mutates: true,
    payloadExample: { xmin: -10, xmax: 10, ymin: -6, ymax: 6 },
  },
  {
    type: "view.zoom",
    domain: "view",
    description:
      "Zooms the viewport deterministically around an optional center point (factor > 1 zooms in, 0 < factor < 1 zooms out) while preserving 1:1 aspect ratio.",
    mutates: true,
    payloadExample: { factor: 2, centerX: 0, centerY: 0 },
  },
  {
    type: "view.fitObjects",
    domain: "view",
    description:
      "Fits the viewport cleanly around visible points and circles (or sampled functions when there are none) with padding and 1:1 aspect ratio.",
    mutates: true,
    payloadExample: { padding: 0.15 },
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
    description: "Resets the coordinate window to the default viewport with 1:1 aspect ratio.",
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
    description:
      "Replaces the construction from a base64-encoded .ggb archive (or non-destructively imports custom tools if given a .ggt archive).",
    mutates: true,
  },
  {
    type: "io.importGgt",
    domain: "io",
    description:
      "Non-destructively imports custom tool macros from a base64-encoded .ggt archive (or raw <macro> XML) without clearing existing scene objects.",
    mutates: true,
  },
  {
    type: "io.exportSvg",
    domain: "io",
    description: "Exports the live viewport as a vector SVG string.",
    mutates: false,
  },
  {
    type: "cas.simplify",
    domain: "cas",
    description: "Symbolically simplifies a LaTeX or ASCII math expression via Cortex Compute Engine.",
    mutates: false,
    payloadExample: { latex: "\\frac{x^2 - 1}{x - 1}" },
  },
  {
    type: "cas.expand",
    domain: "cas",
    description: "Symbolically expands products and powers in a math expression via Cortex Compute Engine.",
    mutates: false,
    payloadExample: { latex: "(x + 1)^3" },
  },
  {
    type: "cas.factor",
    domain: "cas",
    description: "Symbolically factors a polynomial or algebraic expression via Cortex Compute Engine.",
    mutates: false,
    payloadExample: { latex: "x^2 - 9" },
  },
  {
    type: "cas.solve",
    domain: "cas",
    description:
      "Symbolically solves an equation for a given or auto-detected variable. Set plotSolutions: true to also plot real numeric roots as points (root, 0) on the canvas.",
    mutates: true,
    payloadExample: { latex: "x^2 - 5x + 6 = 0", plotSolutions: true },
  },
  {
    type: "cas.differentiate",
    domain: "cas",
    description:
      "Computes the n-th symbolic derivative with respect to a given or auto-detected variable. Set plot: true to evaluate and plot the derivative on the canvas.",
    mutates: true,
    payloadExample: { latex: "x^3 \\sin(x)", variable: "x", order: 1, plot: true },
  },
  {
    type: "cas.evaluate",
    domain: "cas",
    description: "Evaluates a math expression symbolically and numerically via Cortex Compute Engine.",
    mutates: false,
    payloadExample: { latex: "\\sin(\\pi/6) + 2^3" },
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

const DEFAULT_BOUNDS: LightspearViewBounds = DEFAULT_EUCLIDIAN_BOUNDS;
const DEFAULT_CANVAS_WIDTH = DEFAULT_EUCLIDIAN_CANVAS_WIDTH;
const DEFAULT_CANVAS_HEIGHT = DEFAULT_EUCLIDIAN_CANVAS_HEIGHT;

function enforceEqualAspect(
  bounds: LightspearViewBounds,
  canvasWidth: number,
  canvasHeight: number,
): LightspearViewBounds {
  const worldW = bounds.xmax - bounds.xmin;
  const worldH = bounds.ymax - bounds.ymin;
  if (!Number.isFinite(worldW) || !Number.isFinite(worldH) || worldW <= 0 || worldH <= 0) {
    return { ...bounds };
  }

  const aspect =
    Number.isFinite(canvasWidth) &&
    Number.isFinite(canvasHeight) &&
    canvasWidth > 0 &&
    canvasHeight > 0
      ? canvasWidth / canvasHeight
      : DEFAULT_CANVAS_WIDTH / DEFAULT_CANVAS_HEIGHT;

  const currentAspect = worldW / worldH;
  if (Math.abs(currentAspect - aspect) < 1e-9) {
    return { ...bounds };
  }

  if (currentAspect < aspect) {
    const newWorldW = worldH * aspect;
    const cx = (bounds.xmin + bounds.xmax) / 2;
    return {
      xmin: cx - newWorldW / 2,
      xmax: cx + newWorldW / 2,
      ymin: bounds.ymin,
      ymax: bounds.ymax,
    };
  }

  const newWorldH = worldW / aspect;
  const cy = (bounds.ymin + bounds.ymax) / 2;
  return {
    xmin: bounds.xmin,
    xmax: bounds.xmax,
    ymin: cy - newWorldH / 2,
    ymax: cy + newWorldH / 2,
  };
}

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

const CONTINUOUS_GGB_STEP = 0.0001;

function readEuclidianViewState(api: GgbApi): {
  bounds: LightspearViewBounds;
  axesVisible: LightspearAxesVisible;
  canvasSize: { width: number; height: number };
} {
  try {
    const parsed = parseEuclidianViewXml(api.getXML() || "");
    return {
      bounds: parsed.bounds,
      axesVisible: parsed.axesVisible,
      canvasSize: parsed.canvasSize,
    };
  } catch {
    return {
      bounds: { ...DEFAULT_BOUNDS },
      axesVisible: { x: true, y: true },
      canvasSize: { width: DEFAULT_CANVAS_WIDTH, height: DEFAULT_CANVAS_HEIGHT },
    };
  }
}

const VALID_GEOMETRY_CONSTRUCT_KINDS = new Set<LightspearGeometryConstructKind>([
  "point",
  "segment",
  "line",
  "ray",
  "vector",
  "midpoint",
  "perpendicular",
  "parallel",
  "bisector",
  "angleBisector",
  "tangent",
  "circle",
  "circumcircle",
  "polygon",
  "regularPolygon",
  "intersect",
  "reflect",
  "translate",
  "rotate",
  "extremum",
  "roots",
]);

const MEASURE_COMMAND_MAP: Record<LightspearGeometryMeasureKind, string> = {
  distance: "Distance",
  angle: "Angle",
  area: "Area",
  slope: "Slope",
};

function formatGeometryArg(arg: unknown): string | null {
  if (typeof arg === "number") {
    return Number.isFinite(arg) ? String(arg) : null;
  }
  if (typeof arg === "string") {
    const trimmed = arg.trim();
    return trimmed ? trimmed : null;
  }
  if (Array.isArray(arg) && arg.length === 2) {
    const [x, y] = arg;
    if (typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)) {
      return `(${x}, ${y})`;
    }
    return null;
  }
  if (typeof arg === "object" && arg !== null && "x" in arg && "y" in arg) {
    const x = (arg as { x: unknown }).x;
    const y = (arg as { y: unknown }).y;
    if (typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)) {
      return `(${x}, ${y})`;
    }
    return null;
  }
  return null;
}

function buildGeometryConstructCommand(
  kind: LightspearGeometryConstructKind,
  rawArgs: LightspearGeometryArg[],
  name?: string,
): { ok: true; command: string } | { ok: false; message: string } {
  if (!Array.isArray(rawArgs) || rawArgs.length === 0) {
    return { ok: false, message: `geometry.construct '${kind}' requires non-empty 'args'` };
  }

  const formatted: string[] = [];
  for (let i = 0; i < rawArgs.length; i++) {
    const f = formatGeometryArg(rawArgs[i]);
    if (f === null) {
      return {
        ok: false,
        message: `Invalid geometry argument at index ${i} for '${kind}'`,
      };
    }
    formatted.push(f);
  }

  let expr: string;
  switch (kind) {
    case "point": {
      if (
        rawArgs.length === 2 &&
        typeof rawArgs[0] === "number" &&
        typeof rawArgs[1] === "number"
      ) {
        expr = `(${rawArgs[0]}, ${rawArgs[1]})`;
      } else if (
        rawArgs.length === 1 &&
        (Array.isArray(rawArgs[0]) || (typeof rawArgs[0] === "object" && rawArgs[0] !== null))
      ) {
        expr = formatted[0];
      } else {
        expr = `Point(${formatted.join(", ")})`;
      }
      break;
    }
    case "segment":
      if (formatted.length < 2) return { ok: false, message: "'segment' requires 2 arguments" };
      expr = `Segment(${formatted.join(", ")})`;
      break;
    case "line":
      if (formatted.length < 2) return { ok: false, message: "'line' requires 2 arguments" };
      expr = `Line(${formatted.join(", ")})`;
      break;
    case "ray":
      if (formatted.length < 2) return { ok: false, message: "'ray' requires 2 arguments" };
      expr = `Ray(${formatted.join(", ")})`;
      break;
    case "vector":
      expr = `Vector(${formatted.join(", ")})`;
      break;
    case "midpoint":
      expr = `Midpoint(${formatted.join(", ")})`;
      break;
    case "perpendicular":
      if (formatted.length < 2) return { ok: false, message: "'perpendicular' requires 2 arguments" };
      expr = `PerpendicularLine(${formatted.join(", ")})`;
      break;
    case "parallel":
      if (formatted.length < 2) return { ok: false, message: "'parallel' requires 2 arguments (point, line)" };
      expr = `Line(${formatted.join(", ")})`;
      break;
    case "bisector":
      expr = `PerpendicularBisector(${formatted.join(", ")})`;
      break;
    case "angleBisector":
      if (formatted.length < 2) return { ok: false, message: "'angleBisector' requires 2 or 3 arguments" };
      expr = `AngleBisector(${formatted.join(", ")})`;
      break;
    case "tangent":
      if (formatted.length < 2) return { ok: false, message: "'tangent' requires 2 arguments" };
      expr = `Tangent(${formatted.join(", ")})`;
      break;
    case "circle":
      if (formatted.length < 2) return { ok: false, message: "'circle' requires at least 2 arguments" };
      expr = `Circle(${formatted.join(", ")})`;
      break;
    case "circumcircle":
      if (formatted.length !== 3) return { ok: false, message: "'circumcircle' requires exactly 3 point arguments" };
      expr = `Circle(${formatted.join(", ")})`;
      break;
    case "polygon":
      if (formatted.length < 3 && formatted.length !== 1) {
        return { ok: false, message: "'polygon' requires at least 3 vertices (or 1 list)" };
      }
      expr = `Polygon(${formatted.join(", ")})`;
      break;
    case "regularPolygon":
      if (formatted.length !== 3) {
        return { ok: false, message: "'regularPolygon' requires 3 arguments (pointA, pointB, vertexCount)" };
      }
      expr = `Polygon(${formatted.join(", ")})`;
      break;
    case "intersect":
      if (formatted.length < 2) return { ok: false, message: "'intersect' requires at least 2 arguments" };
      expr = `Intersect(${formatted.join(", ")})`;
      break;
    case "reflect":
      if (formatted.length < 2) return { ok: false, message: "'reflect' requires 2 arguments (object, mirror)" };
      expr = `Reflect(${formatted.join(", ")})`;
      break;
    case "translate":
      if (formatted.length < 2) return { ok: false, message: "'translate' requires 2 arguments (object, vector)" };
      expr = `Translate(${formatted.join(", ")})`;
      break;
    case "rotate":
      if (formatted.length < 2) return { ok: false, message: "'rotate' requires 2 or 3 arguments (object, angle[, center])" };
      expr = `Rotate(${formatted.join(", ")})`;
      break;
    case "extremum":
      expr = `Extremum(${formatted.join(", ")})`;
      break;
    case "roots":
      expr = formatted.length === 3 ? `Roots(${formatted.join(", ")})` : `Root(${formatted.join(", ")})`;
      break;
  }

  if (name !== undefined) {
    const trimmedName = name.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(trimmedName)) {
      return { ok: false, message: `Invalid object name '${name}'` };
    }
    return { ok: true, command: `${trimmedName} = ${expr}` };
  }

  return { ok: true, command: expr };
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

function shouldStoreSymbolicLatex(
  api: GgbApi,
  label: string,
  casResultMap?: Map<string, string>,
): boolean {
  if (!api.exists(label)) return false;
  if (casResultMap?.has(label)) return true;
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

function renameCasResultKey(map: Map<string, string>, oldName: string, newName: string) {
  const prev = map.get(oldName);
  if (prev === undefined) return;
  map.delete(oldName);
  map.set(newName, prev);
}

function formatCasSolvePill(res: CasSolveResult): string {
  const rawSymList =
    res.displaySolutions.length > 0 ? res.displaySolutions : res.solutions;
  if (rawSymList.length === 0) {
    return "∅";
  }
  const numList = res.numericSolutions.map(formatCompactNumber);

  // If a solution is just a raw multi-digit decimal float (e.g. "-0.581138830084189666001"),
  // display its compact rounded form instead of a 20-digit string, while preserving exact roots like "√2" or "π/2".
  const isRawLongDecimal = (s: string) => /^-?\d+\.\d{5,}$/.test(s);
  let numIdx = 0;
  const symList = rawSymList.map((sym) => {
    const compactNum = numIdx < numList.length ? numList[numIdx] : undefined;
    if (compactNum !== undefined && isRawLongDecimal(sym)) {
      numIdx += 1;
      return compactNum;
    }
    if (compactNum !== undefined) {
      numIdx += 1;
    }
    return sym;
  });

  if (res.isScalarEvaluation && symList.length === 1) {
    if (numList.length === 1 && numList[0] !== symList[0]) {
      return `${symList[0]} (≈ ${numList[0]})`;
    }
    return symList[0];
  }

  const hasDistinctNumericApprox =
    numList.length > 0 &&
    (numList.length !== symList.length || numList.some((numStr, i) => numStr !== symList[i]));
  if (hasDistinctNumericApprox) {
    return `{${symList.join(", ")}} (≈ ${numList.join(", ")})`;
  }
  return `{${symList.join(", ")}}`;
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
  symbolicLatexMap: Map<string, string>,
  casResultMap: Map<string, string>,
  getSliderInfo: (objName: string, objType: string) => LightspearSliderInfo | undefined,
): LightspearSceneObject {
  const type = api.getObjectType(name) || "unknown";
  const isPoint = type === "point";
  const isNumeric = type === "numeric" || type === "angle";
  const rawVal = isNumeric ? api.getValue(name) : undefined;
  const value = rawVal !== undefined && Number.isFinite(rawVal) ? rawVal : undefined;
  const coords = isPoint ? { x: api.getXcoord(name), y: api.getYcoord(name) } : undefined;
  const casResult = casResultMap.get(name);
  const slider = isNumeric && casResult === undefined ? getSliderInfo(name, type) : undefined;
  const definition = api.getDefinitionString(name, false) || "";
  const command = api.getCommandString(name, false) || "";
  const valueString = api.getValueString(name, false) || "";
  const independent = casResult !== undefined ? false : api.isIndependent(name);
  const defined = api.isDefined(name);
  let fixed = false;
  try {
    fixed = Boolean(api.isFixed?.(name));
  } catch {
    fixed = false;
  }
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

  const evaluatedValue =
    casResult ??
    buildEvaluatedValue({
      type,
      definition,
      command,
      independent,
      defined,
      value,
      coords,
    });

  const symbolicLatex = symbolicLatexMap.get(name);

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
    fixed,
    slider,
  };
}

const ANGLE_STYLE_XML: Record<LightspearAngleStyle, number> = {
  anticlockwise: 0,
  notReflex: 1,
  reflex: 2,
};

/** Sets the interval of an angle, keeping its colour, thickness, caption and other styles. */
function setAngleStyle(api: GgbApi, label: string, value: number): boolean {
  try {
    const next = patchAngleStyleElementXml(api.getXML(label) || "", value);
    if (!next) return false;
    api.evalXML(next);
    return true;
  } catch {
    return false;
  }
}

/**
 * GeoGebra's Classic default measures an angle counterclockwise from 0 to 360°, so Angle(B, C, A) of a
 * right angle reads 270° and flips to the reflex side once a point crosses an arm. School geometry
 * (and GeoGebra's own Geometry app) means the angle between the arms, so new dependent angles
 * measure 0–180° unless a caller picks another interval through `objects.update` `angleStyle`.
 */
function applyDefaultAngleStyle(api: GgbApi, labels: readonly string[]): void {
  for (const label of labels) {
    try {
      if (!api.exists(label) || api.getObjectType(label) !== "angle" || api.isIndependent(label)) continue;
      const current = readAngleStyleXml(api.getXML(label) || "");
      if (current !== null && current !== ANGLE_STYLE_XML.anticlockwise) continue;
      setAngleStyle(api, label, ANGLE_STYLE_XML.notReflex);
    } catch {
      // Keep GeoGebra's own style for anything unexpected.
    }
  }
}

/** `Name(…)` / `Name[…]` without an assignment, the shape of GeoGebra's scripting commands. */
const COMMAND_CALL_RE = /^[A-Za-z][A-Za-z0-9]*\s*[[(]/;

function readXmlSafe(api: GgbApi): string | null {
  try {
    return api.getXML();
  } catch {
    return null;
  }
}

/** Curves a point can lie on in a way the engine can measure as a distance. */
const STABILIZE_CURVE_TYPES = new Set(["line", "segment", "ray", "circle"]);
const STABILIZE_MAX_OBJECTS = 40;

interface StabilizeReport {
  /** Movable points whose drag was tried. */
  checked: string[];
  /** Points fixed in place because dragging them broke something that holds now. */
  fixed: string[];
  /** Points on a path that sat on another point and were moved along their path. */
  moved: string[];
}

/**
 * Makes a construction hold when its points are dragged.
 *
 * A construction can look right and still be loose: a free centre S with points A, B that only sit
 * on its circle because of the numbers they were given. Dragging S then pulls the circle away from
 * them. The engine can tell: every point that lies on a line, segment, ray or circle, and every pair
 * of points that coincide, is an incidence that holds now. Each movable point is nudged in two
 * directions; if an incidence stops holding, that point is not safe to drag and is fixed in place.
 * Incidences kept by the construction itself (a midpoint on its segment) survive the nudge, so
 * properly built figures stay fully draggable.
 *
 * Before that, a point on a path that sits exactly on another point (GeoGebra puts `Point(circle)`
 * on the circle's first point, often a vertex) is moved along its path to where it is clear.
 */
function stabilizeDraggablePoints(api: GgbApi, opts: { lock: boolean; separate: boolean }): StabilizeReport {
  const report: StabilizeReport = { checked: [], fixed: [], moved: [] };
  if (typeof api.isMoveable !== "function" || typeof api.getListValue !== "function") return report;
  const points: string[] = [];
  const curves: string[] = [];
  for (const name of api.getAllObjectNames() ?? []) {
    if (!api.exists(name) || !api.isDefined(name) || !api.getVisible(name)) continue;
    const type = api.getObjectType(name);
    if (type === "point") {
      if (Number.isFinite(api.getXcoord(name)) && Number.isFinite(api.getYcoord(name))) points.push(name);
    } else if (STABILIZE_CURVE_TYPES.has(type)) {
      curves.push(name);
    }
  }
  if (points.length < 2 || points.length > STABILIZE_MAX_OBJECTS || curves.length > STABILIZE_MAX_OBJECTS) return report;

  const at = (name: string) => ({ x: api.getXcoord(name), y: api.getYcoord(name) });
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const all = points.map(at);
  const span = Math.max(
    1,
    Math.max(...all.map((p) => p.x)) - Math.min(...all.map((p) => p.x)),
    Math.max(...all.map((p) => p.y)) - Math.min(...all.map((p) => p.y)),
  );
  const near = 1e-7 * span;
  const far = 1e-4 * span;
  const movable = points.filter((name) => api.isMoveable!(name));
  if (movable.length === 0) return report;

  if (opts.separate) {
    for (const name of movable) {
      if (api.isIndependent(name)) continue;
      const here = at(name);
      const others = points.filter((other) => other !== name);
      const clearance = () => {
        const now = at(name);
        return Number.isFinite(now.x) && Number.isFinite(now.y) ? Math.min(...others.map((other) => gap(at(other), now))) : -1;
      };
      if (clearance() > near) continue;
      let best: { x: number; y: number; clear: number } | null = null;
      for (const radius of [span * 0.5, span * 0.25]) {
        // Upwards first, then alternately to both sides, so a tie goes to the upper position.
        for (let i = 0; i < 12; i++) {
          const angle = Math.PI / 2 + (i % 2 === 1 ? -1 : 1) * Math.ceil(i / 2) * (Math.PI / 6);
          api.setCoords(name, here.x + radius * Math.cos(angle), here.y + radius * Math.sin(angle));
          const clear = clearance();
          if (clear > near && (!best || clear > best.clear * 1.02)) best = { ...at(name), clear };
        }
      }
      if (best) {
        api.setCoords(name, best.x, best.y);
        report.moved.push(name);
      } else {
        api.setCoords(name, here.x, here.y);
      }
    }
  }

  if (!opts.lock) return report;

  const relations: { a: string; b: string; points: boolean }[] = [];
  for (const point of points) for (const curve of curves) relations.push({ a: point, b: curve, points: false });
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) relations.push({ a: points[i]!, b: points[j]!, points: true });
  }
  if (relations.length === 0) return report;
  const probe = freeHelperLabel(api, "lsStabilize");
  try {
    api.evalCommandGetLabels(`${probe} = {${relations.map((r) => `Distance(${r.a}, ${r.b})`).join(", ")}}`);
    if (!api.exists(probe)) return report;
    const value = (index: number) => api.getListValue!(probe, index + 1);
    const holding: number[] = [];
    for (let i = 0; i < relations.length; i++) {
      const v = value(i);
      if (Number.isFinite(v) && v <= near) holding.push(i);
    }
    if (holding.length === 0) return report;
    const step = Math.max(0.05, span * 0.07);
    const unsafe: string[] = [];
    for (const name of movable) {
      if (!api.isMoveable!(name)) continue;
      const onPath = !api.isIndependent(name);
      // Where a point on a path sits along it is free: what it happens to touch there is not a rule.
      const watched = holding.filter((i) => !(onPath && (relations[i]!.a === name || relations[i]!.b === name)));
      const here = at(name);
      let broken = false;
      for (const [dx, dy] of [
        [step, step * 0.618],
        [-step * 0.618, step],
      ] as const) {
        api.setCoords(name, here.x + dx, here.y + dy);
        if (watched.some((i) => !(value(i) <= far))) {
          broken = true;
          break;
        }
      }
      api.setCoords(name, here.x, here.y);
      report.checked.push(name);
      if (broken) unsafe.push(name);
    }
    for (const name of unsafe) {
      api.setFixed(name, true, false);
      report.fixed.push(name);
    }
  } finally {
    if (api.exists(probe)) api.deleteObject(probe);
  }
  return report;
}

interface ObjectExtents extends LightspearViewBounds {
  /** Objects that contributed. */
  count: number;
}

/**
 * Label for a helper object that lives only inside one command. GeoGebra rejects labels that start
 * with an underscore, so helpers use a plain prefix and step aside for an object of the same name.
 */
function freeHelperLabel(api: GgbApi, base: string): string {
  let label = base;
  for (let i = 1; api.exists(label) && i < 1000; i++) label = `${base}${i}`;
  return label;
}

/**
 * World box around defined points and circles: the objects whose whole extent the engine can tell
 * without sampling. `includeHidden` is for an explicit list of names; otherwise hidden objects are
 * skipped. Returns `null` when none of the names contributes.
 */
function collectObjectExtents(api: GgbApi, names: string[], includeHidden: boolean): ObjectExtents | null {
  let xmin = Infinity;
  let xmax = -Infinity;
  let ymin = Infinity;
  let ymax = -Infinity;
  let count = 0;
  const add = (x: number, y: number, rx = 0, ry = rx) => {
    xmin = Math.min(xmin, x - rx);
    xmax = Math.max(xmax, x + rx);
    ymin = Math.min(ymin, y - ry);
    ymax = Math.max(ymax, y + ry);
  };
  const tmpCenter = freeHelperLabel(api, "lsFitCenter");
  const tmpRadius = freeHelperLabel(api, "lsFitRadius");
  try {
    for (const name of names) {
      if (!api.exists(name) || !api.isDefined(name)) continue;
      if (!includeHidden && !api.getVisible(name)) continue;
      const objType = api.getObjectType(name);
      if (objType === "point") {
        const x = api.getXcoord(name);
        const y = api.getYcoord(name);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          add(x, y);
          count++;
        }
      } else if (objType === "circle") {
        const center = evalSingleCommand(api, `${tmpCenter} = Center(${name})`);
        const radius = evalSingleCommand(api, `${tmpRadius} = Radius(${name})`);
        if (center.ok && radius.ok && api.exists(tmpCenter) && api.exists(tmpRadius)) {
          const x = api.getXcoord(tmpCenter);
          const y = api.getYcoord(tmpCenter);
          const r = api.getValue(tmpRadius);
          if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r >= 0 && r < 1e6) {
            add(x, y, r);
            count++;
          }
        }
        if (api.exists(tmpRadius)) api.deleteObject(tmpRadius);
        if (api.exists(tmpCenter)) api.deleteObject(tmpCenter);
      }
    }
  } finally {
    if (api.exists(tmpRadius)) api.deleteObject(tmpRadius);
    if (api.exists(tmpCenter)) api.deleteObject(tmpCenter);
  }
  return count > 0 ? { xmin, xmax, ymin, ymax, count } : null;
}

/** `extents` with a margin of `padding` × span on every side (at least 0.5 units). */
function paddedExtents(extents: LightspearViewBounds, padding: number): LightspearViewBounds | null {
  const spanX = extents.xmax - extents.xmin;
  const spanY = extents.ymax - extents.ymin;
  if (!Number.isFinite(spanX) || !Number.isFinite(spanY)) return null;
  const padX = Math.max(spanX * padding, 0.5);
  const padY = Math.max(spanY * padding, 0.5);
  return {
    xmin: extents.xmin - padX,
    xmax: extents.xmax + padX,
    ymin: extents.ymin - padY,
    ymax: extents.ymax + padY,
  };
}

function evalSingleCommand(api: GgbApi, cmd: string): { ok: boolean; labels: string[] } {
  const trimmed = cmd.trim();
  if (!trimmed) return { ok: false, labels: [] };
  // Scripting commands (SetCaption, SetColor, SetCoords, Delete, …) return no labels even when they
  // work, so their effect is read from the construction instead of running them a second time.
  const beforeXml = COMMAND_CALL_RE.test(trimmed) ? readXmlSafe(api) : null;
  let labelResult: string | null | undefined;
  try {
    labelResult =
      typeof api.evalCommandGetLabelsNoException === "function"
        ? api.evalCommandGetLabelsNoException(trimmed)
        : api.evalCommandGetLabels(trimmed);
  } catch {
    return { ok: false, labels: [] };
  }

  if (labelResult === null || labelResult === undefined || labelResult === "") {
    const afterXml = beforeXml === null ? null : readXmlSafe(api);
    return { ok: beforeXml !== null && afterXml !== null && afterXml !== beforeXml, labels: [] };
  }

  const labels = labelResult
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  applyDefaultAngleStyle(api, labels);
  return { ok: true, labels };
}

/** GeoGebra's equation variables: `y = 2x` is a line, not an object named y. */
const EQUATION_VARIABLES = new Set(["x", "y", "z"]);

function normalizeLabelSubscript(label: string): string {
  return label.replace(/_\{([^}]*)\}/g, "_$1");
}

/**
 * GeoGebra silently renames an assignment whose name is one of its functions or constants
 * (`gamma`, `beta`, `deg`, …), so every later reference to that name misses. Returns the
 * requested name when the engine did not keep it.
 */
function droppedAssignmentName(expr: string, labels: readonly string[]): string | null {
  const lhs = extractLhsLabel(expr);
  if (!lhs || EQUATION_VARIABLES.has(lhs) || labels.length === 0) return null;
  const wanted = normalizeLabelSubscript(lhs);
  return labels.some((label) => normalizeLabelSubscript(label) === wanted) ? null : lhs;
}

export function createAgenticBridge(
  api: GgbApi,
  onDestroy: () => void,
  viewport: EngineViewport,
): LightspearController {
  let destroyed = false;
  let sceneVersion = 0;
  let suppressNativeEvents = false;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(event: LightspearBridgeEvent) => void>();
  const symbolicLatexMap = new Map<string, string>();
  const casResultMap = new Map<string, string>();
  const sliderMetaCache = new Map<string, LightspearSliderInfo | null>();
  const explicitSliderSteps = new Map<string, number>();
  const macroIconMap = new Map<string, string>();

  function mergeMacroIcons(icons: Map<string, string>): void {
    for (const [key, dataUrl] of icons.entries()) {
      macroIconMap.set(key, dataUrl);
    }
  }

  function restoreMacroIconMap(saved: Map<string, string>): void {
    macroIconMap.clear();
    for (const [k, v] of saved.entries()) {
      macroIconMap.set(k, v);
    }
  }

  function readMacros(): LightspearMacroTool[] {
    if (typeof api.getMacroXML !== "function") {
      return [];
    }
    try {
      const macroXml = api.getMacroXML() || "";
      if (!macroXml.trim()) return [];
      return parseMacrosXml(macroXml, macroIconMap);
    } catch {
      return [];
    }
  }

  function importMacrosFromRawXml(
    cmd: LightspearAgentCommand,
    rawMacroXml: string,
    extractedIcons?: Map<string, string>,
  ): LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }> {
    if (typeof api.addMacroXML !== "function") {
      return makeError(
        cmd,
        "UNSUPPORTED_OPERATION",
        "Engine instance does not expose addMacroXML",
      ) as LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }>;
    }

    const innerMacrosXml = extractInnerMacrosXml(rawMacroXml);
    if (!innerMacrosXml) {
      return makeError(
        cmd,
        "INVALID_GGT",
        "Macro XML does not contain any valid <macro> definitions",
        "base64",
      ) as LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }>;
    }

    const incomingMacros = parseMacrosXml(innerMacrosXml);
    const incomingCount = incomingMacros.length;
    const beforeCount = readMacros().length;

    if (extractedIcons && extractedIcons.size > 0) {
      mergeMacroIcons(extractedIcons);
    }

    const ok = api.addMacroXML(innerMacrosXml);
    const macros = readMacros();
    if (!ok) {
      const loadedCmdNames = new Set(macros.map((m) => m.cmdName).filter(Boolean));
      const alreadyLoaded =
        incomingCount > 0 &&
        incomingMacros.every((m) => m.cmdName && loadedCmdNames.has(m.cmdName));
      if (!alreadyLoaded) {
        return makeError(
          cmd,
          "IMPORT_GGT_FAILED",
          "Engine could not register custom tool macros from .ggt archive",
        ) as LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }>;
      }
    }

    const addedCount = Math.max(0, macros.length - beforeCount);

    return {
      ok: true,
      commandId: cmd.id,
      type: cmd.type,
      changed: addedCount > 0 || Boolean(extractedIcons && extractedIcons.size > 0),
      sceneVersion,
      data: {
        macros,
        addedCount,
      },
    };
  }

  function importMacrosFromArchive(
    cmd: LightspearAgentCommand,
    inspected: InspectedGgbArchive,
  ): LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }> {
    if (!inspected.macroXml || !inspected.macroXml.trim()) {
      return makeError(
        cmd,
        "INVALID_GGT",
        "Archive does not contain custom tool definitions (geogebra_macro.xml)",
        "base64",
      ) as LightspearCommandResult<{ macros: LightspearMacroTool[]; addedCount: number }>;
    }
    return importMacrosFromRawXml(cmd, inspected.macroXml, inspected.icons);
  }

  interface SmoothSliderAnim {
    speed: number;
    direction: 1 | -1;
    rawValue: number;
    lastEmitted: number;
  }
  const animatingSliders = new Map<string, SmoothSliderAnim>();
  let sliderAnimRafId: number | null = null;
  let sliderAnimLastTs = 0;

  function stopSliderAnimLoop(): void {
    if (sliderAnimRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(sliderAnimRafId);
    }
    sliderAnimRafId = null;
    sliderAnimLastTs = 0;
  }

  function clearAllSliderAnimations(): void {
    animatingSliders.clear();
    stopSliderAnimLoop();
  }

  function stepSmoothSliderAnimations(now: number): void {
    sliderAnimRafId = null;
    if (destroyed || animatingSliders.size === 0) {
      sliderAnimLastTs = 0;
      return;
    }

    const dt =
      sliderAnimLastTs > 0 ? Math.min(Math.max((now - sliderAnimLastTs) / 1000, 0), 0.05) : 1 / 60;
    sliderAnimLastTs = now;

    for (const [name, anim] of [...animatingSliders.entries()]) {
      if (!api.exists(name)) {
        animatingSliders.delete(name);
        sliderMetaCache.delete(name);
        continue;
      }

      const info = getSliderInfoCached(name, "numeric");
      const min = info?.min ?? -5;
      const max = info?.max ?? 5;
      const span = max - min;
      if (!Number.isFinite(span) || span <= 0) continue;

      // Full sweep across [min, max] takes 4 seconds at speed = 1 (smooth ping-pong like Desmos)
      const velocity = (span / 4) * anim.speed;
      let nextRaw = anim.rawValue + anim.direction * velocity * dt;

      if (nextRaw >= max) {
        const excess = nextRaw - max;
        nextRaw = Math.max(min, max - excess);
        anim.direction = -1;
      } else if (nextRaw <= min) {
        const excess = min - nextRaw;
        nextRaw = Math.min(max, min + excess);
        anim.direction = 1;
      }
      anim.rawValue = nextRaw;

      const step = info?.step;
      let nextVal = nextRaw;
      if (step !== undefined && Number.isFinite(step) && step > 0) {
        nextVal = min + Math.round((nextRaw - min) / step) * step;
        nextVal = Math.min(max, Math.max(min, nextVal));
      }

      if (Math.abs(nextVal - anim.lastEmitted) > 1e-9) {
        anim.lastEmitted = nextVal;
        if (setNumericValueFast(name, nextVal, true)) {
          emit({ type: "objectUpdated", sceneVersion, objectName: name });
        }
      }
    }

    if (!destroyed && animatingSliders.size > 0 && typeof requestAnimationFrame === "function") {
      sliderAnimRafId = requestAnimationFrame(stepSmoothSliderAnimations);
    } else {
      sliderAnimLastTs = 0;
    }
  }

  function setSliderAnimationState(name: string, animating: boolean, speed?: number): void {
    // Always disable GeoGebra's built-in 6.7fps discrete timer so it never fights rAF
    try {
      api.setAnimating(name, false);
    } catch {
      // Ignore if not supported on this object
    }

    if (!animating) {
      animatingSliders.delete(name);
      if (animatingSliders.size === 0) {
        stopSliderAnimLoop();
      }
      sliderMetaCache.delete(name);
      return;
    }

    const currentVal = api.getValue(name);
    const existing = animatingSliders.get(name);
    const safeSpeed =
      typeof speed === "number" && Number.isFinite(speed) && speed > 0
        ? speed
        : (existing?.speed ?? 1);
    const startVal = Number.isFinite(currentVal) ? currentVal : 0;

    animatingSliders.set(name, {
      speed: safeSpeed,
      direction: existing?.direction ?? 1,
      rawValue: startVal,
      lastEmitted: startVal,
    });
    sliderMetaCache.delete(name);

    if (sliderAnimRafId === null && typeof requestAnimationFrame === "function") {
      sliderAnimLastTs = typeof performance !== "undefined" ? performance.now() : 0;
      sliderAnimRafId = requestAnimationFrame(stepSmoothSliderAnimations);
    }
  }

  interface HistoryEntry {
    xml: string;
    symbolicLatex: Map<string, string>;
    casResults: Map<string, string>;
  }
  const MAX_HISTORY_ENTRIES = 50;
  const undoStack: HistoryEntry[] = [];
  const redoStack: HistoryEntry[] = [];

  function captureHistoryEntry(
    xmlOverride?: string,
    symbolicOverride?: Map<string, string>,
    casOverride?: Map<string, string>,
  ): HistoryEntry {
    return {
      xml: xmlOverride ?? viewport.exportXml(),
      symbolicLatex: new Map(symbolicOverride ?? symbolicLatexMap),
      casResults: new Map(casOverride ?? casResultMap),
    };
  }

  function pushUndoEntry(entry: HistoryEntry): void {
    const top = undoStack[undoStack.length - 1];
    if (top && top.xml === entry.xml) {
      redoStack.length = 0;
      return;
    }
    undoStack.push(entry);
    if (undoStack.length > MAX_HISTORY_ENTRIES) {
      undoStack.shift();
    }
    redoStack.length = 0;
  }

  function restoreCasResultMap(saved: Map<string, string>) {
    casResultMap.clear();
    for (const [k, v] of saved) {
      casResultMap.set(k, v);
    }
  }

  function applyHistoryEntry(entry: HistoryEntry): void {
    const prevSuppress = suppressNativeEvents;
    suppressNativeEvents = true;
    try {
      viewport.loadXml(entry.xml);
      restoreSymbolicLatexMap(entry.symbolicLatex);
      restoreCasResultMap(entry.casResults);
      sliderMetaCache.clear();
    } finally {
      suppressNativeEvents = prevSuppress;
    }
  }

  function getSliderInfoCached(name: string, objType: string): LightspearSliderInfo | undefined {
    if (objType !== "numeric" && objType !== "angle") return undefined;
    const isAnimating = animatingSliders.has(name);
    if (sliderMetaCache.has(name)) {
      const cached = sliderMetaCache.get(name);
      return cached ? { ...cached, animating: isAnimating } : undefined;
    }
    const xml = api.getXML(name) || "";
    const parsed = parseSliderXml(xml, explicitSliderSteps.get(name), isAnimating);
    sliderMetaCache.set(name, parsed ?? null);
    return parsed ? { ...parsed } : undefined;
  }

  function inspectObjectFast(name: string): LightspearSceneObject | null {
    if (destroyed || !name || !api.exists(name)) return null;
    return inspectObject(api, name, symbolicLatexMap, casResultMap, getSliderInfoCached);
  }

  function inspectObjectsFast(names?: string[]): LightspearSceneObject[] {
    if (destroyed) return [];
    const targetNames = names ?? (api.getAllObjectNames() ?? []);
    const result: LightspearSceneObject[] = [];
    for (const name of targetNames) {
      if (name && api.exists(name)) {
        result.push(inspectObject(api, name, symbolicLatexMap, casResultMap, getSliderInfoCached));
      }
    }
    return result;
  }

  // Numbers a host moved through the quiet fast path since the last undo point. The drag itself
  // emits nothing; the commit on release reports them once, so the change reaches subscribers
  // (the store, the embed's onChange) like any other deliberate edit.
  const fastMovedNames = new Set<string>();

  function setNumericValueFast(name: string, value: number, fromAnimator = false): boolean {
    if (destroyed || !name || !Number.isFinite(value)) return false;
    if (!api.exists(name)) return false;
    const prevSuppress = suppressNativeEvents;
    suppressNativeEvents = true;
    try {
      api.setValue(name, value);
      if (!fromAnimator) {
        fastMovedNames.add(name);
        const anim = animatingSliders.get(name);
        if (anim) {
          anim.rawValue = value;
          anim.lastEmitted = value;
        }
      }
      if (!shouldStoreSymbolicLatex(api, name, casResultMap)) {
        symbolicLatexMap.delete(name);
      }
      sceneVersion++;
      return true;
    } catch {
      return false;
    } finally {
      suppressNativeEvents = prevSuppress;
    }
  }

  function commitUndoPoint(): void {
    if (destroyed) return;
    try {
      api.setUndoPoint();
    } catch {
      // Best-effort undo checkpoint
    }
    if (fastMovedNames.size > 0) {
      const moved = [...fastMovedNames];
      fastMovedNames.clear();
      for (const name of moved) {
        if (api.exists(name)) emit({ type: "objectUpdated", sceneVersion, objectName: name });
      }
    }
  }

  function restoreSymbolicLatexMap(saved: Map<string, string>) {
    symbolicLatexMap.clear();
    for (const [k, v] of saved) {
      symbolicLatexMap.set(k, v);
    }
  }

  function recordSymbolicExpression(label: string, rawExpression: string) {
    if (shouldStoreSymbolicLatex(api, label, casResultMap)) {
      symbolicLatexMap.set(label, rawExpression.trim());
    } else {
      symbolicLatexMap.delete(label);
    }
  }

  function getDefinitionSignature(name: string): string {
    return `${api.getDefinitionString(name, false) || ""}\0${api.getCommandString(name, false) || ""}`;
  }

  function cleanupReplacedTarget(
    targetName: string,
    beforeTargetDef: string | undefined,
    resultLabels: string[],
  ) {
    if (
      beforeTargetDef === undefined ||
      !api.exists(targetName) ||
      resultLabels.includes(targetName)
    ) {
      return;
    }
    const afterTargetDef = getDefinitionSignature(targetName);
    if (afterTargetDef !== beforeTargetDef) {
      return;
    }
    const postEvalXml = api.getXML();
    api.deleteObject(targetName);
    // If deleting targetName cascaded into deleting a newly created dependent object, restore cleanly
    if (resultLabels.length > 0 && resultLabels.some((l) => !api.exists(l))) {
      api.setXML(postEvalXml);
      return;
    }
    symbolicLatexMap.delete(targetName);
    casResultMap.delete(targetName);
    sliderMetaCache.delete(targetName);
  }

  function evalLatexAndCollectLabels(
    latexExpr: string,
    mode = 0,
  ): { ok: boolean; labels: string[]; errorMessage?: string } {
    const beforeNamesList = api.getAllObjectNames() ?? [];
    const beforeNames = new Set(beforeNamesList);
    const beforeDefs = new Map<string, string>();
    for (const n of beforeNamesList) {
      beforeDefs.set(n, getDefinitionSignature(n));
    }
    const beforeXml = api.getXML();
    try {
      api.evalLaTeX(latexExpr, mode);
    } catch (err) {
      return {
        ok: false,
        labels: [],
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }
    const afterXml = api.getXML();
    const afterNames = api.getAllObjectNames() ?? [];
    const addedLabels = afterNames.filter((n) => !beforeNames.has(n));
    if (addedLabels.length > 0) {
      applyDefaultAngleStyle(api, addedLabels);
      return { ok: true, labels: addedLabels };
    }
    if (afterXml === beforeXml) {
      return { ok: false, labels: [] };
    }
    const lhsLabel = extractLhsLabel(latexExpr);
    if (lhsLabel && api.exists(lhsLabel)) {
      return { ok: true, labels: [lhsLabel] };
    }
    const changedDefs = afterNames.filter((n) => {
      const prev = beforeDefs.get(n);
      if (prev === undefined) return false;
      return getDefinitionSignature(n) !== prev;
    });
    return { ok: true, labels: changedDefs };
  }

  function collectCasSceneContext(): CasSceneContext {
    const functions: Record<string, { param: string; body: string }> = {};
    const numbers: Record<string, number> = {};
    const allNames = api.getAllObjectNames() ?? [];

    for (const name of allNames) {
      if (!api.exists(name) || !api.isDefined(name)) continue;
      const objType = api.getObjectType(name);
      if (objType === "numeric") {
        const val = api.getValue(name);
        if (Number.isFinite(val)) {
          numbers[name] = val;
        }
      } else if (objType === "function") {
        // Prefer GeoGebra's valueString (which already has numeric slider parameters substituted,
        // e.g. "f(x) = 0.6 (x - 1)² - 1.5") so Cortex solves f(x) = 0 cleanly without misparsing `a (x - h)` as a function call
        const rawDef = (
          api.getValueString(name, false) ||
          api.getDefinitionString(name, false) ||
          api.getCommandString(name, false) ||
          symbolicLatexMap.get(name) ||
          ""
        ).trim();
        if (!rawDef) continue;
        const normalized = normalizeGeoGebraFormula(rawDef);
        const fnMatch = normalized.match(
          new RegExp(`^${escapeRegex(name)}\\s*\\(\\s*([a-zA-Z])\\s*\\)\\s*[:=]\\s*(.+)$`),
        );
        if (fnMatch) {
          functions[name] = { param: fnMatch[1], body: fnMatch[2].trim() };
        } else if (!normalized.includes("=")) {
          functions[name] = { param: "x", body: normalized };
        }
      }
    }

    return { functions, numbers };
  }

  function numericSolveFallbackInGeoGebra(argExpr: string, variable: string): number[] {
    // Only attempt 1D numerical root finding for single-variable equations in GeoGebra
    if (variable !== "x") return [];
    const trimmed = argExpr.trim();
    if (!trimmed) return [];

    // Convert equation `lhs = rhs` to `(lhs) - (rhs)`
    const eqParts = trimmed.split("=");
    let diffExpr = trimmed;
    if (eqParts.length === 2) {
      const lhs = eqParts[0].trim();
      const rhs = eqParts[1].trim();
      if (!lhs || !rhs) return [];
      diffExpr = `(${lhs}) - (${rhs})`;
    } else if (eqParts.length > 2) {
      return [];
    }

    const { bounds } = readEuclidianViewState(api);
    const xmin = Number.isFinite(bounds.xmin) ? bounds.xmin : -10;
    const xmax = Number.isFinite(bounds.xmax) ? bounds.xmax : 10;
    const tmpFn = "__ls_cas_fn";
    const tmpRootsPrefix = "__ls_cas_r";
    const created: string[] = [];

    try {
      const beforeNames = new Set(api.getAllObjectNames() ?? []);
      try {
        api.evalLaTeX(`${tmpFn}(x) = ${diffExpr}`, 0);
      } catch {
        return [];
      }
      if (!api.exists(tmpFn)) return [];
      created.push(tmpFn);

      const rootsRes = evalSingleCommand(api, `${tmpRootsPrefix} = Roots(${tmpFn}, ${xmin}, ${xmax})`);
      const afterNames = api.getAllObjectNames() ?? [];
      for (const n of afterNames) {
        if (!beforeNames.has(n) && n !== tmpFn) created.push(n);
      }
      if (!rootsRes.ok) return [];

      const roots: number[] = [];
      for (const lbl of rootsRes.labels) {
        if (!api.exists(lbl) || !api.isDefined(lbl)) continue;
        if (api.getObjectType(lbl) === "point") {
          const rx = api.getXcoord(lbl);
          if (Number.isFinite(rx)) {
            roots.push(Math.abs(rx) < 1e-12 ? 0 : rx);
          }
        }
      }
      roots.sort((a, b) => a - b);
      // Deduplicate closely spaced numerical roots
      const deduped: number[] = [];
      for (const r of roots) {
        if (deduped.length === 0 || Math.abs(r - deduped[deduped.length - 1]) > 1e-5) {
          deduped.push(r);
        }
      }
      return deduped;
    } finally {
      for (let i = created.length - 1; i >= 0; i--) {
        if (api.exists(created[i])) {
          try {
            api.deleteObject(created[i]);
          } catch {
            // Ignore cleanup errors
          }
        }
      }
    }
  }

  async function evaluateParsedCasCall(
    rawInput: string,
    parsed: ParsedCasCall,
    targetName?: string,
  ): Promise<{ ok: true; labels: string[] } | { ok: false; message: string }> {
    const trimmedInput = rawInput.trim();
    const sceneCtx = collectCasSceneContext();

    if (parsed.op === "solve") {
      let solved = await casSolve(parsed.arg, parsed.variable, sceneCtx);
      // Fallback to GeoGebra numerical Roots(...) on visible viewport for transcendental equations (e.g. cos(x) = 0)
      if (solved.solutions.length === 0 && solved.numericSolutions.length === 0) {
        const ggbArg = formatMathJsonForGeoGebra(parsed.argJson) || parsed.arg;
        const numericRoots = numericSolveFallbackInGeoGebra(ggbArg, solved.variable);
        if (numericRoots.length > 0) {
          const formattedRoots = numericRoots.map(formatCompactNumber);
          solved = {
            ...solved,
            solutions: formattedRoots,
            displaySolutions: formattedRoots,
            solutionJsons: numericRoots,
            numericSolutions: numericRoots,
          };
        }
      }
      const pill = formatCasSolvePill(solved);
      const listExpr =
        !solved.isScalarEvaluation && solved.numericSolutions.length > 0
          ? `{${solved.numericSolutions
              .map((r) => `(${Math.abs(r) < 1e-12 ? 0 : r}, 0)`)
              .join(", ")}}`
          : "{}";
      const reuseTarget =
        targetName !== undefined &&
        api.exists(targetName) &&
        api.getObjectType(targetName) === "list";
      const ggbCmd = reuseTarget ? `${targetName} = ${listExpr}` : listExpr;
      const evalRes = evalSingleCommand(api, ggbCmd);
      if (!evalRes.ok) {
        return {
          ok: false,
          message: `CAS solved equation but GeoGebra could not store result: ${ggbCmd}`,
        };
      }
      const labels =
        evalRes.labels.length > 0
          ? evalRes.labels
          : reuseTarget && targetName
            ? [targetName]
            : [];
      if (labels.length > 0) {
        casResultMap.set(labels[0], pill);
        symbolicLatexMap.set(labels[0], trimmedInput);
      }
      return { ok: true, labels };
    }

    const casOut =
      parsed.op === "factor"
        ? await casFactor(parsed.arg, sceneCtx)
        : parsed.op === "expand"
          ? await casExpand(parsed.arg, sceneCtx)
          : await casSimplify(parsed.arg, sceneCtx);

    const displayPill = casOut.displayText;
    const ggbLatex = casOut.ggbLatex;
    let evalOut = evalLatexAndCollectLabels(ggbLatex, 0);

    // Fallback: if the symbolic result cannot be plotted directly in 2D (e.g. multivariate polynomial),
    // store a clean empty list object so the expression row still displays the exact CAS result pill.
    if (!evalOut.ok || evalOut.labels.length === 0) {
      const reuseList =
        targetName !== undefined &&
        api.exists(targetName) &&
        api.getObjectType(targetName) === "list";
      const fallbackCmd = reuseList ? `${targetName} = {}` : "{}";
      const fallbackRes = evalSingleCommand(api, fallbackCmd);
      if (!fallbackRes.ok) {
        return {
          ok: false,
          message: `CAS evaluated '${trimmedInput}' to '${displayPill}', but engine could not store object`,
        };
      }
      const fallbackLabels =
        fallbackRes.labels.length > 0
          ? fallbackRes.labels
          : reuseList && targetName
            ? [targetName]
            : [];
      evalOut = { ok: true, labels: fallbackLabels };
    }

    if (evalOut.labels.length > 0) {
      casResultMap.set(evalOut.labels[0], displayPill);
      symbolicLatexMap.set(evalOut.labels[0], trimmedInput);
    }
    return { ok: true, labels: evalOut.labels };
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
    const objects = inspectObjectsFast();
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
    const macros = readMacros();
    return {
      sceneVersion,
      mode,
      gridVisible,
      axesVisible,
      bounds,
      objectCount: objects.length,
      objects,
      macros,
    };
  }

  function buildSummary(): LightspearSceneSummary {
    const snap = snapshot();
    const objects: LightspearSceneSummaryObject[] = snap.objects.map((obj) => {
      const entry: LightspearSceneSummaryObject = {
        name: obj.name,
        type: obj.type,
        expression: obj.expressionInput,
        visible: obj.visible,
        color: obj.color,
      };
      if (obj.value !== undefined) {
        entry.value = obj.value;
      }
      if (obj.coords !== undefined) {
        entry.coords = obj.coords;
      }
      if (obj.slider !== undefined) {
        entry.slider = {
          min: obj.slider.min,
          max: obj.slider.max,
          step: obj.slider.step,
          value: obj.value ?? 0,
          animating: obj.slider.animating,
        };
      }
      return entry;
    });
    return {
      sceneVersion: snap.sceneVersion,
      mode: snap.mode,
      bounds: snap.bounds,
      gridVisible: snap.gridVisible,
      axesVisible: snap.axesVisible,
      objectCount: objects.length,
      objects,
      macros: snap.macros,
    };
  }

  // Native GeoGebra listeners -> bridge events
  const onAdd = (name: string) => {
    if (suppressNativeEvents || destroyed) return;
    // Angles drawn with the Angle tool get the same 0–180° default as command-created ones.
    queueMicrotask(() => {
      if (!destroyed) applyDefaultAngleStyle(api, [name]);
    });
    sliderMetaCache.delete(name);
    sceneVersion++;
    emit({ type: "objectAdded", sceneVersion, objectName: name });
    emit({ type: "sceneChanged", sceneVersion, objectName: name });
  };
  const onRemove = (name: string) => {
    if (suppressNativeEvents || destroyed) return;
    animatingSliders.delete(name);
    if (animatingSliders.size === 0) stopSliderAnimLoop();
    explicitSliderSteps.delete(name);
    symbolicLatexMap.delete(name);
    casResultMap.delete(name);
    sliderMetaCache.delete(name);
    sceneVersion++;
    emit({ type: "objectRemoved", sceneVersion, objectName: name });
    emit({ type: "sceneChanged", sceneVersion, objectName: name });
  };
  const onUpdate = (name: string) => {
    if (suppressNativeEvents || destroyed) return;
    if (!shouldStoreSymbolicLatex(api, name, casResultMap)) {
      symbolicLatexMap.delete(name);
    }
    sceneVersion++;
    emit({ type: "objectUpdated", sceneVersion, objectName: name });
  };
  const onRename = (oldName: string, newName: string) => {
    if (suppressNativeEvents || destroyed) return;
    renameSymbolicLatexKey(symbolicLatexMap, oldName, newName);
    renameCasResultKey(casResultMap, oldName, newName);
    sliderMetaCache.delete(oldName);
    sliderMetaCache.delete(newName);
    sceneVersion++;
    emit({ type: "objectRenamed", sceneVersion, oldName, objectName: newName });
    emit({ type: "sceneChanged", sceneVersion, objectName: newName });
  };
  const onClear = () => {
    if (suppressNativeEvents || destroyed) return;
    clearAllSliderAnimations();
    explicitSliderSteps.clear();
    symbolicLatexMap.clear();
    casResultMap.clear();
    sliderMetaCache.clear();
    sceneVersion++;
    emit({ type: "sceneChanged", sceneVersion });
  };
  const onClient = (raw: Record<string, unknown>) => {
    if (suppressNativeEvents || destroyed) return;
    emit({ type: "clientEvent", sceneVersion, raw });
    if (raw && (raw[0] === "viewChanged2D" || raw.type === "viewChanged2D")) {
      emit({ type: "viewChanged", sceneVersion });
    }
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
    opts: { commit: boolean; dryRun: boolean; emitEvents: boolean; skipSnapshot?: boolean },
  ): Promise<LightspearCommandResult> {
    const cap = canExecute(command);
    if (!cap.ok) {
      const errRes = makeError(command, "UNSUPPORTED_COMMAND", cap.reason ?? "Cannot execute");
      if (opts.emitEvents) emit({ type: "commandFailed", sceneVersion, command, result: errRes });
      return errRes;
    }

    const descriptor = COMMAND_MAP.get(command.type)!;
    const payload = (command.payload ?? {}) as Record<string, unknown>;
    const isHistoryCmd = command.type === "history.undo" || command.type === "history.redo";
    const mayMutate =
      descriptor.mutates &&
      !isHistoryCmd &&
      !(command.type === "cas.solve" && !payload.plotSolutions) &&
      !(command.type === "cas.differentiate" && !payload.plot);
    const captureBefore = mayMutate && !opts.skipSnapshot;
    const beforeXml = captureBefore ? viewport.exportXml() : null;
    const beforeMacroXml =
      captureBefore && (command.type === "io.importGgt" || command.type === "io.importGgb")
        ? (api.getMacroXML?.() ?? "")
        : null;
    const beforeMacroIcons = beforeMacroXml !== null ? new Map(macroIconMap) : null;
    const beforeSymbolicLatex = captureBefore ? new Map(symbolicLatexMap) : null;
    const beforeCasResults = captureBefore ? new Map(casResultMap) : null;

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

    if (isHistoryCmd) {
      if (result.ok && result.changed) {
        sceneVersion++;
        result.sceneVersion = sceneVersion;
      }
    } else if (mayMutate && opts.skipSnapshot) {
      if (result.ok && result.changed) {
        sceneVersion++;
        result.sceneVersion = sceneVersion;
      } else if (!result.ok) {
        result.changed = false;
      }
    } else if (mayMutate && beforeXml !== null) {
      if (!result.ok || opts.dryRun) {
        // Only invoke expensive api.setXML (~200ms) if the engine actually mutated!
        if (viewport.exportXml() !== beforeXml) {
          suppressNativeEvents = true;
          try {
            viewport.loadXml(beforeXml);
            if (beforeSymbolicLatex) restoreSymbolicLatexMap(beforeSymbolicLatex);
            if (beforeCasResults) restoreCasResultMap(beforeCasResults);
            sliderMetaCache.clear();
          } finally {
            suppressNativeEvents = false;
          }
        } else {
          if (beforeSymbolicLatex) restoreSymbolicLatexMap(beforeSymbolicLatex);
          if (beforeCasResults) restoreCasResultMap(beforeCasResults);
        }
        if (beforeMacroXml !== null && (api.getMacroXML?.() ?? "") !== beforeMacroXml) {
          try {
            api.removeAllMacros?.();
            const restoredInner = extractInnerMacrosXml(beforeMacroXml);
            if (restoredInner) {
              api.addMacroXML?.(restoredInner);
            }
          } catch {
            // Best-effort macro rollback
          }
        }
        if (beforeMacroIcons) {
          restoreMacroIconMap(beforeMacroIcons);
        }
        result.changed = false;
      } else if (result.changed) {
        if (opts.commit) {
          pushUndoEntry(
            captureHistoryEntry(
              beforeXml,
              beforeSymbolicLatex ?? undefined,
              beforeCasResults ?? undefined,
            ),
          );
          commitUndoPoint();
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

      case "scene.summary":
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: buildSummary(),
        };

      case "scene.clear":
        clearAllSliderAnimations();
        explicitSliderSteps.clear();
        api.newConstruction();
        commitUndoPoint();
        symbolicLatexMap.clear();
        casResultMap.clear();
        sliderMetaCache.clear();
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };

      case "objects.get": {
        const name = payload.name;
        if (typeof name !== "string" || !name.trim()) {
          return makeError(cmd, "INVALID_PAYLOAD", "objects.get requires non-empty 'name'", "name");
        }
        const obj = inspectObjectFast(name);
        if (!obj) {
          return makeError(cmd, "NOT_FOUND", `Object '${name}' does not exist`, "name");
        }
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: obj,
        };
      }

      case "objects.list": {
        const typeFilter = typeof payload.type === "string" && payload.type.trim() ? payload.type.trim() : undefined;
        const visibleFilter = typeof payload.visible === "boolean" ? payload.visible : undefined;
        const independentFilter =
          typeof payload.independent === "boolean" ? payload.independent : undefined;

        const objects = inspectObjectsFast().filter((obj) => {
          if (typeFilter !== undefined && obj.type !== typeFilter) return false;
          if (visibleFilter !== undefined && obj.visible !== visibleFilter) return false;
          if (independentFilter !== undefined && obj.independent !== independentFilter) return false;
          return true;
        });
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: objects,
        };
      }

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

        const targetName =
          typeof payload.targetName === "string" && payload.targetName.trim()
            ? payload.targetName.trim()
            : undefined;
        const beforeTargetDef =
          targetName && api.exists(targetName) ? getDefinitionSignature(targetName) : undefined;

        const allLabels: string[] = [];
        for (const item of rawList) {
          if (typeof item !== "string" || !item.trim()) {
            return makeError(cmd, "INVALID_COMMAND", "Each command must be a non-empty string");
          }
          const casCall = mightBeCasCall(item) ? await parseCasCall(item) : null;
          if (casCall) {
            const casRes = await evaluateParsedCasCall(
              item,
              casCall,
              rawList.length === 1 ? targetName : undefined,
            );
            if (!casRes.ok) {
              return makeError(cmd, "CAS_EVAL_FAILED", casRes.message, "command");
            }
            allLabels.push(...casRes.labels);
            continue;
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
          const dropped = droppedAssignmentName(item, evalRes.labels);
          if (dropped) {
            return makeError(
              cmd,
              "RESERVED_NAME",
              `'${dropped}' is a GeoGebra function or constant name, so the object would be renamed; choose another name`,
              "command",
            );
          }
          for (const lbl of evalRes.labels) {
            casResultMap.delete(lbl);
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

        sliderMetaCache.clear();
        const uniqueLabels = [...new Set(allLabels)];
        if (targetName) {
          cleanupReplacedTarget(targetName, beforeTargetDef, uniqueLabels);
        }
        const objects = inspectObjectsFast(uniqueLabels);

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
        const targetName =
          typeof payload.targetName === "string" && payload.targetName.trim()
            ? payload.targetName.trim()
            : undefined;

        const casCall = mightBeCasCall(latex) ? await parseCasCall(latex) : null;
        if (casCall) {
          const beforeTargetDef =
            targetName && api.exists(targetName) ? getDefinitionSignature(targetName) : undefined;
          const casRes = await evaluateParsedCasCall(latex, casCall, targetName);
          if (!casRes.ok) {
            return makeError(cmd, "CAS_EVAL_FAILED", casRes.message, "latex");
          }
          sliderMetaCache.clear();
          const resultLabels = [...new Set(casRes.labels)];
          if (targetName) {
            cleanupReplacedTarget(targetName, beforeTargetDef, resultLabels);
          }
          const objects = inspectObjectsFast(resultLabels);
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: true,
            sceneVersion,
            data: { labels: resultLabels, objects },
          };
        }

        const beforeNamesList = api.getAllObjectNames() ?? [];
        const beforeNames = new Set(beforeNamesList);
        const beforeDefs = new Map<string, string>();
        for (const n of beforeNamesList) {
          beforeDefs.set(n, getDefinitionSignature(n));
        }
        const beforeXml = api.getXML();
        try {
          api.evalLaTeX(latex, typeof payload.mode === "number" ? payload.mode : 0);
        } catch (err) {
          return makeError(
            cmd,
            "EVAL_LATEX_FAILED",
            `Engine threw while evaluating LaTeX: ${err instanceof Error ? err.message : String(err)}`,
            "latex",
          );
        }
        const afterXml = api.getXML();
        const afterNames = api.getAllObjectNames() ?? [];
        const addedLabels = afterNames.filter((n) => !beforeNames.has(n));
        if (addedLabels.length === 0 && afterXml === beforeXml) {
          return makeError(cmd, "EVAL_LATEX_FAILED", `Engine could not evaluate LaTeX: ${latex}`, "latex");
        }

        sliderMetaCache.clear();
        applyDefaultAngleStyle(api, addedLabels);
        const lhsLabel = extractLhsLabel(latex);
        let resultLabels = [...addedLabels];

        // Detect in-place redefinition of targetName even when helper sliders were also added
        const targetRedefined =
          targetName !== undefined &&
          beforeDefs.has(targetName) &&
          api.exists(targetName) &&
          getDefinitionSignature(targetName) !== beforeDefs.get(targetName);

        if (targetRedefined && targetName) {
          casResultMap.delete(targetName);
          recordSymbolicExpression(targetName, latex);
          if (!resultLabels.includes(targetName)) {
            resultLabels = [targetName, ...resultLabels];
          }
        } else if (addedLabels.length === 1) {
          casResultMap.delete(addedLabels[0]);
          recordSymbolicExpression(addedLabels[0], latex);
        } else if (addedLabels.length > 1 && lhsLabel && addedLabels.includes(lhsLabel)) {
          casResultMap.delete(lhsLabel);
          recordSymbolicExpression(lhsLabel, latex);
        } else if (addedLabels.length === 0) {
          // Existing object was redefined in-place
          if (lhsLabel && api.exists(lhsLabel)) {
            casResultMap.delete(lhsLabel);
            recordSymbolicExpression(lhsLabel, latex);
            resultLabels = [lhsLabel];
          } else {
            const changedDefs = afterNames.filter((n) => {
              const prev = beforeDefs.get(n);
              if (prev === undefined) return false;
              return getDefinitionSignature(n) !== prev;
            });
            for (const lbl of changedDefs) {
              casResultMap.delete(lbl);
            }
            if (changedDefs.length === 1) {
              recordSymbolicExpression(changedDefs[0], latex);
              resultLabels = changedDefs;
            } else if (changedDefs.length > 1) {
              resultLabels = changedDefs;
            }
          }
        }

        if (targetName && !targetRedefined) {
          cleanupReplacedTarget(targetName, beforeDefs.get(targetName), resultLabels);
        }

        const objects = inspectObjectsFast(resultLabels);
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
        sliderMetaCache.clear();
        const afterNames = api.getAllObjectNames() ?? [];
        const addedLabels = afterNames.filter((n) => !beforeNames.has(n));
        applyDefaultAngleStyle(api, addedLabels);
        const objects = inspectObjectsFast(addedLabels);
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
          if (!shouldStoreSymbolicLatex(api, name, casResultMap)) symbolicLatexMap.delete(name);
        }
        if (typeof patch.value === "number") {
          api.setValue(name, patch.value);
          if (!shouldStoreSymbolicLatex(api, name, casResultMap)) symbolicLatexMap.delete(name);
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
          // Like GeoGebra's SetCaption: the label shows the caption (or the name again once cleared);
          // whether the label is visible stays the caller's choice.
          api.setLabelStyle(name, patch.caption.trim() ? LABEL_MODE_CAPTION : LABEL_MODE_NAME);
        }
        if (patch.angleStyle !== undefined) {
          const value = ANGLE_STYLE_XML[patch.angleStyle];
          if (value === undefined) {
            return makeError(
              cmd,
              "INVALID_PAYLOAD",
              "patch.angleStyle must be 'notReflex' | 'anticlockwise' | 'reflex'",
              "patch.angleStyle",
            );
          }
          if (api.getObjectType(name) !== "angle" || api.isIndependent(name)) {
            return makeError(cmd, "INVALID_TARGET", `Object '${name}' is not a dependent angle`, "patch.angleStyle");
          }
          setAngleStyle(api, name, value);
        }
        if (typeof patch.fixed === "boolean") {
          api.setFixed(name, patch.fixed, !patch.fixed);
        }
        if (typeof patch.animationSpeed === "number") {
          api.setAnimationSpeed(name, patch.animationSpeed);
        }
        if (typeof patch.animating === "boolean") {
          setSliderAnimationState(name, patch.animating, typeof patch.animationSpeed === "number" ? patch.animationSpeed : undefined);
        }

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: inspectObjectFast(name),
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
            animatingSliders.delete(n);
            explicitSliderSteps.delete(n);
            symbolicLatexMap.delete(n);
            casResultMap.delete(n);
            sliderMetaCache.delete(n);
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
        renameCasResultKey(casResultMap, oldName, newName);
        sliderMetaCache.delete(oldName);
        sliderMetaCache.delete(newName);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { oldName, newName },
        };
      }

      case "geometry.construct": {
        const kind = payload.kind as LightspearGeometryConstructKind | undefined;
        if (typeof kind !== "string" || !VALID_GEOMETRY_CONSTRUCT_KINDS.has(kind)) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            `geometry.construct requires a supported 'kind' (got '${String(kind)}')`,
            "kind",
          );
        }
        const args = payload.args as LightspearGeometryArg[] | undefined;
        const name = typeof payload.name === "string" ? payload.name : undefined;

        let rgb: [number, number, number] | null = null;
        if (typeof payload.color === "string") {
          rgb = parseHexColor(payload.color);
          if (!rgb) {
            return makeError(cmd, "INVALID_COLOR", `Invalid hex color: ${payload.color}`, "color");
          }
        }

        const built = buildGeometryConstructCommand(kind, args ?? [], name);
        if (!built.ok) {
          return makeError(cmd, "INVALID_PAYLOAD", built.message, "args");
        }

        const evalRes = evalSingleCommand(api, built.command);
        if (!evalRes.ok) {
          return makeError(
            cmd,
            "CONSTRUCT_FAILED",
            `GeoGebra could not construct '${kind}' via: ${built.command}`,
          );
        }

        const uniqueLabels = [...new Set(evalRes.labels)];
        for (const label of uniqueLabels) {
          sliderMetaCache.delete(label);
          if (!api.exists(label)) continue;
          if (rgb) {
            api.setColor(label, rgb[0], rgb[1], rgb[2]);
          }
          if (typeof payload.lineThickness === "number" && Number.isFinite(payload.lineThickness)) {
            api.setLineThickness(label, payload.lineThickness);
          }
          if (typeof payload.labelVisible === "boolean") {
            api.setLabelVisible(label, payload.labelVisible);
          }
        }

        const objects = inspectObjectsFast(uniqueLabels);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { labels: uniqueLabels, objects },
        };
      }

      case "geometry.measure": {
        const kind = payload.kind as LightspearGeometryMeasureKind | undefined;
        if (typeof kind !== "string" || !(kind in MEASURE_COMMAND_MAP)) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "geometry.measure requires 'kind' of 'distance' | 'angle' | 'area' | 'slope'",
            "kind",
          );
        }
        const rawTargets = payload.targets;
        if (
          !Array.isArray(rawTargets) ||
          rawTargets.length === 0 ||
          !rawTargets.every((t) => typeof t === "string" && t.trim().length > 0)
        ) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "geometry.measure requires non-empty string[] 'targets'",
            "targets",
          );
        }
        const targets = (rawTargets as string[]).map((t) => t.trim());
        const keepObject = payload.keepObject !== false;
        const ggbCmd = `${MEASURE_COMMAND_MAP[kind]}(${targets.join(", ")})`;

        const evalRes = evalSingleCommand(api, ggbCmd);
        if (!evalRes.ok || evalRes.labels.length === 0) {
          return makeError(
            cmd,
            "MEASURE_FAILED",
            `GeoGebra could not evaluate measurement: ${ggbCmd}`,
          );
        }

        const primaryLabel = evalRes.labels[0];
        if (!api.exists(primaryLabel)) {
          return makeError(
            cmd,
            "MEASURE_FAILED",
            `Measurement command produced no object: ${ggbCmd}`,
          );
        }

        const rawValue = api.getValue(primaryLabel);
        const value = Number.isFinite(rawValue) ? rawValue : Number.NaN;
        const valueString = api.getValueString(primaryLabel, false) || "";

        for (const label of evalRes.labels) {
          sliderMetaCache.delete(label);
        }

        if (!keepObject) {
          for (let i = evalRes.labels.length - 1; i >= 0; i--) {
            const label = evalRes.labels[i];
            if (api.exists(label)) {
              api.deleteObject(label);
              symbolicLatexMap.delete(label);
              sliderMetaCache.delete(label);
            }
          }
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: false,
            sceneVersion,
            data: { kind, targets, value, valueString },
          };
        }

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { kind, targets, value, valueString, objectName: primaryLabel },
        };
      }

      case "geometry.stabilize": {
        const prevSuppress = suppressNativeEvents;
        suppressNativeEvents = true;
        let report: StabilizeReport;
        try {
          report = stabilizeDraggablePoints(api, {
            lock: payload.lock !== false,
            separate: payload.separate !== false,
          });
        } finally {
          suppressNativeEvents = prevSuppress;
        }
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: report.fixed.length > 0 || report.moved.length > 0,
          sceneVersion,
          data: report,
        };
      }

      case "sliders.create": {
        const name = payload.name;
        if (typeof name !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) {
          return makeError(cmd, "INVALID_PAYLOAD", "sliders.create requires a valid identifier 'name'", "name");
        }
        const min = typeof payload.min === "number" ? payload.min : -5;
        const max = typeof payload.max === "number" ? payload.max : 5;
        const hasExplicitStep =
          typeof payload.step === "number" && Number.isFinite(payload.step) && payload.step > 0;
        const ggbStep = hasExplicitStep ? (payload.step as number) : CONTINUOUS_GGB_STEP;
        const value = typeof payload.value === "number" ? payload.value : (min + max) / 2;

        const createRes = evalSingleCommand(api, `${name} = Slider(${min}, ${max}, ${ggbStep})`);
        if (!createRes.ok) {
          return makeError(cmd, "SLIDER_CREATE_FAILED", `Failed to create slider '${name}'`);
        }
        if (!createRes.labels.includes(name) || !api.exists(name)) {
          return makeError(
            cmd,
            "RESERVED_NAME",
            `'${name}' is a GeoGebra function or constant name, so the slider would get another name; choose another name`,
            "name",
          );
        }
        if (hasExplicitStep) {
          explicitSliderSteps.set(name, payload.step as number);
        } else {
          explicitSliderSteps.delete(name);
        }
        symbolicLatexMap.delete(name);
        casResultMap.delete(name);
        sliderMetaCache.delete(name);
        api.setValue(name, value);
        // Hide GeoGebra's on-canvas slider overlay by default; React sidebar controls it cleanly
        api.setVisible(name, false);

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: inspectObjectFast(name),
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
        const clearStep = payload.step === null || payload.step === 0;
        if (
          hasStep &&
          !clearStep &&
          (typeof payload.step !== "number" || !Number.isFinite(payload.step) || payload.step < 0)
        ) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "sliders.update 'step' must be a positive finite number, 0, or null",
            "step",
          );
        }

        const currentXml = api.getXML(name) || "";
        const existingSlider = parseSliderXml(
          currentXml,
          explicitSliderSteps.get(name),
          animatingSliders.has(name),
        );
        const nextMin = hasMin ? (payload.min as number) : (existingSlider?.min ?? -5);
        const nextMax = hasMax ? (payload.max as number) : (existingSlider?.max ?? 5);
        const nextExplicitStep = hasStep
          ? clearStep
            ? undefined
            : (payload.step as number)
          : existingSlider?.step;

        if (nextMin >= nextMax) {
          return makeError(
            cmd,
            "INVALID_BOUNDS",
            `Slider min (${nextMin}) must be strictly less than max (${nextMax})`,
          );
        }

        const updatedXml = patchSliderElementXml(currentXml, {
          min: nextMin,
          max: nextMax,
          step: nextExplicitStep ?? CONTINUOUS_GGB_STEP,
        });
        api.evalXML(updatedXml);
        if (nextExplicitStep !== undefined) {
          explicitSliderSteps.set(name, nextExplicitStep);
        } else {
          explicitSliderSteps.delete(name);
        }
        sliderMetaCache.delete(name);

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
          data: inspectObjectFast(name),
        };
      }

      case "sliders.animate": {
        const name = payload.name;
        const animating = Boolean(payload.animating);
        if (typeof name !== "string" || !api.exists(name)) {
          return makeError(cmd, "NOT_FOUND", `Slider '${String(name)}' does not exist`, "name");
        }
        const speed = typeof payload.speed === "number" ? payload.speed : undefined;
        setSliderAnimationState(name, animating, speed);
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
        const lockAspect = payload.lockAspect !== false;
        let nextBounds: LightspearViewBounds = { xmin, xmax, ymin, ymax };
        if (lockAspect) {
          // The requested region (grown to hold the drawn objects when asked) is authored as given;
          // the canvas shows it centered with equal axes.
          if (payload.includeObjects === true) {
            const extents = collectObjectExtents(api, api.getAllObjectNames() ?? [], false);
            const objectBounds = extents ? paddedExtents(extents, 0.1) : null;
            if (objectBounds) {
              nextBounds = {
                xmin: Math.min(nextBounds.xmin, objectBounds.xmin),
                xmax: Math.max(nextBounds.xmax, objectBounds.xmax),
                ymin: Math.min(nextBounds.ymin, objectBounds.ymin),
                ymax: Math.max(nextBounds.ymax, objectBounds.ymax),
              };
            }
          }
          const { canvasSize } = readEuclidianViewState(api);
          viewport.authorRect(nextBounds);
          nextBounds = enforceEqualAspect(nextBounds, canvasSize.width, canvasSize.height);
        } else {
          api.setCoordSystem(nextBounds.xmin, nextBounds.xmax, nextBounds.ymin, nextBounds.ymax);
        }
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: nextBounds,
        };
      }

      case "view.zoom": {
        const factor = payload.factor;
        if (typeof factor !== "number" || !Number.isFinite(factor) || factor <= 0) {
          return makeError(cmd, "INVALID_PAYLOAD", "view.zoom requires positive finite 'factor'", "factor");
        }
        const { bounds, canvasSize } = readEuclidianViewState(api);
        const cx =
          typeof payload.centerX === "number" && Number.isFinite(payload.centerX)
            ? payload.centerX
            : (bounds.xmin + bounds.xmax) / 2;
        const cy =
          typeof payload.centerY === "number" && Number.isFinite(payload.centerY)
            ? payload.centerY
            : (bounds.ymin + bounds.ymax) / 2;
        const halfW = (bounds.xmax - bounds.xmin) / (2 * factor);
        const halfH = (bounds.ymax - bounds.ymin) / (2 * factor);
        const nextBounds = enforceEqualAspect(
          {
            xmin: cx - halfW,
            xmax: cx + halfW,
            ymin: cy - halfH,
            ymax: cy + halfH,
          },
          canvasSize.width,
          canvasSize.height,
        );
        api.setCoordSystem(nextBounds.xmin, nextBounds.xmax, nextBounds.ymin, nextBounds.ymax);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: nextBounds,
        };
      }

      case "view.fitObjects": {
        const explicitNames = Array.isArray(payload.names)
          ? (payload.names.filter((n): n is string => typeof n === "string" && n.trim().length > 0))
          : undefined;
        const padding =
          typeof payload.padding === "number" && Number.isFinite(payload.padding) && payload.padding >= 0
            ? payload.padding
            : 0.15;

        const { bounds: currentBounds, canvasSize } = readEuclidianViewState(api);
        const allNames = explicitNames ?? (api.getAllObjectNames() ?? []);

        // Pass 1: defined points and circles
        const extents = collectObjectExtents(api, allNames, explicitNames !== undefined);
        const xs: number[] = extents ? [extents.xmin, extents.xmax] : [];
        const ys: number[] = extents ? [extents.ymin, extents.ymax] : [];
        let fittedCount = extents?.count ?? 0;

        // Pass 2: if no points found, sample functions across the current x-range
        if (xs.length === 0) {
          const functionNames = allNames.filter(
            (name) =>
              api.exists(name) &&
              api.isDefined(name) &&
              (explicitNames !== undefined || api.getVisible(name)) &&
              api.getObjectType(name) === "function",
          );
          if (functionNames.length > 0) {
            const span = currentBounds.xmax - currentBounds.xmin;
            const sampleMin = Number.isFinite(span) && span > 1e-3 && span < 1e4 ? currentBounds.xmin : -10;
            const sampleMax = Number.isFinite(span) && span > 1e-3 && span < 1e4 ? currentBounds.xmax : 10;
            const sampleCount = 21;
            const tmpX = freeHelperLabel(api, "lsFitX");
            const tmpY = freeHelperLabel(api, "lsFitY");

            try {
              const xRes = evalSingleCommand(api, `${tmpX} = ${sampleMin}`);
              if (xRes.ok && api.exists(tmpX)) {
                for (const fnName of functionNames) {
                  let fnContributed = false;
                  const yRes = evalSingleCommand(api, `${tmpY} = ${fnName}(${tmpX})`);
                  if (yRes.ok && api.exists(tmpY)) {
                    for (let i = 0; i < sampleCount; i++) {
                      const sx = sampleMin + ((sampleMax - sampleMin) * i) / (sampleCount - 1);
                      api.setValue(tmpX, sx);
                      const sy = api.getValue(tmpY);
                      if (Number.isFinite(sy) && Math.abs(sy) < 1e4) {
                        xs.push(sx);
                        ys.push(sy);
                        fnContributed = true;
                      }
                    }
                    api.deleteObject(tmpY);
                  }
                  if (fnContributed) fittedCount++;
                }
              }
            } finally {
              if (api.exists(tmpY)) api.deleteObject(tmpY);
              if (api.exists(tmpX)) api.deleteObject(tmpX);
            }
          }
        }

        if (xs.length === 0 || ys.length === 0) {
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: false,
            sceneVersion,
            data: { bounds: currentBounds, fittedCount: 0 },
          };
        }

        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);

        let spanX = maxX - minX;
        let spanY = maxY - minY;
        if (spanX < 1e-6 && spanY < 1e-6) {
          spanX = 4;
          spanY = 4;
        } else if (spanX < 1e-6) {
          spanX = Math.max(spanY * 0.25, 2);
        } else if (spanY < 1e-6) {
          spanY = Math.max(spanX * 0.25, 2);
        }

        const padX = Math.max(spanX * padding, 0.5);
        const padY = Math.max(spanY * padding, 0.5);
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const rawBounds: LightspearViewBounds = {
          xmin: cx - spanX / 2 - padX,
          xmax: cx + spanX / 2 + padX,
          ymin: cy - spanY / 2 - padY,
          ymax: cy + spanY / 2 + padY,
        };
        // The padded box around the objects is authored as it is, not grown to this canvas's shape.
        viewport.authorRect(rawBounds);
        const fittedBounds = enforceEqualAspect(rawBounds, canvasSize.width, canvasSize.height);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: { bounds: fittedBounds, fittedCount },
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

      case "view.reset": {
        const { canvasSize } = readEuclidianViewState(api);
        const resetBounds = enforceEqualAspect(DEFAULT_BOUNDS, canvasSize.width, canvasSize.height);
        viewport.authorRect(DEFAULT_BOUNDS);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: resetBounds,
        };
      }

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

      case "history.undo": {
        if (undoStack.length > 0) {
          redoStack.push(captureHistoryEntry());
          if (redoStack.length > MAX_HISTORY_ENTRIES) {
            redoStack.shift();
          }
          const prev = undoStack.pop()!;
          applyHistoryEntry(prev);
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: true,
            sceneVersion,
            data: snapshot(),
          };
        }
        const beforeNative = captureHistoryEntry();
        api.undo();
        sliderMetaCache.clear();
        // Native undo restores the canvas view it once saw; the authored view stays.
        viewport.refit();
        const afterXml = viewport.exportXml();
        const changed = afterXml !== beforeNative.xml;
        if (changed) {
          redoStack.push(beforeNative);
          if (redoStack.length > MAX_HISTORY_ENTRIES) {
            redoStack.shift();
          }
        }
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed,
          sceneVersion,
          data: snapshot(),
        };
      }

      case "history.redo": {
        if (redoStack.length > 0) {
          undoStack.push(captureHistoryEntry());
          if (undoStack.length > MAX_HISTORY_ENTRIES) {
            undoStack.shift();
          }
          const next = redoStack.pop()!;
          applyHistoryEntry(next);
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: true,
            sceneVersion,
            data: snapshot(),
          };
        }
        const beforeNative = captureHistoryEntry();
        api.redo();
        sliderMetaCache.clear();
        viewport.refit();
        const afterXml = viewport.exportXml();
        const changed = afterXml !== beforeNative.xml;
        if (changed) {
          undoStack.push(beforeNative);
          if (undoStack.length > MAX_HISTORY_ENTRIES) {
            undoStack.shift();
          }
        }
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed,
          sceneVersion,
          data: snapshot(),
        };
      }

      case "io.exportXml":
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: { xml: viewport.exportXml() },
        };

      case "io.importXml": {
        if (typeof payload.xml !== "string" || !payload.xml.trim()) {
          return makeError(cmd, "INVALID_PAYLOAD", "io.importXml requires non-empty 'xml'", "xml");
        }
        const trimmedXml = payload.xml.trim();
        const parsedXml = parseXmlDocument(trimmedXml);
        if (
          !parsedXml ||
          (parsedXml.getElementsByTagName("geogebra").length === 0 &&
            parsedXml.getElementsByTagName("construction").length === 0)
        ) {
          return makeError(
            cmd,
            "INVALID_XML",
            "Invalid or malformed GeoGebra construction XML (expected <geogebra> or <construction>)",
            "xml",
          );
        }
        clearAllSliderAnimations();
        explicitSliderSteps.clear();
        viewport.loadXml(trimmedXml);
        symbolicLatexMap.clear();
        casResultMap.clear();
        sliderMetaCache.clear();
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
          data: { base64: rewriteArchiveConstructionXml(api.getBase64(false), viewport.withAuthoredView) },
        };

      case "io.importGgb": {
        const rawBase64 = typeof payload.base64 === "string" ? payload.base64.trim() : "";
        if (!rawBase64) {
          return makeError(cmd, "INVALID_PAYLOAD", "io.importGgb requires non-empty 'base64'", "base64");
        }

        let inspected: InspectedGgbArchive;
        try {
          inspected = inspectGgbArchive(rawBase64);
        } catch (err) {
          return makeError(
            cmd,
            "INVALID_ARCHIVE",
            err instanceof Error ? err.message : String(err),
            "base64",
          );
        }

        // If a .ggt custom tool archive is passed to io.importGgb, import macros non-destructively
        if (inspected.kind === "ggt") {
          const macroRes = importMacrosFromArchive(cmd, inspected);
          if (!macroRes.ok) {
            return macroRes;
          }
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: true,
            sceneVersion,
            data: snapshot(),
          };
        }

        clearAllSliderAnimations();
        explicitSliderSteps.clear();
        macroIconMap.clear();
        mergeMacroIcons(inspected.icons);

        const normalizedBase64 = normalizeArchiveBase64(rawBase64);
        const beforeBase64Xml = api.getXML();
        await new Promise<void>((resolve, reject) => {
          let settled = false;
          let pollTimer: ReturnType<typeof setInterval> | null = null;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (pollTimer !== null) clearInterval(pollTimer);
            resolve();
          };
          const timer = setTimeout(finish, 400);
          try {
            api.setBase64(normalizedBase64, finish);
          } catch (err) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
            return;
          }
          // GgbAPIW.setBase64 expects a global function name in JsEval.callNativeFunction,
          // so closure callbacks don't fire; resolve immediately once XML updates (~20ms).
          pollTimer = setInterval(() => {
            try {
              if (api.getXML() !== beforeBase64Xml) {
                finish();
              }
            } catch {
              // Keep waiting until safety timer
            }
          }, 20);
        });
        symbolicLatexMap.clear();
        casResultMap.clear();
        sliderMetaCache.clear();
        viewport.adoptView(inspected.constructionXml ?? "");

        // Ensure embedded macros inside .ggb are surfaced even if setBase64 did not register them
        if (inspected.macroXml && typeof api.addMacroXML === "function" && readMacros().length === 0) {
          const innerMacros = extractInnerMacrosXml(inspected.macroXml);
          if (innerMacros) {
            try {
              api.addMacroXML(innerMacros);
            } catch {
              // Best-effort embedded macro registration
            }
          }
        }

        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: snapshot(),
        };
      }

      case "io.importGgt": {
        const rawInput =
          typeof payload.base64 === "string" && payload.base64.trim()
            ? payload.base64.trim()
            : typeof payload.xml === "string" && payload.xml.trim()
              ? payload.xml.trim()
              : "";
        if (!rawInput) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "io.importGgt requires non-empty 'base64' (or raw macro 'xml')",
            "base64",
          );
        }

        if (rawInput.startsWith("<")) {
          return importMacrosFromRawXml(cmd, rawInput);
        }

        let inspected: InspectedGgbArchive;
        try {
          inspected = inspectGgbArchive(rawInput);
        } catch (err) {
          return makeError(
            cmd,
            "INVALID_ARCHIVE",
            err instanceof Error ? err.message : String(err),
            "base64",
          );
        }

        return importMacrosFromArchive(cmd, inspected);
      }

      case "io.exportSvg": {
        if (typeof api.exportSVG !== "function") {
          return makeError(
            cmd,
            "UNSUPPORTED_OPERATION",
            "Engine instance does not expose exportSVG",
          );
        }
        const timeoutMs =
          typeof payload.timeoutMs === "number" &&
          Number.isFinite(payload.timeoutMs) &&
          payload.timeoutMs > 0
            ? payload.timeoutMs
            : 5000;
        const svg = await new Promise<string>((resolve, reject) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error(`exportSVG timed out after ${timeoutMs}ms`));
          }, timeoutMs);
          try {
            api.exportSVG!((resultSvg: string) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(typeof resultSvg === "string" ? resultSvg : "");
            });
          } catch (err) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
          }
        });
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data: { svg },
        };
      }

      case "cas.simplify": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(cmd, "INVALID_PAYLOAD", "cas.simplify requires non-empty 'latex'", "latex");
        }
        const data = await casSimplify(latex);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data,
        };
      }

      case "cas.expand": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(cmd, "INVALID_PAYLOAD", "cas.expand requires non-empty 'latex'", "latex");
        }
        const data = await casExpand(latex);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data,
        };
      }

      case "cas.factor": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(cmd, "INVALID_PAYLOAD", "cas.factor requires non-empty 'latex'", "latex");
        }
        const data = await casFactor(latex);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data,
        };
      }

      case "cas.solve": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(cmd, "INVALID_PAYLOAD", "cas.solve requires non-empty 'latex'", "latex");
        }
        const variable =
          typeof payload.variable === "string" && payload.variable.trim()
            ? payload.variable.trim()
            : undefined;
        const plotSolutions = Boolean(payload.plotSolutions);
        let solved = await casSolve(latex, variable, collectCasSceneContext());
        if (solved.solutions.length === 0 && solved.numericSolutions.length === 0) {
          const numericRoots = numericSolveFallbackInGeoGebra(latex, solved.variable);
          if (numericRoots.length > 0) {
            const formattedRoots = numericRoots.map(formatCompactNumber);
            solved = {
              ...solved,
              solutions: formattedRoots,
              displaySolutions: formattedRoots,
              solutionJsons: numericRoots,
              numericSolutions: numericRoots,
            };
          }
        }

        if (!plotSolutions) {
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: false,
            sceneVersion,
            data: solved,
          };
        }

        const plottedLabels: string[] = [];
        for (const root of solved.numericSolutions) {
          const coord = Math.abs(root) < 1e-12 ? 0 : root;
          const evalRes = evalSingleCommand(api, `(${coord}, 0)`);
          if (evalRes.ok) {
            plottedLabels.push(...evalRes.labels);
          }
        }
        const uniqueLabels = [...new Set(plottedLabels)];
        sliderMetaCache.clear();
        const objects = inspectObjectsFast(uniqueLabels);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: uniqueLabels.length > 0,
          sceneVersion,
          data: {
            ...solved,
            plottedLabels: uniqueLabels,
            objects,
          },
        };
      }

      case "cas.differentiate": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "cas.differentiate requires non-empty 'latex'",
            "latex",
          );
        }
        const variable =
          typeof payload.variable === "string" && payload.variable.trim()
            ? payload.variable.trim()
            : undefined;
        const order = payload.order !== undefined ? Number(payload.order) : 1;
        if (!Number.isInteger(order) || order < 1 || order > 12) {
          return makeError(
            cmd,
            "INVALID_PAYLOAD",
            "cas.differentiate 'order' must be an integer between 1 and 12",
            "order",
          );
        }
        const plot = Boolean(payload.plot);
        let name: string | undefined;
        if (payload.name !== undefined) {
          if (typeof payload.name !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(payload.name.trim())) {
            return makeError(
              cmd,
              "INVALID_PAYLOAD",
              `Invalid derivative object name '${String(payload.name)}'`,
              "name",
            );
          }
          name = payload.name.trim();
        }

        const diff = await casDifferentiate(latex, variable, order);
        if (!plot) {
          return {
            ok: true,
            commandId: cmd.id,
            type: cmd.type,
            changed: false,
            sceneVersion,
            data: diff,
          };
        }

        const ggbBody = diff.ggbLatex;
        const evalExpr = name ? `${name}(${diff.variable}) = ${ggbBody}` : ggbBody;
        const evalOut = evalLatexAndCollectLabels(evalExpr, 0);
        if (!evalOut.ok) {
          return makeError(
            cmd,
            "EVAL_LATEX_FAILED",
            evalOut.errorMessage
              ? `Engine threw while plotting derivative: ${evalOut.errorMessage}`
              : `Engine could not plot derivative: ${evalExpr}`,
          );
        }
        sliderMetaCache.clear();
        const uniqueLabels = [...new Set(evalOut.labels)];
        for (const lbl of uniqueLabels) {
          casResultMap.delete(lbl);
        }
        if (uniqueLabels.length === 1) {
          recordSymbolicExpression(uniqueLabels[0], evalExpr);
        }
        const objects = inspectObjectsFast(uniqueLabels);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: true,
          sceneVersion,
          data: {
            ...diff,
            plottedLabels: uniqueLabels,
            objects,
          },
        };
      }

      case "cas.evaluate": {
        const latex = typeof payload.latex === "string" ? payload.latex.trim() : "";
        if (!latex) {
          return makeError(cmd, "INVALID_PAYLOAD", "cas.evaluate requires non-empty 'latex'", "latex");
        }
        const data = await casEvaluate(latex);
        return {
          ok: true,
          commandId: cmd.id,
          type: cmd.type,
          changed: false,
          sceneVersion,
          data,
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
      const preBatchXml = viewport.exportXml();
      const preBatchVersion = sceneVersion;
      const preBatchSymbolicLatex = new Map(symbolicLatexMap);
      const preBatchCasResults = new Map(casResultMap);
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
          skipSnapshot: atomic,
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
          viewport.loadXml(preBatchXml);
          restoreSymbolicLatexMap(preBatchSymbolicLatex);
          restoreCasResultMap(preBatchCasResults);
          sliderMetaCache.clear();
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
          const allHistoryOnly = commands.every(
            (c) => c.type === "history.undo" || c.type === "history.redo",
          );
          if (!allHistoryOnly) {
            pushUndoEntry(
              captureHistoryEntry(preBatchXml, preBatchSymbolicLatex, preBatchCasResults),
            );
            commitUndoPoint();
          }
        }
        emit({ type: "sceneChanged", sceneVersion });
      }

      return results;
    });
  }

  function getDomains(): string[] {
    return [...new Set(COMMAND_DOCS.map((d) => d.domain))];
  }

  function getManifest(): LightspearManifest {
    return {
      name: "lightspear",
      version: BRIDGE_VERSION,
      domains: getDomains(),
      commands: COMMAND_DOCS.slice(),
    };
  }

  const controller: LightspearController = {
    api,
    getXml: () => viewport.exportXml(),
    getState: snapshot,
    inspectObjectFast,
    inspectObjectsFast,
    setNumericValueFast,
    commitUndoPoint,
    execute,
    executeBatch,
    canExecute,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    domains: getDomains,
    describe: (type) => COMMAND_MAP.get(type),
    docs: () => COMMAND_DOCS.slice(),
    manifest: getManifest,

    scene: {
      get: () => execute({ type: "scene.get" }),
      summary: () => execute({ type: "scene.summary" }),
      clear: () => execute({ type: "scene.clear" }),
    },
    objects: {
      get: (name) => execute({ type: "objects.get", payload: { name } }),
      list: (filter) => execute({ type: "objects.list", payload: filter }),
      eval: (command, meta) =>
        execute({
          type: "objects.eval",
          payload: Array.isArray(command) ? { commands: command } : { command },
          meta,
        }),
      evalLatex: (latexOrParams, meta) =>
        execute({
          type: "objects.evalLatex",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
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
    geometry: {
      construct: (params, meta) =>
        execute({ type: "geometry.construct", payload: params, meta }),
      measure: (params, meta) =>
        execute({ type: "geometry.measure", payload: params, meta }),
      stabilize: (params, meta) =>
        execute({ type: "geometry.stabilize", payload: params ?? {}, meta }),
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
      zoom: (params, meta) => execute({ type: "view.zoom", payload: params, meta }),
      fitObjects: (params, meta) => execute({ type: "view.fitObjects", payload: params, meta }),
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
      importGgt: (base64) => execute({ type: "io.importGgt", payload: { base64 } }),
      exportSvg: () => execute({ type: "io.exportSvg" }),
    },
    cas: {
      simplify: (latexOrParams) =>
        execute({
          type: "cas.simplify",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
        }),
      expand: (latexOrParams) =>
        execute({
          type: "cas.expand",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
        }),
      factor: (latexOrParams) =>
        execute({
          type: "cas.factor",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
        }),
      solve: (latexOrParams, meta) =>
        execute({
          type: "cas.solve",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
          meta,
        }),
      differentiate: (latexOrParams, meta) =>
        execute({
          type: "cas.differentiate",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
          meta,
        }),
      evaluate: (latexOrParams) =>
        execute({
          type: "cas.evaluate",
          payload: typeof latexOrParams === "string" ? { latex: latexOrParams } : latexOrParams,
        }),
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearAllSliderAnimations();
      explicitSliderSteps.clear();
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
      casResultMap.clear();
      sliderMetaCache.clear();
      macroIconMap.clear();
      undoStack.length = 0;
      redoStack.length = 0;
      onDestroy();
    },
  };

  return controller;
}
