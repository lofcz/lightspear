import React, { useCallback, useEffect, useRef, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Pause, Play, X } from "lucide-react";
import { MathfieldElement } from "mathlive";
import type { LightspearObjectPatch } from "../bridge/types";

// Disable MathLive WebAudio plonk/keypress sound fetches to eliminate keystroke latency
if (typeof window !== "undefined" && MathfieldElement) {
  try {
    MathfieldElement.soundsDirectory = null;
  } catch {
    // Ignore in environments where MathfieldElement is sealed
  }
}
import { useI18nContext } from "../i18n/i18n-react";
import {
  useExpressionRow,
  useLightspearStore,
  type ExpressionRowItem,
} from "../store/useLightspearStore";
import { DesmosSlider } from "./components/DesmosSlider";
import { StylePopover } from "./components/StylePopover";
import { useWorkbenchReadOnly } from "./workbenchOptions";
import "./components/components.css";

export interface MathRowProps {
  rowId: string;
  index: number;
  registerField?: (rowId: string, mf: MathfieldElement | null) => void;
  onFocusRowById?: (rowId: string, cursor?: "start" | "end") => void;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "math-field": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        ref?: React.Ref<MathfieldElement>;
      };
    }
  }
}

const LIVE_EVAL_DEBOUNCE_MS = 220;
const SLIDER_FIELD_THROTTLE_MS = 120;

const STRIPPED_INLINE_SHORTCUTS = [
  "or",
  "and",
  "not",
  "of",
  "in",
  "to",
  "iff",
  "sub",
  "sup",
  "sube",
  "supe",
  "lt",
  "gt",
  "nn",
  "nnn",
  "uu",
  "uuu",
  "vv",
  "vvv",
  "TT",
  "prop",
] as const;

let cachedCleanShortcuts: Record<string, unknown> | null = null;

function getCleanInlineShortcuts(el: MathfieldElement): Record<string, unknown> {
  if (!cachedCleanShortcuts) {
    const base = { ...(el.inlineShortcuts as Record<string, unknown>) };
    for (const key of STRIPPED_INLINE_SHORTCUTS) {
      delete base[key];
    }
    cachedCleanShortcuts = base;
  }
  return cachedCleanShortcuts;
}

const CAS_KEYWORD_PREFIX_RE = /^(?:n?s(?:o(?:l(?:v(?:e)?)?)?)?|f(?:a(?:c(?:t(?:o(?:r)?)?)?)?)?|e(?:x(?:p(?:a(?:n(?:d)?)?)?)?)?|s(?:i(?:m(?:p(?:l(?:i(?:f(?:y)?)?)?)?)?)?)?)$/i;

/**
 * Heuristic to avoid firing wasteful mid-typing evaluations when the user is clearly
 * in the middle of typing an expression (e.g. `Solve(x^2 - `, `y = sin(`, `S`, `Sol`).
 * Explicit Enter or Blur ALWAYS evaluates immediately regardless of this check.
 */
function isObviouslyIncomplete(trimmed: string): boolean {
  if (!trimmed) return false;
  // Mid-word CAS prefix like "s", "so", "sol", "solv", "solve", "fac", "exp", "sim"
  if (CAS_KEYWORD_PREFIX_RE.test(trimmed)) return true;
  // Trailing binary operator, comma, or incomplete LaTeX command
  if (/[+\-*/^=,([]$|\\$/.test(trimmed)) return true;
  // Unbalanced parentheses, brackets, or braces
  let parens = 0;
  let brackets = 0;
  let braces = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "(") parens++;
    else if (ch === ")") {
      parens--;
      if (parens < 0) return false;
    } else if (ch === "[") brackets++;
    else if (ch === "]") {
      brackets--;
      if (brackets < 0) return false;
    } else if (ch === "{") braces++;
    else if (ch === "}") {
      braces--;
      if (braces < 0) return false;
    }
  }
  return parens !== 0 || brackets !== 0 || braces !== 0;
}

function isEmptyDraftRow(row: ExpressionRowItem | undefined): boolean {
  return Boolean(
    row && row.objectName === null && row.draftLatex.trim() === "" && row.error === null,
  );
}

function PointGlyph() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="2.8" fill="#ffffff" />
      <circle cx="10" cy="4.2" r="1.15" fill="#ffffff" />
      <circle cx="10" cy="15.8" r="1.15" fill="#ffffff" />
      <circle cx="4.2" cy="10" r="1.15" fill="#ffffff" />
      <circle cx="15.8" cy="10" r="1.15" fill="#ffffff" />
    </svg>
  );
}

function CurveGlyph({ lineStyle }: { lineStyle: number }) {
  const dashArray =
    lineStyle === 1 || lineStyle === 2
      ? "3.2 2.2"
      : lineStyle === 3
        ? "1.1 2.8"
        : undefined;
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
      <path
        d="M3 10.6C5.3 4.6 7.8 4.6 10 10C12.2 15.4 14.7 15.4 17 9.4"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={dashArray}
      />
    </svg>
  );
}

function WarningTriangleGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
      className="ls-math-warning-svg"
    >
      <path
        d="M10.42 3.65a1.82 1.82 0 0 1 3.16 0l8.04 14.08A1.82 1.82 0 0 1 20.04 20.5H3.96a1.82 1.82 0 0 1-1.58-2.77L10.42 3.65Z"
        fill="currentColor"
      />
      <rect
        x="11.05"
        y="8.45"
        width="1.9"
        height="5.85"
        rx="0.95"
        className="ls-math-warning-excl"
      />
      <circle cx="12" cy="16.95" r="1.15" className="ls-math-warning-excl" />
    </svg>
  );
}

function MathRowInner({ rowId, index, registerField, onFocusRowById }: MathRowProps) {
  const row = useExpressionRow(rowId);
  const objectName = row?.objectName ?? null;
  const object = useLightspearStore((s) => (objectName ? s.objectsByName[objectName] : undefined));
  const active = useLightspearStore((s) => s.activeRowId === rowId);
  const editListMode = useLightspearStore((s) => s.editListMode);
  const hasMultipleRows = useLightspearStore((s) => s.rows.length > 1);
  const { LL } = useI18nContext();
  const readOnly = useWorkbenchReadOnly();
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  const mfRef = useRef<MathfieldElement | null>(null);
  const editingRef = useRef(false);
  const dirtyRef = useRef(false);
  const draftLatexRef = useRef<string>("");
  const lastEvaluatedLatexRef = useRef<string>("");
  const skipNextBlurCommitRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const displayLatexRef = useRef<string>("");
  const lastMfSyncTsRef = useRef<number>(0);
  const mfSyncTimerRef = useRef<number | null>(null);
  const arrowNavBeforeRef = useRef<{ key: string; position: number; lastOffset: number } | null>(
    null,
  );

  const [editing, setEditing] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [errorTooltipOpen, setErrorTooltipOpen] = useState(false);

  const displayLatex = object
    ? (object.symbolicLatex || object.expressionInput || object.latex || object.name).trim()
    : "";
  displayLatexRef.current = displayLatex;

  const desiredLatex =
    row && (row.error !== null || row.objectName === null) ? row.draftLatex : displayLatex;

  const [isEmpty, setIsEmpty] = useState(() => desiredLatex.trim().length === 0);
  const isEmptyRef = useRef(isEmpty);
  isEmptyRef.current = isEmpty;

  const clearDebounceTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearDebounceTimer();
      if (mfSyncTimerRef.current !== null) {
        window.clearTimeout(mfSyncTimerRef.current);
        mfSyncTimerRef.current = null;
      }
    };
  }, [clearDebounceTimer]);

  // Register <math-field> with ExpressionList for instant focus routing & configure Desmos-like typing
  const setFieldRef = useCallback(
    (el: MathfieldElement | null) => {
      mfRef.current = el;
      if (el) {
        // Disable smartFence so typing Space inside Solve(x^2 - 2 = 0) never jumps outside \right)
        el.smartFence = false;
        el.smartSuperscript = true;
        el.mathModeSpace = "";
        // Remove word-hijacking inline shortcuts (e.g. `or` -> \lor breaks Factor, `and` -> \land breaks Expand)
        el.inlineShortcuts = getCleanInlineShortcuts(el) as typeof el.inlineShortcuts;
        el.readOnly = readOnlyRef.current;
      }
      registerField?.(rowId, el);
    },
    [registerField, rowId],
  );

  // Close error tooltip automatically when error clears
  useEffect(() => {
    if (!row?.error) {
      setErrorTooltipOpen(false);
    }
  }, [row?.error]);

  // Sync canonical store expression to <math-field> ONLY when unfocused.
  // During 60fps slider animation, throttle Shadow DOM writes to ~20fps so the canvas & thumb stay locked at 60fps.
  const isSliderAnimating = Boolean(object?.slider?.animating);
  useEffect(() => {
    const mf = mfRef.current;
    if (!mf || editing || editingRef.current) return;

    const applySync = () => {
      const currentMf = mfRef.current;
      if (!currentMf || editingRef.current) return;
      if (currentMf.value !== desiredLatex) {
        currentMf.value = desiredLatex;
      }
      const trimmed = desiredLatex.trim();
      const empty = trimmed.length === 0;
      if (isEmptyRef.current !== empty) {
        isEmptyRef.current = empty;
        setIsEmpty(empty);
      }
      lastEvaluatedLatexRef.current = trimmed;
      draftLatexRef.current = desiredLatex;
      dirtyRef.current = false;
      lastMfSyncTsRef.current = performance.now();
    };

    if (mfSyncTimerRef.current !== null) {
      window.clearTimeout(mfSyncTimerRef.current);
      mfSyncTimerRef.current = null;
    }

    if (isSliderAnimating) {
      const elapsed = performance.now() - lastMfSyncTsRef.current;
      if (elapsed < SLIDER_FIELD_THROTTLE_MS) {
        mfSyncTimerRef.current = window.setTimeout(() => {
          mfSyncTimerRef.current = null;
          applySync();
        }, SLIDER_FIELD_THROTTLE_MS - elapsed);
        return;
      }
    }

    applySync();
  }, [desiredLatex, editing, isSliderAnimating]);

  const evaluateCurrent = useCallback(
    async (rawLatex: string, force = false): Promise<boolean> => {
      const trimmed = rawLatex.trim();
      if (!force && trimmed === lastEvaluatedLatexRef.current) {
        dirtyRef.current = false;
        return true;
      }
      lastEvaluatedLatexRef.current = trimmed;
      dirtyRef.current = false;
      return useLightspearStore.getState().evaluateRow(rowId, rawLatex);
    },
    [rowId],
  );

  const focusAdjacentRow = useCallback(
    (delta: -1 | 1, cursor: "start" | "end") => {
      const rows = useLightspearStore.getState().rows;
      const idx = rows.findIndex((r) => r.id === rowId);
      if (idx === -1) return;
      const target = rows[idx + delta];
      if (!target) return;
      onFocusRowById?.(target.id, cursor);
    },
    [onFocusRowById, rowId],
  );

  const handleEnterAction = useCallback(async () => {
    clearDebounceTimer();
    const mf = mfRef.current;
    if (!mf) return;

    const currentLatex = mf.getValue("latex-without-placeholders");
    const currentTrimmed = currentLatex.trim();
    const currentRow = useLightspearStore.getState().rows.find((r) => r.id === rowId);
    const needsEval =
      dirtyRef.current ||
      currentTrimmed !== lastEvaluatedLatexRef.current ||
      (Boolean(currentRow?.error) && currentTrimmed.length > 0);

    skipNextBlurCommitRef.current = true;

    if (needsEval) {
      await evaluateCurrent(currentLatex, true);
    }

    const state = useLightspearStore.getState();
    const idx = state.rows.findIndex((r) => r.id === rowId);
    const nextRow = idx !== -1 ? state.rows[idx + 1] : undefined;

    // If current row has content and the immediately following row is already the sole trailing empty row,
    // move straight into it instead of stacking duplicate empty rows at the bottom.
    if (
      currentTrimmed.length > 0 &&
      idx !== -1 &&
      idx + 1 === state.rows.length - 1 &&
      isEmptyDraftRow(nextRow) &&
      nextRow
    ) {
      onFocusRowById?.(nextRow.id, "end");
      return;
    }

    const newId = state.insertRowAfter(rowId);
    onFocusRowById?.(newId, "end");
  }, [clearDebounceTimer, evaluateCurrent, onFocusRowById, rowId]);

  const handleBackspaceOnEmpty = useCallback(async () => {
    clearDebounceTimer();
    const state = useLightspearStore.getState();
    const currentRow = state.rows.find((r) => r.id === rowId);
    if (!currentRow) return;

    skipNextBlurCommitRef.current = true;

    // If this row still had a linked GeoGebra object (emptied < 280ms ago), delete it first
    if (currentRow.objectName !== null) {
      await evaluateCurrent("", true);
    }

    const prevId = useLightspearStore.getState().removeDraftRow(rowId);
    if (prevId) {
      onFocusRowById?.(prevId, "end");
    } else {
      skipNextBlurCommitRef.current = false;
    }
  }, [clearDebounceTimer, evaluateCurrent, onFocusRowById, rowId]);

  const handleEscapeAction = useCallback(() => {
    clearDebounceTimer();
    const mf = mfRef.current;
    const currentRow = useLightspearStore.getState().rows.find((r) => r.id === rowId);

    if (currentRow?.objectName !== null && currentRow?.error) {
      useLightspearStore.getState().clearRowError(rowId);
      if (mf) {
        mf.value = displayLatexRef.current;
      }
      setIsEmpty(displayLatexRef.current.trim().length === 0);
      lastEvaluatedLatexRef.current = displayLatexRef.current.trim();
      dirtyRef.current = false;
    }

    if (mf && document.activeElement === mf) {
      skipNextBlurCommitRef.current = true;
      mf.blur();
    }
  }, [clearDebounceTimer, rowId]);

  // Attach MathLive native `input`, capture `keydown`, and `move-out` listeners
  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;

    const handleInput = () => {
      const latex = mf.getValue("latex-without-placeholders");
      const trimmed = latex.trim();
      draftLatexRef.current = latex;
      dirtyRef.current = true;

      // Only trigger React state update when emptiness actually transitions (ZERO re-renders per keystroke!)
      const empty = trimmed.length === 0;
      if (isEmptyRef.current !== empty) {
        isEmptyRef.current = empty;
        setIsEmpty(empty);
      }

      clearDebounceTimer();
      // Skip live auto-eval while mid-word or with unbalanced parens; Enter/Blur always evaluates immediately
      if (trimmed.length > 0 && isObviouslyIncomplete(trimmed)) {
        return;
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        const latest = mfRef.current?.getValue("latex-without-placeholders") ?? draftLatexRef.current;
        const latestTrimmed = latest.trim();
        if (latestTrimmed.length > 0 && isObviouslyIncomplete(latestTrimmed)) {
          return;
        }
        void evaluateCurrent(latest, false);
      }, LIVE_EVAL_DEBOUNCE_MS);
    };

    const handleKeyDownCapture = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      const hasMod = e.ctrlKey || e.metaKey || e.altKey;

      if (e.key === "Enter" && !e.shiftKey && !hasMod) {
        e.preventDefault();
        e.stopPropagation();
        void handleEnterAction();
        return;
      }

      if (e.key === "Backspace" && !e.shiftKey && !hasMod) {
        const currentTrimmed = mf.getValue("latex-without-placeholders").trim();
        if (currentTrimmed === "") {
          const state = useLightspearStore.getState();
          const currentRow = state.rows.find((r) => r.id === rowId);
          if (state.rows.length > 1 || currentRow?.objectName !== null) {
            e.preventDefault();
            e.stopPropagation();
            void handleBackspaceOnEmpty();
          }
        }
        return;
      }

      if (e.key === "Escape" && !hasMod) {
        e.preventDefault();
        e.stopPropagation();
        handleEscapeAction();
        return;
      }

      if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !hasMod) {
        arrowNavBeforeRef.current = {
          key: e.key,
          position: mf.position,
          lastOffset: mf.lastOffset,
        };
      } else {
        arrowNavBeforeRef.current = null;
      }
    };

    const handleMoveOut = (e: Event) => {
      const custom = e as CustomEvent<{
        direction?: "forward" | "backward" | "upward" | "downward";
      }>;
      const dir = custom.detail?.direction;
      if (dir === "upward") {
        e.preventDefault();
        focusAdjacentRow(-1, "end");
      } else if (dir === "downward") {
        e.preventDefault();
        focusAdjacentRow(1, "start");
      }
    };

    mf.addEventListener("input", handleInput);
    mf.addEventListener("keydown", handleKeyDownCapture, true);
    mf.addEventListener("move-out", handleMoveOut);

    return () => {
      mf.removeEventListener("input", handleInput);
      mf.removeEventListener("keydown", handleKeyDownCapture, true);
      mf.removeEventListener("move-out", handleMoveOut);
    };
  }, [
    clearDebounceTimer,
    evaluateCurrent,
    focusAdjacentRow,
    handleBackspaceOnEmpty,
    handleEnterAction,
    handleEscapeAction,
    rowId,
  ]);

  const handleFocusRow = useCallback(
    (e?: React.SyntheticEvent<HTMLDivElement>) => {
      if (readOnlyRef.current) return;
      useLightspearStore.getState().setActiveRowId(rowId);
      // Synchronously focus <math-field> on first pointerdown so fast first keystrokes (e.g. 'S' in Solve)
      // never land on document.body while MathLive's internal Shadow DOM focus is settling
      const target = e?.target as HTMLElement | null;
      if (
        mfRef.current &&
        document.activeElement !== mfRef.current &&
        (!target || !target.closest("button, input, .ls-math-slider-wrap, .ls-dslider, [role='slider']"))
      ) {
        mfRef.current.focus();
      }
    },
    [rowId],
  );

  const handleBodyMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (readOnlyRef.current) return;
      useLightspearStore.getState().setActiveRowId(rowId);
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Don't hijack clicks on math-field itself, buttons, inputs, or slider controls
      if (
        target.closest(
          "math-field, button, input, .ls-math-slider-wrap, .ls-dslider, [role='slider']",
        )
      ) {
        return;
      }
      e.preventDefault();
      mfRef.current?.focus();
    },
    [rowId],
  );

  const handleFieldFocus = useCallback(() => {
    editingRef.current = true;
    setEditing(true);
    skipNextBlurCommitRef.current = false;
    useLightspearStore.getState().setActiveRowId(rowId);
    const mf = mfRef.current;
    if (mf) {
      const val = mf.getValue("latex-without-placeholders").trim();
      setIsEmpty(val.length === 0);
      lastEvaluatedLatexRef.current = val;
    }
  }, [rowId]);

  const handleFieldBlur = useCallback(() => {
    editingRef.current = false;
    setEditing(false);
    clearDebounceTimer();

    if (skipNextBlurCommitRef.current) {
      skipNextBlurCommitRef.current = false;
      return;
    }

    const mf = mfRef.current;
    if (!mf) return;
    const currentLatex = mf.getValue("latex-without-placeholders");
    const currentTrimmed = currentLatex.trim();
    setIsEmpty(currentTrimmed.length === 0);

    if (dirtyRef.current || currentTrimmed !== lastEvaluatedLatexRef.current) {
      void evaluateCurrent(currentLatex, false);
    }
  }, [clearDebounceTimer, evaluateCurrent]);

  // Bubble-phase ArrowUp / ArrowDown fallback when MathLive does not dispatch `move-out`
  const handleFieldKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;

      const mf = mfRef.current;
      const before = arrowNavBeforeRef.current;
      arrowNavBeforeRef.current = null;
      if (!mf || document.activeElement !== mf || !before || before.key !== e.key) return;

      if (e.key === "ArrowUp" && before.position === 0 && mf.position === 0) {
        e.preventDefault();
        focusAdjacentRow(-1, "end");
      } else if (
        e.key === "ArrowDown" &&
        before.position === before.lastOffset &&
        mf.position === mf.lastOffset
      ) {
        e.preventDefault();
        focusAdjacentRow(1, "start");
      }
    },
    [focusAdjacentRow],
  );

  const handleUpdate = useCallback(
    (patch: LightspearObjectPatch) => {
      if (!objectName) return;
      void useLightspearStore.getState().updateObject(objectName, patch);
    },
    [objectName],
  );

  const handleSliderChange = useCallback(
    (val: number) => {
      if (!objectName) return;
      useLightspearStore.getState().setSliderValueFast(objectName, val);
    },
    [objectName],
  );

  const handleSliderCommit = useCallback(() => {
    useLightspearStore.getState().commitUndoPoint();
  }, []);

  const handleSliderBoundsChange = useCallback(
    (bounds: { min?: number; max?: number; step?: number | null }) => {
      if (!objectName) return;
      void useLightspearStore.getState().updateSliderBounds({ name: objectName, ...bounds });
    },
    [objectName],
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      clearDebounceTimer();
      skipNextBlurCommitRef.current = true;
      dirtyRef.current = false;

      const state = useLightspearStore.getState();
      if (state.rows.length <= 1 && !objectName && mfRef.current) {
        mfRef.current.value = "";
        setIsEmpty(true);
        lastEvaluatedLatexRef.current = "";
      }

      void state.deleteRow(rowId);
    },
    [clearDebounceTimer, objectName, rowId],
  );

  if (!row) return null;

  const isSlider = Boolean(
    object && object.type === "numeric" && (object.slider !== undefined || object.independent),
  );
  const isPoint = object?.type === "point";
  const sliderMin = object?.slider?.min ?? -10;
  const sliderMax = object?.slider?.max ?? 10;
  const sliderStep = object?.slider?.step;
  const sliderVal = object?.value ?? 0;
  const animating = Boolean(object?.slider?.animating);

  const rawEval =
    object && !object.independent && !row.error ? object.evaluatedValue?.trim() : undefined;
  const formattedEval = rawEval
    ? rawEval.startsWith("=")
      ? rawEval
      : `= ${rawEval}`
    : null;

  const badgeColor = object?.color || "#2d70b3";
  const badgeTitle = object
    ? editListMode
      ? LL.sidebar.styleOptions()
      : object.visible
        ? LL.sidebar.hideObject()
        : LL.sidebar.showObject()
    : "";

  const hasError = row.error !== null;
  const showPlaceholder = !active && !editing && isEmpty && !object && !hasError;
  const showDelete = !readOnly && (Boolean(object) || !isEmpty || hasError || hasMultipleRows);

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;
    mf.readOnly = readOnly;
    if (readOnly && document.activeElement === mf) {
      mf.blur();
    }
  }, [readOnly]);

  return (
    <div
      className={[
        "ls-math-row",
        active ? "ls-math-row--active" : "",
        object && !object.visible && !isSlider ? "ls-math-row--hidden" : "",
        editListMode ? "ls-math-row--edit-mode" : "",
        hasError ? "ls-math-row--error" : "",
        !object && !hasError && isEmpty ? "ls-math-row--empty" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onPointerDownCapture={handleFocusRow}
      onMouseDown={handleFocusRow}
    >
      <div className="ls-math-gutter">
        <span className="ls-math-index">{index + 1}</span>

        {hasError && row.error ? (
          <Tooltip.Root open={errorTooltipOpen} onOpenChange={setErrorTooltipOpen}>
            <Tooltip.Trigger asChild>
              <button
                type="button"
                className="ls-math-warning-btn"
                aria-label={row.error}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setErrorTooltipOpen((prev) => !prev);
                }}
              >
                <WarningTriangleGlyph />
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content
                className="ls-tooltip ls-tooltip-error"
                side="right"
                sideOffset={8}
              >
                {row.error}
                <Tooltip.Arrow className="ls-tooltip-arrow" />
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        ) : object && isSlider ? (
          <button
            type="button"
            className={`ls-math-play ${animating ? "ls-math-play--playing" : ""}`}
            title={animating ? LL.sidebar.pauseSlider() : LL.sidebar.playSlider()}
            aria-label={animating ? LL.sidebar.pauseSlider() : LL.sidebar.playSlider()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void useLightspearStore.getState().toggleAnimate(object.name, !animating);
            }}
          >
            {animating ? (
              <Pause size={12} strokeWidth={2.4} fill="currentColor" />
            ) : (
              <Play size={12} strokeWidth={2.4} fill="currentColor" style={{ marginLeft: 1 }} />
            )}
          </button>
        ) : object ? (
          <StylePopover
            open={styleOpen && !readOnly}
            onOpenChange={(next) => setStyleOpen(readOnly ? false : next)}
            object={object}
            onUpdate={handleUpdate}
          >
            <button
              type="button"
              className={`ls-math-badge ${object.visible ? "ls-math-badge--visible" : "ls-math-badge--hidden"}`}
              style={
                object.visible
                  ? { backgroundColor: badgeColor, borderColor: badgeColor }
                  : { backgroundColor: "transparent", borderColor: badgeColor }
              }
              title={badgeTitle}
              aria-label={badgeTitle}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!editListMode) {
                  e.preventDefault();
                  void useLightspearStore
                    .getState()
                    .updateObject(object.name, { visible: !object.visible });
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!readOnly) setStyleOpen(true);
              }}
            >
              {object.visible ? (
                isPoint ? (
                  <PointGlyph />
                ) : (
                  <CurveGlyph lineStyle={object.lineStyle} />
                )
              ) : null}
            </button>
          </StylePopover>
        ) : null}
      </div>

      <div className="ls-math-body" onMouseDown={handleBodyMouseDown}>
        <div className="ls-math-main">
          <div className="ls-math-field-wrap">
            {showPlaceholder && (
              <span className="ls-math-placeholder" aria-hidden="true">
                {LL.sidebar.expressionPlaceholder()}
              </span>
            )}
            <math-field
              ref={setFieldRef}
              className="ls-math-field"
              aria-label={object ? object.name : LL.sidebar.expressionPlaceholder()}
              onFocus={handleFieldFocus}
              onBlur={handleFieldBlur}
              onKeyDown={handleFieldKeyDown}
            />
          </div>

          {showDelete && (
            <button
              type="button"
              className="ls-math-delete"
              title={LL.sidebar.deleteObject()}
              aria-label={
                object ? `${LL.sidebar.deleteObject()} ${object.name}` : LL.sidebar.deleteObject()
              }
              onMouseDown={(e) => e.stopPropagation()}
              onClick={handleDelete}
            >
              <X size={15} strokeWidth={2} />
            </button>
          )}
        </div>

        {formattedEval && (
          <div className="ls-math-eval-row">
            <span className="ls-math-eval-badge">{formattedEval}</span>
          </div>
        )}

        {object && isSlider && (
          <div className="ls-math-slider-wrap">
            <DesmosSlider
              name={object.name}
              value={sliderVal}
              min={sliderMin}
              max={sliderMax}
              step={sliderStep}
              onChange={handleSliderChange}
              onCommit={handleSliderCommit}
              onBoundsChange={handleSliderBoundsChange}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export const MathRow = React.memo(MathRowInner);
MathRow.displayName = "MathRow";
