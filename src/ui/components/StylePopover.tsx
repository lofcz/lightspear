import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Slider from "@radix-ui/react-slider";
import * as Switch from "@radix-ui/react-switch";
import type { LightspearObjectPatch, LightspearSceneObject } from "../../bridge/types";
import { useI18nContext } from "../../i18n/i18n-react";
import "./components.css";

export interface StylePopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  object: LightspearSceneObject;
  onUpdate: (patch: LightspearObjectPatch) => void;
  children: React.ReactNode;
}

const DESMOS_PALETTE = [
  "#2d70b3",
  "#c74440",
  "#388c46",
  "#6042a6",
  "#fa7e19",
  "#0d9488",
  "#1e293b",
] as const;

export const StylePopover = React.memo(function StylePopover({
  open,
  onOpenChange,
  object,
  onUpdate,
  children,
}: StylePopoverProps) {
  const { LL } = useI18nContext();
  const showLabelSwitchId = useId();
  const lockObjectSwitchId = useId();

  const isPoint = object.type === "point";
  const minSize = isPoint ? 2 : 1;
  const maxSize = isPoint ? 9 : 10;
  const rawSize = isPoint ? object.pointSize : object.lineThickness;
  const propSize = Math.min(
    maxSize,
    Math.max(
      minSize,
      Number.isFinite(rawSize) && rawSize > 0 ? Math.round(rawSize) : isPoint ? 4 : 3,
    ),
  );

  const [sizeDraft, setSizeDraft] = useState(propSize);
  const [captionDraft, setCaptionDraft] = useState(object.caption ?? "");

  const isDraggingSizeRef = useRef(false);
  const lastSentSizeRef = useRef(propSize);
  const captionFocusedRef = useRef(false);
  const skipCaptionBlurRef = useRef(false);
  const captionDraftRef = useRef(captionDraft);
  captionDraftRef.current = captionDraft;

  useEffect(() => {
    if (!isDraggingSizeRef.current) {
      setSizeDraft(propSize);
      lastSentSizeRef.current = propSize;
    }
  }, [propSize, open]);

  useEffect(() => {
    if (!captionFocusedRef.current) {
      const nextCaption = object.caption ?? "";
      setCaptionDraft(nextCaption);
      captionDraftRef.current = nextCaption;
    }
  }, [object.caption, open]);

  const normalizedColor = (object.color || "").trim().toLowerCase();
  const sizeLabel = isPoint ? LL.style.pointSize() : LL.style.thickness();

  const lineStyles = useMemo(
    () =>
      [
        { value: 0, label: LL.style.solid(), dashArray: undefined },
        { value: 1, label: LL.style.dashed(), dashArray: "6 4" },
        { value: 3, label: LL.style.dotted(), dashArray: "1.5 4.5" },
      ] as const,
    [LL],
  );

  const commitCaption = useCallback(() => {
    const nextCaption = captionDraftRef.current;
    if (nextCaption !== (object.caption ?? "")) {
      onUpdate({ caption: nextCaption });
    }
  }, [object.caption, onUpdate]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        isDraggingSizeRef.current = false;
        if (captionFocusedRef.current) {
          captionFocusedRef.current = false;
          commitCaption();
        }
      }
      onOpenChange(nextOpen);
    },
    [commitCaption, onOpenChange],
  );

  const handleSizeChange = useCallback(
    (vals: number[]) => {
      const next = vals[0];
      if (typeof next === "number" && Number.isFinite(next)) {
        const clamped = Math.min(maxSize, Math.max(minSize, Math.round(next)));
        isDraggingSizeRef.current = true;
        setSizeDraft(clamped);
        if (clamped !== lastSentSizeRef.current) {
          lastSentSizeRef.current = clamped;
          onUpdate(isPoint ? { pointSize: clamped } : { lineThickness: clamped });
        }
      }
    },
    [isPoint, minSize, maxSize, onUpdate],
  );

  const handleSizeCommit = useCallback(() => {
    isDraggingSizeRef.current = false;
  }, []);

  const handleContentKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") {
      e.stopPropagation();
    }
  }, []);

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="start"
          sideOffset={10}
          collisionPadding={12}
          className="ls-popover ls-style-popover"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={handleContentKeyDown}
        >
          <div className="ls-popover-section">
            <div className="ls-popover-label">{LL.style.color()}</div>
            <div className="ls-swatch-grid" role="radiogroup" aria-label={LL.style.color()}>
              {DESMOS_PALETTE.map((hex) => {
                const selected = normalizedColor === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={hex}
                    className={`ls-swatch-btn ${selected ? "ls-swatch-btn--selected" : ""}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => {
                      if (!selected) {
                        onUpdate({ color: hex });
                      }
                    }}
                  >
                    {selected && (
                      <svg
                        viewBox="0 0 16 16"
                        width="13"
                        height="13"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3.5 8.2L6.6 11.2L12.5 5.1"
                          stroke="#ffffff"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {!isPoint && (
            <div className="ls-popover-section">
              <div className="ls-popover-label">{LL.style.lineStyle()}</div>
              <div
                className="ls-linestyle-group"
                role="radiogroup"
                aria-label={LL.style.lineStyle()}
              >
                {lineStyles.map((opt) => {
                  const selected =
                    object.lineStyle === opt.value ||
                    (opt.value === 1 && object.lineStyle === 2);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={opt.label}
                      title={opt.label}
                      className={`ls-linestyle-btn ${selected ? "ls-linestyle-btn--active" : ""}`}
                      onClick={() => {
                        if (!selected) {
                          onUpdate({ lineStyle: opt.value });
                        }
                      }}
                    >
                      <svg viewBox="0 0 36 14" width="36" height="14" aria-hidden="true">
                        <line
                          x1="2"
                          y1="7"
                          x2="34"
                          y2="7"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeDasharray={opt.dashArray}
                        />
                      </svg>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="ls-popover-section">
            <div className="ls-popover-row-head">
              <span className="ls-popover-label">{sizeLabel}</span>
              <span className="ls-popover-value">{sizeDraft}</span>
            </div>
            <Slider.Root
              className="ls-style-slider-root"
              min={minSize}
              max={maxSize}
              step={1}
              value={[sizeDraft]}
              aria-label={sizeLabel}
              onValueChange={handleSizeChange}
              onValueCommit={handleSizeCommit}
            >
              <Slider.Track className="ls-style-slider-track">
                <Slider.Range className="ls-style-slider-range" />
              </Slider.Track>
              <Slider.Thumb className="ls-style-slider-thumb" aria-label={sizeLabel} />
            </Slider.Root>
          </div>

          <div className="ls-popover-section ls-popover-section--divider">
            <div className="ls-switch-row">
              <label htmlFor={showLabelSwitchId} className="ls-switch-label">
                {LL.style.showLabel()}
              </label>
              <Switch.Root
                id={showLabelSwitchId}
                className="ls-switch-root"
                checked={Boolean(object.labelVisible)}
                aria-label={LL.style.showLabel()}
                onCheckedChange={(checked) => onUpdate({ labelVisible: checked })}
              >
                <Switch.Thumb className="ls-switch-thumb" />
              </Switch.Root>
            </div>

            {object.labelVisible && (
              <div className="ls-caption-wrap">
                <input
                  type="text"
                  className="ls-caption-input"
                  value={captionDraft}
                  placeholder={LL.style.labelPlaceholder()}
                  aria-label={LL.style.labelCaption()}
                  onFocus={() => {
                    captionFocusedRef.current = true;
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    captionDraftRef.current = nextVal;
                    setCaptionDraft(nextVal);
                  }}
                  onBlur={() => {
                    captionFocusedRef.current = false;
                    if (skipCaptionBlurRef.current) {
                      skipCaptionBlurRef.current = false;
                      return;
                    }
                    commitCaption();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.stopPropagation();
                      skipCaptionBlurRef.current = true;
                      commitCaption();
                      e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                      const savedCaption = object.caption ?? "";
                      if (captionDraftRef.current !== savedCaption) {
                        e.preventDefault();
                        e.stopPropagation();
                        skipCaptionBlurRef.current = true;
                        captionDraftRef.current = savedCaption;
                        setCaptionDraft(savedCaption);
                        e.currentTarget.blur();
                      }
                    }
                  }}
                />
              </div>
            )}
          </div>

          <div className="ls-popover-section ls-popover-section--divider">
            <div className="ls-switch-row">
              <label htmlFor={lockObjectSwitchId} className="ls-switch-label">
                {LL.style.lockObject()}
              </label>
              <Switch.Root
                id={lockObjectSwitchId}
                className="ls-switch-root"
                checked={Boolean(object.fixed)}
                aria-label={LL.style.lockObject()}
                onCheckedChange={(checked) => onUpdate({ fixed: checked })}
              >
                <Switch.Thumb className="ls-switch-thumb" />
              </Switch.Root>
            </div>
          </div>

          <Popover.Arrow className="ls-popover-arrow" width={12} height={6} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
