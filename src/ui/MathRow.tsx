import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, X } from "lucide-react";
import "mathlive";
import type { MathfieldElement } from "mathlive";
import type { LightspearObjectPatch, LightspearSceneObject } from "../bridge/types";
import { useI18nContext } from "../i18n/i18n-react";
import { DesmosSlider } from "./components/DesmosSlider";
import { StylePopover } from "./components/StylePopover";
import "./components/components.css";

export interface MathRowProps {
  index: number;
  object: LightspearSceneObject;
  active: boolean;
  editListMode: boolean;
  onFocusRow: () => void;
  onEvalLatex: (objectName: string, latex: string) => Promise<void>;
  onUpdate: (name: string, patch: LightspearObjectPatch) => Promise<void>;
  onSliderChange: (name: string, value: number) => Promise<void>;
  onSliderBoundsChange: (
    name: string,
    bounds: { min?: number; max?: number; step?: number },
  ) => Promise<void>;
  onToggleAnimate: (name: string, animating: boolean) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "math-field": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        ref?: React.Ref<MathfieldElement>;
        placeholder?: string;
      };
    }
  }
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

export function MathRow({
  index,
  object,
  active,
  editListMode,
  onFocusRow,
  onEvalLatex,
  onUpdate,
  onSliderChange,
  onSliderBoundsChange,
  onToggleAnimate,
  onDelete,
}: MathRowProps) {
  const { LL } = useI18nContext();
  const mfRef = useRef<MathfieldElement | null>(null);
  const initialFocusLatexRef = useRef<string>("");
  const skipNextBlurCommitRef = useRef(false);

  const [editing, setEditing] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);

  const displayLatex = (
    object.symbolicLatex ||
    object.expressionInput ||
    object.latex ||
    object.name
  ).trim();

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf || editing) return;
    if (mf.value !== displayLatex) {
      mf.value = displayLatex;
    }
  }, [displayLatex, editing]);

  const commitExpression = async (force: boolean) => {
    const mf = mfRef.current;
    if (!mf) return;
    const latex = mf.getValue("latex-without-placeholders").trim();
    if (!latex) {
      mf.value = displayLatex;
      return;
    }
    if (!force && latex === initialFocusLatexRef.current) {
      return;
    }
    initialFocusLatexRef.current = latex;
    await onEvalLatex(object.name, latex);
  };

  const isSlider =
    object.type === "numeric" && (object.slider !== undefined || object.independent);
  const isPoint = object.type === "point";
  const sliderMin = object.slider?.min ?? -10;
  const sliderMax = object.slider?.max ?? 10;
  const sliderStep = object.slider?.step ?? 0.1;
  const sliderVal = object.value ?? 0;
  const animating = Boolean(object.slider?.animating);

  const rawEval = object.evaluatedValue?.trim();
  const formattedEval = rawEval
    ? rawEval.startsWith("=")
      ? rawEval
      : `= ${rawEval}`
    : null;

  const badgeColor = object.color || "#2d70b3";
  const badgeTitle = editListMode
    ? LL.sidebar.styleOptions()
    : object.visible
      ? LL.sidebar.hideObject()
      : LL.sidebar.showObject();

  return (
    <div
      className={[
        "ls-math-row",
        active ? "ls-math-row--active" : "",
        !object.visible && !isSlider ? "ls-math-row--hidden" : "",
        editListMode ? "ls-math-row--edit-mode" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onMouseDown={() => onFocusRow()}
    >
      <div className="ls-math-gutter">
        <span className="ls-math-index">{index + 1}</span>

        {isSlider ? (
          <button
            type="button"
            className={`ls-math-play ${animating ? "ls-math-play--playing" : ""}`}
            title={animating ? LL.sidebar.pauseSlider() : LL.sidebar.playSlider()}
            aria-label={animating ? LL.sidebar.pauseSlider() : LL.sidebar.playSlider()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void onToggleAnimate(object.name, !animating);
            }}
          >
            {animating ? (
              <Pause size={12} strokeWidth={2.4} fill="currentColor" />
            ) : (
              <Play size={12} strokeWidth={2.4} fill="currentColor" style={{ marginLeft: 1 }} />
            )}
          </button>
        ) : (
          <StylePopover
            open={styleOpen}
            onOpenChange={setStyleOpen}
            object={object}
            onUpdate={(patch) => void onUpdate(object.name, patch)}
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
                  void onUpdate(object.name, { visible: !object.visible });
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setStyleOpen(true);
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
        )}
      </div>

      <div className="ls-math-body">
        <div className="ls-math-main">
          <math-field
            ref={mfRef}
            className="ls-math-field"
            onFocus={() => {
              setEditing(true);
              onFocusRow();
              const mf = mfRef.current;
              initialFocusLatexRef.current = mf
                ? mf.getValue("latex-without-placeholders").trim()
                : displayLatex;
            }}
            onBlur={() => {
              setEditing(false);
              if (skipNextBlurCommitRef.current) {
                skipNextBlurCommitRef.current = false;
                return;
              }
              void commitExpression(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                skipNextBlurCommitRef.current = true;
                void commitExpression(true).finally(() => {
                  skipNextBlurCommitRef.current = false;
                });
              }
            }}
          />

          <button
            type="button"
            className="ls-math-delete"
            title={LL.sidebar.deleteObject()}
            aria-label={`${LL.sidebar.deleteObject()} ${object.name}`}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void onDelete(object.name);
            }}
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        {formattedEval && (
          <div className="ls-math-eval-row">
            <span className="ls-math-eval-badge">{formattedEval}</span>
          </div>
        )}

        {isSlider && (
          <div className="ls-math-slider-wrap">
            <DesmosSlider
              name={object.name}
              value={sliderVal}
              min={sliderMin}
              max={sliderMax}
              step={sliderStep}
              onChange={(val) => void onSliderChange(object.name, val)}
              onBoundsChange={(bounds) => void onSliderBoundsChange(object.name, bounds)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
