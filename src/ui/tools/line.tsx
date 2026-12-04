import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const DEFINING_POINTS = [
  { cx: 7, cy: 13 },
  { cx: 13, cy: 7 },
] as const;

const LineGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";
    const haloOpacity = active ? 0.24 : 0.14;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Soft semantic halos beneath the two defining handles */}
        {DEFINING_POINTS.map(({ cx, cy }) => (
          <circle
            key={`halo-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={3.9}
            fill={ACCENT}
            fillOpacity={haloOpacity}
          />
        ))}

        {/* Infinite diagonal line spanning between corner arrowheads */}
        <line
          x1={2.7}
          y1={17.3}
          x2={17.3}
          y2={2.7}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp arrowheads indicating infinite extent in both directions */}
        <path
          d="M5.05 17.15 L2.4 17.6 L2.85 14.95"
          stroke={ink}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.95 2.85 L17.6 2.4 L17.15 5.05"
          stroke={ink}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Two cobalt defining dots with crisp white knockouts */}
        {DEFINING_POINTS.map(({ cx, cy }) => (
          <circle
            key={`dot-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={2.25}
            fill={ACCENT}
            stroke="#ffffff"
            strokeWidth={1.2}
          />
        ))}
      </svg>
    );
  },
);

LineGlyph.displayName = "LineGlyph";

export const lineTool: GeometryToolModule = {
  id: "line",
  i18nKey: "line",
  mode: EuclidianMode.JOIN,
  group: "lines",
  shortcut: "L",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: LineGlyph,
};
