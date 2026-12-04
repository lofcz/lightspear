import React, { useEffect, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Switch from "@radix-ui/react-switch";
import { Camera, Download, RotateCcw } from "lucide-react";
import { useI18nContext } from "../../i18n/i18n-react";
import "./components.css";

export interface GraphSettingsPopoverProps {
  gridVisible: boolean;
  axesVisible: { x: boolean; y: boolean };
  bounds: { xmin: number; xmax: number; ymin: number; ymax: number };
  onToggleGrid: (visible: boolean) => void;
  onToggleAxes: (x: boolean, y: boolean) => void;
  onChangeBounds: (bounds: { xmin: number; xmax: number; ymin: number; ymax: number }) => void;
  onResetView: () => void;
  onExportGgb: () => void;
  onExportPng: () => void;
  children: React.ReactNode;
}

function formatBound(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function GraphSettingsPopover({
  gridVisible,
  axesVisible,
  bounds,
  onToggleGrid,
  onToggleAxes,
  onChangeBounds,
  onResetView,
  onExportGgb,
  onExportPng,
  children,
}: GraphSettingsPopoverProps) {
  const { LL } = useI18nContext();
  const [open, setOpen] = useState(false);

  const [xminDraft, setXminDraft] = useState(() => formatBound(bounds.xmin));
  const [xmaxDraft, setXmaxDraft] = useState(() => formatBound(bounds.xmax));
  const [yminDraft, setYminDraft] = useState(() => formatBound(bounds.ymin));
  const [ymaxDraft, setYmaxDraft] = useState(() => formatBound(bounds.ymax));

  useEffect(() => {
    setXminDraft(formatBound(bounds.xmin));
    setXmaxDraft(formatBound(bounds.xmax));
    setYminDraft(formatBound(bounds.ymin));
    setYmaxDraft(formatBound(bounds.ymax));
  }, [bounds.xmin, bounds.xmax, bounds.ymin, bounds.ymax, open]);

  const commitXBounds = () => {
    const nextMin = Number(xminDraft.trim());
    const nextMax = Number(xmaxDraft.trim());
    if (Number.isFinite(nextMin) && Number.isFinite(nextMax) && nextMin < nextMax) {
      if (nextMin !== bounds.xmin || nextMax !== bounds.xmax) {
        onChangeBounds({ ...bounds, xmin: nextMin, xmax: nextMax });
      }
    } else {
      setXminDraft(formatBound(bounds.xmin));
      setXmaxDraft(formatBound(bounds.xmax));
    }
  };

  const commitYBounds = () => {
    const nextMin = Number(yminDraft.trim());
    const nextMax = Number(ymaxDraft.trim());
    if (Number.isFinite(nextMin) && Number.isFinite(nextMax) && nextMin < nextMax) {
      if (nextMin !== bounds.ymin || nextMax !== bounds.ymax) {
        onChangeBounds({ ...bounds, ymin: nextMin, ymax: nextMax });
      }
    } else {
      setYminDraft(formatBound(bounds.ymin));
      setYmaxDraft(formatBound(bounds.ymax));
    }
  };

  const handleXKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitXBounds();
      e.currentTarget.blur();
    } else if (e.key === "Escape") {
      setXminDraft(formatBound(bounds.xmin));
      setXmaxDraft(formatBound(bounds.xmax));
      e.currentTarget.blur();
    }
  };

  const handleYKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitYBounds();
      e.currentTarget.blur();
    } else if (e.key === "Escape") {
      setYminDraft(formatBound(bounds.ymin));
      setYmaxDraft(formatBound(bounds.ymax));
      e.currentTarget.blur();
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="ls-popover ls-settings-popover"
        >
          <div className="ls-settings-header">
            <h3 className="ls-settings-title">{LL.settings.title()}</h3>
          </div>

          <div className="ls-settings-body">
            <div className="ls-switch-row">
              <span className="ls-switch-label">{LL.settings.grid()}</span>
              <Switch.Root
                className="ls-switch-root"
                checked={gridVisible}
                aria-label={LL.settings.grid()}
                onCheckedChange={onToggleGrid}
              >
                <Switch.Thumb className="ls-switch-thumb" />
              </Switch.Root>
            </div>

            <div className="ls-settings-divider" />

            <div className="ls-settings-axis-block">
              <div className="ls-switch-row">
                <span className="ls-switch-label">{LL.settings.xAxis()}</span>
                <Switch.Root
                  className="ls-switch-root"
                  checked={axesVisible.x}
                  aria-label={LL.settings.xAxis()}
                  onCheckedChange={(checked) => onToggleAxes(checked, axesVisible.y)}
                >
                  <Switch.Thumb className="ls-switch-thumb" />
                </Switch.Root>
              </div>
              <div className="ls-bounds-row">
                <input
                  type="text"
                  inputMode="decimal"
                  className="ls-bounds-input"
                  aria-label={`${LL.settings.xAxis()} min`}
                  value={xminDraft}
                  onChange={(e) => setXminDraft(e.target.value)}
                  onBlur={commitXBounds}
                  onKeyDown={handleXKeyDown}
                />
                <span className="ls-bounds-ineq" aria-hidden="true">
                  &le; <em>x</em> &le;
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="ls-bounds-input"
                  aria-label={`${LL.settings.xAxis()} max`}
                  value={xmaxDraft}
                  onChange={(e) => setXmaxDraft(e.target.value)}
                  onBlur={commitXBounds}
                  onKeyDown={handleXKeyDown}
                />
              </div>
            </div>

            <div className="ls-settings-divider" />

            <div className="ls-settings-axis-block">
              <div className="ls-switch-row">
                <span className="ls-switch-label">{LL.settings.yAxis()}</span>
                <Switch.Root
                  className="ls-switch-root"
                  checked={axesVisible.y}
                  aria-label={LL.settings.yAxis()}
                  onCheckedChange={(checked) => onToggleAxes(axesVisible.x, checked)}
                >
                  <Switch.Thumb className="ls-switch-thumb" />
                </Switch.Root>
              </div>
              <div className="ls-bounds-row">
                <input
                  type="text"
                  inputMode="decimal"
                  className="ls-bounds-input"
                  aria-label={`${LL.settings.yAxis()} min`}
                  value={yminDraft}
                  onChange={(e) => setYminDraft(e.target.value)}
                  onBlur={commitYBounds}
                  onKeyDown={handleYKeyDown}
                />
                <span className="ls-bounds-ineq" aria-hidden="true">
                  &le; <em>y</em> &le;
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="ls-bounds-input"
                  aria-label={`${LL.settings.yAxis()} max`}
                  value={ymaxDraft}
                  onChange={(e) => setYmaxDraft(e.target.value)}
                  onBlur={commitYBounds}
                  onKeyDown={handleYKeyDown}
                />
              </div>
            </div>
          </div>

          <div className="ls-settings-footer">
            <button
              type="button"
              className="ls-settings-action-btn"
              onClick={onResetView}
            >
              <RotateCcw size={13} strokeWidth={2} />
              <span>{LL.settings.resetView()}</span>
            </button>
            <div className="ls-settings-export-row">
              <button
                type="button"
                className="ls-settings-action-btn"
                onClick={() => {
                  onExportGgb();
                  setOpen(false);
                }}
              >
                <Download size={13} strokeWidth={2} />
                <span>{LL.settings.exportGgb()}</span>
              </button>
              <button
                type="button"
                className="ls-settings-action-btn"
                onClick={() => {
                  onExportPng();
                  setOpen(false);
                }}
              >
                <Camera size={13} strokeWidth={2} />
                <span>{LL.settings.exportPng()}</span>
              </button>
            </div>
          </div>

          <Popover.Arrow className="ls-popover-arrow" width={12} height={6} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
