import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#388c46";

const VectorGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }) => {
    const ink = active ? ACCENT : "#334155";

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Interactive origin halo */}
        <circle
          cx={5}
          cy={15}
          r={active ? 4 : 3.5}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.14}
        />

        {/* Smooth thick vector shaft */}
        <line
          x1={5}
          y1={15}
          x2={13.5}
          y2={6.5}
          stroke={ink}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Sharp filled triangular arrowhead */}
        <path
          d="M16.75 3.25L11.4 4.9L15.1 8.6Z"
          fill={ACCENT}
          stroke={ACCENT}
          strokeWidth={1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Origin anchor dot with crisp white knockout */}
        <circle
          cx={5}
          cy={15}
          r={2.2}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

VectorGlyph.displayName = "VectorGlyph";

export const vectorTool: GeometryToolModule = {
  id: "vector",
  i18nKey: "vector",
  mode: EuclidianMode.VECTOR,
  group: "lines",
  shortcut: "U",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: VectorGlyph,
};
