import { EuclidianMode } from "../engine/types";
import type {
  LightspearAxesVisible,
  LightspearMacroTool,
  LightspearSliderInfo,
  LightspearViewBounds,
} from "./types";

export const DEFAULT_EUCLIDIAN_BOUNDS: LightspearViewBounds = {
  xmin: -10,
  xmax: 10,
  ymin: -6,
  ymax: 6,
};
export const DEFAULT_EUCLIDIAN_CANVAS_WIDTH = 16;
export const DEFAULT_EUCLIDIAN_CANVAS_HEIGHT = 10;

export interface ParsedEuclidianCoordSystem {
  xZero: number;
  yZero: number;
  xScale: number;
  yScale: number;
}

export interface ParsedEuclidianViewXml {
  bounds: LightspearViewBounds;
  axesVisible: LightspearAxesVisible;
  canvasSize: { width: number; height: number };
  /** Validated `<coordSystem>` parameters when present in XML */
  coordSystem?: ParsedEuclidianCoordSystem;
  /** Whether `<size width="..." height="..."/>` contained valid positive numbers */
  hasExplicitSize: boolean;
}

export interface ParseEuclidianViewOptions {
  fallbackWidth?: number;
  fallbackHeight?: number;
}

function getMacroModeIdOffset(): number {
  return EuclidianMode.MACRO_MODE_ID_OFFSET;
}

function hasParserError(doc: Document): boolean {
  if (!doc.documentElement) return true;
  if (doc.documentElement.localName === "parsererror") return true;
  if (doc.getElementsByTagName("parsererror").length > 0) return true;
  return false;
}

function stripLeadingXmlDeclaration(xml: string): string {
  const trimmed = xml.trim();
  if (trimmed.startsWith("<?xml")) {
    const closeIdx = trimmed.indexOf("?>");
    if (closeIdx !== -1) {
      return trimmed.slice(closeIdx + 2).trim();
    }
  }
  return trimmed;
}

/**
 * Parses an XML document or multi-root XML fragment (e.g. GeoGebra `<expression/><element/>`
 * or multiple `<macro>` elements) using the standard W3C `DOMParser`.
 */
export function parseXmlDocument(xml: string): Document | null {
  if (typeof xml !== "string" || typeof DOMParser === "undefined") {
    return null;
  }
  const trimmed = xml.trim();
  if (!trimmed) return null;

  const parser = new DOMParser();
  const direct = parser.parseFromString(trimmed, "application/xml");
  if (!hasParserError(direct)) {
    return direct;
  }

  const body = stripLeadingXmlDeclaration(trimmed);
  if (!body) return null;

  const wrapped = parser.parseFromString(
    `<lightspearFragment>${body}</lightspearFragment>`,
    "application/xml",
  );
  if (!hasParserError(wrapped)) {
    return wrapped;
  }
  return null;
}

function parseFiniteAttr(el: Element | null | undefined, name: string): number {
  if (!el) return Number.NaN;
  const raw = el.getAttribute(name);
  if (raw === null || raw.trim() === "") return Number.NaN;
  return Number(raw);
}

/**
 * Extracts viewport bounds, axis visibility, canvas dimensions, and coordinate scale
 * from GeoGebra XML `<euclidianView>` via standard W3C `DOMParser`.
 */
export function parseEuclidianViewXml(
  xml: string,
  options?: ParseEuclidianViewOptions,
): ParsedEuclidianViewXml {
  let bounds: LightspearViewBounds = { ...DEFAULT_EUCLIDIAN_BOUNDS };
  let canvasSize = {
    width: DEFAULT_EUCLIDIAN_CANVAS_WIDTH,
    height: DEFAULT_EUCLIDIAN_CANVAS_HEIGHT,
  };
  let axesX: boolean | undefined;
  let axesY: boolean | undefined;
  let coordSystem: ParsedEuclidianCoordSystem | undefined;
  let hasExplicitSize = false;

  const doc = parseXmlDocument(xml);
  if (!doc) {
    return {
      bounds,
      axesVisible: { x: true, y: true },
      canvasSize,
      hasExplicitSize,
    };
  }

  const evEl = doc.getElementsByTagName("euclidianView")[0];
  const scope: Document | Element | null =
    evEl ?? (doc.getElementsByTagName("coordSystem")[0] ? doc : null);

  if (!scope) {
    return {
      bounds,
      axesVisible: { x: true, y: true },
      canvasSize,
      hasExplicitSize,
    };
  }

  const sizeEl = scope.getElementsByTagName("size")[0];
  const coordEl = scope.getElementsByTagName("coordSystem")[0];

  const xmlWidth = parseFiniteAttr(sizeEl, "width");
  const xmlHeight = parseFiniteAttr(sizeEl, "height");
  if (Number.isFinite(xmlWidth) && xmlWidth > 0 && Number.isFinite(xmlHeight) && xmlHeight > 0) {
    canvasSize = { width: xmlWidth, height: xmlHeight };
    hasExplicitSize = true;
  }

  const effectiveWidth = hasExplicitSize
    ? canvasSize.width
    : typeof options?.fallbackWidth === "number" &&
        Number.isFinite(options.fallbackWidth) &&
        options.fallbackWidth > 0
      ? options.fallbackWidth
      : Number.NaN;
  const effectiveHeight = hasExplicitSize
    ? canvasSize.height
    : typeof options?.fallbackHeight === "number" &&
        Number.isFinite(options.fallbackHeight) &&
        options.fallbackHeight > 0
      ? options.fallbackHeight
      : Number.NaN;

  if (coordEl) {
    const xZero = parseFiniteAttr(coordEl, "xZero");
    const yZero = parseFiniteAttr(coordEl, "yZero");
    const xScale = parseFiniteAttr(coordEl, "scale");
    const yScaleAttr = coordEl.getAttribute("yscale");
    const yScale =
      yScaleAttr !== null && yScaleAttr.trim() !== "" ? Number(yScaleAttr) : xScale;

    if (
      Number.isFinite(xZero) &&
      Number.isFinite(yZero) &&
      Number.isFinite(xScale) &&
      xScale > 0 &&
      Number.isFinite(yScale) &&
      yScale > 0
    ) {
      coordSystem = { xZero, yZero, xScale, yScale };
      if (
        Number.isFinite(effectiveWidth) &&
        effectiveWidth > 0 &&
        Number.isFinite(effectiveHeight) &&
        effectiveHeight > 0
      ) {
        bounds = {
          xmin: -xZero / xScale,
          xmax: (effectiveWidth - xZero) / xScale,
          ymin: -(effectiveHeight - yZero) / yScale,
          ymax: yZero / yScale,
        };
      }
    }
  }

  const evSettingsEl = scope.getElementsByTagName("evSettings")[0];
  const fallbackAxes = evSettingsEl ? evSettingsEl.getAttribute("axes") !== "false" : true;

  const axisEls = scope.getElementsByTagName("axis");
  for (let i = 0; i < axisEls.length; i++) {
    const axisEl = axisEls[i];
    const id = axisEl.getAttribute("id");
    const show = axisEl.getAttribute("show");
    if (id === "0" && show !== null) {
      axesX = show !== "false";
    } else if (id === "1" && show !== null) {
      axesY = show !== "false";
    }
  }

  return {
    bounds,
    axesVisible: {
      x: axesX ?? fallbackAxes,
      y: axesY ?? fallbackAxes,
    },
    canvasSize,
    ...(coordSystem ? { coordSystem } : {}),
    hasExplicitSize,
  };
}

/**
 * Parses slider bounds and animation metadata from a single object's XML.
 */
export function parseSliderXml(
  xml: string,
  explicitStep?: number,
  isAnimatingOverride?: boolean,
): LightspearSliderInfo | undefined {
  const doc = parseXmlDocument(xml);
  if (!doc) return undefined;

  const sliderEl = doc.getElementsByTagName("slider")[0];
  if (!sliderEl) return undefined;

  const animEl = doc.getElementsByTagName("animation")[0];
  const minRaw = sliderEl.getAttribute("min");
  const maxRaw = sliderEl.getAttribute("max");
  const playingRaw = animEl?.getAttribute("playing");

  const min = minRaw !== null && minRaw.trim() !== "" ? Number(minRaw) : -5;
  const max = maxRaw !== null && maxRaw.trim() !== "" ? Number(maxRaw) : 5;
  const step =
    explicitStep !== undefined && Number.isFinite(explicitStep) && explicitStep > 0
      ? explicitStep
      : undefined;

  return {
    min: Number.isFinite(min) ? min : -5,
    max: Number.isFinite(max) ? max : 5,
    ...(step !== undefined ? { step } : {}),
    animating: isAnimatingOverride !== undefined ? isAnimatingOverride : playingRaw === "true",
  };
}

/**
 * Mutates `<slider min max/>` and `<animation step/>` on a GeoGebra `<element>` XML node
 * using W3C DOM APIs and `XMLSerializer`.
 */
export function patchSliderElementXml(
  rawXml: string,
  params: { min: number; max: number; step: number },
): string {
  const doc = parseXmlDocument(rawXml);
  if (!doc || typeof XMLSerializer === "undefined") {
    return rawXml;
  }

  const elementEl = doc.getElementsByTagName("element")[0] ?? doc.documentElement;
  if (!elementEl) {
    return rawXml;
  }

  let sliderEl = elementEl.getElementsByTagName("slider")[0];
  if (sliderEl) {
    sliderEl.setAttribute("min", String(params.min));
    sliderEl.setAttribute("max", String(params.max));
  } else {
    sliderEl = doc.createElementNS(elementEl.namespaceURI, "slider");
    sliderEl.setAttribute("min", String(params.min));
    sliderEl.setAttribute("max", String(params.max));
    sliderEl.setAttribute("absoluteScreenLocation", "true");
    sliderEl.setAttribute("width", "200");
    sliderEl.setAttribute("x", "38");
    sliderEl.setAttribute("y", "58");
    sliderEl.setAttribute("fixed", "false");
    sliderEl.setAttribute("horizontal", "true");
    sliderEl.setAttribute("showAlgebra", "true");
    elementEl.appendChild(sliderEl);
  }

  let animEl = elementEl.getElementsByTagName("animation")[0];
  if (animEl) {
    animEl.setAttribute("step", String(params.step));
  } else {
    animEl = doc.createElementNS(elementEl.namespaceURI, "animation");
    animEl.setAttribute("step", String(params.step));
    animEl.setAttribute("type", "0");
    animEl.setAttribute("playing", "false");
    elementEl.appendChild(animEl);
  }

  return new XMLSerializer().serializeToString(elementEl);
}

/** `<angleStyle val>` of a GeoGebra `<element type="angle">` XML, or `null` when absent. */
export function readAngleStyleXml(elementXml: string): number | null {
  const doc = parseXmlDocument(elementXml);
  if (!doc) return null;
  const el = doc.getElementsByTagName("angleStyle")[0];
  const raw = el?.getAttribute("val");
  if (raw === null || raw === undefined || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
}

/**
 * Sets `<angleStyle val>` on a GeoGebra `<element>` XML, keeping every other style tag, so the
 * result can go through `api.evalXML` without resetting colour, thickness or caption.
 */
export function patchAngleStyleElementXml(rawXml: string, value: number): string | null {
  const doc = parseXmlDocument(rawXml);
  if (!doc || typeof XMLSerializer === "undefined") return null;
  const elementEl = doc.getElementsByTagName("element")[0];
  if (!elementEl || elementEl.getAttribute("type") !== "angle") return null;
  let styleEl = elementEl.getElementsByTagName("angleStyle")[0];
  if (!styleEl) {
    styleEl = doc.createElementNS(elementEl.namespaceURI, "angleStyle");
    elementEl.appendChild(styleEl);
  }
  styleEl.setAttribute("val", String(value));
  return new XMLSerializer().serializeToString(elementEl);
}

function lookupMacroIcon(
  iconFile: string | undefined,
  iconMap?: Map<string, string>,
): string | undefined {
  if (!iconFile || !iconMap || iconMap.size === 0) return undefined;

  const direct = iconMap.get(iconFile);
  if (direct) return direct;

  const normalized = iconFile.replaceAll("\\", "/");
  const byNorm = iconMap.get(normalized);
  if (byNorm) return byNorm;

  const slashIdx = normalized.lastIndexOf("/");
  const base = slashIdx === -1 ? normalized : normalized.slice(slashIdx + 1);
  const byBase = iconMap.get(base);
  if (byBase) return byBase;

  const lowerBase = base.toLowerCase();
  for (const [key, value] of iconMap.entries()) {
    const keyNorm = key.replaceAll("\\", "/");
    const keySlash = keyNorm.lastIndexOf("/");
    const keyBase = keySlash === -1 ? keyNorm : keyNorm.slice(keySlash + 1);
    if (keyBase.toLowerCase() === lowerBase) {
      return value;
    }
  }
  return undefined;
}

/**
 * Parses `<macro>` definitions from GeoGebra macro XML (`api.getMacroXML()` or `geogebra_macro.xml`)
 * into typed `LightspearMacroTool` descriptors with interactive mode IDs (`100001 + index`).
 */
export function parseMacrosXml(
  xml: string,
  iconMap?: Map<string, string>,
): LightspearMacroTool[] {
  const doc = parseXmlDocument(xml);
  if (!doc) return [];

  const macroEls = doc.getElementsByTagName("macro");
  const modeOffset = getMacroModeIdOffset();
  const macros: LightspearMacroTool[] = [];

  for (let i = 0; i < macroEls.length; i++) {
    const el = macroEls[i];
    const cmdName = (el.getAttribute("cmdName") ?? "").trim();
    const toolName = (el.getAttribute("toolName") ?? "").trim() || cmdName;
    const toolHelp = (el.getAttribute("toolHelp") ?? "").trim();
    const iconFileRaw = (el.getAttribute("iconFile") ?? "").trim();
    const iconFile = iconFileRaw || undefined;
    const showAttr = el.getAttribute("showInToolBar");
    const showInToolBar = showAttr === null ? true : showAttr !== "false";
    const iconDataUrl = lookupMacroIcon(iconFile, iconMap);

    const macro: LightspearMacroTool = {
      index: i,
      mode: modeOffset + i,
      cmdName,
      toolName,
      toolHelp,
      showInToolBar,
    };
    if (iconFile) {
      macro.iconFile = iconFile;
    }
    if (iconDataUrl) {
      macro.iconDataUrl = iconDataUrl;
    }
    macros.push(macro);
  }

  return macros;
}

/**
 * Extracts serialized `<macro>...</macro>` elements from either a full `<geogebra>` XML
 * document or a bare `<macro>` XML fragment using `DOMParser` + `XMLSerializer`.
 */
export function extractInnerMacrosXml(xml: string): string {
  const doc = parseXmlDocument(xml);
  if (!doc || typeof XMLSerializer === "undefined") {
    return "";
  }

  const macroEls = doc.getElementsByTagName("macro");
  if (macroEls.length === 0) {
    return "";
  }

  const serializer = new XMLSerializer();
  const parts: string[] = [];
  for (let i = 0; i < macroEls.length; i++) {
    parts.push(serializer.serializeToString(macroEls[i]));
  }
  return parts.join("\n");
}
