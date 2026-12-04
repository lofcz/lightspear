import type { EngineMountOptions, GgbApi, MountedEngine } from "./types";

export type WebSimpleMountOptions = EngineMountOptions & {
  onResize?: (width: number, height: number) => void;
};

interface ViewportState {
  cx: number;
  cy: number;
  scale: number;
}

const DEFAULT_SCALE = 50;

function getXmlAttr(attrs: string, name: string): string | undefined {
  const match = attrs.match(new RegExp(`\\b${name}=["']([^"']*)["']`));
  return match ? match[1] : undefined;
}

/**
 * Reads the current EuclidianView world center `(cx, cy)` and unified 1:1 scale
 * from `api.getXML()` so resizing can preserve equal aspect (`xScale === yScale`).
 */
function readViewportState(
  api: GgbApi,
  fallbackWidth: number,
  fallbackHeight: number,
): ViewportState | null {
  let xml: string;
  try {
    xml = api.getXML();
  } catch {
    return null;
  }
  if (!xml) return null;

  const evMatch = xml.match(/<euclidianView\b[^>]*>([\s\S]*?)<\/euclidianView>/);
  const scope = evMatch ? evMatch[1] : xml;

  const coordMatch = scope.match(/<coordSystem\b([^>]*)\/?>/);
  if (!coordMatch) return null;

  const sizeMatch = scope.match(/<size\b([^>]*)\/?>/);
  const xmlWidth = sizeMatch ? Number(getXmlAttr(sizeMatch[1], "width")) : NaN;
  const xmlHeight = sizeMatch ? Number(getXmlAttr(sizeMatch[1], "height")) : NaN;
  const width = Number.isFinite(xmlWidth) && xmlWidth > 0 ? xmlWidth : fallbackWidth;
  const height = Number.isFinite(xmlHeight) && xmlHeight > 0 ? xmlHeight : fallbackHeight;

  const xZero = Number(getXmlAttr(coordMatch[1], "xZero"));
  const yZero = Number(getXmlAttr(coordMatch[1], "yZero"));
  const xScale = Number(getXmlAttr(coordMatch[1], "scale"));
  const yScaleRaw = getXmlAttr(coordMatch[1], "yscale");
  const yScale = yScaleRaw !== undefined ? Number(yScaleRaw) : xScale;

  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isFinite(height) ||
    height <= 0 ||
    !Number.isFinite(xZero) ||
    !Number.isFinite(yZero) ||
    !Number.isFinite(xScale) ||
    xScale <= 0 ||
    !Number.isFinite(yScale) ||
    yScale <= 0
  ) {
    return null;
  }

  const xmin = -xZero / xScale;
  const xmax = (width - xZero) / xScale;
  const ymin = -(height - yZero) / yScale;
  const ymax = yZero / yScale;

  const cx = (xmin + xmax) / 2;
  const cy = (ymin + ymax) / 2;
  const scale = Math.min(xScale, yScale);

  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(scale) || scale <= 0) {
    return null;
  }

  return { cx, cy, scale };
}

/**
 * Applies equal-aspect (`xScale === yScale`) bounds centered on `(cx, cy)`
 * for a canvas of `(width, height)` pixels.
 */
function applyEqualAspectViewport(
  api: GgbApi,
  width: number,
  height: number,
  viewport: ViewportState,
): void {
  const halfW = width / 2 / viewport.scale;
  const halfH = height / 2 / viewport.scale;
  if (!Number.isFinite(halfW) || !Number.isFinite(halfH) || halfW <= 0 || halfH <= 0) {
    return;
  }
  api.setCoordSystem(
    viewport.cx - halfW,
    viewport.cx + halfW,
    viewport.cy - halfH,
    viewport.cy + halfH,
  );
}

declare global {
  interface Window {
    renderGGBElement?: (el: HTMLElement, callback?: (api: GgbApi) => void) => void;
    renderGGBElementReady?: () => void;
    __lightspearEngineReady?: Promise<void>;
  }
}

let scriptPromise: Promise<void> | null = null;

/**
 * Loads the self-hosted WebSimple runtime (`webSimple.nocache.js`)
 * once and resolves when `window.renderGGBElement` is ready.
 */
export function loadWebSimpleRuntime(assetBaseUrl = "/engine/webSimple"): Promise<void> {
  if (typeof window.renderGGBElement === "function") {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  const base = assetBaseUrl.replace(/\/+$/, "");
  const scriptUrl = `${base}/webSimple.nocache.js`;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const prevReady = window.renderGGBElementReady;
    const timeout = window.setTimeout(() => {
      reject(new Error(`Timed out waiting for WebSimple runtime at ${scriptUrl}`));
    }, 30_000);

    const finish = () => {
      window.clearTimeout(timeout);
      resolve();
    };

    window.renderGGBElementReady = () => {
      prevReady?.();
      finish();
    };

    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-lightspear-engine="${scriptUrl}"]`,
    );
    if (existing) {
      if (typeof window.renderGGBElement === "function") finish();
      return;
    }

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.dataset.lightspearEngine = scriptUrl;
    script.onerror = () => {
      window.clearTimeout(timeout);
      scriptPromise = null;
      reject(new Error(`Failed to load WebSimple runtime script from ${scriptUrl}`));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

let instanceCounter = 0;

/**
 * Mounts a WebSimple canvas instance into `container`.
 */
export async function mountWebSimpleEngine(
  container: HTMLElement,
  options: WebSimpleMountOptions = {},
): Promise<MountedEngine> {
  await loadWebSimpleRuntime(options.assetBaseUrl);

  if (typeof window.renderGGBElement !== "function") {
    throw new Error("WebSimple runtime loaded without exposing window.renderGGBElement");
  }

  const id = `lightspear_ggb_${++instanceCounter}`;

  const wrapper = document.createElement("div");
  wrapper.className = "lightspear-engine-instance";
  wrapper.style.width = "100%";
  wrapper.style.height = "100%";
  wrapper.style.position = "relative";

  const rect = container.getBoundingClientRect();
  const initialWidth = Math.max(320, Math.round(options.width ?? (rect.width || 800)));
  const initialHeight = Math.max(240, Math.round(options.height ?? (rect.height || 600)));

  const article = document.createElement("article");
  article.id = id;
  article.className = "notranslate";
  article.setAttribute("data-param-id", id);
  article.setAttribute("data-param-width", String(initialWidth));
  article.setAttribute("data-param-height", String(initialHeight));
  article.setAttribute("data-param-showToolBar", "false");
  article.setAttribute("data-param-showMenuBar", "false");
  article.setAttribute("data-param-showAlgebraInput", "false");
  article.setAttribute("data-param-showResetIcon", "false");
  article.setAttribute("data-param-showZoomButtons", "false");
  article.setAttribute("data-param-enableUndoRedo", "true");
  article.setAttribute("data-param-enableShiftDragZoom", String(options.enableShiftDragZoom ?? true));
  article.setAttribute("data-param-enableRightClick", String(options.enableRightClick ?? false));
  article.setAttribute("data-param-enableLabelDrags", String(options.enableLabelDrags ?? true));
  article.setAttribute("data-param-useBrowserForJS", "false");
  article.setAttribute("data-param-allowStyleBar", "false");
  article.setAttribute("data-param-borderColor", "#ffffff");
  article.setAttribute("data-param-preventFocus", "true");
  article.setAttribute("data-param-language", "en");
  if (options.ggbBase64) {
    article.setAttribute("data-param-ggbBase64", options.ggbBase64);
  }

  wrapper.appendChild(article);
  container.appendChild(wrapper);

  let api: GgbApi;
  try {
    api = await new Promise<GgbApi>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error("Timed out waiting for WebSimple applet initialization"));
      }, 20_000);

      window.renderGGBElement!(article, (loadedApi: GgbApi) => {
        window.clearTimeout(timer);
        const resolvedApi = loadedApi ?? (window as unknown as Record<string, GgbApi>)[id];
        if (!resolvedApi) {
          reject(new Error("WebSimple rendered without returning an API handle"));
          return;
        }
        resolve(resolvedApi);
      });
    });
  } catch (err) {
    wrapper.remove();
    throw err;
  }

  api.setErrorDialogsActive(false);

  if (options.xml) {
    api.setXML(options.xml);
  }
  if (options.showAxes !== undefined) {
    api.setAxesVisible(options.showAxes, options.showAxes);
  }
  if (options.showGrid !== undefined) {
    api.setGridVisible(options.showGrid);
  }

  // Enforce initial 1:1 equal-aspect square viewport on mount
  try {
    const initialViewport = readViewportState(api, initialWidth, initialHeight) ?? {
      cx: 0,
      cy: 0,
      scale: DEFAULT_SCALE,
    };
    applyEqualAspectViewport(api, initialWidth, initialHeight, initialViewport);
  } catch {
    // Ignore transient viewport sync errors
  }

  let destroyed = false;
  let lastW = initialWidth;
  let lastH = initialHeight;
  let pendingW = initialWidth;
  let pendingH = initialHeight;
  let rafId: number | null = null;

  const onResize = typeof options.onResize === "function" ? options.onResize : undefined;

  const applyPendingResize = () => {
    rafId = null;
    if (destroyed) return;

    const w = pendingW;
    const h = pendingH;
    if (Math.abs(w - lastW) <= 1 && Math.abs(h - lastH) <= 1) return;

    const prevW = lastW;
    const prevH = lastH;
    lastW = w;
    lastH = h;

    try {
      const viewport = readViewportState(api, prevW, prevH);
      api.setSize(w, h);
      api.recalculateEnvironments();
      if (viewport) {
        applyEqualAspectViewport(api, w, h, viewport);
      }
      if (!destroyed) {
        onResize?.(w, h);
      }
    } catch {
      // Ignore transient resize errors during teardown
    }
  };

  const resizeObserver = new ResizeObserver((entries) => {
    if (destroyed) return;
    const entry = entries[entries.length - 1];
    if (!entry) return;
    if (entry.contentRect.width < 1 || entry.contentRect.height < 1) return;

    const w = Math.max(200, Math.round(entry.contentRect.width));
    const h = Math.max(180, Math.round(entry.contentRect.height));
    if (Math.abs(w - lastW) <= 1 && Math.abs(h - lastH) <= 1) {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      return;
    }

    pendingW = w;
    pendingH = h;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(applyPendingResize);
    }
  });
  resizeObserver.observe(container);

  return {
    api,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      resizeObserver.disconnect();
      try {
        api.remove();
      } catch {
        // Ignore cleanup errors
      }
      wrapper.remove();
    },
  };
}
