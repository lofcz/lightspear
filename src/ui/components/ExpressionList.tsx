import React, { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import type { MathfieldElement } from "mathlive";
import {
  useExpressionRowIds,
  useLightspearStore,
  type ExpressionRowItem,
} from "../../store/useLightspearStore";
import { MathRow } from "../MathRow";
import { useWorkbenchReadOnly } from "../workbenchOptions";
import "./components.css";

export interface ExpressionListHandle {
  focusNewRow: () => void;
}

export interface ExpressionListProps {
  className?: string;
}

function isEmptyDraftRow(row: ExpressionRowItem | undefined): boolean {
  return Boolean(
    row && row.objectName === null && row.draftLatex.trim() === "" && row.error === null,
  );
}

function applyFieldFocus(mf: MathfieldElement, cursor: "start" | "end"): void {
  mf.closest(".ls-math-row")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  mf.focus();
  try {
    mf.position = cursor === "start" ? 0 : mf.lastOffset;
  } catch {
    // Ignore if MathLive has not finalized layout yet
  }
}

const ExpressionListInner = forwardRef<ExpressionListHandle, ExpressionListProps>(
  function ExpressionListInner({ className }, ref) {
    // Subscribes ONLY to ordered row IDs (never re-renders while typing inside a row!)
    const rowIds = useExpressionRowIds();
    const readOnly = useWorkbenchReadOnly();
    const readOnlyRef = useRef(readOnly);
    readOnlyRef.current = readOnly;
    const fieldMapRef = useRef<Map<string, MathfieldElement>>(new Map());
    const pendingFocusRef = useRef<{ rowId: string; cursor: "start" | "end" } | null>(null);

    const focusRowById = useCallback((rowId: string, cursor: "start" | "end" = "end") => {
      useLightspearStore.getState().setActiveRowId(rowId);
      const mf = fieldMapRef.current.get(rowId);
      if (mf) {
        pendingFocusRef.current = null;
        applyFieldFocus(mf, cursor);
      } else {
        pendingFocusRef.current = { rowId, cursor };
      }
    }, []);

    const registerField = useCallback((rowId: string, mf: MathfieldElement | null) => {
      if (mf) {
        fieldMapRef.current.set(rowId, mf);
        const pending = pendingFocusRef.current;
        if (pending && pending.rowId === rowId) {
          pendingFocusRef.current = null;
          applyFieldFocus(mf, pending.cursor);
          if (document.activeElement !== mf) {
            requestAnimationFrame(() => {
              const current = fieldMapRef.current.get(rowId);
              if (current) {
                applyFieldFocus(current, pending.cursor);
              }
            });
          }
        }
      } else {
        fieldMapRef.current.delete(rowId);
      }
    }, []);

    const focusNewRow = useCallback(() => {
      if (readOnlyRef.current) return;
      const state = useLightspearStore.getState();
      const { rows, activeRowId } = state;

      if (activeRowId) {
        const activeIdx = rows.findIndex((r) => r.id === activeRowId);
        if (activeIdx !== -1) {
          const activeRow = rows[activeIdx];
          if (isEmptyDraftRow(activeRow)) {
            focusRowById(activeRow.id, "end");
            return;
          }
          const nextRow = rows[activeIdx + 1];
          if (activeIdx + 1 === rows.length - 1 && isEmptyDraftRow(nextRow) && nextRow) {
            focusRowById(nextRow.id, "end");
            return;
          }
          const newId = state.insertRowAfter(activeRowId);
          focusRowById(newId, "end");
          return;
        }
      }

      const lastRow = rows[rows.length - 1];
      if (isEmptyDraftRow(lastRow) && lastRow) {
        focusRowById(lastRow.id, "end");
        return;
      }

      const newId = state.insertRowAfter(null);
      focusRowById(newId, "end");
    }, [focusRowById]);

    useImperativeHandle(
      ref,
      () => ({
        focusNewRow,
      }),
      [focusNewRow],
    );

    const handleFillerMouseDown = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        e.preventDefault();
        if (readOnlyRef.current) return;
        const state = useLightspearStore.getState();
        const lastRow = state.rows[state.rows.length - 1];
        if (isEmptyDraftRow(lastRow) && lastRow) {
          focusRowById(lastRow.id, "end");
        } else {
          const newId = state.insertRowAfter(null);
          focusRowById(newId, "end");
        }
      },
      [focusRowById],
    );

    return (
      <div className={className ? `ls-expr-list ${className}` : "ls-expr-list"}>
        {rowIds.map((rowId, idx) => (
          <MathRow
            key={rowId}
            rowId={rowId}
            index={idx}
            registerField={registerField}
            onFocusRowById={focusRowById}
          />
        ))}
        <div
          className="ls-expr-filler"
          role="presentation"
          onMouseDown={handleFillerMouseDown}
        />
      </div>
    );
  },
);

export const ExpressionList = React.memo(ExpressionListInner);
ExpressionList.displayName = "ExpressionList";
