import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#fa7e19";

const HANDLE_POINTS = [
  { cx: 4.4, cy: 14.2 },
  { cx: 15.6, cy: 5.8 },
] as const;

const SlopeGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";
    const fillOpacity = active ? 0.2 : 0.12;
    const haloOpacity = active ? 0.24 : 0.14;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Translucent rise-over-run right triangle tucked beneath the line */}
        <path
          d="M 4.4 14.2 H 15.6 V 5.8 Z"
          fill={ACCENT}
          fillOpacity={fillOpacity}
        />

        {/* Soft semantic halos behind the slope anchor handles */}
        {HANDLE_POINTS.map(({ cx, cy }) => (
          <circle
            key={`halo-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={3.4}
            fill={ACCENT}
            fillOpacity={haloOpacity}
          />
        ))}

        {/* Right-angle corner mark tucked cleanly inside the bottom-right vertex */}
        <path
          d="M 12.9 14.2 V 11.5 H 15.6"
          stroke={ACCENT}
          strokeWidth={1.35}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={active ? 0.95 : 0.85}
        />

        {/* Crisp dashed horizontal run and vertical rise legs anchored at the right-angle corner */}
        <line
          x1={15.6}
          y1={14.2}
          x2={4.4}
          y2={14.2}
          stroke={ACCENT}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="2.2 2.7"
        />
        <line
          x1={15.6}
          y1={14.2}
          x2={15.6}
          y2={5.8}
          stroke={ACCENT}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="2.2 2.7"
        />

        {/* Primary tilted slate line passing cleanly through both slope handles */}
        <line
          x1={2}
          y1={16}
          x2={18}
          y2={4}
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Interactive orange handle dots with crisp white knockouts */}
        {HANDLE_POINTS.map(({ cx, cy }) => (
          <circle
            key={`dot-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={1.8}
            fill={ACCENT}
            stroke="#ffffff"
            strokeWidth={1.2}
          />
        ))}
      </svg>
    );
  },
);

SlopeGlyph.displayName = "SlopeGlyph";

export const slopeTool: GeometryToolModule = {
  id: "slope",
  i18nKey: "slope",
  mode: EuclidianMode.SLOPE,
  group: "measure",
  accent: ACCENT,
  steps: 1,
  cursor: "pointer",
  targetKind: "object",
  Glyph: SlopeGlyph,
};
