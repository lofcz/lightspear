import { parseXmlDocument } from "../bridge/xmlUtils";
import type { GgbApi } from "./types";

/**
 * A 2D graphics view the way GeoGebra XML stores it: the canvas size in CSS pixels plus the
 * coordinate system (pixel position of the origin and pixels per unit).
 */
export interface ViewFrame {
  width: number;
  height: number;
  xZero: number;
  yZero: number;
  scale: number;
  yscale: number;
}

export interface ViewRect {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

/** How a canvas resize treats the visible region. */
export type ViewportResizeAnchor = "fit" | "left";

/**
 * Keeps the view a scene was authored with apart from the canvas-dependent live viewport.
 *
 * GeoGebra stores the view as pixel offsets of a canvas of a given size, so the same XML looks
 * different on every screen, and every resize rewrites it. The tracker treats the view encoded in
 * loaded XML (or set by a deliberate pan, zoom or view command) as authored, fits it into whatever
 * canvas is mounted, and writes it back unchanged into exported XML. Layout-driven resizes only move
 * the live viewport, so they never reach persistence.
 */
export interface EngineViewport {
  /** The authored view, or `null` before the engine knows one. */
  readonly authored: ViewFrame | null;
  /** Construction XML carrying the authored view instead of the live one. */
  exportXml(): string;
  /** Rewrites the main graphics view of `xml` to the authored view (e.g. a `.ggb` archive's `geogebra.xml`). */
  withAuthoredView(xml: string): string;
  /** Applies construction XML and fits its view into the canvas. */
  loadXml(xml: string): void;
  /** Adopts the view encoded in `sourceXml` (already applied to the engine) as authored and fits it. */
  adoptView(sourceXml: string): void;
  /** Fits the authored view into the current canvas without changing it. */
  refit(): void;
  /** Records a deliberate change of the live viewport (pan, zoom, view command) as the authored view. */
  sync(): void;
  /**
   * Makes `rect` the authored view: the region to keep visible on any canvas. Unlike a pan or zoom,
   * a requested region does not take the shape of the canvas it was requested on, so a narrower or
   * wider canvas later shows it as large as it can.
   */
  authorRect(rect: ViewRect): void;
}

const VIEW_OPEN = "<euclidianView>";
const VIEW_CLOSE = "</euclidianView>";
const GUI_OPEN = "<gui>";
const GUI_CLOSE = "</gui>";

function locateBlock(xml: string, open: string, close: string): { start: number; end: number } | null {
  const start = xml.indexOf(open);
  if (start === -1) return null;
  const end = xml.indexOf(close, start);
  if (end === -1) return null;
  return { start, end: end + close.length };
}

function locateMainView(xml: string): { start: number; end: number } | null {
  return locateBlock(xml, VIEW_OPEN, VIEW_CLOSE);
}

/** The `<window width height/>` tag of the `<gui>` block: the applet size the XML was saved at. */
export function readWindowTag(xml: string): string | null {
  if (typeof xml !== "string" || !xml) return null;
  const range = locateBlock(xml, GUI_OPEN, GUI_CLOSE);
  if (!range) return null;
  const block = xml.slice(range.start, range.end);
  const open = block.indexOf("<window");
  if (open === -1) return null;
  const close = block.indexOf(">", open);
  return close === -1 ? null : block.slice(open, close + 1);
}

/** Replaces the `<window/>` tag of the `<gui>` block; other content is left byte-for-byte intact. */
export function writeWindowTag(xml: string, tag: string): string {
  const range = locateBlock(xml, GUI_OPEN, GUI_CLOSE);
  if (!range) return xml;
  const block = replaceTag(xml.slice(range.start, range.end), "window", tag);
  return xml.slice(0, range.start) + block + xml.slice(range.end);
}

function finiteAttr(el: Element | undefined, name: string): number {
  const raw = el?.getAttribute(name);
  if (raw === null || raw === undefined || raw.trim() === "") return Number.NaN;
  return Number(raw);
}

/**
 * Reads the main graphics view (`<size>` + `<coordSystem>`) from GeoGebra XML.
 * Returns `null` when the XML has no complete, valid view.
 */
export function readViewFrame(xml: string): ViewFrame | null {
  if (typeof xml !== "string" || !xml) return null;
  const range = locateMainView(xml);
  if (!range) return null;
  const doc = parseXmlDocument(xml.slice(range.start, range.end));
  if (!doc) return null;
  const size = doc.getElementsByTagName("size")[0];
  const coord = doc.getElementsByTagName("coordSystem")[0];
  const width = finiteAttr(size, "width");
  const height = finiteAttr(size, "height");
  const xZero = finiteAttr(coord, "xZero");
  const yZero = finiteAttr(coord, "yZero");
  const scale = finiteAttr(coord, "scale");
  const yscaleRaw = finiteAttr(coord, "yscale");
  const yscale = Number.isFinite(yscaleRaw) ? yscaleRaw : scale;
  if (
    !(width > 0) ||
    !(height > 0) ||
    !Number.isFinite(xZero) ||
    !Number.isFinite(yZero) ||
    !(scale > 0) ||
    !(yscale > 0)
  ) {
    return null;
  }
  return { width, height, xZero, yZero, scale, yscale };
}

/** World rectangle a frame shows. */
export function frameRect(frame: ViewFrame): ViewRect {
  return {
    xmin: -frame.xZero / frame.scale,
    xmax: (frame.width - frame.xZero) / frame.scale,
    ymin: -(frame.height - frame.yZero) / frame.yscale,
    ymax: frame.yZero / frame.yscale,
  };
}

/**
 * Equal-aspect world rectangle for a `width`×`height` canvas that contains the whole region of
 * `frame`, centered on it.
 */
export function fitFrameRect(frame: ViewFrame, width: number, height: number): ViewRect | null {
  if (!(width > 0) || !(height > 0)) return null;
  const rect = frameRect(frame);
  const worldW = rect.xmax - rect.xmin;
  const worldH = rect.ymax - rect.ymin;
  if (!(worldW > 0) || !(worldH > 0)) return null;
  const scale = Math.min(width / worldW, height / worldH);
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const cx = (rect.xmin + rect.xmax) / 2;
  const cy = (rect.ymin + rect.ymax) / 2;
  const halfW = width / 2 / scale;
  const halfH = height / 2 / scale;
  return { xmin: cx - halfW, xmax: cx + halfW, ymin: cy - halfH, ymax: cy + halfH };
}

/**
 * Frame that shows `rect` with equal axes at the scale it has when fitted into a
 * `canvasWidth`×`canvasHeight` canvas. The frame is a whole number of pixels (GeoGebra XML stores
 * integer sizes) with the rect centered in it.
 */
export function rectFrame(rect: ViewRect, canvasWidth: number, canvasHeight: number): ViewFrame | null {
  const worldW = rect.xmax - rect.xmin;
  const worldH = rect.ymax - rect.ymin;
  if (!(worldW > 0) || !(worldH > 0) || !(canvasWidth > 0) || !(canvasHeight > 0)) return null;
  const scale = Math.min(canvasWidth / worldW, canvasHeight / worldH);
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const width = Math.max(1, Math.ceil(worldW * scale - 1e-9));
  const height = Math.max(1, Math.ceil(worldH * scale - 1e-9));
  const cx = (rect.xmin + rect.xmax) / 2;
  const cy = (rect.ymin + rect.ymax) / 2;
  return { width, height, xZero: width / 2 - cx * scale, yZero: height / 2 + cy * scale, scale, yscale: scale };
}

function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
}

function sameViewSize(a: ViewFrame, b: ViewFrame): boolean {
  return sameNumber(a.width, b.width) && sameNumber(a.height, b.height);
}

export function sameViewFrame(a: ViewFrame, b: ViewFrame): boolean {
  return (
    sameNumber(a.width, b.width) &&
    sameNumber(a.height, b.height) &&
    sameNumber(a.xZero, b.xZero) &&
    sameNumber(a.yZero, b.yZero) &&
    sameNumber(a.scale, b.scale) &&
    sameNumber(a.yscale, b.yscale)
  );
}

function replaceTag(block: string, tag: string, replacement: string): string {
  const open = block.indexOf(`<${tag}`);
  if (open === -1) return block;
  const close = block.indexOf(">", open);
  if (close === -1) return block;
  return block.slice(0, open) + replacement + block.slice(close + 1);
}

/** Rewrites the main graphics view of `xml` to `frame`; other content is left byte-for-byte intact. */
export function writeViewFrame(xml: string, frame: ViewFrame): string {
  const range = locateMainView(xml);
  if (!range) return xml;
  let block = xml.slice(range.start, range.end);
  block = replaceTag(block, "size", `<size width="${frame.width}" height="${frame.height}"/>`);
  block = replaceTag(
    block,
    "coordSystem",
    `<coordSystem xZero="${frame.xZero}" yZero="${frame.yZero}" scale="${frame.scale}" yscale="${frame.yscale}"/>`,
  );
  return xml.slice(0, range.start) + block + xml.slice(range.end);
}

function readLiveXml(api: GgbApi): string {
  try {
    return api.getXML() || "";
  } catch {
    return "";
  }
}

export interface ViewportTracker extends EngineViewport {
  /** Live frame right after a layout-driven change; resizes call this once settled. */
  markLayout(): void;
  /**
   * The engine settles its canvas size asynchronously and keeps its pixel origin when it does, so a
   * size change can land after a resize pass finished. Fits the authored view again when that happened.
   */
  settleLateResize(): void;
  /** Takes the current live view as authored (initial mount of a scene without its own view). */
  adoptLive(): void;
}

/**
 * Creates the authored-view tracker for one mounted engine. `isLayoutPending` reports a canvas
 * resize that has started but not settled; live changes during it are never taken as authored.
 */
export function createViewportTracker(api: GgbApi, isLayoutPending: () => boolean): ViewportTracker {
  let authored: ViewFrame | null = null;
  // GeoGebra also stamps the applet size into `<gui><window/>`; it belongs to the authored view.
  let authoredWindow: string | null = null;
  let layout: ViewFrame | null = null;

  const live = (): ViewFrame | null => readViewFrame(readLiveXml(api));

  const markLayout = () => {
    layout = live();
  };

  const sync = () => {
    if (isLayoutPending()) return;
    const now = live();
    if (!now) return;
    // Pans and zooms never change the canvas size; a size change is layout that landed late.
    if (layout && !sameViewSize(now, layout)) {
      refit();
      return;
    }
    if (!layout || !sameViewFrame(now, layout)) {
      authored = now;
      authoredWindow = readWindowTag(readLiveXml(api));
      layout = now;
    }
  };

  const refit = () => {
    const now = live();
    if (authored && now) {
      const rect = fitFrameRect(authored, now.width, now.height);
      if (rect) {
        try {
          api.setCoordSystem(rect.xmin, rect.xmax, rect.ymin, rect.ymax);
        } catch {
          // Transient engine state; the next layout pass fits again.
        }
      }
    }
    markLayout();
  };

  const adoptView = (sourceXml: string) => {
    authored = readViewFrame(sourceXml) ?? live();
    authoredWindow = readWindowTag(sourceXml) ?? readWindowTag(readLiveXml(api));
    refit();
  };

  const withAuthoredView = (xml: string) => {
    sync();
    let out = authored ? writeViewFrame(xml, authored) : xml;
    if (authoredWindow) out = writeWindowTag(out, authoredWindow);
    return out;
  };

  return {
    get authored() {
      return authored;
    },
    exportXml: () => withAuthoredView(readLiveXml(api)),
    withAuthoredView,
    loadXml(xml: string) {
      api.setXML(xml);
      adoptView(xml);
    },
    adoptView,
    refit,
    sync,
    authorRect(rect: ViewRect) {
      const now = live();
      const frame = now ? rectFrame(rect, now.width, now.height) : null;
      if (!frame) return;
      authored = frame;
      authoredWindow = readWindowTag(readLiveXml(api));
      refit();
    },
    markLayout,
    settleLateResize() {
      if (isLayoutPending() || !layout) return;
      const now = live();
      if (now && !sameViewSize(now, layout)) refit();
    },
    adoptLive() {
      authored = live();
      authoredWindow = readWindowTag(readLiveXml(api));
      layout = authored;
    },
  };
}
