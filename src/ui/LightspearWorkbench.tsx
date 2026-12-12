import React, { forwardRef, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUp,
  Download,
  Globe,
  Home,
  Keyboard,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Settings,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import "mathlive";
import { EuclidianMode, type LightspearProgressEvent } from "../engine/types";
import { mountLightspear } from "../embed/core";
import { getComputeEngine } from "../cas/cortexCas";
import type { LightspearBridgeEvent, LightspearController } from "../bridge/types";
import { useI18nContext } from "../i18n/i18n-react";
import { SUPPORTED_LOCALES, type Locales } from "../i18n/locale";
import {
  useActiveMode,
  useImportError,
  useLightspearStore,
  useMacros,
} from "../store/useLightspearStore";
import {
  DEMO_PRESETS,
  findToolByMode,
  findToolByShortcut,
  type DemoPresetId,
} from "./toolsCatalog";
import { ExpressionList, type ExpressionListHandle } from "./components/ExpressionList";
import { GeometryToolbar } from "./components/GeometryToolbar";
import { GraphSettingsPopover } from "./components/GraphSettingsPopover";
import { LightspearLogo } from "./components/LightspearLogo";
import {
  LightspearWorkbenchUiContext,
  dockForSize,
  useWorkbenchDock,
  useWorkbenchReadOnly,
  type LightspearWorkbenchUiOptions,
  type WorkbenchDock,
} from "./workbenchOptions";

/** Initial content applied once after the engine mounts. */
export interface LightspearInitialScene {
  /** Full construction XML (`geogebra.xml`). Ignored when `ggbBase64` imports successfully. */
  xml?: string | null;
  /** Base64 `.ggb` archive. Takes precedence over `xml`. */
  ggbBase64?: string | null;
  /** Engine commands evaluated after `xml`/`ggbBase64` (e.g. `["f(x)=x^2", "A=(1,2)"]`). */
  commands?: string[] | null;
  /** Visible world bounds applied last (equal aspect is preserved). */
  bounds?: { xmin: number; xmax: number; ymin: number; ymax: number } | null;
}

export interface LightspearWorkbenchProps {
  /** Base URL of the compiled WebSimple folder (the one containing `webSimple.nocache.js`). */
  assetBaseUrl?: string;
  locale: Locales;
  onLocaleChange?: (locale: Locales) => void;
  /** Hides add/edit/import/delete controls; pan, zoom, sliders, and visibility toggles keep working. */
  readOnly?: boolean;
  /** Dark header with title, examples, language, import, and export (default `true`). */
  showHeader?: boolean;
  /** Examples menu inside the header (default `true`). */
  showExamples?: boolean;
  /** Language menu inside the header (default `true`). */
  showLocaleSwitcher?: boolean;
  /**
   * Content loaded once after mount. `undefined` loads the first demo preset (standalone app);
   * `null` or an empty object starts with a blank graph.
   */
  initialScene?: LightspearInitialScene | null;
  /** Called once the engine is mounted and the initial scene is applied. */
  onControllerReady?: (controller: LightspearController) => void;
  /** Called when the engine runtime fails to load or mount. */
  onEngineError?: (error: Error) => void;
  /** Granular engine boot & scene loading progress callback. */
  onProgress?: (event: LightspearProgressEvent) => void;
  /** Optional abort signal to cancel an in-flight mount cleanly. */
  signal?: AbortSignal;
  /** Hides Lightspear's built-in loading/error overlay so a host overlay can own those states. */
  hideLoadingOverlay?: boolean;
  /** Pre-warms Cortex Compute Engine during browser idle after mount. Default `true` (standalone). */
  prewarmCas?: boolean;
  /** Timeout per WebSimple runtime load attempt in ms. */
  runtimeTimeoutMs?: number;
  /** Timeout for WebSimple applet initialization in ms. */
  appletTimeoutMs?: number;
  /** Automatic retries on WebSimple runtime failure/stall. */
  maxRuntimeRetries?: number;
  /** Publishes the controller as `window.__lightspear` (default `true`). */
  exposeGlobalController?: boolean;
  /**
   * `window` handles shortcuts anywhere on the page (standalone app).
   * `root` handles them only while focus or the last pointer press is inside the workbench (embeds).
   */
  keyboardScope?: "window" | "root";
  /**
   * Host layer over the canvas. Called with an element that covers the canvas (click-through, so
   * only the host's own controls take pointer events) once the workbench is in the page, and with
   * `null` when it leaves. Content placed there follows the canvas in every dock.
   */
  onCanvasOverlay?: (element: HTMLElement | null) => void;
  /**
   * Host strip directly under the canvas. Called with the element once the workbench is in the
   * page, and with `null` when it leaves. The strip takes the height of its content (at most 45 %
   * of the stage, less when the stage is short, then it scrolls); the canvas gives that height up
   * and fits the authored view again.
   */
  onCanvasFooter?: (element: HTMLElement | null) => void;
}

const LOCALE_META: Record<Locales, { code: string; nativeName: string }> = {
  en: { code: "EN", nativeName: "English" },
  cs: { code: "CS", nativeName: "Čeština" },
  sk: { code: "SK", nativeName: "Slovenčina" },
  pl: { code: "PL", nativeName: "Polski" },
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "MATH-FIELD") {
    return true;
  }
  if (target.isContentEditable) return true;
  if (target.closest("math-field, input, textarea, [contenteditable='true']")) {
    return true;
  }
  return false;
}

function isEditableEvent(e: KeyboardEvent): boolean {
  if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
    return true;
  }
  if (typeof e.composedPath === "function") {
    for (const node of e.composedPath()) {
      if (isEditableElement(node)) return true;
    }
  }
  return false;
}

function downloadGgb(): void {
  const ctrl = useLightspearStore.getState().controller;
  if (!ctrl) return;
  void ctrl.io.exportGgb().then((res) => {
    if (!res.ok || !res.data) return;
    const binary = atob(res.data.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: "application/vnd.geogebra.file" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lightspear-construction.ggb";
    a.click();
    URL.revokeObjectURL(url);
  });
}

function downloadPng(): void {
  const ctrl = useLightspearStore.getState().controller;
  if (!ctrl) return;
  void ctrl.view.screenshot({ scale: 2, transparent: false }).then((res) => {
    if (!res.ok || !res.data?.dataUrl) return;
    const a = document.createElement("a");
    a.href = res.data.dataUrl;
    a.download = "lightspear-graph.png";
    a.click();
  });
}

/* ============================================================================
 * Isolated Canvas Host (mounts/destroys ONLY when assetBaseUrl changes)
 * ========================================================================== */

const BLANK_PRESET_COMMANDS = DEMO_PRESETS.find((p) => p.id === "blank")?.commands ?? [];

/**
 * Applies the host-provided initial scene defensively so malformed archives, XML,
 * or individual bad commands never crash the workbench mount.
 * Returns the preset id the store should show.
 */
async function applyInitialScene(
  controller: LightspearController,
  scene: LightspearInitialScene | null | undefined,
  emitProgress: (event: LightspearProgressEvent) => void,
  isCancelled: () => boolean,
): Promise<DemoPresetId | null> {
  if (scene === undefined) {
    emitProgress({ stage: "scene-load", fraction: 0.82, detail: "preset" });
    await controller.executeBatch(DEMO_PRESETS[0].commands, { atomic: true });
    return DEMO_PRESETS[0].id;
  }

  const ggbBase64 = scene?.ggbBase64?.trim() || "";
  const xml = scene?.xml?.trim() || "";
  const commands = (scene?.commands ?? []).filter(
    (cmd): cmd is string => typeof cmd === "string" && cmd.trim().length > 0,
  );
  const bounds = scene?.bounds ?? null;

  let loaded = false;
  if (ggbBase64) {
    emitProgress({ stage: "scene-load", fraction: 0.8, detail: "ggb" });
    try {
      const res = await controller.io.importGgb(ggbBase64);
      loaded = res.ok;
    } catch (err) {
      console.warn("[lightspear] initialGgbBase64 import threw; falling back", err);
      loaded = false;
    }
  }
  if (isCancelled()) return null;

  if (!loaded && xml) {
    emitProgress({ stage: "scene-load", fraction: 0.84, detail: "xml" });
    try {
      const res = await controller.io.importXml(xml);
      loaded = res.ok;
    } catch (err) {
      console.warn("[lightspear] initialXml import threw; falling back to blank scene", err);
      loaded = false;
    }
  }
  if (isCancelled()) return null;

  if (!loaded) {
    let existingCount = 0;
    try {
      existingCount = controller.api.getObjectNumber();
    } catch {
      existingCount = 0;
    }
    // Skip redundant BLANK_PRESET_COMMANDS batch on a brand-new empty construction.
    if (existingCount > 0) {
      emitProgress({ stage: "scene-load", fraction: 0.85, detail: "blank" });
      try {
        await controller.executeBatch(BLANK_PRESET_COMMANDS, { atomic: true });
      } catch (err) {
        console.warn("[lightspear] failed to reset scene to blank", err);
      }
    }
  }
  if (isCancelled()) return null;

  if (commands.length > 0) {
    // Isolate each initial command so one invalid command never rolls back valid objects.
    for (let i = 0; i < commands.length; i++) {
      if (isCancelled()) return null;
      const cmd = commands[i];
      emitProgress({
        stage: "scene-load",
        fraction: 0.85 + 0.11 * (i / commands.length),
        completed: i,
        total: commands.length,
        detail: cmd,
      });
      try {
        const res = await controller.objects.eval(cmd, { source: "host" });
        if (!res.ok) {
          console.warn("[lightspear] initial command failed; continuing", cmd, res.errors);
        }
      } catch (err) {
        console.warn("[lightspear] initial command threw; continuing", cmd, err);
      }
    }
    emitProgress({
      stage: "scene-load",
      fraction: 0.96,
      completed: commands.length,
      total: commands.length,
    });
  }
  if (isCancelled()) return null;

  if (
    bounds &&
    [bounds.xmin, bounds.xmax, bounds.ymin, bounds.ymax].every((v) => Number.isFinite(v)) &&
    bounds.xmax > bounds.xmin &&
    bounds.ymax > bounds.ymin
  ) {
    try {
      await controller.view.setBounds({ ...bounds, lockAspect: true });
    } catch (err) {
      console.warn("[lightspear] initialBounds failed; keeping current viewport", err);
    }
  }
  return loaded || commands.length > 0 ? null : "blank";
}

interface CanvasHostProps {
  assetBaseUrl: string;
  initialSceneRef: React.RefObject<LightspearInitialScene | null | undefined>;
  onReadyRef: React.RefObject<((controller: LightspearController) => void) | undefined>;
  onErrorRef: React.RefObject<((error: Error) => void) | undefined>;
  onProgressRef: React.RefObject<((event: LightspearProgressEvent) => void) | undefined>;
  readOnlyRef: React.RefObject<boolean>;
  signalRef: React.RefObject<AbortSignal | undefined>;
  prewarmCas: boolean;
  runtimeTimeoutMs?: number;
  appletTimeoutMs?: number;
  maxRuntimeRetries?: number;
  exposeGlobalController: boolean;
}

const CanvasHost = memo(function CanvasHost({
  assetBaseUrl,
  initialSceneRef,
  onReadyRef,
  onErrorRef,
  onProgressRef,
  readOnlyRef,
  signalRef,
  prewarmCas,
  runtimeTimeoutMs,
  appletTimeoutMs,
  maxRuntimeRetries,
  exposeGlobalController,
}: CanvasHostProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let cancelled = false;
    let mountedController: LightspearController | null = null;
    let unsubBridge: (() => void) | null = null;

    const mountAbort = new AbortController();
    const externalSignal = signalRef.current;
    const onExternalAbort = () => {
      cancelled = true;
      mountAbort.abort();
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        return;
      }
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }

    const emitProgress = (event: LightspearProgressEvent) => {
      if (cancelled) return;
      try {
        onProgressRef.current?.(event);
      } catch {
        // Ignore progress callback failures
      }
    };

    // Keep cursor synced imperatively without ever re-rendering CanvasHost
    const applyCursor = (mode: number) => {
      el.style.cursor =
        mode >= EuclidianMode.MACRO_MODE_ID_OFFSET
          ? "crosshair"
          : (findToolByMode(mode)?.cursor ?? "default");
    };
    applyCursor(useLightspearStore.getState().activeMode);
    const unsubCursor = useLightspearStore.subscribe((state, prev) => {
      if (state.activeMode !== prev.activeMode) {
        applyCursor(state.activeMode);
      }
    });

    useLightspearStore.getState().setLoading();

    void mountLightspear(el, {
      assetBaseUrl,
      showAxes: true,
      showGrid: true,
      // Only the workbench's own sidebar morph keeps the drawing pixel-locked; any other resize
      // (window, host layout, fullscreen, rotation) fits the authored view into the new canvas.
      resizeAnchor: () =>
        el.closest<HTMLElement>(".ls-workspace")?.dataset.sidebarAnchor === "left" ? "left" : "fit",
      onProgress: emitProgress,
      signal: mountAbort.signal,
      runtimeTimeoutMs,
      appletTimeoutMs,
      maxRuntimeRetries,
    })
      .then(async ({ controller }) => {
        if (cancelled) {
          controller.destroy();
          return;
        }
        mountedController = controller;

        const initialPresetId = await applyInitialScene(
          controller,
          initialSceneRef.current,
          emitProgress,
          () => cancelled,
        );
        if (cancelled) {
          controller.destroy();
          mountedController = null;
          return;
        }

        // Expose controller silently on window for host integration & E2E automation
        if (exposeGlobalController) {
          (window as unknown as Record<string, unknown>).__lightspear = controller;
        }

        unsubBridge = controller.subscribe((ev: LightspearBridgeEvent) => {
          if (ev.type === "modeChanged") {
            if (ev.mode !== undefined && useLightspearStore.getState().activeMode !== ev.mode) {
              useLightspearStore.setState({ activeMode: ev.mode });
            }
            return;
          }
          if (ev.type === "objectUpdated") {
            if (ev.objectName) {
              useLightspearStore.getState().scheduleDirtySync([ev.objectName]);
            }
            return;
          }
          if (
            ev.type === "objectAdded" ||
            ev.type === "objectRemoved" ||
            ev.type === "objectRenamed" ||
            ev.type === "sceneChanged"
          ) {
            useLightspearStore.getState().syncSnapshot(controller.getState());
          }
        });

        const store = useLightspearStore.getState();
        store.setActivePresetId(initialPresetId);
        store.syncSnapshot(controller.getState());
        store.attachController(controller);
        applyCursor(useLightspearStore.getState().activeMode);

        emitProgress({ stage: "ready", fraction: 1 });

        try {
          onReadyRef.current?.(controller);
        } catch (err) {
          console.error("[lightspear] onControllerReady handler failed", err);
        }

        // Optionally pre-warm Cortex Compute Engine during browser idle (standalone interactive mode).
        // Embedded/readOnly consumers load CAS lazily on first CAS invocation to avoid a 5.5 MB idle fetch.
        if (prewarmCas && !readOnlyRef.current) {
          const warmCas = () => {
            if (!cancelled && !readOnlyRef.current) {
              void getComputeEngine().catch(() => {});
            }
          };
          if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(warmCas, { timeout: 2500 });
          } else {
            window.setTimeout(warmCas, 800);
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const error = err instanceof Error ? err : new Error(String(err));
        useLightspearStore.getState().setError(error.message);
        onErrorRef.current?.(error);
      });

    return () => {
      cancelled = true;
      externalSignal?.removeEventListener("abort", onExternalAbort);
      mountAbort.abort();
      unsubBridge?.();
      unsubCursor();
      if (mountedController) {
        if ((window as unknown as Record<string, unknown>).__lightspear === mountedController) {
          delete (window as unknown as Record<string, unknown>).__lightspear;
        }
        mountedController.destroy();
        mountedController = null;
      }
      useLightspearStore.getState().detachController();
    };
  }, [
    appletTimeoutMs,
    assetBaseUrl,
    exposeGlobalController,
    initialSceneRef,
    maxRuntimeRetries,
    onErrorRef,
    onProgressRef,
    onReadyRef,
    prewarmCas,
    readOnlyRef,
    runtimeTimeoutMs,
    signalRef,
  ]);

  return (
    <div
      ref={hostRef}
      className="ls-canvas-host"
      onPointerDown={() => {
        if (useLightspearStore.getState().activeRowId !== null) {
          useLightspearStore.getState().setActiveRowId(null);
        }
      }}
    />
  );
});

/* ============================================================================
 * Slim Dark Desmos-Style Header
 * ========================================================================== */

interface WorkbenchHeaderProps {
  locale: Locales;
  onLocaleChange: (locale: Locales) => void;
  onImportFile: () => void;
  onExportGgb: () => void;
  showExamples: boolean;
  showLocaleSwitcher: boolean;
  readOnly: boolean;
}

const WorkbenchHeader = memo(function WorkbenchHeader({
  locale,
  onLocaleChange,
  onImportFile,
  onExportGgb,
  showExamples,
  showLocaleSwitcher,
  readOnly,
}: WorkbenchHeaderProps) {
  const { LL } = useI18nContext();
  const isReady = useLightspearStore((s) => s.status === "ready");
  const customTitle = useLightspearStore((s) => s.customTitle);
  const activePresetId = useLightspearStore((s) => s.activePresetId);

  const handleLoadPreset = useCallback(async (presetId: DemoPresetId) => {
    const store = useLightspearStore.getState();
    const ctrl = store.controller;
    const preset = DEMO_PRESETS.find((p) => p.id === presetId);
    if (!ctrl || !preset) return;
    store.setEvalError(null);
    store.setEditListMode(false);
    store.setActiveRowName(null);
    store.setActivePresetId(presetId);
    store.setCustomTitle(null);
    await ctrl.executeBatch(preset.commands, { atomic: true });
    useLightspearStore.getState().syncSnapshot(ctrl.getState());
  }, []);

  const displayedTitle =
    customTitle !== null
      ? customTitle
      : activePresetId && activePresetId !== "blank"
        ? LL.presets[activePresetId].title()
        : LL.app.untitledGraph();

  return (
    <header className="ls-header">
      <div className="ls-header-left">
        <LightspearLogo size={24} className="ls-brand-icon" />

        <input
          type="text"
          className="ls-title-input"
          value={displayedTitle}
          placeholder={LL.app.untitledGraph()}
          aria-label={LL.app.untitledGraph()}
          readOnly={readOnly}
          onChange={(e) => useLightspearStore.getState().setCustomTitle(e.target.value)}
          onBlur={() => {
            const current = useLightspearStore.getState().customTitle;
            if (current !== null && current.trim() === "") {
              useLightspearStore.getState().setCustomTitle(null);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") {
              e.currentTarget.blur();
            }
          }}
        />

        {showExamples && !readOnly && (
          <>
        <span className="ls-header-divider" aria-hidden="true" />

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="ls-header-btn" disabled={!isReady}>
              <BookOpen size={14} />
              <span>{LL.app.examples()}</span>
              <ChevronDown size={13} />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="ls-dropdown-content ls-presets-menu"
              align="start"
              sideOffset={6}
            >
              <DropdownMenu.Label className="ls-dropdown-label">
                {LL.app.examples()}
              </DropdownMenu.Label>
              {DEMO_PRESETS.map((preset) => {
                const isCurrent = activePresetId === preset.id;
                return (
                  <DropdownMenu.Item
                    key={preset.id}
                    className={`ls-dropdown-item ls-preset-item ${isCurrent ? "active" : ""}`}
                    onSelect={() => void handleLoadPreset(preset.id)}
                  >
                    <span className="ls-preset-title">
                      {LL.presets[preset.i18nKey].title()}
                    </span>
                    <span className="ls-preset-subtitle">
                      {LL.presets[preset.i18nKey].subtitle()}
                    </span>
                  </DropdownMenu.Item>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
          </>
        )}
      </div>

      <div className="ls-header-right">
        {showLocaleSwitcher && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="ls-header-btn" aria-label={LL.app.language()}>
              <Globe size={14} />
              <span className="ls-locale-code">{LOCALE_META[locale].code}</span>
              <ChevronDown size={12} />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="ls-dropdown-content ls-locale-menu"
              align="end"
              sideOffset={6}
            >
              <DropdownMenu.Label className="ls-dropdown-label">
                {LL.app.language()}
              </DropdownMenu.Label>
              {SUPPORTED_LOCALES.map((loc) => {
                const active = loc === locale;
                return (
                  <DropdownMenu.Item
                    key={loc}
                    className={`ls-dropdown-item ls-locale-item ${active ? "active" : ""}`}
                    onSelect={() => onLocaleChange(loc)}
                  >
                    <span className="ls-locale-item-left">
                      <span className="ls-locale-tag">{LOCALE_META[loc].code}</span>
                      <span>{LOCALE_META[loc].nativeName}</span>
                    </span>
                    {active && <Check size={14} className="ls-menu-check" />}
                  </DropdownMenu.Item>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        )}

        {!readOnly && (
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-header-btn ls-header-icon-btn"
              aria-label={LL.settings.importFile()}
              disabled={!isReady}
              onClick={onImportFile}
            >
              <Upload size={15} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {LL.settings.importFile()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
        )}

        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-header-btn ls-header-icon-btn"
              aria-label={LL.settings.exportGgb()}
              disabled={!isReady}
              onClick={onExportGgb}
            >
              <Download size={15} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {LL.settings.exportGgb()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>
    </header>
  );
});

/* ============================================================================
 * Left Sidebar Toolbar, Keypad Toggle & Sidebar Shell
 * ========================================================================== */

const SidebarToolbar = memo(function SidebarToolbar({
  onAddExpression,
}: {
  onAddExpression: () => void;
}) {
  const { LL } = useI18nContext();
  const readOnly = useWorkbenchReadOnly();
  const dock = useWorkbenchDock();
  const isReady = useLightspearStore((s) => s.status === "ready");
  const editListMode = useLightspearStore((s) => s.editListMode);
  const hasObjects = useLightspearStore((s) => s.objectOrder.length > 0);

  const handleDeleteAll = useCallback(async () => {
    const store = useLightspearStore.getState();
    await store.clearScene();
    store.setActiveRowName(null);
    store.setEditListMode(false);
  }, []);

  return (
    <div className="ls-sidebar-toolbar">
      {!readOnly && (
      <>
      <div className="ls-sidebar-toolbar-group">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-sb-btn"
              aria-label={LL.sidebar.addExpression()}
              disabled={!isReady}
              onClick={onAddExpression}
            >
              <Plus size={16} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {LL.sidebar.addExpression()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>

      <div className="ls-sidebar-toolbar-group">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-sb-btn"
              aria-label={LL.sidebar.undo()}
              disabled={!isReady}
              onClick={() => void useLightspearStore.getState().undo()}
            >
              <Undo2 size={15} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {LL.sidebar.undo()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>

        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-sb-btn"
              aria-label={LL.sidebar.redo()}
              disabled={!isReady}
              onClick={() => void useLightspearStore.getState().redo()}
            >
              <Redo2 size={15} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {LL.sidebar.redo()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>
      </>
      )}

      {readOnly && <div className="ls-sidebar-toolbar-group" />}

      <div className="ls-sidebar-toolbar-group">
        {!readOnly && editListMode && hasObjects && (
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button
                type="button"
                className="ls-sb-btn ls-sb-btn-danger"
                aria-label={LL.sidebar.deleteAll()}
                onClick={() => void handleDeleteAll()}
              >
                <Trash2 size={14} />
                <span>{LL.sidebar.deleteAll()}</span>
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
                {LL.sidebar.deleteAll()}
                <Tooltip.Arrow className="ls-tooltip-arrow" />
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        )}

        {!readOnly && (
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className={`ls-sb-btn ${editListMode ? "active" : ""}`}
              aria-label={editListMode ? LL.sidebar.doneEditing() : LL.sidebar.editList()}
              aria-pressed={editListMode}
              disabled={!isReady}
              onClick={() => useLightspearStore.getState().toggleEditListMode()}
            >
              {editListMode ? <span>{LL.sidebar.doneEditing()}</span> : <Settings size={15} />}
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {editListMode ? LL.sidebar.doneEditing() : LL.sidebar.editList()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
        )}

        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-sb-btn"
              aria-label={LL.sidebar.hideList()}
              onClick={() => useLightspearStore.getState().setSidebarCollapsed(true)}
            >
              {dock === "bottom" ? <ChevronsDown size={16} /> : <ChevronsLeft size={16} />}
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
              {LL.sidebar.hideList()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>
    </div>
  );
});

const KeypadToggleButton = memo(function KeypadToggleButton({
  onFocusNewRow,
}: {
  onFocusNewRow: () => void;
}) {
  const { LL } = useI18nContext();
  const keypadOpen = useLightspearStore((s) => s.keypadOpen);

  useEffect(() => {
    const kbd = window.mathVirtualKeyboard;
    if (!kbd) return;

    const handleGeometryChange = () => {
      useLightspearStore.getState().setKeypadOpen(Boolean(kbd.visible));
    };

    kbd.addEventListener("geometrychange", handleGeometryChange);
    return () => {
      kbd.removeEventListener("geometrychange", handleGeometryChange);
    };
  }, []);

  const handleToggleKeypad = useCallback(() => {
    const kbd = window.mathVirtualKeyboard;
    if (!kbd) return;
    if (kbd.visible) {
      kbd.hide();
      useLightspearStore.getState().setKeypadOpen(false);
    } else {
      if (!document.activeElement || document.activeElement.tagName !== "MATH-FIELD") {
        onFocusNewRow();
      }
      kbd.show();
      useLightspearStore.getState().setKeypadOpen(true);
    }
  }, [onFocusNewRow]);

  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          className={`ls-keypad-toggle ${keypadOpen ? "active" : ""}`}
          aria-label={keypadOpen ? LL.sidebar.hideKeypad() : LL.sidebar.showKeypad()}
          aria-pressed={keypadOpen}
          onClick={handleToggleKeypad}
        >
          <Keyboard size={16} />
          {keypadOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="ls-tooltip" side="top" sideOffset={6}>
          {keypadOpen ? LL.sidebar.hideKeypad() : LL.sidebar.showKeypad()}
          <Tooltip.Arrow className="ls-tooltip-arrow" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
});

const SIDEBAR_WIDTH_PX = 368;
const SIDEBAR_MORPH_DURATION_MS = 420;

/**
 * Exact cubic-bezier(0.22, 1, 0.36, 1) ease-out curve (same motion language as
 * sciobot-next's WORKSPACE_SPLIT_TRANSITION) solved via Newton-Raphson.
 */
function easeWorkspaceMorph(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const x1 = 0.22;
  const y1 = 1.0;
  const x2 = 0.36;
  const y2 = 1.0;
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  let u = x;
  for (let i = 0; i < 6; i++) {
    const px = ((ax * u + bx) * u + cx) * u - x;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(px) < 1e-6 || Math.abs(dx) < 1e-6) break;
    u -= px / dx;
  }
  u = Math.max(0, Math.min(1, u));
  return ((ay * u + by) * u + cy) * u;
}

const WorkbenchSidebar = memo(
  forwardRef<HTMLElement>(function WorkbenchSidebar(_props, ref) {
    const sidebarCollapsed = useLightspearStore((s) => s.sidebarCollapsed);
    const readOnly = useWorkbenchReadOnly();
    const exprListRef = useRef<ExpressionListHandle | null>(null);

    const handleFocusNewRow = useCallback(() => {
      exprListRef.current?.focusNewRow();
    }, []);

    return (
      <aside
        ref={ref}
        className="ls-sidebar"
        aria-hidden={sidebarCollapsed}
        inert={sidebarCollapsed || undefined}
      >
        <SidebarToolbar onAddExpression={handleFocusNewRow} />
        <div className="ls-expr-scroll">
          <ExpressionList ref={exprListRef} />
        </div>
        {!readOnly && <KeypadToggleButton onFocusNewRow={handleFocusNewRow} />}
      </aside>
    );
  }),
);

/* ============================================================================
 * Stage Overlays, Floating Canvas Controls & Active Tool Hint Pill
 * ========================================================================== */

const ExpandSidebarButton = memo(
  forwardRef<HTMLButtonElement>(function ExpandSidebarButton(_props, ref) {
    const { LL } = useI18nContext();
    const sidebarCollapsed = useLightspearStore((s) => s.sidebarCollapsed);
    const dock = useWorkbenchDock();

    return (
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            ref={ref}
            type="button"
            className="ls-expand-sidebar-btn"
            data-hidden={!sidebarCollapsed ? "true" : undefined}
            aria-label={LL.sidebar.showList()}
            aria-hidden={!sidebarCollapsed}
            tabIndex={sidebarCollapsed ? 0 : -1}
            onClick={() => useLightspearStore.getState().setSidebarCollapsed(false)}
          >
            {dock === "bottom" ? <ChevronsUp size={17} /> : <ChevronsRight size={17} />}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="ls-tooltip" side={dock === "bottom" ? "top" : "right"} sideOffset={6}>
            {LL.sidebar.showList()}
            <Tooltip.Arrow className="ls-tooltip-arrow" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    );
  }),
);

const CanvasStatusOverlay = memo(function CanvasStatusOverlay() {
  const { LL } = useI18nContext();
  const status = useLightspearStore((s) => s.status);
  const errorMessage = useLightspearStore((s) => s.errorMessage);

  if (status === "loading") {
    return (
      <div className="ls-overlay" role="status" aria-live="polite">
        <span className="ls-spinner" aria-hidden="true" />
        <span>{LL.app.loadingEngine()}</span>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="ls-overlay ls-overlay-error" role="alert">
        <strong>{LL.app.engineErrorTitle()}</strong>
        {errorMessage && <p>{errorMessage}</p>}
      </div>
    );
  }

  return null;
});

const CanvasFloatingControls = memo(function CanvasFloatingControls({
  onImportFile,
  onExportGgb,
  onExportPng,
}: {
  onImportFile: () => void;
  onExportGgb: () => void;
  onExportPng: () => void;
}) {
  const { LL } = useI18nContext();
  const isReady = useLightspearStore((s) => s.status === "ready");

  return (
    <div className="ls-canvas-controls">
      <GraphSettingsPopover
        onImportFile={onImportFile}
        onExportGgb={onExportGgb}
        onExportPng={onExportPng}
      >
        <button
          type="button"
          className="ls-float-btn"
          title={LL.settings.title()}
          aria-label={LL.settings.title()}
          disabled={!isReady}
        >
          <Wrench size={16} />
        </button>
      </GraphSettingsPopover>

      <div className="ls-zoom-stack">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-float-btn"
              aria-label={LL.settings.zoomIn()}
              disabled={!isReady}
              onClick={() => void useLightspearStore.getState().zoom(1.25)}
            >
              <Plus size={16} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="left" sideOffset={6}>
              {LL.settings.zoomIn()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>

        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              className="ls-float-btn"
              aria-label={LL.settings.zoomOut()}
              disabled={!isReady}
              onClick={() => void useLightspearStore.getState().zoom(0.8)}
            >
              <Minus size={16} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="ls-tooltip" side="left" sideOffset={6}>
              {LL.settings.zoomOut()}
              <Tooltip.Arrow className="ls-tooltip-arrow" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>

      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            className="ls-float-btn"
            aria-label={LL.settings.fitObjects()}
            disabled={!isReady}
            onClick={() => void useLightspearStore.getState().fitObjects()}
          >
            <Maximize2 size={15} />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="ls-tooltip" side="left" sideOffset={6}>
            {LL.settings.fitObjects()}
            <Tooltip.Arrow className="ls-tooltip-arrow" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>

      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            className="ls-float-btn"
            aria-label={LL.settings.resetView()}
            disabled={!isReady}
            onClick={() => void useLightspearStore.getState().resetView()}
          >
            <Home size={16} />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="ls-tooltip" side="left" sideOffset={6}>
            {LL.settings.resetView()}
            <Tooltip.Arrow className="ls-tooltip-arrow" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </div>
  );
});

const ImportErrorToast = memo(function ImportErrorToast() {
  const { LL } = useI18nContext();
  const importError = useImportError();

  useEffect(() => {
    if (!importError) return;
    const timer = window.setTimeout(() => {
      if (useLightspearStore.getState().importError === importError) {
        useLightspearStore.getState().setImportError(null);
      }
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [importError]);

  if (!importError) return null;

  return (
    <div className="ls-import-toast" role="alert" aria-live="assertive">
      <AlertCircle size={15} className="ls-import-toast-icon" aria-hidden="true" />
      <span className="ls-import-toast-text" title={importError}>
        {importError}
      </span>
      <button
        type="button"
        className="ls-import-toast-close"
        aria-label={LL.settings.dismiss()}
        onClick={() => useLightspearStore.getState().setImportError(null)}
      >
        <X size={13} />
      </button>
    </div>
  );
});

const ActiveToolHintPill = memo(function ActiveToolHintPill() {
  const { LL } = useI18nContext();
  const isReady = useLightspearStore((s) => s.status === "ready");
  const activeMode = useActiveMode();
  const macros = useMacros();

  if (!isReady || activeMode === EuclidianMode.MOVE) return null;

  if (activeMode >= EuclidianMode.MACRO_MODE_ID_OFFSET) {
    const activeMacro = macros.find((m) => m.mode === activeMode);
    if (!activeMacro) return null;
    const macroLabel = activeMacro.toolName || activeMacro.cmdName;
    return (
      <div className="ls-tool-hint-pill" role="status" aria-live="polite">
        {activeMacro.iconDataUrl ? (
          <img
            src={activeMacro.iconDataUrl}
            alt=""
            width={16}
            height={16}
            className="ls-tool-hint-custom-icon"
          />
        ) : (
          <Sparkles size={15} className="ls-geo-custom-fallback" aria-hidden="true" />
        )}
        <span className="ls-tool-hint-label">{macroLabel}</span>
        {activeMacro.toolHelp && (
          <>
            <span className="ls-tool-hint-sep" aria-hidden="true">
              ·
            </span>
            <span className="ls-tool-hint-text">{activeMacro.toolHelp}</span>
          </>
        )}
      </div>
    );
  }

  const activeTool = findToolByMode(activeMode);
  if (!activeTool) return null;

  return (
    <div className="ls-tool-hint-pill" role="status" aria-live="polite">
      <activeTool.Glyph active size={16} />
      <span className="ls-tool-hint-label">{LL.tools[activeTool.i18nKey].label()}</span>
      <span className="ls-tool-hint-sep" aria-hidden="true">
        ·
      </span>
      <span className="ls-tool-hint-text">{LL.tools[activeTool.i18nKey].hint()}</span>
    </div>
  );
});

function hasDraggedFiles(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes("Files");
}

/* ============================================================================
 * Main Workbench Shell
 * ========================================================================== */

function notifyHostSlot(
  listener: ((element: HTMLElement | null) => void) | undefined,
  element: HTMLElement | null,
): void {
  if (!listener) return;
  try {
    listener(element);
  } catch (err) {
    console.error("[lightspear] host slot handler failed", err);
  }
}

export function LightspearWorkbench({
  assetBaseUrl = "/engine/webSimple",
  locale,
  onLocaleChange,
  readOnly = false,
  showHeader = true,
  showExamples = true,
  showLocaleSwitcher = true,
  initialScene,
  onControllerReady,
  onEngineError,
  onProgress,
  signal,
  hideLoadingOverlay = false,
  prewarmCas = true,
  runtimeTimeoutMs,
  appletTimeoutMs,
  maxRuntimeRetries,
  exposeGlobalController = true,
  keyboardScope = "window",
  onCanvasOverlay,
  onCanvasFooter,
}: LightspearWorkbenchProps) {
  const { LL, setLocale: setI18nLocale } = useI18nContext();
  const sidebarCollapsed = useLightspearStore((s) => s.sidebarCollapsed);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const expandBtnRef = useRef<HTMLButtonElement | null>(null);
  const morphProgressRef = useRef(sidebarCollapsed ? 0 : 1);
  const morphRafRef = useRef<number | null>(null);
  const prevCollapsedRef = useRef(sidebarCollapsed);
  const dragDepthRef = useRef(0);
  const [isDragOver, setIsDragOver] = useState(false);

  // Initial scene is consumed once per engine mount; callbacks are read through refs
  // so hosts can pass inline closures without remounting the canvas.
  const initialSceneRef = useRef(initialScene);
  const onReadyRef = useRef(onControllerReady);
  onReadyRef.current = onControllerReady;
  const onErrorRef = useRef(onEngineError);
  onErrorRef.current = onEngineError;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const signalRef = useRef(signal);
  signalRef.current = signal;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const keyboardScopeRef = useRef(keyboardScope);
  keyboardScopeRef.current = keyboardScope;
  const lastPointerInsideRef = useRef(false);
  // Host slots are handed out through stable callback refs so a host re-render never detaches them.
  const onCanvasOverlayRef = useRef(onCanvasOverlay);
  onCanvasOverlayRef.current = onCanvasOverlay;
  const onCanvasFooterRef = useRef(onCanvasFooter);
  onCanvasFooterRef.current = onCanvasFooter;
  const canvasOverlaySlotRef = useCallback((element: HTMLDivElement | null) => {
    notifyHostSlot(onCanvasOverlayRef.current, element);
  }, []);
  const canvasFooterSlotRef = useCallback((element: HTMLDivElement | null) => {
    notifyHostSlot(onCanvasFooterRef.current, element);
  }, []);
  const [dock, setDock] = useState<WorkbenchDock>("side");
  const dockRef = useRef<WorkbenchDock>(dock);
  dockRef.current = dock;

  // Dock the expression list under the canvas when the workbench is narrow and upright.
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const update = (width: number, height: number) => {
      const next = dockForSize(width, height);
      setDock((prev) => (prev === next ? prev : next));
    };
    const rect = shell.getBoundingClientRect();
    update(rect.width, rect.height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (box) update(box.width, box.height);
    });
    observer.observe(shell);
    return () => observer.disconnect();
  }, []);

  const handleLocaleChange = useCallback(
    (next: Locales) => {
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );
  const uiOptions = useMemo<LightspearWorkbenchUiOptions>(() => ({ readOnly, dock }), [readOnly, dock]);

  // Read-only: leave any editing state and return the canvas to the Move tool.
  const isReady = useLightspearStore((s) => s.status === "ready");
  useEffect(() => {
    if (!readOnly) return;
    const store = useLightspearStore.getState();
    if (store.editListMode) store.setEditListMode(false);
    if (store.activeRowId !== null) store.setActiveRowId(null);
    if (store.keypadOpen) {
      window.mathVirtualKeyboard?.hide();
      store.setKeypadOpen(false);
    }
    if (isReady && store.activeMode !== EuclidianMode.MOVE) {
      void store.setMode(EuclidianMode.MOVE);
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.tagName === "MATH-FIELD" && shellRef.current?.contains(active)) {
      active.blur();
    }
  }, [readOnly, isReady]);

  // Smooth GPU-composited sidebar open/close morph (4-phase settle/unsettle like sciobot-next
  // WorkspaceSplitShell: zero per-frame canvas reflow, pixel-locked left-edge viewport anchoring).
  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    const sidebar = sidebarRef.current;
    const stage = stageRef.current;
    const expandBtn = expandBtnRef.current;
    if (!workspace || !sidebar || !stage) return;

    const toolbar = stage.querySelector<HTMLElement>(".ls-geo-toolbar");
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const applyMorphFrame = (t: number) => {
      morphProgressRef.current = t;
      const offsetX = (t - 1) * SIDEBAR_WIDTH_PX;
      sidebar.style.transform = `translateX(${offsetX}px)`;
      if (toolbar) {
        toolbar.style.paddingLeft = `${10 + t * SIDEBAR_WIDTH_PX}px`;
      }
      if (expandBtn) {
        const btnOpacity = Math.max(0, Math.min(1, 1 - t * 1.45));
        const btnScale = 0.92 + 0.08 * btnOpacity;
        const btnShift = -14 * t;
        expandBtn.style.opacity = String(btnOpacity);
        expandBtn.style.transform = `translateX(${btnShift}px) scale(${btnScale})`;
        expandBtn.style.visibility = btnOpacity > 0.01 ? "visible" : "hidden";
        expandBtn.style.pointerEvents = btnOpacity > 0.5 ? "auto" : "none";
      }
    };

    const settleOpen = () => {
      morphProgressRef.current = 1;
      workspace.dataset.sidebarPhase = "open";
      sidebar.style.transform = "";
      sidebar.style.visibility = "";
      if (toolbar) {
        toolbar.style.paddingLeft = "";
      }
      if (expandBtn) {
        expandBtn.style.opacity = "";
        expandBtn.style.transform = "";
        expandBtn.style.visibility = "";
        expandBtn.style.pointerEvents = "";
      }
    };

    const settleClosed = () => {
      morphProgressRef.current = 0;
      workspace.dataset.sidebarPhase = "closed";
      sidebar.style.transform = `translateX(${-SIDEBAR_WIDTH_PX}px)`;
      sidebar.style.visibility = "hidden";
      if (toolbar) {
        toolbar.style.paddingLeft = "";
      }
      if (expandBtn) {
        expandBtn.style.opacity = "1";
        expandBtn.style.transform = "none";
        expandBtn.style.visibility = "visible";
        expandBtn.style.pointerEvents = "auto";
      }
    };

    // Initial mount: set settled phase without animating
    if (!workspace.dataset.sidebarPhase) {
      prevCollapsedRef.current = sidebarCollapsed;
      if (sidebarCollapsed) {
        settleClosed();
      } else {
        settleOpen();
      }
      return;
    }

    if (prevCollapsedRef.current === sidebarCollapsed) return;
    prevCollapsedRef.current = sidebarCollapsed;

    if (morphRafRef.current !== null) {
      window.cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = null;
    }

    // Docked under the canvas, the list simply opens or closes and the graph refits the new canvas.
    if (dockRef.current === "bottom") {
      delete workspace.dataset.sidebarAnchor;
      if (sidebarCollapsed) {
        settleClosed();
      } else {
        settleOpen();
      }
      return;
    }

    // Beside the canvas, the drawing stays pixel-locked to the moving left edge while the list
    // slides; the anchor is dropped once the canvas has settled at its new width.
    let anchorRaf: number | null = null;
    workspace.dataset.sidebarAnchor = "left";
    const releaseAnchor = () => {
      anchorRaf = window.requestAnimationFrame(() => {
        anchorRaf = window.requestAnimationFrame(() => {
          anchorRaf = null;
          delete workspace.dataset.sidebarAnchor;
        });
      });
    };

    if (reducedMotion) {
      if (sidebarCollapsed) {
        settleClosed();
      } else {
        settleOpen();
      }
      releaseAnchor();
      return () => {
        if (anchorRaf !== null) window.cancelAnimationFrame(anchorRaf);
        delete workspace.dataset.sidebarAnchor;
      };
    }

    const fromT = morphProgressRef.current;
    const toT = sidebarCollapsed ? 0 : 1;
    const distance = Math.abs(toT - fromT);
    const duration = Math.max(120, SIDEBAR_MORPH_DURATION_MS * distance);

    // Unsettle sidebar to absolute overlay before frame 1:
    // - On close: stage widens ONCE to full width with pixel-locked coordinates, then sidebar slides out.
    // - On open: stage stays full width while sidebar slides in, then settles cleanly to flex on complete.
    workspace.dataset.sidebarPhase = sidebarCollapsed ? "closing" : "opening";
    sidebar.style.visibility = "visible";
    applyMorphFrame(fromT);

    const startTs = performance.now();
    const tick = (now: number) => {
      const raw = Math.min(1, Math.max(0, (now - startTs) / duration));
      const eased = easeWorkspaceMorph(raw);
      const currentT = fromT + (toT - fromT) * eased;
      applyMorphFrame(currentT);

      if (raw < 1) {
        morphRafRef.current = window.requestAnimationFrame(tick);
      } else {
        morphRafRef.current = null;
        if (toT === 1) {
          settleOpen();
        } else {
          settleClosed();
        }
        releaseAnchor();
      }
    };

    morphRafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (morphRafRef.current !== null) {
        window.cancelAnimationFrame(morphRafRef.current);
        morphRafRef.current = null;
      }
      if (anchorRaf !== null) window.cancelAnimationFrame(anchorRaf);
      delete workspace.dataset.sidebarAnchor;
    };
  }, [sidebarCollapsed]);

  useEffect(() => {
    setI18nLocale(locale);
  }, [locale, setI18nLocale]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      if (readOnlyRef.current) return;
      const store = useLightspearStore.getState();
      if (store.status !== "ready") return;

      for (const file of list) {
        const res = await store.importFile(file);
        if (!res.ok) {
          if (res.errorCode === "unsupported") {
            store.setImportError(LL.settings.importUnsupported());
          } else if (!res.error) {
            store.setImportError(LL.settings.importFailed());
          }
          break;
        }
      }
    },
    [LL],
  );

  const triggerFilePicker = useCallback(() => {
    if (readOnlyRef.current) return;
    const input = fileInputRef.current;
    if (!input) return;
    input.value = "";
    input.click();
  }, []);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        void handleImportFiles(files);
      }
      e.target.value = "";
    },
    [handleImportFiles],
  );

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (readOnlyRef.current || !hasDraggedFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (readOnlyRef.current || !hasDraggedFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (readOnlyRef.current || !hasDraggedFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragOver(false);
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        void handleImportFiles(e.dataTransfer.files);
      }
    },
    [handleImportFiles],
  );

  useEffect(() => {
    const resetDrag = () => {
      dragDepthRef.current = 0;
      setIsDragOver(false);
    };
    window.addEventListener("dragend", resetDrag);
    window.addEventListener("blur", resetDrag);
    return () => {
      window.removeEventListener("dragend", resetDrag);
      window.removeEventListener("blur", resetDrag);
    };
  }, []);

  // Global keyboard shortcuts (when not typing in inputs, textareas, or math-fields)
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const root = shellRef.current;
      lastPointerInsideRef.current = Boolean(root && e.target instanceof Node && root.contains(e.target));
    };
    document.addEventListener("pointerdown", onPointerDown, true);

    const isInScope = (e: KeyboardEvent): boolean => {
      if (keyboardScopeRef.current === "window") return true;
      const root = shellRef.current;
      if (!root) return false;
      if (e.target instanceof Node && e.target !== document.body && root.contains(e.target)) {
        return true;
      }
      const active = document.activeElement;
      if (active && active !== document.body) return root.contains(active);
      return lastPointerInsideRef.current;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const state = useLightspearStore.getState();
      if (state.status !== "ready") return;
      if (!isInScope(e)) return;
      if (isEditableEvent(e)) return;
      // Keys pressed on the host's own controls belong to the host.
      if (e.target instanceof Element && e.target.closest(".ls-host-slot")) return;
      const readOnlyNow = readOnlyRef.current;

      const mod = e.metaKey || e.ctrlKey;
      if (mod) {
        if (e.altKey || readOnlyNow) return;
        const lower = e.key.toLowerCase();
        if (lower === "z") {
          e.preventDefault();
          if (e.shiftKey) {
            void state.redo();
          } else {
            void state.undo();
          }
          return;
        }
        if (lower === "y" && !e.shiftKey) {
          e.preventDefault();
          void state.redo();
        }
        return;
      }

      if (e.altKey) return;

      if (e.key === "Escape") {
        if (state.activeMode !== EuclidianMode.MOVE) {
          e.preventDefault();
          void state.setMode(EuclidianMode.MOVE);
        }
        return;
      }

      if (e.key.length !== 1) return;
      if (readOnlyNow) return;
      if (state.activeRowId !== null) {
        // MathLive lazily initializes its Shadow DOM focus sink (~60ms on first click).
        // If a user starts typing immediately after clicking a row before `focusin` settles,
        // forward the printable character straight into the active <math-field> so zero keys are dropped.
        const activeMf = document.querySelector<HTMLElement & { executeCommand?: (cmd: unknown) => void }>(
          ".ls-math-row--active math-field",
        );
        if (activeMf && document.activeElement !== activeMf) {
          e.preventDefault();
          activeMf.focus();
          activeMf.executeCommand?.(["insert", e.key]);
        }
        return;
      }
      if (
        (e.target instanceof HTMLElement && e.target.closest(".ls-sidebar, .ls-header")) ||
        (document.activeElement instanceof HTMLElement &&
          document.activeElement.closest(".ls-sidebar, .ls-header"))
      ) {
        return;
      }
      const tool = findToolByShortcut(e.key);
      if (tool) {
        e.preventDefault();
        void state.setMode(tool.mode);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);

  return (
    <LightspearWorkbenchUiContext.Provider value={uiOptions}>
    <div
      ref={shellRef}
      className="ls-shell"
      data-readonly={readOnly ? "true" : undefined}
      data-header={showHeader ? "true" : "false"}
    >
      {!readOnly && (
      <input
        ref={fileInputRef}
        type="file"
        accept=".ggb,.ggt,.xml"
        className="ls-sr-only-input"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileInputChange}
      />
      )}

      {showHeader && (
      <WorkbenchHeader
        locale={locale}
        onLocaleChange={handleLocaleChange}
        onImportFile={triggerFilePicker}
        onExportGgb={downloadGgb}
        showExamples={showExamples}
        showLocaleSwitcher={showLocaleSwitcher}
        readOnly={readOnly}
      />
      )}

      <div
        ref={workspaceRef}
        className="ls-workspace"
        data-dock={dock}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <WorkbenchSidebar ref={sidebarRef} />

        <main ref={stageRef} className="ls-stage">
          {!readOnly && <GeometryToolbar />}

          <div className="ls-canvas-wrap">
            <CanvasHost
              assetBaseUrl={assetBaseUrl}
              initialSceneRef={initialSceneRef}
              onReadyRef={onReadyRef}
              onErrorRef={onErrorRef}
              onProgressRef={onProgressRef}
              readOnlyRef={readOnlyRef}
              signalRef={signalRef}
              prewarmCas={prewarmCas}
              runtimeTimeoutMs={runtimeTimeoutMs}
              appletTimeoutMs={appletTimeoutMs}
              maxRuntimeRetries={maxRuntimeRetries}
              exposeGlobalController={exposeGlobalController}
            />
            <ExpandSidebarButton ref={expandBtnRef} />
            {!hideLoadingOverlay && <CanvasStatusOverlay />}
            <ImportErrorToast />
            <CanvasFloatingControls
              onImportFile={triggerFilePicker}
              onExportGgb={downloadGgb}
              onExportPng={downloadPng}
            />
            <ActiveToolHintPill />
            {onCanvasOverlay && <div ref={canvasOverlaySlotRef} className="ls-host-slot ls-canvas-overlay-slot" />}
          </div>
          {onCanvasFooter && <div ref={canvasFooterSlotRef} className="ls-host-slot ls-canvas-footer-slot" />}
        </main>

        {isDragOver && !readOnly && (
          <div className="ls-drop-overlay" aria-live="polite">
            <div className="ls-drop-overlay-card">
              <span className="ls-drop-overlay-icon" aria-hidden="true">
                <Upload size={22} />
              </span>
              <span className="ls-drop-overlay-text">{LL.settings.dropFileHint()}</span>
            </div>
          </div>
        )}
      </div>
    </div>
    </LightspearWorkbenchUiContext.Provider>
  );
}
