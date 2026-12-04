import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#1e293b";
const POINTER_PATH =
  "M 4.4 2.8 L 4.4 14.6 L 7.3 11.8 L 9.5 16.4 L 11.0 15.7 L 8.8 11.1 L 13.6 10.6 Z";

const MoveGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Subtle Mafs-style interactive drag anchor & halo */}
        <circle
          cx={15}
          cy={14.5}
          r={3.1}
          fill={ACCENT}
          fillOpacity={active ? 0.2 : 0.12}
        />
        <circle
          cx={15}
          cy={14.5}
          r={1.7}
          fill={ACCENT}
          fillOpacity={active ? 0.95 : 0.8}
          stroke="#ffffff"
          strokeWidth={1.2}
        />

        {/* Crisp white outline halo around the pointer arrow */}
        <path
          d={POINTER_PATH}
          stroke="#ffffff"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Sharp Desmos Geometry pointer cursor */}
        <path
          d={POINTER_PATH}
          fill={ink}
          stroke={ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  },
);

MoveGlyph.displayName = "MoveGlyph";

export const moveTool: GeometryToolModule = {
  id: "move",
  i18nKey: "move",
  mode: EuclidianMode.MOVE,
  group: "basic",
  shortcut: "V",
  accent: ACCENT,
  steps: 0,
  cursor: "default",
  targetKind: "canvas",
  Glyph: MoveGlyph,
};
