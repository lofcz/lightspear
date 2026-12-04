import React, { useCallback, useEffect, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  CornerDownLeft,
  Download,
  Globe,
  Home,
  Keyboard,
  Minus,
  Plus,
  Redo2,
  Settings,
  Trash2,
  Undo2,
  Wrench,
} from "lucide-react";
import "mathlive";
import type { MathfieldElement } from "mathlive";
import { EuclidianMode } from "../engine/types";
import { mountLightspear } from "../embed";
import type {
  LightspearBridgeEvent,
  LightspearController,
  LightspearObjectPatch,
  LightspearSceneSnapshot,
  LightspearViewBounds,
} from "../bridge/types";
import { useI18nContext } from "../i18n/i18n-react";
import { SUPPORTED_LOCALES, type Locales } from "../i18n/locale";
import {
  DEMO_PRESETS,
  findToolByMode,
  findToolByShortcut,
  type DemoPresetId,
} from "./toolsCatalog";
import { MathRow } from "./MathRow";
import { GeometryToolbar } from "./components/GeometryToolbar";
import { GraphSettingsPopover } from "./components/GraphSettingsPopover";

export interface LightspearWorkbenchProps {
  assetBaseUrl?: string;
  locale: Locales;
  onLocaleChange: (locale: Locales) => void;
}

const DEFAULT_BOUNDS: LightspearViewBounds = {
  xmin: -10,
  xmax: 10,
  ymin: -6,
  ymax: 6,
};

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

export function LightspearWorkbench({
  assetBaseUrl = "/engine/webSimple",
  locale,
  onLocaleChange,
}: LightspearWorkbenchProps) {
  const { LL, setLocale: setI18nLocale } = useI18nContext();

  useEffect(() => {
    setI18nLocale(locale);
  }, [locale, setI18nLocale]);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LightspearController | null>(null);
  const newInputRef = useRef<MathfieldElement | null>(null);
  const newRowRef = useRef<HTMLDivElement | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scene, setScene] = useState<LightspearSceneSnapshot | null>(null);
  const [activeMode, setActiveMode] = useState<number>(EuclidianMode.MOVE);

  // Header & sidebar UI state
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<DemoPresetId | null>("quadratic");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [editListMode, setEditListMode] = useState(false);
  const [activeRowName, setActiveRowName] = useState<string | null>(null);
  const [newRowFocused, setNewRowFocused] = useState(false);
  const [newRowEmpty, setNewRowEmpty] = useState(true);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [keypadOpen, setKeypadOpen] = useState(false);

  const refreshScene = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const snap = ctrl.getState();
    setScene(snap);
    setActiveMode(snap.mode);
  }, []);

  // Mount math engine & load default Quadratic Explorer preset
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let cancelled = false;
    let unsub: (() => void) | null = null;

    setStatus("loading");
    setErrorMessage(null);

    void mountLightspear(el, {
      assetBaseUrl,
      showAxes: true,
      showGrid: true,
    })
      .then(async ({ controller }) => {
        if (cancelled) {
          controller.destroy();
          return;
        }
        controllerRef.current = controller;
        // Expose controller silently on window for host integration & E2E automation
        (window as unknown as Record<string, unknown>).__lightspear = controller;

        unsub = controller.subscribe((ev: LightspearBridgeEvent) => {
          if (ev.type === "modeChanged" && ev.mode !== undefined) {
            setActiveMode(ev.mode);
          } else if (
            ev.type === "sceneChanged" ||
            ev.type === "objectAdded" ||
            ev.type === "objectRemoved" ||
            ev.type === "objectUpdated" ||
            ev.type === "objectRenamed"
          ) {
            const snap = controller.getState();
            setScene(snap);
            setActiveMode(snap.mode);
          }
        });

        setStatus("ready");

        await controller.executeBatch(DEMO_PRESETS[0].commands, { atomic: true });
        if (!cancelled) {
          const snap = controller.getState();
          setScene(snap);
          setActiveMode(snap.mode);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
      unsub?.();
      controllerRef.current?.destroy();
      controllerRef.current = null;
      delete (window as unknown as Record<string, unknown>).__lightspear;
    };
  }, [assetBaseUrl]);

  // Keep newRowEmpty synced reliably with MathLive's native DOM input event
  useEffect(() => {
    const mf = newInputRef.current;
    if (!mf) return;

    const handleInput = () => {
      const value = mf.getValue("latex-without-placeholders").trim();
      setNewRowEmpty(value.length === 0);
      setEvalError(null);
    };

    mf.addEventListener("input", handleInput);
    return () => {
      mf.removeEventListener("input", handleInput);
    };
  }, [sidebarCollapsed]);

  // Sync keypad state with MathLive virtual keyboard visibility changes
  useEffect(() => {
    const kbd = window.mathVirtualKeyboard;
    if (!kbd) return;

    const handleGeometryChange = () => {
      setKeypadOpen(Boolean(kbd.visible));
    };

    kbd.addEventListener("geometrychange", handleGeometryChange);
    return () => {
      kbd.removeEventListener("geometrychange", handleGeometryChange);
    };
  }, []);

  const handleSelectTool = useCallback(async (mode: number) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    setActiveMode(mode);
    await ctrl.tools.setMode(mode, { source: "ui" });
  }, []);

  // Global keyboard shortcuts for geometry tools (when not typing in inputs or math-fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== "ready") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;

      if (e.key === "Escape") {
        e.preventDefault();
        void handleSelectTool(EuclidianMode.MOVE);
        return;
      }

      if (e.key.length !== 1) return;
      const tool = findToolByShortcut(e.key);
      if (tool) {
        e.preventDefault();
        void handleSelectTool(tool.mode);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status, handleSelectTool]);

  const handleAddExpression = useCallback(async () => {
    const ctrl = controllerRef.current;
    const mf = newInputRef.current;
    if (!ctrl || !mf) return;
    const latex = mf.getValue("latex-without-placeholders").trim();
    if (!latex) return;
    setEvalError(null);
    const res = await ctrl.objects.evalLatex(latex, { source: "ui" });
    if (!res.ok) {
      setEvalError(res.errors?.[0]?.message ?? LL.sidebar.evalError());
      return;
    }
    mf.value = "";
    setNewRowEmpty(true);
    refreshScene();
  }, [LL, refreshScene]);

  const handleFocusNewRow = useCallback(() => {
    setActiveRowName(null);
    setNewRowFocused(true);
    newRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    newInputRef.current?.focus();
  }, []);

  const handleLoadPreset = useCallback(
    async (presetId: DemoPresetId) => {
      const ctrl = controllerRef.current;
      const preset = DEMO_PRESETS.find((p) => p.id === presetId);
      if (!ctrl || !preset) return;
      setEvalError(null);
      setEditListMode(false);
      setActiveRowName(null);
      setActivePresetId(presetId);
      setCustomTitle(null);
      await ctrl.executeBatch(preset.commands, { atomic: true });
      refreshScene();
    },
    [refreshScene],
  );

  const handleDeleteAll = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    await ctrl.scene.clear();
    setActiveRowName(null);
    setEditListMode(false);
    refreshScene();
  }, [refreshScene]);

  const handleZoom = useCallback(
    async (factor: number) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      await ctrl.objects.eval(`ZoomIn(${factor})`, { source: "ui", commit: false });
      refreshScene();
    },
    [refreshScene],
  );

  const handleResetView = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    await ctrl.view.reset({ source: "ui" });
    refreshScene();
  }, [refreshScene]);

  const handleDownloadGgb = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const res = await ctrl.io.exportGgb();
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
  }, []);

  const handleDownloadPng = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const res = await ctrl.view.screenshot({ scale: 2, transparent: false });
    if (!res.ok || !res.data?.dataUrl) return;
    const a = document.createElement("a");
    a.href = res.data.dataUrl;
    a.download = "lightspear-graph.png";
    a.click();
  }, []);

  const handleToggleKeypad = useCallback(() => {
    const kbd = window.mathVirtualKeyboard;
    if (!kbd) return;
    if (kbd.visible) {
      kbd.hide();
      setKeypadOpen(false);
    } else {
      if (!document.activeElement || document.activeElement.tagName !== "MATH-FIELD") {
        newInputRef.current?.focus();
      }
      kbd.show();
      setKeypadOpen(true);
    }
  }, []);

  const displayedTitle =
    customTitle !== null
      ? customTitle
      : activePresetId && activePresetId !== "blank"
        ? LL.presets[activePresetId].title()
        : LL.app.untitledGraph();

  const activeTool = findToolByMode(activeMode);
  const objects = scene?.objects ?? [];
  const gridVisible = scene?.gridVisible ?? true;
  const axesVisible = scene?.axesVisible ?? { x: true, y: true };
  const bounds = scene?.bounds ?? DEFAULT_BOUNDS;
  const isReady = status === "ready";

  return (
    <div className="ls-shell">
      {/* Slim Dark Desmos-Style Header */}
      <header className="ls-header">
        <div className="ls-header-left">
          <span className="ls-brand-mark" aria-hidden="true">
            LS
          </span>

          <input
            type="text"
            className="ls-title-input"
            value={displayedTitle}
            placeholder={LL.app.untitledGraph()}
            aria-label={LL.app.untitledGraph()}
            onChange={(e) => setCustomTitle(e.target.value)}
            onBlur={() => {
              if (customTitle !== null && customTitle.trim() === "") {
                setCustomTitle(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") {
                e.currentTarget.blur();
              }
            }}
          />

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
        </div>

        <div className="ls-header-right">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="ls-header-btn"
                aria-label={LL.app.language()}
              >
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

          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button
                type="button"
                className="ls-header-btn ls-header-icon-btn"
                aria-label={LL.settings.exportGgb()}
                disabled={!isReady}
                onClick={() => void handleDownloadGgb()}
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

      {/* Main Split Workspace */}
      <div className="ls-workspace">
        {/* Collapsible Left Expression Sidebar */}
        {!sidebarCollapsed && (
          <aside className="ls-sidebar">
            <div className="ls-sidebar-toolbar">
              <div className="ls-sidebar-toolbar-group">
                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      className="ls-sb-btn"
                      aria-label={LL.sidebar.addExpression()}
                      disabled={!isReady}
                      onClick={handleFocusNewRow}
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
                      onClick={() =>
                        void controllerRef.current?.history.undo().then(refreshScene)
                      }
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
                      onClick={() =>
                        void controllerRef.current?.history.redo().then(refreshScene)
                      }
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

              <div className="ls-sidebar-toolbar-group">
                {editListMode && objects.length > 0 && (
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

                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      className={`ls-sb-btn ${editListMode ? "active" : ""}`}
                      aria-label={editListMode ? LL.sidebar.doneEditing() : LL.sidebar.editList()}
                      aria-pressed={editListMode}
                      disabled={!isReady}
                      onClick={() => setEditListMode((v) => !v)}
                    >
                      {editListMode ? (
                        <span>{LL.sidebar.doneEditing()}</span>
                      ) : (
                        <Settings size={15} />
                      )}
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
                      {editListMode ? LL.sidebar.doneEditing() : LL.sidebar.editList()}
                      <Tooltip.Arrow className="ls-tooltip-arrow" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>

                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      className="ls-sb-btn"
                      aria-label={LL.sidebar.hideList()}
                      onClick={() => setSidebarCollapsed(true)}
                    >
                      <ChevronsLeft size={16} />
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

            <div className="ls-expr-scroll">
              <div className="ls-expr-list">
                {objects.map((obj, idx) => (
                  <MathRow
                    key={obj.name}
                    index={idx}
                    object={obj}
                    active={activeRowName === obj.name}
                    editListMode={editListMode}
                    onFocusRow={() => {
                      setActiveRowName(obj.name);
                      setNewRowFocused(false);
                    }}
                    onEvalLatex={async (_name, latex) => {
                      const ctrl = controllerRef.current;
                      if (!ctrl) return;
                      const res = await ctrl.objects.evalLatex(latex, { source: "ui" });
                      if (!res.ok) {
                        setEvalError(res.errors?.[0]?.message ?? LL.sidebar.evalError());
                      } else {
                        setEvalError(null);
                      }
                      refreshScene();
                    }}
                    onUpdate={async (name, patch: LightspearObjectPatch) => {
                      await controllerRef.current?.objects.update(name, patch, { source: "ui" });
                      refreshScene();
                    }}
                    onSliderChange={async (name, value) => {
                      await controllerRef.current?.objects.update(
                        name,
                        { value },
                        { source: "ui", commit: false },
                      );
                      refreshScene();
                    }}
                    onSliderBoundsChange={async (name, sliderBounds) => {
                      await controllerRef.current?.sliders.update(
                        { name, ...sliderBounds },
                        { source: "ui" },
                      );
                      refreshScene();
                    }}
                    onToggleAnimate={async (name, animating) => {
                      await controllerRef.current?.sliders.animate(name, animating, 1, {
                        source: "ui",
                      });
                      refreshScene();
                    }}
                    onDelete={async (name) => {
                      await controllerRef.current?.objects.delete(name, { source: "ui" });
                      setActiveRowName((prev) => (prev === name ? null : prev));
                      refreshScene();
                    }}
                  />
                ))}

                {/* Trailing Empty New-Expression Row (HTML overlay placeholder, never MathLive placeholder) */}
                <div
                  ref={newRowRef}
                  className={`ls-math-row ls-expr-row ls-expr-new ${
                    newRowFocused ? "ls-math-row--active ls-expr-active" : ""
                  }`}
                  onClick={() => {
                    setActiveRowName(null);
                    setNewRowFocused(true);
                    newInputRef.current?.focus();
                  }}
                >
                  <div className="ls-math-gutter ls-expr-gutter">
                    <span className="ls-math-index">{objects.length + 1}</span>
                  </div>

                  <div className="ls-expr-new-body">
                    {!newRowFocused && newRowEmpty && (
                      <span className="ls-expr-placeholder" aria-hidden="true">
                        {LL.sidebar.expressionPlaceholder()}
                      </span>
                    )}

                    <math-field
                      ref={newInputRef}
                      className="ls-mathfield"
                      aria-label={LL.sidebar.expressionPlaceholder()}
                      onFocus={() => {
                        setActiveRowName(null);
                        setNewRowFocused(true);
                      }}
                      onBlur={() => {
                        setNewRowFocused(false);
                        const val = newInputRef.current
                          ?.getValue("latex-without-placeholders")
                          .trim();
                        setNewRowEmpty(!val);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddExpression();
                        } else if (e.key === "Escape") {
                          e.currentTarget.blur();
                        }
                      }}
                    />

                    {evalError && (
                      <Tooltip.Root>
                        <Tooltip.Trigger asChild>
                          <button
                            type="button"
                            className="ls-expr-error-badge"
                            aria-label={evalError}
                            onClick={(e) => {
                              e.stopPropagation();
                              newInputRef.current?.focus();
                            }}
                          >
                            <AlertCircle size={14} />
                          </button>
                        </Tooltip.Trigger>
                        <Tooltip.Portal>
                          <Tooltip.Content className="ls-tooltip" side="right" sideOffset={6}>
                            {evalError}
                            <Tooltip.Arrow className="ls-tooltip-arrow" />
                          </Tooltip.Content>
                        </Tooltip.Portal>
                      </Tooltip.Root>
                    )}

                    {newRowFocused && !newRowEmpty && !evalError && (
                      <button
                        type="button"
                        className="ls-expr-return-btn"
                        aria-label={LL.sidebar.addExpression()}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleAddExpression();
                        }}
                      >
                        <CornerDownLeft size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom-Left Desmos Virtual Keypad Toggle */}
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
          </aside>
        )}

        {/* Main Interactive Canvas Stage */}
        <main className="ls-stage">
          <GeometryToolbar
            activeMode={activeMode}
            onSelectMode={(mode) => void handleSelectTool(mode)}
            disabled={!isReady}
          />

          <div className="ls-canvas-wrap">
            <div
              ref={hostRef}
              className="ls-canvas-host"
              style={{ cursor: activeTool?.cursor ?? "default" }}
            />

            {/* Floating Expand Sidebar Button when collapsed */}
            {sidebarCollapsed && (
              <Tooltip.Root>
                <Tooltip.Trigger asChild>
                  <button
                    type="button"
                    className="ls-expand-sidebar-btn"
                    aria-label={LL.sidebar.showList()}
                    onClick={() => setSidebarCollapsed(false)}
                  >
                    <ChevronsRight size={17} />
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content className="ls-tooltip" side="right" sideOffset={6}>
                    {LL.sidebar.showList()}
                    <Tooltip.Arrow className="ls-tooltip-arrow" />
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            )}

            {/* Loading / Error Overlays */}
            {status === "loading" && (
              <div className="ls-overlay" role="status" aria-live="polite">
                <span className="ls-spinner" aria-hidden="true" />
                <span>{LL.app.loadingEngine()}</span>
              </div>
            )}

            {status === "error" && (
              <div className="ls-overlay ls-overlay-error" role="alert">
                <strong>{LL.app.engineErrorTitle()}</strong>
                {errorMessage && <p>{errorMessage}</p>}
              </div>
            )}

            {/* Top-Right Desmos Floating Control Stack */}
            <div className="ls-canvas-controls">
              <GraphSettingsPopover
                gridVisible={gridVisible}
                axesVisible={axesVisible}
                bounds={bounds}
                onToggleGrid={(visible) => {
                  void controllerRef.current?.view
                    .setGrid(visible, { source: "ui" })
                    .then(refreshScene);
                }}
                onToggleAxes={(x, y) => {
                  void controllerRef.current?.view
                    .setAxes(x, y, { source: "ui" })
                    .then(refreshScene);
                }}
                onChangeBounds={(nextBounds) => {
                  void controllerRef.current?.view
                    .setBounds(nextBounds, { source: "ui" })
                    .then(refreshScene);
                }}
                onResetView={() => void handleResetView()}
                onExportGgb={() => void handleDownloadGgb()}
                onExportPng={() => void handleDownloadPng()}
              >
                <button
                  type="button"
                  className="ls-float-btn"
                  title={LL.settings.title()}
                  aria-label={LL.settings.title()}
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
                      onClick={() => void handleZoom(1.25)}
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
                      onClick={() => void handleZoom(0.8)}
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
                    aria-label={LL.settings.resetView()}
                    disabled={!isReady}
                    onClick={() => void handleResetView()}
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

            {/* Bottom-Center Floating Active Tool Hint Pill (hidden in default Move mode) */}
            {isReady && activeMode !== EuclidianMode.MOVE && activeTool && (
              <div className="ls-tool-hint-pill" role="status" aria-live="polite">
                <activeTool.Glyph active size={16} />
                <span className="ls-tool-hint-label">
                  {LL.tools[activeTool.i18nKey].label()}
                </span>
                <span className="ls-tool-hint-sep" aria-hidden="true">
                  ·
                </span>
                <span className="ls-tool-hint-text">
                  {LL.tools[activeTool.i18nKey].hint()}
                </span>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
