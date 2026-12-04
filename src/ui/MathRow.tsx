import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Pause, Play, Trash2 } from "lucide-react";
import "mathlive";
import type { MathfieldElement } from "mathlive";
import type { LightspearSceneObject } from "../bridge/types";
import { COLOR_SWATCHES } from "./toolsCatalog";

interface MathRowProps {
  index: number;
  object: LightspearSceneObject;
  onEvalLatex: (objectName: string, latex: string) => Promise<void>;
  onToggleVisible: (name: string, visible: boolean) => Promise<void>;
  onChangeColor: (name: string, color: string) => Promise<void>;
  onSliderChange: (name: string, value: number) => Promise<void>;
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

export function MathRow({
  index,
  object,
  onEvalLatex,
  onToggleVisible,
  onChangeColor,
  onSliderChange,
  onToggleAnimate,
  onDelete,
}: MathRowProps) {
  const mfRef = useRef<MathfieldElement | null>(null);
  const [showColors, setShowColors] = useState(false);
  const [editing, setEditing] = useState(false);

  const displayExpression = object.definition
    ? `${object.name} = ${object.definition}`
    : object.valueString || object.name;

  const displayLatex = (() => {
    const raw = (object.latex || "").trim();
    if (!raw) return displayExpression;
    if (object.type === "function") {
      return raw.includes("=") ? raw : `${object.name}(x) = ${raw}`;
    }
    if (object.type === "line" || object.type === "conic" || object.type === "circle") {
      return raw.includes(":") ? raw : `${object.name}:\\;${raw}`;
    }
    return raw.includes("=") ? raw : `${object.name} = ${raw}`;
  })();

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf || editing) return;
    if (mf.value !== displayLatex) {
      mf.value = displayLatex;
    }
  }, [displayLatex, editing]);

  const commitExpression = async () => {
    const mf = mfRef.current;
    if (!mf) return;
    setEditing(false);
    const latex = mf.getValue("latex-without-placeholders").trim();
    if (!latex) return;
    await onEvalLatex(object.name, latex);
  };

  const isSlider = object.type === "numeric" && (object.slider !== undefined || object.independent);
  const sliderMin = object.slider?.min ?? -10;
  const sliderMax = object.slider?.max ?? 10;
  const sliderStep = object.slider?.step ?? 0.1;
  const sliderVal = object.value ?? 0;
  const animating = Boolean(object.slider?.animating);

  return (
    <div className={`ls-expr-row ${!object.visible && !isSlider ? "ls-expr-hidden" : ""}`}>
      <div className="ls-expr-gutter">
        <span className="ls-expr-index">{index + 1}</span>
        {!isSlider ? (
          <div className="ls-color-wrap">
            <button
              type="button"
              className="ls-color-dot"
              style={{
                backgroundColor: object.visible ? object.color : "transparent",
                borderColor: object.color,
              }}
              title={object.visible ? "Hide object (right-click for color)" : "Show object"}
              onClick={() => void onToggleVisible(object.name, !object.visible)}
              onContextMenu={(e) => {
                e.preventDefault();
                setShowColors((v) => !v);
              }}
            >
              {object.visible ? null : <EyeOff size={10} />}
            </button>
            {showColors && (
              <div className="ls-color-popover" onMouseLeave={() => setShowColors(false)}>
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="ls-swatch"
                    style={{ backgroundColor: hex }}
                    onClick={() => {
                      setShowColors(false);
                      void onChangeColor(object.name, hex);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="ls-play-btn"
            title={animating ? "Pause animation" : "Animate slider"}
            onClick={() => void onToggleAnimate(object.name, !animating)}
          >
            {animating ? <Pause size={12} /> : <Play size={12} />}
          </button>
        )}
      </div>

      <div className="ls-expr-body">
        <div className="ls-expr-top">
          <math-field
            ref={mfRef}
            className="ls-mathfield"
            onFocus={() => setEditing(true)}
            onBlur={() => void commitExpression()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void commitExpression();
              }
            }}
          />
          <div className="ls-expr-actions">
            {!isSlider && (
              <button
                type="button"
                className="ls-icon-btn"
                title="Change color"
                onClick={() => setShowColors((v) => !v)}
              >
                <span className="ls-mini-swatch" style={{ backgroundColor: object.color }} />
              </button>
            )}
            {!isSlider && (
              <button
                type="button"
                className="ls-icon-btn"
                title={object.visible ? "Hide" : "Show"}
                onClick={() => void onToggleVisible(object.name, !object.visible)}
              >
                {object.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
            )}
            <button
              type="button"
              className="ls-icon-btn ls-icon-danger"
              title={`Delete ${object.name}`}
              onClick={() => void onDelete(object.name)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {isSlider && (
          <div className="ls-slider-bar">
            <span className="ls-slider-bound">{sliderMin}</span>
            <input
              type="range"
              min={sliderMin}
              max={sliderMax}
              step={sliderStep}
              value={sliderVal}
              onChange={(e) => void onSliderChange(object.name, Number(e.target.value))}
            />
            <span className="ls-slider-bound">{sliderMax}</span>
            <span className="ls-slider-val">{Number(sliderVal.toFixed(2))}</span>
          </div>
        )}

        {!isSlider && object.valueString && (
          <div className="ls-expr-meta">
            <span className="ls-type-pill">{object.type}</span>
            <span className="ls-val-text">{object.valueString}</span>
          </div>
        )}
      </div>
    </div>
  );
}
