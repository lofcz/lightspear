import { parseEuclidianViewXml } from "../bridge/xmlUtils";
import type { EngineMountOptions, GgbApi, MountedEngine } from "./types";

export type WebSimpleMountOptions = EngineMountOptions & {
  onResize?: (width: number, height: number) => void;
};

interface ViewportState {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  cx: number;
  cy: number;
  scale: number;
}

const DEFAULT_SCALE = 50;

/**
 * Reads the current EuclidianView world bounds, center `(cx, cy)`, and unified 1:1 scale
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

  const parsed = parseEuclidianViewXml(xml, { fallbackWidth, fallbackHeight });
  if (!parsed.coordSystem) return null;

  const width = parsed.hasExplicitSize ? parsed.canvasSize.width : fallbackWidth;
  const height = parsed.hasExplicitSize ? parsed.canvasSize.height : fallbackHeight;
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    return null;
  }

  const { xmin, xmax, ymin, ymax } = parsed.bounds;
  const cx = (xmin + xmax) / 2;
  const cy = (ymin + ymax) / 2;
  const scale = Math.min(parsed.coordSystem.xScale, parsed.coordSystem.yScale);

  if (
    !Number.isFinite(xmin) ||
    !Number.isFinite(xmax) ||
    !Number.isFinite(ymin) ||
    !Number.isFinite(ymax) ||
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(scale) ||
    scale <= 0
  ) {
    return null;
  }

  return { xmin, xmax, ymin, ymax, cx, cy, scale };
}

/**
 * Computes equal-aspect (`xScale === yScale`) bounds for a canvas of `(width, height)` pixels.
 * When `deltaLeft` is non-zero (e.g. a left sidebar hiding or showing), shifts `xmin` by
 * `deltaLeft / scale` so every plotted curve and grid line remains pixel-locked on screen.
 */
function computeResizedBounds(
  width: number,
  height: number,
  viewport: ViewportState,
  deltaLeft = 0,
): { xmin: number; xmax: number; ymin: number; ymax: number } | null {
  const worldW = width / viewport.scale;
  const halfH = height / 2 / viewport.scale;
  if (!Number.isFinite(worldW) || !Number.isFinite(halfH) || worldW <= 0 || halfH <= 0) {
    return null;
  }
  if (Math.abs(deltaLeft) > 1) {
    const xmin = viewport.xmin + deltaLeft / viewport.scale;
    return {
      xmin,
      xmax: xmin + worldW,
      ymin: viewport.cy - halfH,
      ymax: viewport.cy + halfH,
    };
  }
  const halfW = worldW / 2;
  return {
    xmin: viewport.cx - halfW,
    xmax: viewport.cx + halfW,
    ymin: viewport.cy - halfH,
    ymax: viewport.cy + halfH,
  };
}

function applyEqualAspectViewport(
  api: GgbApi,
  width: number,
  height: number,
  viewport: ViewportState,
  deltaLeft = 0,
): { xmin: number; xmax: number; ymin: number; ymax: number } | null {
  const next = computeResizedBounds(width, height, viewport, deltaLeft);
  if (!next) return null;
  api.setCoordSystem(next.xmin, next.xmax, next.ymin, next.ymax);
  return next;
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

  // Clear any fixed pixel size WebSimple stamped onto container during mount so CSS 100% rules win
  container.style.width = "";
  container.style.height = "";

  // Enforce initial 1:1 equal-aspect square viewport on mount
  try {
    const initialViewport = readViewportState(api, initialWidth, initialHeight) ?? {
      xmin: -initialWidth / 2 / DEFAULT_SCALE,
      xmax: initialWidth / 2 / DEFAULT_SCALE,
      ymin: -initialHeight / 2 / DEFAULT_SCALE,
      ymax: initialHeight / 2 / DEFAULT_SCALE,
      cx: 0,
      cy: 0,
      scale: DEFAULT_SCALE,
    };
    applyEqualAspectViewport(api, initialWidth, initialHeight, initialViewport);
  } catch {
    // Ignore transient viewport sync errors
  }

  // Observe the parent layout wrapper (e.g. .ls-canvas-wrap) rather than `container` directly,
  // because GeoGebra's WebSimple runtime can stamp inline pixel widths onto `container`.
  const observedEl = container.parentElement ?? container;
  let destroyed = false;
  let lastW = initialWidth;
  let lastH = initialHeight;
  let lastLeft = observedEl.getBoundingClientRect().left;
  let pendingW = initialWidth;
  let pendingH = initialHeight;
  let pendingLeft = lastLeft;
  let rafId: number | null = null;
  let settleRafId: number | null = null;
  let resizeEpoch = 0;

  const onResize = typeof options.onResize === "function" ? options.onResize : undefined;

  const applyPendingResize = () => {
    rafId = null;
    if (destroyed) return;

    const w = pendingW;
    const h = pendingH;
    const nextLeft = pendingLeft;
    if (Math.abs(w - lastW) <= 1 && Math.abs(h - lastH) <= 1) {
      lastLeft = nextLeft;
      return;
    }

    const prevW = lastW;
    const prevH = lastH;
    const deltaLeft = nextLeft - lastLeft;
    lastW = w;
    lastH = h;
    lastLeft = nextLeft;
    const epoch = ++resizeEpoch;

    if (settleRafId !== null) {
      window.cancelAnimationFrame(settleRafId);
      settleRafId = null;
    }

    try {
      const viewport = readViewportState(api, prevW, prevH);
      // Clear any inline pixel lock GeoGebra wrote onto `container`
      container.style.width = "";
      container.style.height = "";
      api.setSize(w, h);
      container.style.width = "";
      container.style.height = "";
      api.recalculateEnvironments();
      const targetBounds = viewport
        ? computeResizedBounds(w, h, viewport, deltaLeft)
        : null;

      // GeoGebra's WebSimple `setSizeSimple` updates EuclidianView width asynchronously inside
      // `deferredOnResize()` (GWT Scheduler.scheduleDeferred / setTimeout 0). Calling
      // `setCoordSystem` before `EuclidianView.width` reflects `w` stretches xScale by oldW/newW.
      // Wait for the backing view width to match `w` (typically 0-1 tick), then apply exact 1:1 bounds.
      if (targetBounds) {
        let attempts = 0;
        const applyWhenReady = () => {
          settleRafId = null;
          if (destroyed || epoch !== resizeEpoch) return;
          try {
            container.style.width = "";
            container.style.height = "";
            const xml = api.getXML();
            const ev = xml ? parseEuclidianViewXml(xml, { fallbackWidth: w, fallbackHeight: h }) : null;
            const ready =
              !ev ||
              !ev.hasExplicitSize ||
              (Math.abs(ev.canvasSize.width - w) <= 4 && Math.abs(ev.canvasSize.height - h) <= 4);
            if (!ready && attempts < 10) {
              attempts += 1;
              settleRafId = window.requestAnimationFrame(applyWhenReady);
              return;
            }
            api.setCoordSystem(
              targetBounds.xmin,
              targetBounds.xmax,
              targetBounds.ymin,
              targetBounds.ymax,
            );
          } catch {
            // Ignore transient settle errors
          }
        };
        // Check right after GWT's scheduleDeferred microtask/macrotask via setTimeout(0) -> rAF
        window.setTimeout(() => {
          if (!destroyed && epoch === resizeEpoch) {
            applyWhenReady();
          }
        }, 0);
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
    const nextLeft = observedEl.getBoundingClientRect().left;
    if (Math.abs(w - lastW) <= 1 && Math.abs(h - lastH) <= 1) {
      lastLeft = nextLeft;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      return;
    }

    pendingW = w;
    pendingH = h;
    pendingLeft = nextLeft;
    // Apply immediately on ResizeObserver (already pre-paint) when a sidebar morph shifts the left edge
    // so the widened full-screen canvas paints on frame 1 with zero blank frames!
    if (Math.abs(nextLeft - lastLeft) > 1) {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      applyPendingResize();
      return;
    }
    if (rafId === null) {
      rafId = window.requestAnimationFrame(applyPendingResize);
    }
  });
  resizeObserver.observe(observedEl);

  return {
    api,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (settleRafId !== null) {
        window.cancelAnimationFrame(settleRafId);
        settleRafId = null;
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
