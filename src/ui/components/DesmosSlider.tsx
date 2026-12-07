import React, { useCallback, useEffect, useRef, useState } from "react";
import * as Slider from "@radix-ui/react-slider";
import { useI18nContext } from "../../i18n/i18n-react";
import { useWorkbenchReadOnly } from "../workbenchOptions";
import "./components.css";

export interface DesmosSliderProps {
  name: string;
  value: number;
  min: number;
  max: number;
  /** Undefined means continuous (smooth, unquantized) slider */
  step?: number;
  onChange: (value: number) => void;
  onCommit?: () => void;
  onBoundsChange: (bounds: { min?: number; max?: number; step?: number | null }) => void;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 1e6) / 1e6;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function parseFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export const DesmosSlider = React.memo(function DesmosSlider({
  name,
  value,
  min,
  max,
  step,
  onChange,
  onCommit,
  onBoundsChange,
}: DesmosSliderProps) {
  const { LL } = useI18nContext();
  const readOnly = useWorkbenchReadOnly();

  const safeMin = Number.isFinite(min) ? min : -10;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 10;
  const span = safeMax - safeMin;
  const hasExplicitStep = typeof step === "number" && Number.isFinite(step) && step > 0;
  const effectiveStep = hasExplicitStep ? Math.min(step, span) : span / 1000;
  const clampedValue = Math.min(
    safeMax,
    Math.max(safeMin, Number.isFinite(value) ? value : safeMin),
  );

  const [editingBounds, setEditingBounds] = useState(false);
  const [minDraft, setMinDraft] = useState(() => formatNumber(safeMin));
  const [maxDraft, setMaxDraft] = useState(() => formatNumber(safeMax));
  const [stepDraft, setStepDraft] = useState(() => (hasExplicitStep ? formatNumber(step) : ""));
  const [focusTarget, setFocusTarget] = useState<"min" | "max" | null>(null);

  const minInputRef = useRef<HTMLInputElement | null>(null);
  const maxInputRef = useRef<HTMLInputElement | null>(null);
  const suppressBlurCommitRef = useRef(false);

  useEffect(() => {
    if (!editingBounds) {
      setMinDraft(formatNumber(safeMin));
      setMaxDraft(formatNumber(safeMax));
      setStepDraft(hasExplicitStep ? formatNumber(step) : "");
    }
  }, [safeMin, safeMax, hasExplicitStep, step, editingBounds]);

  useEffect(() => {
    if (!editingBounds || !focusTarget) return;
    const target = focusTarget === "min" ? minInputRef.current : maxInputRef.current;
    if (target) {
      target.focus();
      target.select();
    }
    setFocusTarget(null);
  }, [editingBounds, focusTarget]);

  const commitBounds = useCallback(() => {
    const parsedMin = parseFiniteNumber(minDraft);
    const parsedMax = parseFiniteNumber(maxDraft);
    const stepTrimmed = stepDraft.trim();
    const parsedStep = stepTrimmed === "" ? null : parseFiniteNumber(stepTrimmed);

    const nextMin = parsedMin ?? safeMin;
    const nextMax = parsedMax ?? safeMax;
    const nextStep: number | null =
      parsedStep === null
        ? null
        : parsedStep > 0
          ? parsedStep
          : hasExplicitStep
            ? step!
            : null;

    if (nextMin >= nextMax) {
      setMinDraft(formatNumber(safeMin));
      setMaxDraft(formatNumber(safeMax));
      setStepDraft(hasExplicitStep ? formatNumber(step!) : "");
      return;
    }

    const patch: { min?: number; max?: number; step?: number | null } = {};
    if (nextMin !== min) patch.min = nextMin;
    if (nextMax !== max) patch.max = nextMax;
    const prevStep = hasExplicitStep ? step! : null;
    if (nextStep !== prevStep) patch.step = nextStep;

    if (Object.keys(patch).length > 0) {
      onBoundsChange(patch);
    }
  }, [minDraft, maxDraft, stepDraft, safeMin, safeMax, hasExplicitStep, min, max, step, onBoundsChange]);

  const openBoundsEditor = useCallback(
    (which: "min" | "max") => {
      if (readOnly) return;
      if (editingBounds) {
        suppressBlurCommitRef.current = true;
        commitBounds();
        setEditingBounds(false);
        return;
      }
      suppressBlurCommitRef.current = false;
      setMinDraft(formatNumber(safeMin));
      setMaxDraft(formatNumber(safeMax));
      setStepDraft(hasExplicitStep ? formatNumber(step!) : "");
      setFocusTarget(which);
      setEditingBounds(true);
    },
    [readOnly, editingBounds, commitBounds, safeMin, safeMax, hasExplicitStep, step],
  );

  const handleBoundsKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        suppressBlurCommitRef.current = true;
        commitBounds();
        setEditingBounds(false);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        suppressBlurCommitRef.current = true;
        setMinDraft(formatNumber(safeMin));
        setMaxDraft(formatNumber(safeMax));
        setStepDraft(hasExplicitStep ? formatNumber(step!) : "");
        setEditingBounds(false);
      }
    },
    [commitBounds, safeMin, safeMax, hasExplicitStep, step],
  );

  const handleBoundsContainerBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        if (suppressBlurCommitRef.current) {
          suppressBlurCommitRef.current = false;
          return;
        }
        commitBounds();
        setEditingBounds(false);
      }
    },
    [commitBounds],
  );

  const handleValueChange = useCallback(
    (vals: number[]) => {
      const next = vals[0];
      if (typeof next === "number" && Number.isFinite(next)) {
        const clamped = Math.min(safeMax, Math.max(safeMin, next));
        onChange(clamped);
      }
    },
    [safeMin, safeMax, onChange],
  );

  const handleValueCommit = useCallback(() => {
    onCommit?.();
  }, [onCommit]);

  const handleSliderKeyDown = useCallback((e: React.KeyboardEvent<HTMLSpanElement>) => {
    if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "Home" ||
      e.key === "End" ||
      e.key === "PageUp" ||
      e.key === "PageDown"
    ) {
      e.stopPropagation();
    }
  }, []);

  return (
    <div className="ls-dslider" onClick={(e) => e.stopPropagation()}>
      <div className="ls-dslider-row">
        <button
          type="button"
          className={`ls-dslider-bound ${editingBounds ? "ls-dslider-bound--active" : ""}`}
          title={LL.sidebar.sliderMin()}
          aria-label={`${name} ${LL.sidebar.sliderMin()}`}
          onMouseDown={(e) => {
            if (editingBounds) e.preventDefault();
          }}
          onClick={() => openBoundsEditor("min")}
        >
          {formatNumber(safeMin)}
        </button>

        <Slider.Root
          className="ls-dslider-root"
          min={safeMin}
          max={safeMax}
          step={effectiveStep}
          value={[clampedValue]}
          aria-label={name}
          onValueChange={handleValueChange}
          onValueCommit={handleValueCommit}
          onKeyDown={handleSliderKeyDown}
        >
          <Slider.Track className="ls-dslider-track">
            <Slider.Range className="ls-dslider-range" />
            <span className="ls-dslider-center-tick" aria-hidden="true" />
          </Slider.Track>
          <Slider.Thumb className="ls-dslider-thumb" aria-label={name}>
            <span className="ls-dslider-thumb-core" />
          </Slider.Thumb>
        </Slider.Root>

        <button
          type="button"
          className={`ls-dslider-bound ${editingBounds ? "ls-dslider-bound--active" : ""}`}
          title={LL.sidebar.sliderMax()}
          aria-label={`${name} ${LL.sidebar.sliderMax()}`}
          onMouseDown={(e) => {
            if (editingBounds) e.preventDefault();
          }}
          onClick={() => openBoundsEditor("max")}
        >
          {formatNumber(safeMax)}
        </button>
      </div>

      {editingBounds && (
        <div
          className="ls-dslider-editor"
          onBlur={handleBoundsContainerBlur}
        >
          <div className="ls-dslider-editor-bounds">
            <input
              ref={minInputRef}
              type="text"
              inputMode="decimal"
              className="ls-dslider-input"
              aria-label={LL.sidebar.sliderMin()}
              value={minDraft}
              onChange={(e) => setMinDraft(e.target.value)}
              onKeyDown={handleBoundsKeyDown}
            />
            <span className="ls-dslider-ineq" aria-hidden="true">
              &le; <em className="ls-dslider-var">{name}</em> &le;
            </span>
            <input
              ref={maxInputRef}
              type="text"
              inputMode="decimal"
              className="ls-dslider-input"
              aria-label={LL.sidebar.sliderMax()}
              value={maxDraft}
              onChange={(e) => setMaxDraft(e.target.value)}
              onKeyDown={handleBoundsKeyDown}
            />
          </div>

          <label className="ls-dslider-editor-step">
            <span className="ls-dslider-step-label">{LL.sidebar.sliderStep()}:</span>
            <input
              type="text"
              inputMode="decimal"
              className="ls-dslider-input ls-dslider-input--step"
              aria-label={LL.sidebar.sliderStep()}
              placeholder="—"
              value={stepDraft}
              onChange={(e) => setStepDraft(e.target.value)}
              onKeyDown={handleBoundsKeyDown}
            />
          </label>
        </div>
      )}
    </div>
  );
});
