import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#6042a6";

const AngleBisectorGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Subtle angle sector tint */}
        <path
          d="M 3.8 16 L 12 16 A 8.2 8.2 0 0 0 6.87 8.4 Z"
          fill={ACCENT}
          fillOpacity={active ? 0.13 : 0.07}
        />

        {/* Vertex interactive halo */}
        <circle
          cx={3.8}
          cy={16}
          r={active ? 3.5 : 3.0}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.14}
        />

        {/* Subtle dual congruent angle arcs (0°..22° and 46°..68° around bisector at 34°) */}
        <path
          d="M 12 16 A 8.2 8.2 0 0 0 11.4 12.93"
          stroke={ink}
          strokeOpacity={active ? 0.65 : 0.5}
          strokeWidth={1.35}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 9.5 10.1 A 8.2 8.2 0 0 0 6.87 8.4"
          stroke={ink}
          strokeOpacity={active ? 0.65 : 0.5}
          strokeWidth={1.35}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Acute angle rays meeting at bottom-left vertex (0° and 68°) */}
        <path
          d="M 8.82 3.58 L 3.8 16 L 17.2 16"
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Purple bisecting ray splitting the 68° angle evenly at 34° */}
        <line
          x1={3.8}
          y1={16}
          x2={15.9}
          y2={7.84}
          stroke={ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Vertex anchor handle with crisp white knockout */}
        <circle
          cx={3.8}
          cy={16}
          r={2}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

AngleBisectorGlyph.displayName = "AngleBisectorGlyph";

export const angleBisectorTool: GeometryToolModule = {
  id: "angle-bisector",
  i18nKey: "angleBisector",
  mode: EuclidianMode.ANGULAR_BISECTOR,
  group: "construct",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: AngleBisectorGlyph,
};
