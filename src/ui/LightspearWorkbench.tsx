import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  Camera,
  Circle,
  CircleDot,
  Compass,
  CornerDownRight,
  Crosshair,
  Download,
  Equal,
  FlipHorizontal,
  FunctionSquare,
  GitCommitHorizontal,
  Grid,
  Home,
  Minus,
  MousePointer,
  MoveUpRight,
  Pentagon,
  Plus,
  Redo2,
  Ruler,
  Shapes,
  Slash,
  Split,
  Square,
  Trash2,
  TriangleRight,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import "mathlive";
import type { MathfieldElement } from "mathlive";
import { mountLightspear } from "../embed";
import type {
  LightspearAgentCommand,
  LightspearBridgeEvent,
  LightspearController,
  LightspearSceneSnapshot,
} from "../bridge/types";
import {
  DEMO_PRESETS,
  GEOMETRY_TOOLS,
  TOOL_GROUPS,
  type GeometryToolDef,
} from "./toolsCatalog";
import { MathRow } from "./MathRow";

type SidebarTab = "algebra" | "tools" | "agent";

const DEFAULT_AGENT_BATCH = JSON.stringify(
  [
    { type: "objects.eval", payload: { command: "P = (2, 1)" } },
    { type: "objects.eval", payload: { command: "Q = (-2, 2)" } },
    { type: "objects.eval", payload: { command: "seg = Segment(P, Q)" } },
    { type: "objects.update", payload: { name: "seg", patch: { color: "#9333ea", lineThickness: 4 } } },
  ],
  null,
  2,
);

function ToolIcon({ name }: { name: GeometryToolDef["icon"] }) {
  const props = { size: 16, strokeWidth: 2 };
  switch (name) {
    case "mouse-pointer":
      return <MousePointer {...props} />;
    case "circle-dot":
      return <CircleDot {...props} />;
    case "minus":
      return <Minus {...props} />;
    case "slash":
      return <Slash {...props} />;
    case "move-up-right":
      return <MoveUpRight {...props} />;
    case "arrow-up-right":
      return <ArrowUpRight {...props} />;
    case "pentagon":
      return <Pentagon {...props} />;
    case "circle":
      return <Circle {...props} />;
    case "compass":
      return <Compass {...props} />;
    case "crosshair":
      return <Crosshair {...props} />;
    case "git-commit-horizontal":
      return <GitCommitHorizontal {...props} />;
    case "corner-down-right":
      return <CornerDownRight {...props} />;
    case "equal":
      return <Equal {...props} />;
    case "split":
      return <Split {...props} />;
    case "triangle-right":
      return <TriangleRight {...props} />;
    case "ruler":
      return <Ruler {...props} />;
    case "square":
      return <Square {...props} />;
    case "flip-horizontal":
      return <FlipHorizontal {...props} />;
    case "trash-2":
      return <Trash2 {...props} />;
  }
}

export function LightspearWorkbench({ assetBaseUrl = "/engine/webSimple" }: { assetBaseUrl?: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LightspearController | null>(null);
  const newInputRef = useRef<MathfieldElement | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<SidebarTab>("algebra");
  const [scene, setScene] = useState<LightspearSceneSnapshot | null>(null);
  const [activeMode, setActiveMode] = useState<number>(0);
  const [gridOn, setGridOn] = useState(true);
  const [axesOn, setAxesOn] = useState(true);
  const [evalError, setEvalError] = useState<string | null>(null);

  // Agent tab state
  const [agentJson, setAgentJson] = useState(DEFAULT_AGENT_BATCH);
  const [agentOutput, setAgentOutput] = useState<string>("");
  const [dryRun, setDryRun] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [eventLog, setEventLog] = useState<string[]>([]);

  const refreshScene = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const snap = ctrl.getState();
    setScene(snap);
    setActiveMode(snap.mode);
    setGridOn(snap.gridVisible);
  }, []);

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
        // Expose controller on window for browser automation & debugging
        (window as unknown as Record<string, unknown>).__lightspear = controller;

        unsub = controller.subscribe((ev: LightspearBridgeEvent) => {
          setEventLog((prev) => [
            `${new Date().toLocaleTimeString()} ${ev.type}${ev.objectName ? ` (${ev.objectName})` : ""}${ev.mode !== undefined ? ` mode=${ev.mode}` : ""}`,
            ...prev.slice(0, 29),
          ]);
          if (ev.type === "modeChanged" && ev.mode !== undefined) {
            setActiveMode(ev.mode);
          } else if (
            ev.type === "sceneChanged" ||
            ev.type === "objectAdded" ||
            ev.type === "objectRemoved" ||
            ev.type === "objectUpdated" ||
            ev.type === "objectRenamed"
          ) {
            setScene(controller.getState());
          }
        });

        setStatus("ready");

        // Load initial Quadratic Explorer demo
        await controller.executeBatch(DEMO_PRESETS[0].commands, { atomic: true });
        setScene(controller.getState());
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

  const handleAddExpression = async () => {
    const ctrl = controllerRef.current;
    const mf = newInputRef.current;
    if (!ctrl || !mf) return;
    const latex = mf.getValue("latex-without-placeholders").trim();
    if (!latex) return;
    setEvalError(null);
    const res = await ctrl.objects.evalLatex(latex, { source: "ui" });
    if (!res.ok) {
      setEvalError(res.errors?.[0]?.message ?? "Could not evaluate expression");
      return;
    }
    mf.value = "";
    refreshScene();
  };

  const handleSelectTool = async (mode: number) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    await ctrl.tools.setMode(mode, { source: "ui" });
    setActiveMode(mode);
  };

  const handleLoadPreset = async (presetId: string) => {
    const ctrl = controllerRef.current;
    const preset = DEMO_PRESETS.find((p) => p.id === presetId);
    if (!ctrl || !preset) return;
    setEvalError(null);
    await ctrl.executeBatch(preset.commands, { atomic: true });
    refreshScene();
  };

  const handleZoom = async (factor: number) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    // Zoom around origin / current view via ZoomIn command
    await ctrl.objects.eval(`ZoomIn(${factor})`, { source: "ui", commit: false });
  };

  const handleRunAgentJson = async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    try {
      const parsed = JSON.parse(agentJson) as LightspearAgentCommand | LightspearAgentCommand[];
      const result = Array.isArray(parsed)
        ? await ctrl.executeBatch(parsed, { atomic: true, dryRun })
        : await ctrl.execute({ ...parsed, meta: { ...parsed.meta, dryRun, source: "agent" } });
      setAgentOutput(JSON.stringify(result, null, 2));
      refreshScene();
    } catch (err) {
      setAgentOutput(`JSON parse error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCaptureScreenshot = async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const res = await ctrl.view.screenshot({ scale: 1.5, transparent: false });
    if (res.ok && res.data) {
      setScreenshotUrl(res.data.dataUrl);
    }
  };

  const handleDownloadGgb = async () => {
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
  };

  const activeTool = GEOMETRY_TOOLS.find((t) => t.mode === activeMode);

  return (
    <div className="ls-shell">
      <header className="ls-header">
        <div className="ls-brand">
          <span className="ls-brand-mark">LS</span>
          <span className="ls-brand-name">Lightspear</span>
          <span className="ls-badge">EUPL 1.2 Clean-Room</span>
        </div>

        <div className="ls-presets">
          {DEMO_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ls-preset-btn"
              title={p.subtitle}
              onClick={() => void handleLoadPreset(p.id)}
            >
              {p.title}
            </button>
          ))}
        </div>

        <div className="ls-header-actions">
          <button
            type="button"
            className="ls-hdr-btn"
            title="Undo"
            onClick={() => void controllerRef.current?.history.undo().then(refreshScene)}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="ls-hdr-btn"
            title="Redo"
            onClick={() => void controllerRef.current?.history.redo().then(refreshScene)}
          >
            <Redo2 size={15} />
          </button>
          <button
            type="button"
            className="ls-hdr-btn"
            title="Export .ggb"
            onClick={() => void handleDownloadGgb()}
          >
            <Download size={15} />
            <span>.ggb</span>
          </button>
        </div>
      </header>

      <div className="ls-workspace">
        <aside className="ls-sidebar">
          <nav className="ls-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "algebra"}
              className={`ls-tab ${tab === "algebra" ? "active" : ""}`}
              onClick={() => setTab("algebra")}
            >
              <FunctionSquare size={15} />
              <span>Algebra</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "tools"}
              className={`ls-tab ${tab === "tools" ? "active" : ""}`}
              onClick={() => setTab("tools")}
            >
              <Shapes size={15} />
              <span>Tools</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "agent"}
              className={`ls-tab ${tab === "agent" ? "active" : ""}`}
              onClick={() => setTab("agent")}
            >
              <Bot size={15} />
              <span>Agent Bridge</span>
            </button>
          </nav>

          {tab === "algebra" && (
            <div className="ls-panel">
              <div className="ls-expr-list">
                {(scene?.objects ?? []).map((obj, idx) => (
                  <MathRow
                    key={obj.name}
                    index={idx}
                    object={obj}
                    onEvalLatex={async (_name, latex) => {
                      const ctrl = controllerRef.current;
                      if (!ctrl) return;
                      const r = await ctrl.objects.evalLatex(latex, { source: "ui" });
                      if (!r.ok) setEvalError(r.errors?.[0]?.message ?? "Evaluation failed");
                      else setEvalError(null);
                      refreshScene();
                    }}
                    onToggleVisible={async (name, visible) => {
                      await controllerRef.current?.objects.update(name, { visible }, { source: "ui" });
                      refreshScene();
                    }}
                    onChangeColor={async (name, color) => {
                      await controllerRef.current?.objects.update(name, { color }, { source: "ui" });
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
                    onToggleAnimate={async (name, animating) => {
                      await controllerRef.current?.sliders.animate(name, animating, 1, { source: "ui" });
                      refreshScene();
                    }}
                    onDelete={async (name) => {
                      await controllerRef.current?.objects.delete(name, { source: "ui" });
                      refreshScene();
                    }}
                  />
                ))}

                <div className="ls-expr-row ls-expr-new">
                  <div className="ls-expr-gutter">
                    <Plus size={14} />
                  </div>
                  <div className="ls-expr-body">
                    <div className="ls-expr-top">
                      <math-field
                        ref={newInputRef}
                        className="ls-mathfield"
                        placeholder="Input expression, e.g. g(x) = sin(x) or Circle((0,0), 3)"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddExpression();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="ls-add-btn"
                        onClick={() => void handleAddExpression()}
                      >
                        Add
                      </button>
                    </div>
                    {evalError && <div className="ls-error-inline">{evalError}</div>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "tools" && (
            <div className="ls-panel ls-tools-panel">
              {TOOL_GROUPS.map((group) => (
                <section key={group.id} className="ls-tool-group">
                  <h4>{group.label}</h4>
                  <div className="ls-tool-grid">
                    {GEOMETRY_TOOLS.filter((t) => t.group === group.id).map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        className={`ls-tool-btn ${activeMode === tool.mode ? "active" : ""}`}
                        title={tool.hint}
                        onClick={() => void handleSelectTool(tool.mode)}
                      >
                        <ToolIcon name={tool.icon} />
                        <span>{tool.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {tab === "agent" && (
            <div className="ls-panel ls-agent-panel">
              <div className="ls-agent-toolbar">
                <button type="button" className="ls-primary-btn" onClick={() => void handleRunAgentJson()}>
                  Run Batch
                </button>
                <button
                  type="button"
                  className="ls-secondary-btn"
                  onClick={async () => {
                    const res = await controllerRef.current?.scene.get();
                    setAgentOutput(JSON.stringify(res, null, 2));
                  }}
                >
                  scene.get
                </button>
                <button type="button" className="ls-secondary-btn" onClick={() => void handleCaptureScreenshot()}>
                  <Camera size={13} />
                  <span>Shot</span>
                </button>
                <label className="ls-checkbox">
                  <input
                    type="checkbox"
                    checked={dryRun}
                    onChange={(e) => setDryRun(e.target.checked)}
                  />
                  <span>dryRun</span>
                </label>
              </div>

              <textarea
                className="ls-json-editor"
                value={agentJson}
                onChange={(e) => setAgentJson(e.target.value)}
                rows={9}
                spellCheck={false}
              />

              {screenshotUrl && (
                <div className="ls-shot-preview">
                  <img src={screenshotUrl} alt="Canvas screenshot" />
                </div>
              )}

              {agentOutput && <pre className="ls-json-output">{agentOutput}</pre>}

              <div className="ls-event-log">
                <h5>Bridge Events</h5>
                {eventLog.length === 0 ? (
                  <p className="ls-muted">Interact with the canvas or run a command.</p>
                ) : (
                  <ul>
                    {eventLog.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </aside>

        <main className="ls-stage">
          <div ref={hostRef} className="ls-canvas-host" />

          {status === "loading" && (
            <div className="ls-overlay">Loading clean-room EUPL math engine…</div>
          )}
          {status === "error" && (
            <div className="ls-overlay ls-overlay-error">
              <strong>Engine failed to boot:</strong>
              <p>{errorMessage}</p>
            </div>
          )}

          {activeTool && status === "ready" && (
            <div className="ls-mode-pill">
              <ToolIcon name={activeTool.icon} />
              <strong>{activeTool.label}</strong>
              <span>{activeTool.hint}</span>
            </div>
          )}

          <div className="ls-floating-controls">
            <button type="button" title="Zoom in" onClick={() => void handleZoom(1.25)}>
              <ZoomIn size={16} />
            </button>
            <button type="button" title="Zoom out" onClick={() => void handleZoom(0.8)}>
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              title="Reset viewport"
              onClick={() => void controllerRef.current?.view.reset().then(refreshScene)}
            >
              <Home size={16} />
            </button>
            <button
              type="button"
              className={gridOn ? "active" : ""}
              title="Toggle grid"
              onClick={async () => {
                const next = !gridOn;
                setGridOn(next);
                await controllerRef.current?.view.setGrid(next);
              }}
            >
              <Grid size={16} />
            </button>
            <button
              type="button"
              className={axesOn ? "active" : ""}
              title="Toggle axes"
              onClick={async () => {
                const next = !axesOn;
                setAxesOn(next);
                await controllerRef.current?.view.setAxes(next, next);
              }}
            >
              <Crosshair size={16} />
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
