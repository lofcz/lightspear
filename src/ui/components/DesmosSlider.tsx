import React, { useEffect, useRef, useState } from "react";
import * as Slider from "@radix-ui/react-slider";
import { useI18nContext } from "../../i18n/i18n-react";
import "./components.css";

export interface DesmosSliderProps {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  onBoundsChange: (bounds: { min?: number; max?: number; step?: number }) => void;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 1e6) / 1e6;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function DesmosSlider({
  name,
  value,
  min,
  max,
  step,
  onChange,
  onBoundsChange,
}: DesmosSliderProps) {
  const { LL } = useI18nContext();
  const [editingBounds, setEditingBounds] = useState(false);
  const [minDraft, setMinDraft] = useState(() => formatNumber(min));
  const [maxDraft, setMaxDraft] = useState(() => formatNumber(max));
  const [stepDraft, setStepDraft] = useState(() => formatNumber(step));
  const [focusTarget, setFocusTarget] = useState<"min" | "max" | null>(null);

  const minInputRef = useRef<HTMLInputElement | null>(null);
  const maxInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editingBounds) {
      setMinDraft(formatNumber(min));
      setMaxDraft(formatNumber(max));
      setStepDraft(formatNumber(step));
    }
  }, [min, max, step, editingBounds]);

  useEffect(() => {
    if (!editingBounds || !focusTarget) return;
    const target = focusTarget === "min" ? minInputRef.current : maxInputRef.current;
    if (target) {
      target.focus();
      target.select();
    }
    setFocusTarget(null);
  }, [editingBounds, focusTarget]);

  const safeMin = Number.isFinite(min) ? min : -10;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 10;
  const safeStep = Number.isFinite(step) && step > 0 ? step : 0.1;
  const clampedValue = Math.min(safeMax, Math.max(safeMin, Number.isFinite(value) ? value : safeMin));

  const openBoundsEditor = (which: "min" | "max") => {
    if (editingBounds) {
      commitBounds();
      setEditingBounds(false);
      return;
    }
    setMinDraft(formatNumber(safeMin));
    setMaxDraft(formatNumber(safeMax));
    setStepDraft(formatNumber(safeStep));
    setFocusTarget(which);
    setEditingBounds(true);
  };

  const commitBounds = () => {
    const parsedMin = Number(minDraft.trim());
    const parsedMax = Number(maxDraft.trim());
    const parsedStep = Number(stepDraft.trim());

    const nextMin = Number.isFinite(parsedMin) ? parsedMin : safeMin;
    const nextMax = Number.isFinite(parsedMax) ? parsedMax : safeMax;
    const nextStep = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : safeStep;

    if (nextMin >= nextMax) {
      setMinDraft(formatNumber(safeMin));
      setMaxDraft(formatNumber(safeMax));
      setStepDraft(formatNumber(safeStep));
      return;
    }

    const patch: { min?: number; max?: number; step?: number } = {};
    if (nextMin !== min) patch.min = nextMin;
    if (nextMax !== max) patch.max = nextMax;
    if (nextStep !== step) patch.step = nextStep;

    if (Object.keys(patch).length > 0) {
      onBoundsChange(patch);
    }
  };

  const handleBoundsKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitBounds();
      setEditingBounds(false);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setMinDraft(formatNumber(safeMin));
      setMaxDraft(formatNumber(safeMax));
      setStepDraft(formatNumber(safeStep));
      setEditingBounds(false);
    }
  };

  const handleBoundsContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      commitBounds();
      setEditingBounds(false);
    }
  };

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
          step={safeStep}
          value={[clampedValue]}
          aria-label={name}
          onValueChange={(vals) => {
            const next = vals[0];
            if (typeof next === "number" && Number.isFinite(next)) {
              onChange(next);
            }
          }}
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
              value={stepDraft}
              onChange={(e) => setStepDraft(e.target.value)}
              onKeyDown={handleBoundsKeyDown}
            />
          </label>
        </div>
      )}
    </div>
  );
}
