import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { useShallow } from "zustand/react/shallow";
import { EuclidianMode } from "../engine/types";
import type {
  LightspearAxesVisible,
  LightspearCommandResult,
  LightspearController,
  LightspearMacroTool,
  LightspearObjectPatch,
  LightspearSceneObject,
  LightspearSceneSnapshot,
  LightspearSliderUpdateParams,
  LightspearViewBounds,
} from "../bridge/types";
import type { DemoPresetId } from "../ui/toolsCatalog";

export type EngineStatus = "loading" | "ready" | "error";

export interface ExpressionRowItem {
  /** Stable React key so focus & cursor NEVER reset when a draft promotes to a live object */
  id: string;
  /** null = draft/empty/invalid row not yet in GeoGebra */
  objectName: string | null;
  /** Preserved LaTeX text while draft or holding an invalid edit */
  draftLatex: string;
  /** Non-null => shows Desmos warning triangle in left gutter */
  error: string | null;
}

export interface LightspearState {
  // Engine lifecycle
  controller: LightspearController | null;
  status: EngineStatus;
  errorMessage: string | null;

  // Normalized scene graph (fine-grained per-object subscriptions!)
  sceneVersion: number;
  objectOrder: string[];
  objectsByName: Record<string, LightspearSceneObject>;
  macros: LightspearMacroTool[];
  activeMode: number;
  bounds: LightspearViewBounds;
  gridVisible: boolean;
  axesVisible: LightspearAxesVisible;

  // Unified Desmos expression row list
  rows: ExpressionRowItem[];
  activeRowId: string | null;

  // UI state
  customTitle: string | null;
  activePresetId: DemoPresetId | null;
  sidebarCollapsed: boolean;
  editListMode: boolean;
  activeRowName: string | null;
  keypadOpen: boolean;
  evalError: string | null;
  importError: string | null;

  // Actions
  setLoading: () => void;
  setError: (message: string) => void;
  attachController: (controller: LightspearController) => void;
  detachController: () => void;

  /** Full snapshot sync (on preset load, import, clear, undo/redo, structural changes) */
  syncSnapshot: (snap: LightspearSceneSnapshot) => void;
  /** Coalesced RAF incremental sync for dirty object names only (zero full-XML reads!) */
  scheduleDirtySync: (names: string[]) => void;
  /** Fast 60fps slider drag (zero XML snapshot!) */
  setSliderValueFast: (name: string, value: number) => void;
  commitUndoPoint: () => void;

  // Unified Desmos row actions
  setActiveRowId: (rowId: string | null) => void;
  insertRowAfter: (afterRowId: string | null) => string;
  removeDraftRow: (rowId: string) => string | null;
  deleteRow: (rowId: string) => Promise<void>;
  setRowDraft: (rowId: string, latex: string) => void;
  clearRowError: (rowId: string) => void;
  evaluateRow: (rowId: string, latex: string) => Promise<boolean>;

  // Command dispatchers
  setMode: (mode: number) => Promise<void>;
  evalExpression: (latex: string, targetName?: string) => Promise<boolean>;
  updateObject: (name: string, patch: LightspearObjectPatch) => Promise<void>;
  updateSliderBounds: (params: LightspearSliderUpdateParams) => Promise<void>;
  toggleAnimate: (name: string, animating: boolean) => Promise<void>;
  deleteObject: (name: string) => Promise<void>;
  clearScene: () => Promise<void>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  setGridVisible: (visible: boolean) => Promise<void>;
  setAxesVisible: (x: boolean, y: boolean) => Promise<void>;
  setBounds: (bounds: LightspearViewBounds, lockAspect?: boolean) => Promise<void>;
  zoom: (factor: number) => Promise<void>;
  resetView: () => Promise<void>;
  fitObjects: () => Promise<void>;
  importFile: (
    file: File,
  ) => Promise<{
    ok: boolean;
    kind?: "ggb" | "ggt";
    error?: string;
    errorCode?: "unsupported" | "engine_not_ready" | "import_failed";
  }>;

  // UI setters
  setCustomTitle: (title: string | null) => void;
  setActivePresetId: (presetId: DemoPresetId | null) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setEditListMode: (edit: boolean) => void;
  toggleEditListMode: () => void;
  setActiveRowName: (name: string | null) => void;
  setKeypadOpen: (open: boolean) => void;
  setEvalError: (err: string | null) => void;
  setImportError: (err: string | null) => void;
}

const DEFAULT_BOUNDS: LightspearViewBounds = { xmin: -10, xmax: 10, ymin: -6, ymax: 6 };

let nextRowSeq = 1;

function nextRowId(): string {
  return `row_${nextRowSeq++}`;
}

function createDraftRow(): ExpressionRowItem {
  return {
    id: nextRowId(),
    objectName: null,
    draftLatex: "",
    error: null,
  };
}

function formatFastNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n) < 1e-12) return "0";
  const rounded = Number(n.toFixed(4));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function formatSliderDisplayValue(n: number, step?: number): string {
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) < 1e-12) return "0";
  // When continuous (no explicit step), display a clean 2-decimal readout like Desmos
  const decimals = step !== undefined && step > 0 ? Math.min(4, Math.max(0, Math.ceil(-Math.log10(step)))) : 2;
  const rounded = Number(n.toFixed(decimals));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function isEmptyDraftRow(row: ExpressionRowItem | undefined): boolean {
  return Boolean(
    row && row.objectName === null && row.draftLatex.trim() === "" && row.error === null,
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function extractFilenameStem(filename: string): string {
  return filename.replace(/\.(ggb|ggt|xml)$/i, "").trim();
}

function shallowEqualMacros(a: LightspearMacroTool[], b: LightspearMacroTool[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.index !== y.index ||
      x.mode !== y.mode ||
      x.cmdName !== y.cmdName ||
      x.toolName !== y.toolName ||
      x.toolHelp !== y.toolHelp ||
      x.showInToolBar !== y.showInToolBar ||
      x.iconFile !== y.iconFile ||
      x.iconDataUrl !== y.iconDataUrl
    ) {
      return false;
    }
  }
  return true;
}

function shallowEqualObject(a: LightspearSceneObject | undefined, b: LightspearSceneObject): boolean {
  if (!a) return false;
  if (
    a.name !== b.name ||
    a.type !== b.type ||
    a.definition !== b.definition ||
    a.command !== b.command ||
    a.valueString !== b.valueString ||
    a.latex !== b.latex ||
    a.caption !== b.caption ||
    a.expressionInput !== b.expressionInput ||
    a.symbolicLatex !== b.symbolicLatex ||
    a.evaluatedValue !== b.evaluatedValue ||
    a.value !== b.value ||
    a.visible !== b.visible ||
    a.labelVisible !== b.labelVisible ||
    a.color !== b.color ||
    a.lineThickness !== b.lineThickness ||
    a.lineStyle !== b.lineStyle ||
    a.pointSize !== b.pointSize ||
    a.independent !== b.independent ||
    a.defined !== b.defined ||
    a.fixed !== b.fixed
  ) {
    return false;
  }
  if (a.coords?.x !== b.coords?.x || a.coords?.y !== b.coords?.y) return false;
  if (
    a.slider?.min !== b.slider?.min ||
    a.slider?.max !== b.slider?.max ||
    a.slider?.step !== b.slider?.step ||
    a.slider?.animating !== b.slider?.animating
  ) {
    return false;
  }
  return true;
}

function reconcileRowsInDraft(
  draft: LightspearState,
  nextOrder: string[],
  insertAfterRowId?: string,
): void {
  const nextSet = new Set(nextOrder);
  const kept: ExpressionRowItem[] = [];
  const linkedNames = new Set<string>();

  for (const row of draft.rows) {
    if (row.objectName !== null) {
      if (nextSet.has(row.objectName)) {
        if (!linkedNames.has(row.objectName)) {
          linkedNames.add(row.objectName);
          kept.push(row);
        }
      } else if (row.id === draft.activeRowId && row.error !== null) {
        // Preserve focused row holding an invalid edit even if its prior object disappeared
        row.objectName = null;
        kept.push(row);
      }
    } else {
      kept.push(row);
    }
  }

  const newObjectRows: ExpressionRowItem[] = [];
  for (const name of nextOrder) {
    if (!linkedNames.has(name)) {
      linkedNames.add(name);
      newObjectRows.push({
        id: nextRowId(),
        objectName: name,
        draftLatex: "",
        error: null,
      });
    }
  }

  if (newObjectRows.length > 0) {
    if (insertAfterRowId) {
      const anchorIdx = kept.findIndex((r) => r.id === insertAfterRowId);
      if (anchorIdx !== -1) {
        kept.splice(anchorIdx + 1, 0, ...newObjectRows);
      } else {
        kept.push(...newObjectRows);
      }
    } else {
      // Insert new objects (from canvas tools / presets / bridge) right before trailing empty draft row(s)
      let insertIdx = kept.length;
      while (insertIdx > 0 && isEmptyDraftRow(kept[insertIdx - 1])) {
        insertIdx -= 1;
      }
      kept.splice(insertIdx, 0, ...newObjectRows);
    }
  }

  // Always ensure at least one trailing empty draft row exists at the end
  if (kept.length === 0 || !isEmptyDraftRow(kept[kept.length - 1])) {
    kept.push(createDraftRow());
  }

  draft.rows = kept;

  if (draft.activeRowId !== null) {
    const activeRow = draft.rows.find((r) => r.id === draft.activeRowId);
    if (!activeRow) {
      draft.activeRowId = null;
      draft.activeRowName = null;
    } else {
      draft.activeRowName = activeRow.objectName;
    }
  }
}

// Module-level RAF coalescing queue (outside React render cycle)
const pendingDirtyNames = new Set<string>();
let rafHandle: number | null = null;

// Guard against synchronous `sceneChanged` -> `syncSnapshot` firing mid-`evaluateRow`
// before we bind the evaluated row's `objectName` to its primary label
let activeRowEvalDepth = 0;
const rowEvalSeq = new Map<string, number>();

function cancelPendingRaf() {
  if (rafHandle !== null) {
    cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }
  pendingDirtyNames.clear();
}

export const useLightspearStore = create<LightspearState>()(
  immer((set, get) => {
    const applySnapshot = (snap: LightspearSceneSnapshot, insertAfterRowId?: string) => {
      cancelPendingRaf();
      set((draft) => {
        draft.sceneVersion = snap.sceneVersion;
        draft.activeMode = snap.mode;
        draft.gridVisible = snap.gridVisible;
        if (
          draft.axesVisible.x !== snap.axesVisible.x ||
          draft.axesVisible.y !== snap.axesVisible.y
        ) {
          draft.axesVisible = snap.axesVisible;
        }
        if (
          Math.abs(draft.bounds.xmin - snap.bounds.xmin) > 1e-6 ||
          Math.abs(draft.bounds.xmax - snap.bounds.xmax) > 1e-6 ||
          Math.abs(draft.bounds.ymin - snap.bounds.ymin) > 1e-6 ||
          Math.abs(draft.bounds.ymax - snap.bounds.ymax) > 1e-6
        ) {
          draft.bounds = snap.bounds;
        }

        const nextOrder = snap.objects.map((o) => o.name);
        const sameOrder =
          nextOrder.length === draft.objectOrder.length &&
          nextOrder.every((id, i) => id === draft.objectOrder[i]);
        if (!sameOrder) {
          draft.objectOrder = nextOrder;
        }

        const nextSet = new Set(nextOrder);
        for (const key of Object.keys(draft.objectsByName)) {
          if (!nextSet.has(key)) {
            delete draft.objectsByName[key];
          }
        }
        for (const obj of snap.objects) {
          if (!shallowEqualObject(draft.objectsByName[obj.name], obj)) {
            draft.objectsByName[obj.name] = obj;
          }
        }
        const nextMacros = snap.macros ?? [];
        if (!shallowEqualMacros(draft.macros, nextMacros)) {
          draft.macros = nextMacros;
        }

        if (draft.activeRowName && !nextSet.has(draft.activeRowName)) {
          draft.activeRowName = null;
        }

        if (activeRowEvalDepth === 0) {
          reconcileRowsInDraft(draft, nextOrder, insertAfterRowId);
        }
      });
    };

    const flushDirty = () => {
      rafHandle = null;
      const ctrl = get().controller;
      if (!ctrl || pendingDirtyNames.size === 0) {
        pendingDirtyNames.clear();
        return;
      }
      const names = [...pendingDirtyNames];
      pendingDirtyNames.clear();

      const state = get();
      const api = ctrl.api;
      const existingOrder = state.objectOrder;

      // Fast-path: for existing numeric/point/angle objects, read ONLY their live value/coords (2-3 JNI calls!)
      // instead of 16 getters + XML metadata on every 60fps animation/drag frame.
      const toInspectFull: string[] = [];
      const numericUpdates = new Map<string, { value: number; expr?: string; evalVal?: string }>();
      const pointUpdates = new Map<string, { x: number; y: number; expr?: string; evalVal?: string }>();

      const candidates = new Set(names);
      for (const id of existingOrder) {
        const obj = state.objectsByName[id];
        if (
          obj &&
          !obj.independent &&
          (obj.type === "point" || obj.type === "numeric" || obj.type === "angle")
        ) {
          candidates.add(id);
        }
      }

      for (const n of candidates) {
        const prev = state.objectsByName[n];
        if (!prev) {
          toInspectFull.push(n);
          continue;
        }
        if (!api.exists(n)) continue;

        if (prev.type === "numeric") {
          const val = api.getValue(n);
          if (Number.isFinite(val) && val !== prev.value) {
            if (prev.independent) {
              numericUpdates.set(n, {
                value: val,
                expr: `${n} = ${formatSliderDisplayValue(val, prev.slider?.step)}`,
              });
            } else {
              numericUpdates.set(n, {
                value: val,
                evalVal: formatFastNumber(val),
              });
            }
          }
        } else if (prev.type === "point") {
          const x = api.getXcoord(n);
          const y = api.getYcoord(n);
          if (
            Number.isFinite(x) &&
            Number.isFinite(y) &&
            (prev.coords?.x !== x || prev.coords?.y !== y)
          ) {
            const coordStr = `(${formatFastNumber(x)}, ${formatFastNumber(y)})`;
            if (prev.independent) {
              pointUpdates.set(n, { x, y, expr: `${n} = ${coordStr}` });
            } else {
              pointUpdates.set(n, { x, y, evalVal: coordStr });
            }
          }
        } else if (prev.type === "angle") {
          const val = api.getValue(n);
          if (Number.isFinite(val) && val !== prev.value) {
            numericUpdates.set(n, {
              value: val,
              evalVal: `${formatFastNumber((val * 180) / Math.PI)}°`,
            });
          }
        }
      }

      const freshMap = new Map<string, LightspearSceneObject>();
      for (const n of toInspectFull) {
        const inspected = ctrl.inspectObjectFast(n);
        if (inspected) freshMap.set(n, inspected);
      }

      if (freshMap.size === 0 && numericUpdates.size === 0 && pointUpdates.size === 0) return;

      set((draft) => {
        let mutated = false;
        for (const [n, upd] of numericUpdates) {
          const obj = draft.objectsByName[n];
          if (!obj) continue;
          obj.value = upd.value;
          if (upd.expr !== undefined) obj.expressionInput = upd.expr;
          if (upd.evalVal !== undefined) obj.evaluatedValue = upd.evalVal;
          mutated = true;
        }
        for (const [n, upd] of pointUpdates) {
          const obj = draft.objectsByName[n];
          if (!obj) continue;
          obj.coords = { x: upd.x, y: upd.y };
          if (upd.expr !== undefined) obj.expressionInput = upd.expr;
          if (upd.evalVal !== undefined) obj.evaluatedValue = upd.evalVal;
          mutated = true;
        }
        for (const [n, nextObj] of freshMap) {
          const prev = draft.objectsByName[n];
          if (!shallowEqualObject(prev, nextObj)) {
            draft.objectsByName[n] = nextObj;
            mutated = true;
          }
        }
        if (mutated) {
          draft.sceneVersion += 1;
        }
      });
    };

    return {
      controller: null,
      status: "loading",
      errorMessage: null,

      sceneVersion: 0,
      objectOrder: [],
      objectsByName: {},
      macros: [],
      activeMode: EuclidianMode.MOVE,
      bounds: DEFAULT_BOUNDS,
      gridVisible: true,
      axesVisible: { x: true, y: true },

      rows: [createDraftRow()],
      activeRowId: null,

      customTitle: null,
      activePresetId: "quadratic",
      sidebarCollapsed: false,
      editListMode: false,
      activeRowName: null,
      keypadOpen: false,
      evalError: null,
      importError: null,

      setLoading: () =>
        set((d) => {
          d.status = "loading";
          d.errorMessage = null;
        }),

      setError: (message) =>
        set((d) => {
          d.status = "error";
          d.errorMessage = message;
        }),

      attachController: (controller) =>
        set((d) => {
          d.controller = controller;
          d.status = "ready";
          d.errorMessage = null;
        }),

      detachController: () => {
        cancelPendingRaf();
        rowEvalSeq.clear();
        activeRowEvalDepth = 0;
        set((d) => {
          d.controller = null;
          d.objectOrder = [];
          d.objectsByName = {};
          d.macros = [];
          d.rows = [createDraftRow()];
          d.activeRowId = null;
          d.activeRowName = null;
          d.importError = null;
        });
      },

      syncSnapshot: (snap) => {
        applySnapshot(snap);
      },

      scheduleDirtySync: (names) => {
        for (const n of names) pendingDirtyNames.add(n);
        if (rafHandle === null) {
          rafHandle = requestAnimationFrame(flushDirty);
        }
      },

      setSliderValueFast: (name, value) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        ctrl.setNumericValueFast(name, value);
        // Immediately reflect dragged value on slider row, coalesce dependent updates on RAF
        set((draft) => {
          const obj = draft.objectsByName[name];
          if (obj && obj.value !== value) {
            obj.value = value;
            obj.expressionInput = `${name} = ${formatSliderDisplayValue(value, obj.slider?.step)}`;
          }
        });
        get().scheduleDirtySync([name]);
      },

      commitUndoPoint: () => {
        get().controller?.commitUndoPoint();
      },

      setActiveRowId: (rowId) =>
        set((d) => {
          d.activeRowId = rowId;
          if (rowId === null) {
            d.activeRowName = null;
          } else {
            const row = d.rows.find((r) => r.id === rowId);
            d.activeRowName = row?.objectName ?? null;
          }
        }),

      insertRowAfter: (afterRowId) => {
        const newRow = createDraftRow();
        set((d) => {
          if (afterRowId === null) {
            d.rows.push(newRow);
          } else {
            const idx = d.rows.findIndex((r) => r.id === afterRowId);
            if (idx === -1) {
              d.rows.push(newRow);
            } else {
              d.rows.splice(idx + 1, 0, newRow);
            }
          }
          d.activeRowId = newRow.id;
          d.activeRowName = null;
        });
        return newRow.id;
      },

      removeDraftRow: (rowId) => {
        let nextFocusId: string | null = null;
        set((d) => {
          if (d.rows.length <= 1) return;
          const idx = d.rows.findIndex((r) => r.id === rowId);
          if (idx === -1) return;
          const target = d.rows[idx];
          if (target.objectName !== null) return;

          d.rows.splice(idx, 1);
          const focusRow = idx > 0 ? d.rows[idx - 1] : d.rows[0];
          nextFocusId = focusRow?.id ?? null;
          d.activeRowId = nextFocusId;
          d.activeRowName = focusRow?.objectName ?? null;
        });
        return nextFocusId;
      },

      deleteRow: async (rowId) => {
        const row = get().rows.find((r) => r.id === rowId);
        if (!row) return;

        if (row.objectName) {
          const objName = row.objectName;
          // Clear error/active flag so syncSnapshot unconditionally drops this row
          set((d) => {
            const target = d.rows.find((r) => r.id === rowId);
            if (target) {
              target.error = null;
              target.draftLatex = "";
            }
            if (d.activeRowId === rowId) {
              d.activeRowId = null;
              d.activeRowName = null;
            }
          });
          await get().deleteObject(objName);
          return;
        }

        set((d) => {
          const idx = d.rows.findIndex((r) => r.id === rowId);
          if (idx === -1) return;
          if (d.rows.length > 1) {
            d.rows.splice(idx, 1);
            if (d.activeRowId === rowId) {
              d.activeRowId = null;
              d.activeRowName = null;
            }
          } else {
            d.rows[0].draftLatex = "";
            d.rows[0].error = null;
          }
        });
      },

      setRowDraft: (rowId, latex) =>
        set((d) => {
          const row = d.rows.find((r) => r.id === rowId);
          if (row) {
            row.draftLatex = latex;
          }
        }),

      clearRowError: (rowId) =>
        set((d) => {
          const row = d.rows.find((r) => r.id === rowId);
          if (row) {
            row.error = null;
            if (row.objectName !== null) {
              row.draftLatex = "";
            }
          }
          d.evalError = null;
        }),

      evaluateRow: async (rowId, latex) => {
        const ctrl = get().controller;
        if (!ctrl) return false;

        const rowBefore = get().rows.find((r) => r.id === rowId);
        if (!rowBefore) return false;

        const trimmed = latex.trim();
        const seq = (rowEvalSeq.get(rowId) ?? 0) + 1;
        rowEvalSeq.set(rowId, seq);

        // Empty expression -> delete linked GeoGebra object if any and turn back into clean empty draft
        if (trimmed === "") {
          const prevObjectName = rowBefore.objectName;
          if (prevObjectName) {
            activeRowEvalDepth += 1;
            try {
              await ctrl.objects.delete(prevObjectName, { source: "ui" });
            } finally {
              activeRowEvalDepth -= 1;
            }
            if (rowEvalSeq.get(rowId) !== seq) return true;
            set((d) => {
              const row = d.rows.find((r) => r.id === rowId);
              if (row) {
                row.objectName = null;
                row.draftLatex = "";
                row.error = null;
              }
              if (d.activeRowId === rowId) {
                d.activeRowName = null;
              }
              d.evalError = null;
            });
            applySnapshot(ctrl.getState());
          } else {
            set((d) => {
              const row = d.rows.find((r) => r.id === rowId);
              if (row) {
                row.draftLatex = "";
                row.error = null;
              }
              d.evalError = null;
            });
          }
          return true;
        }

        const targetName = rowBefore.objectName ?? undefined;

        // If user edited a linked row to invalid syntax and then fixed it right back to the
        // existing live GeoGebra object's expression, clear the error directly (otherwise
        // GeoGebra's unchanged-XML check treats an identical re-eval as a no-op error).
        if (targetName && rowBefore.error !== null) {
          const existingObj = get().objectsByName[targetName];
          if (existingObj) {
            const knownValid = [
              existingObj.symbolicLatex,
              existingObj.expressionInput,
              existingObj.latex,
            ]
              .map((s) => s?.trim())
              .filter(Boolean);
            if (knownValid.includes(trimmed)) {
              set((d) => {
                const row = d.rows.find((r) => r.id === rowId);
                if (row) {
                  row.draftLatex = "";
                  row.error = null;
                }
                d.evalError = null;
              });
              return true;
            }
          }
        }

        let res: LightspearCommandResult<{ labels: string[]; objects: LightspearSceneObject[] }>;

        activeRowEvalDepth += 1;
        try {
          res = await ctrl.execute<{ labels: string[]; objects: LightspearSceneObject[] }>({
            type: "objects.evalLatex",
            payload: targetName ? { latex: trimmed, targetName } : { latex: trimmed },
            meta: { source: "ui" },
          });
        } finally {
          activeRowEvalDepth -= 1;
        }

        // Discard stale response if a newer keystroke evaluation has superseded this one
        if (rowEvalSeq.get(rowId) !== seq) {
          return res.ok;
        }

        if (!res.ok) {
          const message = res.errors?.[0]?.message ?? "Could not understand expression";
          set((d) => {
            const row = d.rows.find((r) => r.id === rowId);
            if (row) {
              row.draftLatex = latex;
              row.error = message;
            }
            d.evalError = message;
          });
          return false;
        }

        const snap = ctrl.getState();
        const snapNames = new Set(snap.objects.map((o) => o.name));
        const labels = res.data?.labels ?? [];
        const resObjects = res.data?.objects ?? [];

        // Choose the primary label for this row (keep curve/function over auto-created sliders)
        let primaryLabel: string | null = null;
        if (targetName && labels.includes(targetName) && snapNames.has(targetName)) {
          primaryLabel = targetName;
        } else if (resObjects.length > 1) {
          const symbolicMatch = resObjects.find(
            (o) => o.symbolicLatex?.trim() === trimmed && snapNames.has(o.name),
          );
          if (symbolicMatch) {
            primaryLabel = symbolicMatch.name;
          } else {
            const nonSlider = resObjects.find(
              (o) => !(o.type === "numeric" && o.slider !== undefined) && snapNames.has(o.name),
            );
            primaryLabel =
              nonSlider?.name ?? labels.find((l) => snapNames.has(l)) ?? targetName ?? null;
          }
        } else {
          primaryLabel =
            labels.find((l) => snapNames.has(l)) ??
            (targetName && snapNames.has(targetName) ? targetName : null);
        }

        set((d) => {
          const row = d.rows.find((r) => r.id === rowId);
          if (row) {
            if (primaryLabel) {
              // Ensure no duplicate row holds the same GeoGebra objectName
              const duplicateIdx = d.rows.findIndex(
                (other) => other.id !== rowId && other.objectName === primaryLabel,
              );
              if (duplicateIdx !== -1) {
                d.rows.splice(duplicateIdx, 1);
              }
              row.objectName = primaryLabel;
            }
            row.draftLatex = "";
            row.error = null;
          }
          if (d.activeRowId === rowId) {
            d.activeRowName = primaryLabel;
          }
          d.evalError = null;
        });

        // Reconcile snapshot & insert any extra created objects (e.g. auto-sliders) right below rowId
        applySnapshot(snap, rowId);
        return true;
      },

      setMode: async (mode) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        set((d) => {
          d.activeMode = mode;
        });
        await ctrl.tools.setMode(mode, { source: "ui" });
      },

      evalExpression: async (latex, targetName) => {
        const ctrl = get().controller;
        if (!ctrl) return false;
        set((d) => {
          d.evalError = null;
        });
        const res = await ctrl.execute({
          type: "objects.evalLatex",
          payload: targetName ? { latex, targetName } : { latex },
          meta: { source: "ui" },
        });
        if (!res.ok) {
          set((d) => {
            d.evalError = res.errors?.[0]?.message ?? "Could not evaluate expression";
          });
          return false;
        }
        get().syncSnapshot(ctrl.getState());
        return true;
      },

      updateObject: async (name, patch) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        const res = await ctrl.objects.update(name, patch, { source: "ui" });
        if (res.ok && res.data) {
          set((d) => {
            d.objectsByName[name] = res.data!;
            d.sceneVersion = res.sceneVersion;
          });
        }
      },

      updateSliderBounds: async (params) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        const res = await ctrl.sliders.update(params, { source: "ui" });
        if (res.ok && res.data) {
          set((d) => {
            d.objectsByName[params.name] = res.data!;
            d.sceneVersion = res.sceneVersion;
          });
          get().scheduleDirtySync([params.name]);
        }
      },

      toggleAnimate: async (name, animating) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        await ctrl.sliders.animate(name, animating, 1, { source: "ui" });
        const fresh = ctrl.inspectObjectFast(name);
        if (fresh) {
          set((d) => {
            d.objectsByName[name] = fresh;
          });
        }
      },

      deleteObject: async (name) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        await ctrl.objects.delete(name, { source: "ui" });
        get().syncSnapshot(ctrl.getState());
      },

      clearScene: async () => {
        const ctrl = get().controller;
        if (!ctrl) return;
        await ctrl.scene.clear();
        set((d) => {
          d.rows = [createDraftRow()];
          d.activeRowId = null;
          d.activeRowName = null;
          d.evalError = null;
        });
        get().syncSnapshot(ctrl.getState());
      },

      undo: async () => {
        const ctrl = get().controller;
        if (!ctrl) return;
        await ctrl.history.undo();
        get().syncSnapshot(ctrl.getState());
      },

      redo: async () => {
        const ctrl = get().controller;
        if (!ctrl) return;
        await ctrl.history.redo();
        get().syncSnapshot(ctrl.getState());
      },

      setGridVisible: async (visible) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        set((d) => {
          d.gridVisible = visible;
        });
        await ctrl.view.setGrid(visible, { source: "ui" });
      },

      setAxesVisible: async (x, y) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        set((d) => {
          d.axesVisible = { x, y };
        });
        await ctrl.view.setAxes(x, y, { source: "ui" });
      },

      setBounds: async (bounds, lockAspect = false) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        const res = await ctrl.view.setBounds({ ...bounds, lockAspect }, { source: "ui" });
        if (res.ok && res.data) {
          set((d) => {
            d.bounds = res.data!;
          });
        }
      },

      zoom: async (factor) => {
        const ctrl = get().controller;
        if (!ctrl) return;
        const res = await ctrl.view.zoom({ factor }, { source: "ui", commit: false });
        if (res.ok && res.data) {
          set((d) => {
            d.bounds = res.data!;
          });
        }
      },

      resetView: async () => {
        const ctrl = get().controller;
        if (!ctrl) return;
        await ctrl.view.reset({ source: "ui" });
        const b = await ctrl.view.getBounds();
        if (b.ok && b.data) {
          set((d) => {
            d.bounds = b.data!;
          });
        }
      },

      fitObjects: async () => {
        const ctrl = get().controller;
        if (!ctrl) return;
        const res = await ctrl.view.fitObjects({}, { source: "ui" });
        if (res.ok && res.data?.bounds) {
          set((d) => {
            d.bounds = res.data!.bounds;
          });
        }
      },

      importFile: async (file) => {
        const ctrl = get().controller;
        if (!ctrl) {
          const error = "Engine is not ready";
          set((d) => {
            d.importError = error;
          });
          return { ok: false, error, errorCode: "engine_not_ready" };
        }

        const lowerName = file.name.toLowerCase();
        const isGgt = lowerName.endsWith(".ggt");
        const isGgb = lowerName.endsWith(".ggb");
        const isXml = lowerName.endsWith(".xml");

        if (!isGgt && !isGgb && !isXml) {
          const error = "Unsupported file type. Use .ggb, .ggt, or .xml.";
          set((d) => {
            d.importError = error;
          });
          return { ok: false, error, errorCode: "unsupported" };
        }

        set((d) => {
          d.importError = null;
        });

        try {
          if (isGgt) {
            const base64 = arrayBufferToBase64(await file.arrayBuffer());
            const res = await ctrl.io.importGgt(base64);
            if (!res.ok) {
              const error = res.errors?.[0]?.message ?? "Could not import .ggt tool";
              set((d) => {
                d.importError = error;
              });
              return { ok: false, error, errorCode: "import_failed" };
            }
            applySnapshot(ctrl.getState());
            return { ok: true, kind: "ggt" };
          }

          if (isXml) {
            const xmlText = await file.text();
            const res = await ctrl.io.importXml(xmlText);
            if (!res.ok) {
              const error = res.errors?.[0]?.message ?? "Could not import XML file";
              set((d) => {
                d.importError = error;
              });
              return { ok: false, error, errorCode: "import_failed" };
            }
            const stem = extractFilenameStem(file.name);
            set((d) => {
              d.activePresetId = null;
              d.customTitle = stem || null;
              d.evalError = null;
              d.importError = null;
              d.editListMode = false;
              d.activeRowId = null;
              d.activeRowName = null;
              d.rows = [createDraftRow()];
            });
            applySnapshot(ctrl.getState());
            return { ok: true, kind: "ggb" };
          }

          // .ggb (also auto-handles misnamed .ggt inside controller.io.importGgb)
          const base64 = arrayBufferToBase64(await file.arrayBuffer());
          const res = await ctrl.io.importGgb(base64);
          if (!res.ok) {
            const error = res.errors?.[0]?.message ?? "Could not import .ggb file";
            set((d) => {
              d.importError = error;
            });
            return { ok: false, error, errorCode: "import_failed" };
          }
          const stem = extractFilenameStem(file.name);
          set((d) => {
            d.activePresetId = null;
            d.customTitle = stem || null;
            d.evalError = null;
            d.importError = null;
            d.editListMode = false;
            d.activeRowId = null;
            d.activeRowName = null;
            d.rows = [createDraftRow()];
          });
          applySnapshot(ctrl.getState());
          return { ok: true, kind: "ggb" };
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          set((d) => {
            d.importError = error;
          });
          return { ok: false, error, errorCode: "import_failed" };
        }
      },

      setCustomTitle: (title) =>
        set((d) => {
          d.customTitle = title;
        }),
      setActivePresetId: (presetId) =>
        set((d) => {
          d.activePresetId = presetId;
          if (presetId !== null) {
            d.rows = [createDraftRow()];
            d.activeRowId = null;
            d.activeRowName = null;
          }
        }),
      setSidebarCollapsed: (collapsed) =>
        set((d) => {
          d.sidebarCollapsed = collapsed;
        }),
      toggleSidebar: () =>
        set((d) => {
          d.sidebarCollapsed = !d.sidebarCollapsed;
        }),
      setEditListMode: (edit) =>
        set((d) => {
          d.editListMode = edit;
        }),
      toggleEditListMode: () =>
        set((d) => {
          d.editListMode = !d.editListMode;
        }),
      setActiveRowName: (name) =>
        set((d) => {
          d.activeRowName = name;
          if (name === null) {
            d.activeRowId = null;
          } else {
            const match = d.rows.find((r) => r.objectName === name);
            d.activeRowId = match?.id ?? null;
          }
        }),
      setKeypadOpen: (open) =>
        set((d) => {
          d.keypadOpen = open;
        }),
      setEvalError: (err) =>
        set((d) => {
          d.evalError = err;
        }),
      setImportError: (err) =>
        set((d) => {
          d.importError = err;
        }),
    };
  }),
);

// Fine-grained atomic selector hooks to prevent unnecessary re-renders
export const useObjectOrder = () => useLightspearStore((s) => s.objectOrder);
export const useSceneObject = (name: string) => useLightspearStore((s) => s.objectsByName[name]);
export const useMacros = () => useLightspearStore((s) => s.macros);
export const useImportError = () => useLightspearStore((s) => s.importError);
export const useExpressionRows = () => useLightspearStore((s) => s.rows);
export const useExpressionRowIds = () =>
  useLightspearStore(useShallow((s) => s.rows.map((r) => r.id)));
export const useExpressionRow = (rowId: string) =>
  useLightspearStore((s) => s.rows.find((r) => r.id === rowId));
export const useActiveMode = () => useLightspearStore((s) => s.activeMode);
export const useViewportControlsState = () =>
  useLightspearStore(
    useShallow((s) => ({
      gridVisible: s.gridVisible,
      axesVisible: s.axesVisible,
      bounds: s.bounds,
    })),
  );
