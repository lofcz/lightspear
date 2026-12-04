import type { EngineMountOptions, GgbApi, MountedEngine } from "./types";

declare global {
  interface Window {
    renderGGBElement?: (el: HTMLElement, callback?: (api: GgbApi) => void) => void;
    renderGGBElementReady?: () => void;
    __lightspearEngineReady?: Promise<void>;
  }
}

let scriptPromise: Promise<void> | null = null;

/**
 * Loads the self-hosted EUPL 1.2 WebSimple runtime (`webSimple.nocache.js`)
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
 * Mounts a clean-room WebSimple canvas instance into `container`.
 */
export async function mountWebSimpleEngine(
  container: HTMLElement,
  options: EngineMountOptions = {},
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

  const api = await new Promise<GgbApi>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("Timed out waiting for WebSimple applet initialization"));
    }, 20_000);

    window.renderGGBElement!(article, (loadedApi: GgbApi) => {
      window.clearTimeout(timer);
      const resolvedApi = loadedApi ?? ((window as unknown as Record<string, GgbApi>)[id]);
      if (!resolvedApi) {
        reject(new Error("WebSimple rendered without returning an API handle"));
        return;
      }
      resolve(resolvedApi);
    });
  });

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

  let destroyed = false;
  let lastW = initialWidth;
  let lastH = initialHeight;

  const resizeObserver = new ResizeObserver((entries) => {
    if (destroyed) return;
    const entry = entries[0];
    if (!entry) return;
    const w = Math.max(200, Math.round(entry.contentRect.width));
    const h = Math.max(180, Math.round(entry.contentRect.height));
    if (Math.abs(w - lastW) > 1 || Math.abs(h - lastH) > 1) {
      lastW = w;
      lastH = h;
      try {
        api.setSize(w, h);
        api.recalculateEnvironments();
      } catch {
        // Ignore transient resize errors during teardown
      }
    }
  });
  resizeObserver.observe(container);

  return {
    api,
    destroy() {
      if (destroyed) return;
      destroyed = true;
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
