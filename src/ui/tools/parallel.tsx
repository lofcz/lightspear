import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#6042a6";

const ParallelGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Reference base line */}
        <line
          x1={6.5}
          y1={17.5}
          x2={17.5}
          y2={6.5}
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
        />
        {/* Base line parallel chevron tick */}
        <path
          d="M 12.3 9.5 L 14.5 9.5 L 14.5 11.7"
          stroke={ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Constructed parallel line */}
        <line
          x1={2.5}
          y1={13.5}
          x2={13.5}
          y2={2.5}
          stroke={ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
        />
        {/* Constructed line parallel chevron tick */}
        <path
          d="M 8.3 5.5 L 10.5 5.5 L 10.5 7.7"
          stroke={ACCENT}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Defining point halo & handle with crisp white knockout */}
        <circle
          cx={5.5}
          cy={10.5}
          r={active ? 4.2 : 3.6}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.14}
        />
        <circle
          cx={5.5}
          cy={10.5}
          r={2.3}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

ParallelGlyph.displayName = "ParallelGlyph";

export const parallelTool: GeometryToolModule = {
  id: "parallel",
  i18nKey: "parallel",
  mode: EuclidianMode.PARALLEL,
  group: "construct",
  shortcut: "H",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: ParallelGlyph,
};
