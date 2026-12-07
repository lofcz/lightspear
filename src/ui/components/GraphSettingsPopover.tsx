import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Switch from "@radix-ui/react-switch";
import { Camera, Download, Maximize2, RotateCcw, Upload } from "lucide-react";
import { useI18nContext } from "../../i18n/i18n-react";
import {
  useLightspearStore,
  useViewportControlsState,
} from "../../store/useLightspearStore";
import "./components.css";
import { useWorkbenchReadOnly } from "../workbenchOptions";

export interface GraphSettingsPopoverProps {
  onImportFile: () => void;
  onExportGgb: () => void;
  onExportPng: () => void;
  children: React.ReactNode;
}

function formatBound(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function parseFiniteBound(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

interface GraphSettingsPanelProps {
  onImportFile: () => void;
  onExportGgb: () => void;
  onExportPng: () => void;
  onClose: () => void;
}

const GraphSettingsPanel = React.memo(function GraphSettingsPanel({
  onImportFile,
  onExportGgb,
  onExportPng,
  onClose,
}: GraphSettingsPanelProps) {
  const { LL } = useI18nContext();
  const readOnly = useWorkbenchReadOnly();
  const { gridVisible, axesVisible, bounds } = useViewportControlsState();

  const gridSwitchId = useId();
  const xAxisSwitchId = useId();
  const yAxisSwitchId = useId();

  const [xminDraft, setXminDraft] = useState(() => formatBound(bounds.xmin));
  const [xmaxDraft, setXmaxDraft] = useState(() => formatBound(bounds.xmax));
  const [yminDraft, setYminDraft] = useState(() => formatBound(bounds.ymin));
  const [ymaxDraft, setYmaxDraft] = useState(() => formatBound(bounds.ymax));

  const focusedAxisRef = useRef<"x" | "y" | null>(null);
  const skipXBlurCommitRef = useRef(false);
  const skipYBlurCommitRef = useRef(false);

  const xminDraftRef = useRef(xminDraft);
  const xmaxDraftRef = useRef(xmaxDraft);
  const yminDraftRef = useRef(yminDraft);
  const ymaxDraftRef = useRef(ymaxDraft);
  xminDraftRef.current = xminDraft;
  xmaxDraftRef.current = xmaxDraft;
  yminDraftRef.current = yminDraft;
  ymaxDraftRef.current = ymaxDraft;

  useEffect(() => {
    if (focusedAxisRef.current !== "x") {
      setXminDraft(formatBound(bounds.xmin));
      setXmaxDraft(formatBound(bounds.xmax));
    }
    if (focusedAxisRef.current !== "y") {
      setYminDraft(formatBound(bounds.ymin));
      setYmaxDraft(formatBound(bounds.ymax));
    }
  }, [bounds.xmin, bounds.xmax, bounds.ymin, bounds.ymax]);

  const commitXBounds = useCallback(() => {
    const { bounds: current, setBounds } = useLightspearStore.getState();
    const minStr = xminDraftRef.current.trim();
    const maxStr = xmaxDraftRef.current.trim();
    const minChanged = minStr !== formatBound(current.xmin);
    const maxChanged = maxStr !== formatBound(current.xmax);

    if (!minChanged && !maxChanged) return;

    const nextMin = minChanged ? parseFiniteBound(minStr) : current.xmin;
    const nextMax = maxChanged ? parseFiniteBound(maxStr) : current.xmax;

    if (nextMin !== null && nextMax !== null && nextMin < nextMax) {
      // Explicit custom range overrides 1:1 aspect lock
      void setBounds({ ...current, xmin: nextMin, xmax: nextMax }, false);
    } else {
      setXminDraft(formatBound(current.xmin));
      setXmaxDraft(formatBound(current.xmax));
    }
  }, []);

  const commitYBounds = useCallback(() => {
    const { bounds: current, setBounds } = useLightspearStore.getState();
    const minStr = yminDraftRef.current.trim();
    const maxStr = ymaxDraftRef.current.trim();
    const minChanged = minStr !== formatBound(current.ymin);
    const maxChanged = maxStr !== formatBound(current.ymax);

    if (!minChanged && !maxChanged) return;

    const nextMin = minChanged ? parseFiniteBound(minStr) : current.ymin;
    const nextMax = maxChanged ? parseFiniteBound(maxStr) : current.ymax;

    if (nextMin !== null && nextMax !== null && nextMin < nextMax) {
      // Explicit custom range overrides 1:1 aspect lock
      void setBounds({ ...current, ymin: nextMin, ymax: nextMax }, false);
    } else {
      setYminDraft(formatBound(current.ymin));
      setYmaxDraft(formatBound(current.ymax));
    }
  }, []);

  const handleXRowBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        if (focusedAxisRef.current === "x") {
          focusedAxisRef.current = null;
        }
        if (skipXBlurCommitRef.current) {
          skipXBlurCommitRef.current = false;
          return;
        }
        commitXBounds();
      }
    },
    [commitXBounds],
  );

  const handleYRowBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        if (focusedAxisRef.current === "y") {
          focusedAxisRef.current = null;
        }
        if (skipYBlurCommitRef.current) {
          skipYBlurCommitRef.current = false;
          return;
        }
        commitYBounds();
      }
    },
    [commitYBounds],
  );

  const handleXKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        skipXBlurCommitRef.current = true;
        focusedAxisRef.current = null;
        commitXBounds();
        e.currentTarget.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        const { bounds: current } = useLightspearStore.getState();
        skipXBlurCommitRef.current = true;
        focusedAxisRef.current = null;
        setXminDraft(formatBound(current.xmin));
        setXmaxDraft(formatBound(current.xmax));
        e.currentTarget.blur();
      }
    },
    [commitXBounds],
  );

  const handleYKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        skipYBlurCommitRef.current = true;
        focusedAxisRef.current = null;
        commitYBounds();
        e.currentTarget.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        const { bounds: current } = useLightspearStore.getState();
        skipYBlurCommitRef.current = true;
        focusedAxisRef.current = null;
        setYminDraft(formatBound(current.ymin));
        setYmaxDraft(formatBound(current.ymax));
        e.currentTarget.blur();
      }
    },
    [commitYBounds],
  );

  const handleToggleGrid = useCallback((visible: boolean) => {
    void useLightspearStore.getState().setGridVisible(visible);
  }, []);

  const handleToggleXAxis = useCallback((checked: boolean) => {
    const { axesVisible: currentAxes, setAxesVisible } = useLightspearStore.getState();
    void setAxesVisible(checked, currentAxes.y);
  }, []);

  const handleToggleYAxis = useCallback((checked: boolean) => {
    const { axesVisible: currentAxes, setAxesVisible } = useLightspearStore.getState();
    void setAxesVisible(currentAxes.x, checked);
  }, []);

  const suppressPendingBoundCommits = useCallback(() => {
    skipXBlurCommitRef.current = true;
    skipYBlurCommitRef.current = true;
    focusedAxisRef.current = null;
  }, []);

  const syncDraftsFromStore = useCallback(() => {
    const current = useLightspearStore.getState().bounds;
    setXminDraft(formatBound(current.xmin));
    setXmaxDraft(formatBound(current.xmax));
    setYminDraft(formatBound(current.ymin));
    setYmaxDraft(formatBound(current.ymax));
  }, []);

  const handleResetView = useCallback(() => {
    focusedAxisRef.current = null;
    void useLightspearStore.getState().resetView().then(syncDraftsFromStore);
  }, [syncDraftsFromStore]);

  const handleFitObjects = useCallback(() => {
    focusedAxisRef.current = null;
    void useLightspearStore.getState().fitObjects().then(syncDraftsFromStore);
  }, [syncDraftsFromStore]);

  return (
    <>
      <div className="ls-settings-header">
        <h3 className="ls-settings-title">{LL.settings.title()}</h3>
      </div>

      <div className="ls-settings-body">
        <div className="ls-switch-row">
          <label htmlFor={gridSwitchId} className="ls-switch-label">
            {LL.settings.grid()}
          </label>
          <Switch.Root
            id={gridSwitchId}
            className="ls-switch-root"
            checked={gridVisible}
            aria-label={LL.settings.grid()}
            onCheckedChange={handleToggleGrid}
          >
            <Switch.Thumb className="ls-switch-thumb" />
          </Switch.Root>
        </div>

        <div className="ls-settings-divider" />

        <div className="ls-settings-axis-block">
          <div className="ls-switch-row">
            <label htmlFor={xAxisSwitchId} className="ls-switch-label">
              {LL.settings.xAxis()}
            </label>
            <Switch.Root
              id={xAxisSwitchId}
              className="ls-switch-root"
              checked={axesVisible.x}
              aria-label={LL.settings.xAxis()}
              onCheckedChange={handleToggleXAxis}
            >
              <Switch.Thumb className="ls-switch-thumb" />
            </Switch.Root>
          </div>
          <div className="ls-bounds-row" onBlur={handleXRowBlur}>
            <input
              type="text"
              inputMode="decimal"
              className="ls-bounds-input"
              aria-label={`${LL.settings.xAxis()} min`}
              value={xminDraft}
              onFocus={() => {
                focusedAxisRef.current = "x";
                skipXBlurCommitRef.current = false;
              }}
              onChange={(e) => setXminDraft(e.target.value)}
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
              onFocus={() => {
                focusedAxisRef.current = "x";
                skipXBlurCommitRef.current = false;
              }}
              onChange={(e) => setXmaxDraft(e.target.value)}
              onKeyDown={handleXKeyDown}
            />
          </div>
        </div>

        <div className="ls-settings-divider" />

        <div className="ls-settings-axis-block">
          <div className="ls-switch-row">
            <label htmlFor={yAxisSwitchId} className="ls-switch-label">
              {LL.settings.yAxis()}
            </label>
            <Switch.Root
              id={yAxisSwitchId}
              className="ls-switch-root"
              checked={axesVisible.y}
              aria-label={LL.settings.yAxis()}
              onCheckedChange={handleToggleYAxis}
            >
              <Switch.Thumb className="ls-switch-thumb" />
            </Switch.Root>
          </div>
          <div className="ls-bounds-row" onBlur={handleYRowBlur}>
            <input
              type="text"
              inputMode="decimal"
              className="ls-bounds-input"
              aria-label={`${LL.settings.yAxis()} min`}
              value={yminDraft}
              onFocus={() => {
                focusedAxisRef.current = "y";
                skipYBlurCommitRef.current = false;
              }}
              onChange={(e) => setYminDraft(e.target.value)}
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
              onFocus={() => {
                focusedAxisRef.current = "y";
                skipYBlurCommitRef.current = false;
              }}
              onChange={(e) => setYmaxDraft(e.target.value)}
              onKeyDown={handleYKeyDown}
            />
          </div>
        </div>
      </div>

      <div className="ls-settings-footer">
        <div className="ls-settings-export-row">
          <button
            type="button"
            className="ls-settings-action-btn"
            onMouseDown={suppressPendingBoundCommits}
            onClick={handleResetView}
          >
            <RotateCcw size={13} strokeWidth={2} />
            <span>{LL.settings.resetView()}</span>
          </button>
          <button
            type="button"
            className="ls-settings-action-btn"
            onMouseDown={suppressPendingBoundCommits}
            onClick={handleFitObjects}
          >
            <Maximize2 size={13} strokeWidth={2} />
            <span>{LL.settings.fitObjects()}</span>
          </button>
        </div>
        {!readOnly && (
        <div className="ls-settings-import-row">
          <button
            type="button"
            className="ls-settings-action-btn"
            onClick={() => {
              onImportFile();
              onClose();
            }}
          >
            <Upload size={13} strokeWidth={2} />
            <span>{LL.settings.importFile()}</span>
          </button>
        </div>
        )}
        <div className="ls-settings-export-row">
          <button
            type="button"
            className="ls-settings-action-btn"
            onClick={() => {
              onExportGgb();
              onClose();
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
              onClose();
            }}
          >
            <Camera size={13} strokeWidth={2} />
            <span>{LL.settings.exportPng()}</span>
          </button>
        </div>
      </div>
    </>
  );
});

export const GraphSettingsPopover = React.memo(function GraphSettingsPopover({
  onImportFile,
  onExportGgb,
  onExportPng,
  children,
}: GraphSettingsPopoverProps) {
  const [open, setOpen] = useState(false);

  const handleClose = useCallback(() => {
    setOpen(false);
  }, []);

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
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key !== "Escape") {
              e.stopPropagation();
            }
          }}
        >
          <GraphSettingsPanel
            onImportFile={onImportFile}
            onExportGgb={onExportGgb}
            onExportPng={onExportPng}
            onClose={handleClose}
          />
          <Popover.Arrow className="ls-popover-arrow" width={12} height={6} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
