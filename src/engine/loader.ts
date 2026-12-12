import { parseEuclidianViewXml } from "../bridge/xmlUtils";
import { createViewportTracker, fitFrameRect } from "./viewport";
import type {
  EngineMountOptions,
  GgbApi,
  LightspearProgressEvent,
  MountedEngine,
} from "./types";

declare const __LIGHTSPEAR_WEBSIMPLE_PERMUTATION__: string | undefined;

export type WebSimpleMountOptions = EngineMountOptions & {
  onResize?: (width: number, height: number) => void;
};

export interface LoadWebSimpleRuntimeOptions {
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
  onProgress?: (event: LightspearProgressEvent) => void;
}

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

interface GwtStatsEvent {
  moduleName?: string;
  evtGroup?: string;
  type?: string;
}

interface WebSimpleBootstrapFn {
  (): boolean;
  __errFn?: ((moduleName: string, err: Error) => void) | null;
  succeeded?: boolean;
}

declare global {
  interface Window {
    renderGGBElement?: (el: HTMLElement, callback?: (api: GgbApi) => void) => void;
    renderGGBElementReady?: () => void;
    webSimple?: WebSimpleBootstrapFn;
    __gwt_activeModules?: Record<string, unknown>;
    __gwtStatsEvent?: (evt: GwtStatsEvent) => boolean | void;
    __lightspearEngineReady?: Promise<void>;
    __lightspearGgbHelpersLoaded?: boolean;
  }
}

const DEFAULT_RUNTIME_TIMEOUT_MS = 18_000;
const DEFAULT_APPLET_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RUNTIME_RETRIES = 1;
const RETRY_BACKOFF_MS = 250;

function createAbortError(message = "Lightspear mount was aborted"): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function getWebSimplePermutationFilename(): string | null {
  if (typeof __LIGHTSPEAR_WEBSIMPLE_PERMUTATION__ === "string") {
    const trimmed = __LIGHTSPEAR_WEBSIMPLE_PERMUTATION__.trim();
    if (trimmed.endsWith(".cache.js")) return trimmed;
  }
  return null;
}

function normalizeEngineBase(assetBaseUrl = "/engine/webSimple"): string {
  const raw = assetBaseUrl.trim() || "/engine/webSimple";
  return raw.replace(/\/+$/, "");
}

function ensurePreloadLink(href: string, asType: "script" | "style", crossOrigin?: string): void {
  if (typeof document === "undefined" || !document.head) return;
  let absoluteHref = href;
  try {
    absoluteHref = new URL(href, document.baseURI).href;
  } catch {
    // Keep relative href if URL resolution fails
  }
  const existing = document.head.querySelectorAll<HTMLLinkElement>(`link[rel="preload"][as="${asType}"]`);
  for (let i = 0; i < existing.length; i++) {
    if (existing[i].href === absoluteHref) return;
  }
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = asType;
  link.href = href;
  if (crossOrigin !== undefined) {
    link.crossOrigin = crossOrigin;
  }
  link.dataset.lightspearPreload = asType;
  document.head.appendChild(link);
}

/**
 * Injects `<link rel="preload">` hints for `webSimple.nocache.js` and its build-time
 * compiled `.cache.js` permutation so both download in parallel instead of a 2-hop waterfall.
 */
export function preloadWebSimpleAssets(assetBaseUrl = "/engine/webSimple"): void {
  if (typeof document === "undefined") return;
  const base = normalizeEngineBase(assetBaseUrl);
  ensurePreloadLink(`${base}/js/ggb-helpers.js`, "script");
  ensurePreloadLink(`${base}/webSimple.nocache.js`, "script");
  const permutation = getWebSimplePermutationFilename();
  if (permutation) {
    // webSimple.nocache.js sets `if (location.host) d.crossOrigin = ""` (anonymous) on the
    // permutation <script>; matching crossOrigin ensures the browser reuses the preload cache entry.
    const crossOrigin = typeof window !== "undefined" && window.location?.host ? "anonymous" : undefined;
    ensurePreloadLink(`${base}/${permutation}`, "script", crossOrigin);
  }
}

let activeHelpersLoad: Promise<void> | null = null;

function loadGgbHelpersScript(base: string, attempt: number, timeoutMs: number): Promise<void> {
  if (typeof window !== "undefined" && window.__lightspearGgbHelpersLoaded) {
    return Promise.resolve();
  }
  if (activeHelpersLoad && attempt === 1) {
    return activeHelpersLoad;
  }
  if (typeof document === "undefined") {
    return Promise.resolve();
  }

  const rawUrl = `${base}/js/ggb-helpers.js`;
  const url = attempt > 1 ? `${rawUrl}?ls_retry=${attempt}&t=${Date.now()}` : rawUrl;

  const existingScripts = document.querySelectorAll<HTMLScriptElement>("script[data-lightspear-helpers]");
  existingScripts.forEach((s) => s.remove());

  const promise = new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      script.remove();
      reject(err);
    };
    const timer = window.setTimeout(() => {
      fail(new Error(`Timed out loading WebSimple helpers from ${rawUrl} after ${timeoutMs}ms`));
    }, timeoutMs);

    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.dataset.lightspearHelpers = rawUrl;
    script.onload = () => {
      if (window.__lightspearGgbHelpersLoaded) {
        finish();
      } else {
        fail(new Error(`WebSimple helpers at ${rawUrl} did not initialize cleanly (check MIME/asset serving)`));
      }
    };
    script.onerror = () => {
      fail(new Error(`Failed to load WebSimple helpers from ${rawUrl}`));
    };
    document.head.appendChild(script);
  }).finally(() => {
    if (activeHelpersLoad === promise) {
      activeHelpersLoad = null;
    }
  });

  activeHelpersLoad = promise;
  return promise;
}

const readyWaiters = new Set<() => void>();
let readyHookInstalled = false;
let originalRenderGGBElementReady: (() => void) | undefined;

function installRenderGGBElementReadyHook(): void {
  if (readyHookInstalled) return;
  readyHookInstalled = true;
  originalRenderGGBElementReady = window.renderGGBElementReady;
  window.renderGGBElementReady = () => {
    originalRenderGGBElementReady?.();
    const waiters = [...readyWaiters];
    readyWaiters.clear();
    for (const notify of waiters) {
      try {
        notify();
      } catch {
        // Ignore waiter errors
      }
    }
  };
}

function cleanupFailedWebSimpleDom(): void {
  if (typeof document === "undefined") return;
  const scripts = document.querySelectorAll<HTMLScriptElement>("script[data-lightspear-engine]");
  scripts.forEach((s) => s.remove());
  const gwtIframe = document.getElementById("webSimple");
  if (gwtIframe && gwtIframe.tagName === "IFRAME") {
    gwtIframe.remove();
  }
  if (typeof window !== "undefined") {
    try {
      delete window.webSimple;
    } catch {
      window.webSimple = undefined;
    }
    if (window.__gwt_activeModules && "webSimple" in window.__gwt_activeModules) {
      try {
        delete window.__gwt_activeModules.webSimple;
      } catch {
        // Ignore read-only property
      }
    }
  }
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

function emitProgressSafe(
  listeners: Iterable<(event: LightspearProgressEvent) => void>,
  event: LightspearProgressEvent,
): void {
  for (const fn of listeners) {
    try {
      fn(event);
    } catch {
      // Never let a progress listener break engine boot
    }
  }
}

function loadWebSimpleSingleAttempt(
  base: string,
  attempt: number,
  timeoutMs: number,
  emitProgress: (event: LightspearProgressEvent) => void,
): Promise<void> {
  if (typeof window.renderGGBElement === "function" && window.__lightspearGgbHelpersLoaded) {
    emitProgress({ stage: "runtime-bundle", fraction: 0.55, detail: "cached" });
    return Promise.resolve();
  }

  const helpersPromise = loadGgbHelpersScript(base, attempt, timeoutMs);
  if (typeof window.renderGGBElement === "function") {
    return helpersPromise.then(() => {
      emitProgress({ stage: "runtime-bundle", fraction: 0.55, detail: "cached" });
    });
  }

  // Always purge stale failed scripts/iframes before starting a fresh attempt so retries never hang.
  cleanupFailedWebSimpleDom();
  preloadWebSimpleAssets(base);
  installRenderGGBElementReadyHook();

  const rawScriptUrl = `${base}/webSimple.nocache.js`;
  const scriptUrl = attempt > 1 ? `${rawScriptUrl}?ls_retry=${attempt}&t=${Date.now()}` : rawScriptUrl;

  emitProgress({
    stage: "runtime-script",
    fraction: 0.15,
    detail: "webSimple.nocache.js",
  });

  const runtimePromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    let iframeInspectTimer: number | null = null;
    let observedIframeScripts: HTMLScriptElement[] = [];

    const prevGwtStats = window.__gwtStatsEvent;
    const gwtStatsHook = (evt: GwtStatsEvent) => {
      if (evt?.moduleName === "webSimple" && evt.evtGroup === "moduleStartup" && evt.type === "scriptTagAdded") {
        emitProgress({
          stage: "runtime-bundle",
          fraction: 0.35,
          detail: "webSimple.cache.js",
        });
      }
      return prevGwtStats?.(evt);
    };
    window.__gwtStatsEvent = gwtStatsHook;

    const cleanup = () => {
      window.clearTimeout(timeout);
      if (iframeInspectTimer !== null) {
        window.clearTimeout(iframeInspectTimer);
        iframeInspectTimer = null;
      }
      readyWaiters.delete(onReady);
      for (const innerScript of observedIframeScripts) {
        innerScript.removeEventListener("error", onInnerScriptError);
      }
      observedIframeScripts = [];
      if (window.__gwtStatsEvent === gwtStatsHook) {
        window.__gwtStatsEvent = prevGwtStats;
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      cleanupFailedWebSimpleDom();
      reject(err);
    };

    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanup();
      emitProgress({
        stage: "runtime-bundle",
        fraction: 0.55,
        detail: "ready",
      });
      resolve();
    };

    const onInnerScriptError = () => {
      fail(new Error(`Failed to load WebSimple compiled bundle from ${base}`));
    };

    const attachIframeErrorMonitor = (retriesLeft: number) => {
      if (settled) return;
      if (typeof window.renderGGBElement === "function") {
        onReady();
        return;
      }
      if (typeof window.webSimple === "function" && !window.webSimple.__errFn) {
        window.webSimple.__errFn = (_mod: string, err: Error) => {
          fail(err instanceof Error ? err : new Error(String(err)));
        };
      }
      const iframe = document.getElementById("webSimple") as HTMLIFrameElement | null;
      if (iframe) {
        try {
          const doc = iframe.contentDocument;
          const scripts = doc ? Array.from(doc.querySelectorAll<HTMLScriptElement>("script")) : [];
          if (scripts.length > 0) {
            for (const s of scripts) {
              if (!observedIframeScripts.includes(s)) {
                observedIframeScripts.push(s);
                s.addEventListener("error", onInnerScriptError, { once: true });
              }
            }
            return;
          }
        } catch {
          // Cross-origin iframe inspection blocked; rely on timeout & __errFn
          return;
        }
      }
      if (retriesLeft > 0) {
        iframeInspectTimer = window.setTimeout(() => attachIframeErrorMonitor(retriesLeft - 1), 60);
      }
    };

    const timeout = window.setTimeout(() => {
      fail(new Error(`Timed out waiting for WebSimple runtime at ${rawScriptUrl} after ${timeoutMs}ms`));
    }, timeoutMs);

    readyWaiters.add(onReady);

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.dataset.lightspearEngine = rawScriptUrl;
    script.onload = () => {
      if (settled) return;
      if (typeof window.renderGGBElement === "function") {
        onReady();
        return;
      }
      // If webSimple.nocache.js loaded (e.g. HTTP 200 SPA HTML fallback) without defining window.webSimple,
      // fail immediately instead of hanging until timeout.
      if (typeof window.webSimple !== "function") {
        fail(
          new Error(
            `WebSimple script at ${rawScriptUrl} did not initialize window.webSimple (check asset serving/MIME type)`,
          ),
        );
        return;
      }
      emitProgress({
        stage: "runtime-bundle",
        fraction: 0.35,
        detail: "webSimple.cache.js",
      });
      attachIframeErrorMonitor(8);
    };
    script.onerror = () => {
      fail(new Error(`Failed to load WebSimple runtime script from ${rawScriptUrl}`));
    };
    document.head.appendChild(script);
  });

  return Promise.all([helpersPromise, runtimePromise]).then(() => undefined);
}

interface ActiveRuntimeLoad {
  baseUrl: string;
  promise: Promise<void>;
  listeners: Set<(event: LightspearProgressEvent) => void>;
}

let activeRuntimeLoad: ActiveRuntimeLoad | null = null;

/**
 * Loads the self-hosted WebSimple runtime (`webSimple.nocache.js`)
 * once and resolves when `window.renderGGBElement` is ready.
 * Automatically self-heals on transient stalls/errors with clean DOM reset + cache-busted retry.
 */
export function loadWebSimpleRuntime(
  assetBaseUrl = "/engine/webSimple",
  options: LoadWebSimpleRuntimeOptions = {},
): Promise<void> {
  const { signal, onProgress } = options;
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  if (typeof window.renderGGBElement === "function" && window.__lightspearGgbHelpersLoaded) {
    if (onProgress) {
      emitProgressSafe([onProgress], {
        stage: "runtime-bundle",
        fraction: 0.55,
        detail: "cached",
      });
    }
    return Promise.resolve();
  }

  const base = normalizeEngineBase(assetBaseUrl);

  if (activeRuntimeLoad && activeRuntimeLoad.baseUrl === base) {
    const shared = activeRuntimeLoad;
    if (onProgress) shared.listeners.add(onProgress);
    const joined = shared.promise.finally(() => {
      if (onProgress) shared.listeners.delete(onProgress);
    });
    return raceWithSignal(joined, signal);
  }

  const timeoutMs =
    typeof options.timeoutMs === "number" && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_RUNTIME_TIMEOUT_MS;
  const maxRetries =
    typeof options.maxRetries === "number" && Number.isInteger(options.maxRetries) && options.maxRetries >= 0
      ? options.maxRetries
      : DEFAULT_MAX_RUNTIME_RETRIES;
  const maxAttempts = 1 + maxRetries;

  const listeners = new Set<(event: LightspearProgressEvent) => void>();
  if (onProgress) listeners.add(onProgress);

  const emitProgress = (event: LightspearProgressEvent) => emitProgressSafe(listeners, event);

  const runWithRetries = async (): Promise<void> => {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await loadWebSimpleSingleAttempt(base, attempt, timeoutMs, emitProgress);
        return;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxAttempts) {
          emitProgress({
            stage: "retrying",
            fraction: 0.1,
            attempt: attempt + 1,
            maxAttempts,
            detail: lastError.message,
          });
          await new Promise<void>((r) => window.setTimeout(r, RETRY_BACKOFF_MS));
        }
      }
    }
    throw lastError ?? new Error(`Failed to load WebSimple runtime from ${base}`);
  };

  const entry: ActiveRuntimeLoad = {
    baseUrl: base,
    listeners,
    promise: Promise.resolve(),
  };

  entry.promise = runWithRetries().finally(() => {
    if (activeRuntimeLoad === entry) {
      activeRuntimeLoad = null;
    }
    entry.listeners.clear();
  });

  activeRuntimeLoad = entry;

  return raceWithSignal(entry.promise, signal);
}

let instanceCounter = 0;

/**
 * Mounts a WebSimple canvas instance into `container`.
 */
export async function mountWebSimpleEngine(
  container: HTMLElement,
  options: WebSimpleMountOptions = {},
): Promise<MountedEngine> {
  const { signal, onProgress } = options;
  const emit = (event: LightspearProgressEvent) => {
    if (!onProgress) return;
    try {
      onProgress(event);
    } catch {
      // Never let progress listener fail engine mount
    }
  };

  if (signal?.aborted) {
    throw createAbortError();
  }

  await loadWebSimpleRuntime(options.assetBaseUrl, {
    timeoutMs: options.runtimeTimeoutMs,
    maxRetries: options.maxRuntimeRetries,
    signal,
    onProgress,
  });

  if (signal?.aborted) {
    throw createAbortError();
  }

  if (typeof window.renderGGBElement !== "function") {
    throw new Error("WebSimple runtime loaded without exposing window.renderGGBElement");
  }

  emit({ stage: "applet-init", fraction: 0.65, detail: "renderGGBElement" });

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

  const appletTimeoutMs =
    typeof options.appletTimeoutMs === "number" &&
    Number.isFinite(options.appletTimeoutMs) &&
    options.appletTimeoutMs > 0
      ? options.appletTimeoutMs
      : DEFAULT_APPLET_TIMEOUT_MS;

  let api: GgbApi;
  try {
    api = await new Promise<GgbApi>((resolve, reject) => {
      let settled = false;

      const onAbort = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(createAbortError());
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        reject(new Error(`Timed out waiting for WebSimple applet initialization after ${appletTimeoutMs}ms`));
      }, appletTimeoutMs);

      signal?.addEventListener("abort", onAbort, { once: true });

      try {
        window.renderGGBElement!(article, (loadedApi: GgbApi) => {
          const resolvedApi = loadedApi ?? (window as unknown as Record<string, GgbApi>)[id];
          if (settled) {
            // Mount was aborted or timed out before callback arrived — clean up leaked applet immediately
            try {
              resolvedApi?.remove();
            } catch {
              // Ignore teardown errors
            }
            wrapper.remove();
            return;
          }
          settled = true;
          window.clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          if (!resolvedApi) {
            reject(new Error("WebSimple rendered without returning an API handle"));
            return;
          }
          resolve(resolvedApi);
        });
      } catch (err) {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });
  } catch (err) {
    wrapper.remove();
    throw err;
  }

  if (signal?.aborted) {
    try {
      api.remove();
    } catch {
      // Ignore cleanup errors
    }
    wrapper.remove();
    throw createAbortError();
  }

  try {
    api.setErrorDialogsActive(false);

    if (options.xml) {
      try {
        api.setXML(options.xml);
      } catch (err) {
        console.warn("[lightspear] Failed to apply initial XML during engine mount; continuing with blank scene", err);
      }
    }
    if (options.showAxes !== undefined) {
      api.setAxesVisible(options.showAxes, options.showAxes);
    }
    if (options.showGrid !== undefined) {
      api.setGridVisible(options.showGrid);
    }
  } catch (err) {
    try {
      api.remove();
    } catch {
      // Ignore cleanup errors
    }
    wrapper.remove();
    throw err;
  }

  // Clear any fixed pixel size WebSimple stamped onto container during mount so CSS 100% rules win
  container.style.width = "";
  container.style.height = "";

  // A resize that has started but not settled; live view changes during it are layout, not authoring.
  let layoutPending = false;
  const viewport = createViewportTracker(api, () => layoutPending);

  // Initial view: the XML's own view fitted into this canvas, else a 1:1 equal-aspect default.
  try {
    if (options.xml) {
      viewport.adoptView(options.xml);
    } else {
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
      viewport.adoptLive();
    }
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
  let settleTimerId: number | null = null;
  let resizeEpoch = 0;

  const onResize = typeof options.onResize === "function" ? options.onResize : undefined;
  const resizeAnchor = typeof options.resizeAnchor === "function" ? options.resizeAnchor : undefined;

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
    // A pan or zoom since the last layout pass is the user's view: record it before the canvas moves.
    viewport.sync();
    layoutPending = true;
    const epoch = ++resizeEpoch;

    if (settleRafId !== null) {
      window.cancelAnimationFrame(settleRafId);
      settleRafId = null;
    }
    if (settleTimerId !== null) {
      window.clearTimeout(settleTimerId);
      settleTimerId = null;
    }

    try {
      // The host's own sidebar morph keeps the drawing pixel-locked to the moving left edge; every
      // other resize (window, container, fullscreen, rotation) fits the authored view again.
      const anchorLeft = Math.abs(deltaLeft) > 1 && resizeAnchor?.() === "left";
      const liveViewport = anchorLeft || !viewport.authored ? readViewportState(api, prevW, prevH) : null;
      // Clear any inline pixel lock GeoGebra wrote onto `container`
      container.style.width = "";
      container.style.height = "";
      api.setSize(w, h);
      container.style.width = "";
      container.style.height = "";
      api.recalculateEnvironments();
      const anchoredBounds = anchorLeft && liveViewport ? computeResizedBounds(w, h, liveViewport, deltaLeft) : null;

      // GeoGebra's WebSimple `setSizeSimple` updates EuclidianView width asynchronously inside
      // `deferredOnResize()` (GWT Scheduler.scheduleDeferred / setTimeout 0). Calling
      // `setCoordSystem` before `EuclidianView.width` reflects `w` stretches xScale by oldW/newW.
      // Wait for the backing view width to match `w` (typically 0-1 tick), then apply exact 1:1 bounds.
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
          // Fit against the size the engine reports now so both axes get the same scale.
          const viewW = ev?.hasExplicitSize ? ev.canvasSize.width : w;
          const viewH = ev?.hasExplicitSize ? ev.canvasSize.height : h;
          const authored = viewport.authored;
          const targetBounds = anchorLeft
            ? anchoredBounds
            : authored
              ? fitFrameRect(authored, viewW, viewH)
              : liveViewport
                ? computeResizedBounds(viewW, viewH, liveViewport)
                : null;
          if (targetBounds) {
            api.setCoordSystem(
              targetBounds.xmin,
              targetBounds.xmax,
              targetBounds.ymin,
              targetBounds.ymax,
            );
          }
        } catch {
          // Ignore transient settle errors
        }
        viewport.markLayout();
        layoutPending = false;
        lastLayoutAt = performance.now();
      };
      // Check right after GWT's scheduleDeferred microtask/macrotask via setTimeout(0) -> rAF
      settleTimerId = window.setTimeout(() => {
        settleTimerId = null;
        if (!destroyed && epoch === resizeEpoch) {
          applyWhenReady();
        }
      }, 0);

      if (!destroyed) {
        onResize?.(w, h);
      }
    } catch {
      // Ignore transient resize errors during teardown
      layoutPending = false;
    }
  };

  // The engine applies a new canvas size in a deferred task and keeps its pixel origin when it does;
  // if that lands after a resize pass settled, fit the authored view again.
  let lastLayoutAt = 0;
  let lateRafId: number | null = null;
  const onEngineClientEvent = (event: Record<string, unknown>) => {
    const type = (event as { type?: unknown }).type ?? (event as unknown as unknown[])[0];
    const recentLayout = performance.now() - lastLayoutAt < 1500;
    if (type !== "viewPropertiesChanged" && !(type === "viewChanged2D" && recentLayout)) return;
    if (destroyed || layoutPending || lateRafId !== null) return;
    lateRafId = window.requestAnimationFrame(() => {
      lateRafId = null;
      if (!destroyed) viewport.settleLateResize();
    });
  };
  try {
    api.registerClientListener(onEngineClientEvent);
  } catch {
    // Older runtimes without client listeners still refit on the next resize or export.
  }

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
    viewport,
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
      if (settleTimerId !== null) {
        window.clearTimeout(settleTimerId);
        settleTimerId = null;
      }
      resizeObserver.disconnect();
      if (lateRafId !== null) {
        window.cancelAnimationFrame(lateRafId);
        lateRafId = null;
      }
      try {
        api.unregisterClientListener(onEngineClientEvent);
      } catch {
        // Ignore cleanup errors
      }
      try {
        api.remove();
      } catch {
        // Ignore cleanup errors
      }
      wrapper.remove();
    },
  };
}
