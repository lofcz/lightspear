import React, { useCallback, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { MathfieldElement } from "mathlive";
import TypesafeI18n from "../i18n/i18n-react";
import { loadAllLocalesSync, SUPPORTED_LOCALES, type Locales } from "../i18n/locale";
import { loadWebSimpleRuntime, preloadWebSimpleAssets } from "../engine/loader";
import type { LightspearProgressEvent } from "../engine/types";
import { LightspearWorkbench, type LightspearInitialScene } from "../ui/LightspearWorkbench";
import type {
  LightspearBridgeEvent,
  LightspearController,
  LightspearSceneSnapshot,
  LightspearSceneSummary,
  LightspearSceneSummaryObject,
} from "../bridge/types";
// Static imports so the embed build emits `lightspear-embed.css` (scoped under `.ls-embed-root`).
import "../ui/styles.css";
import "../ui/components/components.css";

export type LightspearLocale = "cs" | "sk" | "en" | "pl";

export interface LightspearWorkbenchBounds {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface LightspearWorkbenchChange {
  /**
   * Full construction XML (`controller.getXml()`), suitable for persistence and `initialXml`. Its
   * graphics view is the authored one, so it does not change when the canvas is resized.
   */
  xml: string;
  summary: LightspearSceneSummary;
}

export interface LightspearPreloadOptions {
  /** Inject `<link rel="preload" as="style">` for `lightspear-embed.css`. Default `true`. */
  stylesheet?: boolean;
  /** Inject `<link rel="preload" as="script">` for `webSimple.nocache.js` and its compiled `.cache.js`. Default `true`. */
  engine?: boolean;
  /** Eagerly boot `webSimple.nocache.js` so `window.renderGGBElement` is ready before mount. Default `true`. */
  eagerRuntime?: boolean;
}

export interface LightspearWorkbenchMountOptions {
  /** URL serving `dist/embed` (engine, mathlive-fonts, CSS). Default `"/lightspear-assets"`. */
  assetBaseUrl?: string;
  /** UI language. Default `"cs"`. */
  locale?: LightspearLocale;
  /** Hides add/edit/import/delete controls; pan, zoom, sliders, and visibility toggles keep working. */
  readOnly?: boolean;
  /** Lightspear header (title, examples, language, import/export). Default `false`. */
  showHeader?: boolean;
  /** Examples menu in the header. Default `false`. */
  showExamples?: boolean;
  /** Language menu in the header. Default `false`. */
  showLocaleSwitcher?: boolean;
  /** Construction XML loaded on mount (used when `initialGgbBase64` is absent or fails). */
  initialXml?: string | null;
  /** Base64 `.ggb` archive loaded on mount. Takes precedence over `initialXml`. */
  initialGgbBase64?: string | null;
  /** Engine commands evaluated after the initial XML/archive, e.g. `["f(x)=x^2"]`. */
  initialCommands?: string[] | null;
  /** Visible world bounds applied after the initial content (equal aspect is preserved). */
  initialBounds?: LightspearWorkbenchBounds | null;
  /** Called once the engine is mounted and initial content is applied. */
  onReady?: (controller: LightspearController) => void;
  /**
   * Debounced callback fired after the construction changes (add/remove/update/rename/clear,
   * agent commands, undo/redo, a pan or zoom by the user). Not fired for the initial load, while
   * `readOnly`, for canvas resizes, or when the XML is unchanged since the last emission.
   */
  onChange?: (snapshot: LightspearWorkbenchChange) => void;
  /** Debounce for `onChange` in milliseconds. Default `800`. */
  changeDebounceMs?: number;
  /** Called when the engine runtime fails to load or mount (the returned promise also rejects). */
  onError?: (error: Error) => void;
  /** Granular boot and initial-scene progress callback. */
  onProgress?: (event: LightspearProgressEvent) => void;
  /** Optional abort signal to cancel an in-flight mount cleanly (e.g. StrictMode / rapid tab switch). */
  signal?: AbortSignal;
  /** Hides Lightspear's built-in loading/error overlay when the host renders its own loading stage. Default `false`. */
  hideLoadingOverlay?: boolean;
  /** Pre-warms Cortex Compute Engine during idle after mount. Default `false` for embeds (loads on demand). */
  prewarmCas?: boolean;
  /** Timeout per WebSimple runtime load attempt in ms. Default `18000`. */
  runtimeTimeoutMs?: number;
  /** Timeout for WebSimple applet initialization in ms. Default `15000`. */
  appletTimeoutMs?: number;
  /** Automatic retries on WebSimple runtime failure/stall. Default `1`. */
  maxRuntimeRetries?: number;
  /** Publishes the controller as `window.__lightspear`. Default `false`. */
  exposeGlobalController?: boolean;
  /**
   * Host layer over the canvas: called with an element that covers the canvas once the workbench
   * is in the page (before the engine is ready) and with `null` on `destroy()`. The layer is
   * click-through; give your own controls `pointer-events: auto`. Content placed there follows the
   * canvas in every dock, so it never lands on the expression list.
   */
  onCanvasOverlay?: (element: HTMLElement | null) => void;
  /**
   * Host strip directly under the canvas: called with the element once the workbench is in the
   * page and with `null` on `destroy()`. It takes the height of its content (at most 45 % of the
   * stage, less when the stage is short, then it scrolls) and the canvas fits the authored view into
   * the height that is left, so what you put there never covers the drawing.
   */
  onCanvasFooter?: (element: HTMLElement | null) => void;
}

export interface MountedLightspearWorkbench {
  controller: LightspearController;
  setLocale(locale: LightspearLocale): void;
  setReadOnly(readOnly: boolean): void;
  /** Current construction XML (synchronous). */
  getXml(): string;
  exportGgbBase64(): Promise<string>;
  exportSvg(): Promise<string>;
  screenshot(options?: { scale?: number; transparent?: boolean }): Promise<{ dataUrl: string; base64: string }>;
  /** Emits a pending debounced `onChange` immediately (no-op when nothing changed). */
  flushChanges(): void;
  /** Flushes pending changes, unmounts the UI, and destroys the engine. Idempotent. */
  destroy(): void;
}

const DEFAULT_ASSET_BASE_URL = "/lightspear-assets";
const DEFAULT_CHANGE_DEBOUNCE_MS = 800;
const MUTATION_EVENTS = new Set<LightspearBridgeEvent["type"]>([
  "objectAdded",
  "objectRemoved",
  "objectUpdated",
  "objectRenamed",
  "sceneChanged",
  "viewChanged",
]);

let localesLoaded = false;
let configuredFontsBase: string | null = null;
let activeWorkbenchCount = 0;

function normalizeLocale(locale: string | undefined): Locales {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale ?? "")
    ? (locale as Locales)
    : "cs";
}

function resolveAssetBase(assetBaseUrl: string | undefined): string {
  const raw = (assetBaseUrl ?? DEFAULT_ASSET_BASE_URL).trim() || DEFAULT_ASSET_BASE_URL;
  const trimmed = raw.replace(/\/+$/, "");
  try {
    return new URL(trimmed || "/", document.baseURI).href.replace(/\/+$/, "");
  } catch {
    return trimmed;
  }
}

function configureMathlive(assetBase: string): void {
  const fontsDirectory = `${assetBase}/mathlive-fonts`;
  if (configuredFontsBase === fontsDirectory) return;
  try {
    MathfieldElement.fontsDirectory = fontsDirectory;
    MathfieldElement.soundsDirectory = null;
    configuredFontsBase = fontsDirectory;
  } catch {
    // MathfieldElement may be sealed in exotic environments; math-fields still render.
  }
}

/** Synchronous equivalent of `controller.scene.summary()` built from `controller.getState()`. */
function summarizeSnapshot(snap: LightspearSceneSnapshot): LightspearSceneSummary {
  const objects = snap.objects.map((obj) => {
    const entry: LightspearSceneSummaryObject = {
      name: obj.name,
      type: obj.type,
      expression: obj.expressionInput,
      visible: obj.visible,
      color: obj.color,
    };
    if (obj.value !== undefined) entry.value = obj.value;
    if (obj.coords !== undefined) entry.coords = obj.coords;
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

function createAbortError(message = "Lightspear workbench mount was aborted"): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function preloadEmbedStylesheet(assetBase: string): void {
  if (typeof document === "undefined" || !document.head) return;
  const href = `${assetBase}/lightspear-embed.css`;
  let absoluteHref = href;
  try {
    absoluteHref = new URL(href, document.baseURI).href;
  } catch {
    // Keep relative href
  }
  const existingLinks = document.head.querySelectorAll<HTMLLinkElement>("link[href]");
  for (let i = 0; i < existingLinks.length; i++) {
    const link = existingLinks[i];
    if (link.href === absoluteHref && (link.rel === "stylesheet" || link.rel === "preload")) {
      return;
    }
  }
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "style";
  link.href = href;
  link.dataset.lightspearPreload = "style";
  document.head.appendChild(link);
}

/**
 * Preloads Lightspear embed static assets (stylesheet, WebSimple bootstrap, compiled GWT permutation)
 * and optionally warms up the WebSimple runtime ahead of `mountLightspearWorkbench`.
 * Safe to call repeatedly; never rejects.
 */
export async function preloadLightspearAssets(
  assetBaseUrl?: string,
  options: LightspearPreloadOptions = {},
): Promise<void> {
  if (typeof document === "undefined") return;
  const assetBase = resolveAssetBase(assetBaseUrl);
  configureMathlive(assetBase);

  if (options.stylesheet !== false) {
    preloadEmbedStylesheet(assetBase);
  }
  const engineBaseUrl = `${assetBase}/engine/webSimple`;
  if (options.engine !== false) {
    preloadWebSimpleAssets(engineBaseUrl);
  }
  if (options.eagerRuntime !== false) {
    try {
      await loadWebSimpleRuntime(engineBaseUrl);
    } catch {
      // Preload is best-effort; mount will surface or retry errors when actually mounted.
    }
  }
}

interface EmbedAppProps {
  engineBaseUrl: string;
  locale: Locales;
  readOnly: boolean;
  showHeader: boolean;
  showExamples: boolean;
  showLocaleSwitcher: boolean;
  initialScene: LightspearInitialScene;
  exposeGlobalController: boolean;
  hideLoadingOverlay: boolean;
  prewarmCas: boolean;
  runtimeTimeoutMs?: number;
  appletTimeoutMs?: number;
  maxRuntimeRetries?: number;
  signal?: AbortSignal;
  onReady: (controller: LightspearController) => void;
  onError: (error: Error) => void;
  onProgress?: (event: LightspearProgressEvent) => void;
  onLocaleChange: (locale: Locales) => void;
  onCanvasOverlay?: (element: HTMLElement | null) => void;
  onCanvasFooter?: (element: HTMLElement | null) => void;
}

function EmbedApp(props: EmbedAppProps) {
  // Locale chosen in the (optional) in-workbench switcher stays local until the host overrides it.
  const [localLocale, setLocalLocale] = useState<{ host: Locales; value: Locales }>({
    host: props.locale,
    value: props.locale,
  });
  const locale = localLocale.host === props.locale ? localLocale.value : props.locale;
  const { onLocaleChange } = props;
  const handleLocaleChange = useCallback(
    (next: Locales) => {
      setLocalLocale({ host: props.locale, value: next });
      onLocaleChange(next);
    },
    [onLocaleChange, props.locale],
  );

  return (
    <TypesafeI18n locale={locale}>
      <Tooltip.Provider delayDuration={250}>
        <LightspearWorkbench
          assetBaseUrl={props.engineBaseUrl}
          locale={locale}
          onLocaleChange={handleLocaleChange}
          readOnly={props.readOnly}
          showHeader={props.showHeader}
          showExamples={props.showExamples}
          showLocaleSwitcher={props.showLocaleSwitcher}
          initialScene={props.initialScene}
          onControllerReady={props.onReady}
          onEngineError={props.onError}
          onProgress={props.onProgress}
          signal={props.signal}
          hideLoadingOverlay={props.hideLoadingOverlay}
          prewarmCas={props.prewarmCas}
          runtimeTimeoutMs={props.runtimeTimeoutMs}
          appletTimeoutMs={props.appletTimeoutMs}
          maxRuntimeRetries={props.maxRuntimeRetries}
          exposeGlobalController={props.exposeGlobalController}
          keyboardScope="root"
          onCanvasOverlay={props.onCanvasOverlay}
          onCanvasFooter={props.onCanvasFooter}
        />
      </Tooltip.Provider>
    </TypesafeI18n>
  );
}

/**
 * Mounts the full interactive Lightspear workbench (expression list, geometry tools, canvas,
 * sliders, CAS) into `container`. Load `${assetBaseUrl}/lightspear-embed.css` on the page first.
 *
 * Resolves once the engine is ready and the initial content is applied.
 *
 * Note: the workbench UI state is a page-wide singleton; mount one workbench at a time.
 */
export function mountLightspearWorkbench(
  container: HTMLElement,
  options: LightspearWorkbenchMountOptions = {},
): Promise<MountedLightspearWorkbench> {
  if (options.signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  if (!localesLoaded) {
    loadAllLocalesSync();
    localesLoaded = true;
  }

  const assetBase = resolveAssetBase(options.assetBaseUrl);
  const engineBaseUrl = `${assetBase}/engine/webSimple`;
  configureMathlive(assetBase);

  // Start WebSimple preload + script fetch immediately in parallel with React's first render,
  // eliminating the React mount -> useEffect -> nocache.js -> cache.js waterfall.
  preloadWebSimpleAssets(engineBaseUrl);
  void loadWebSimpleRuntime(engineBaseUrl, {
    timeoutMs: options.runtimeTimeoutMs,
    maxRetries: options.maxRuntimeRetries,
  }).catch(() => {
    // Errors are surfaced through CanvasHost's mountLightspear call.
  });

  if (activeWorkbenchCount > 0) {
    console.warn(
      "[lightspear] mountLightspearWorkbench: another workbench is already mounted; the workbench UI state is shared page-wide.",
    );
  }
  activeWorkbenchCount += 1;

  const rootEl = document.createElement("div");
  rootEl.className = "ls-embed-root";
  container.appendChild(rootEl);
  const reactRoot: Root = createRoot(rootEl);

  const changeDebounceMs = Math.max(0, options.changeDebounceMs ?? DEFAULT_CHANGE_DEBOUNCE_MS);
  let locale = normalizeLocale(options.locale);
  let readOnly = Boolean(options.readOnly);
  let destroyed = false;
  let controller: LightspearController | null = null;
  let unsubscribe: (() => void) | null = null;
  let changeTimer: number | null = null;
  let lastEmittedXml: string | null = null;
  rootEl.lang = locale;

  const initialScene: LightspearInitialScene = {
    xml: options.initialXml ?? null,
    ggbBase64: options.initialGgbBase64 ?? null,
    commands: options.initialCommands ?? null,
    bounds: options.initialBounds ?? null,
  };

  const clearChangeTimer = () => {
    if (changeTimer !== null) {
      window.clearTimeout(changeTimer);
      changeTimer = null;
    }
  };

  const emitChange = () => {
    changeTimer = null;
    if (!controller || !options.onChange) return;
    let xml: string;
    try {
      xml = controller.getXml();
    } catch {
      return;
    }
    if (!xml || xml === lastEmittedXml) return;
    lastEmittedXml = xml;
    try {
      options.onChange({ xml, summary: summarizeSnapshot(controller.getState()) });
    } catch (err) {
      console.error("[lightspear] onChange handler failed", err);
    }
  };

  const scheduleChange = () => {
    if (destroyed || readOnly || !options.onChange) return;
    clearChangeTimer();
    changeTimer = window.setTimeout(emitChange, changeDebounceMs);
  };

  return new Promise<MountedLightspearWorkbench>((resolve, reject) => {
    let settled = false;
    const externalSignal = options.signal;

    const detachAbortListener = () => {
      externalSignal?.removeEventListener("abort", handleAbort);
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      detachAbortListener();
      handle.destroy();
      reject(createAbortError());
    };

    const handleReady = (ctrl: LightspearController) => {
      if (destroyed) return;
      detachAbortListener();
      controller = ctrl;
      try {
        lastEmittedXml = ctrl.getXml();
      } catch {
        lastEmittedXml = null;
      }
      unsubscribe?.();
      unsubscribe = ctrl.subscribe((ev) => {
        if (MUTATION_EVENTS.has(ev.type)) scheduleChange();
      });
      try {
        options.onReady?.(ctrl);
      } catch (err) {
        console.error("[lightspear] onReady handler failed", err);
      }
      if (!settled) {
        settled = true;
        resolve(handle);
      }
    };

    const handleError = (error: Error) => {
      detachAbortListener();
      try {
        options.onError?.(error);
      } catch (err) {
        console.error("[lightspear] onError handler failed", err);
      }
      if (!settled) {
        settled = true;
        handle.destroy();
        reject(error);
      }
    };

    const handleLocaleChange = (next: Locales) => {
      rootEl.lang = next;
    };

    const render = () => {
      if (destroyed) return;
      reactRoot.render(
        <EmbedApp
          engineBaseUrl={engineBaseUrl}
          locale={locale}
          readOnly={readOnly}
          showHeader={options.showHeader ?? false}
          showExamples={options.showExamples ?? false}
          showLocaleSwitcher={options.showLocaleSwitcher ?? false}
          initialScene={initialScene}
          exposeGlobalController={options.exposeGlobalController ?? false}
          hideLoadingOverlay={options.hideLoadingOverlay ?? false}
          prewarmCas={options.prewarmCas ?? false}
          runtimeTimeoutMs={options.runtimeTimeoutMs}
          appletTimeoutMs={options.appletTimeoutMs}
          maxRuntimeRetries={options.maxRuntimeRetries}
          signal={externalSignal}
          onReady={handleReady}
          onError={handleError}
          onProgress={options.onProgress}
          onLocaleChange={handleLocaleChange}
          onCanvasOverlay={options.onCanvasOverlay}
          onCanvasFooter={options.onCanvasFooter}
        />,
      );
    };

    const requireController = (): LightspearController => {
      if (!controller || destroyed) {
        throw new Error("Lightspear workbench is not mounted");
      }
      return controller;
    };

    const handle: MountedLightspearWorkbench = {
      get controller() {
        return requireController();
      },
      setLocale(next) {
        const normalized = normalizeLocale(next);
        if (normalized === locale) return;
        locale = normalized;
        rootEl.lang = locale;
        render();
      },
      setReadOnly(next) {
        const value = Boolean(next);
        if (value === readOnly) return;
        if (value) emitChange();
        readOnly = value;
        render();
      },
      getXml() {
        return requireController().getXml();
      },
      async exportGgbBase64() {
        const res = await requireController().io.exportGgb();
        if (!res.ok || !res.data) throw new Error(res.errors?.[0]?.message ?? "Lightspear .ggb export failed");
        return res.data.base64;
      },
      async exportSvg() {
        const res = await requireController().io.exportSvg();
        if (!res.ok || !res.data) throw new Error(res.errors?.[0]?.message ?? "Lightspear SVG export failed");
        return res.data.svg;
      },
      async screenshot(screenshotOptions) {
        const res = await requireController().view.screenshot(screenshotOptions);
        if (!res.ok || !res.data) throw new Error(res.errors?.[0]?.message ?? "Lightspear screenshot failed");
        return res.data;
      },
      flushChanges() {
        if (changeTimer === null) return;
        clearChangeTimer();
        emitChange();
      },
      destroy() {
        if (destroyed) return;
        detachAbortListener();
        if (changeTimer !== null && !readOnly) {
          clearChangeTimer();
          emitChange();
        }
        clearChangeTimer();
        destroyed = true;
        activeWorkbenchCount = Math.max(0, activeWorkbenchCount - 1);
        unsubscribe?.();
        unsubscribe = null;
        controller = null;
        try {
          reactRoot.unmount();
        } catch {
          // Ignore unmount errors during host teardown
        }
        rootEl.remove();
      },
    };

    if (externalSignal) {
      if (externalSignal.aborted) {
        handleAbort();
        return;
      }
      externalSignal.addEventListener("abort", handleAbort, { once: true });
    }

    render();
  });
}
