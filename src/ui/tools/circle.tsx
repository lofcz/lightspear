import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#0d9488";
const SLATE_INK = "#334155";

const CircleGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const strokeColor = active ? ACCENT : SLATE_INK;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Crisp geometric circle with subtle Mafs area wash when active */}
        <circle
          cx={10}
          cy={10}
          r={6.25}
          fill={ACCENT}
          fillOpacity={active ? 0.09 : 0}
          stroke={strokeColor}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs teal center halo + dot */}
        <circle
          cx={10}
          cy={10}
          r={3.25}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.16}
        />
        <circle cx={10} cy={10} r={1.75} fill={ACCENT} />

        {/* Upper-right circumference handle halo + knockout dot */}
        <circle
          cx={14.42}
          cy={5.58}
          r={3}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.12}
        />
        <circle
          cx={14.42}
          cy={5.58}
          r={1.75}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
          paintOrder="stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  },
);
CircleGlyph.displayName = "CircleGlyph";

export const circleTool: GeometryToolModule = {
  id: "circle2",
  i18nKey: "circle2",
  mode: EuclidianMode.CIRCLE_TWO_POINTS,
  group: "circles",
  shortcut: "C",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: CircleGlyph,
};
