import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#0d9488";
const SLATE_INK = "#334155";

const CIRCUMFERENCE_POINTS = [
  { id: "top", cx: 10, cy: 4 },
  { id: "bottom-right", cx: 15.2, cy: 13 },
  { id: "bottom-left", cx: 4.8, cy: 13 },
] as const;

const Circle3Glyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const strokeColor = active ? ACCENT : SLATE_INK;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Geometric circle with subtle Mafs area wash when active */}
        <circle
          cx={10}
          cy={10}
          r={6}
          fill={ACCENT}
          fillOpacity={active ? 0.09 : 0}
          stroke={strokeColor}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Soft Mafs halos behind the three circumference handles */}
        {CIRCUMFERENCE_POINTS.map((pt) => (
          <circle
            key={`halo-${pt.id}`}
            cx={pt.cx}
            cy={pt.cy}
            r={3.1}
            fill={ACCENT}
            fillOpacity={active ? 0.22 : 0.14}
          />
        ))}

        {/* Three evenly spaced circumference handle dots with crisp white knockouts */}
        {CIRCUMFERENCE_POINTS.map((pt) => (
          <circle
            key={`dot-${pt.id}`}
            cx={pt.cx}
            cy={pt.cy}
            r={2}
            fill={ACCENT}
            stroke="#ffffff"
            strokeWidth={1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    );
  },
);

Circle3Glyph.displayName = "Circle3Glyph";

export const circle3Tool: GeometryToolModule = {
  id: "circle3",
  i18nKey: "circle3",
  mode: EuclidianMode.CIRCLE_THREE_POINTS,
  group: "circles",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: Circle3Glyph,
};
