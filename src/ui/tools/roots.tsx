import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#388c46";

/**
 * Exact x-intercepts of the parabola M 2.5 3.5 Q 10 28.5 17.5 3.5
 * with the horizontal x-axis at y = 11.5 (at t = 0.2 and t = 0.8).
 */
const ROOT_POINTS = [
  { cx: 5.5, cy: 11.5 },
  { cx: 14.5, cy: 11.5 },
] as const;

const RootsGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const curveInk = active ? "#1d4ed8" : "#334155";
    const axisInk = active ? "#64748b" : "#94a3b8";
    const haloOpacity = active ? 0.24 : 0.16;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Soft Mafs green halos beneath the two x-intercepts */}
        {ROOT_POINTS.map(({ cx, cy }) => (
          <circle
            key={`halo-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={3.9}
            fill={ACCENT}
            fillOpacity={haloOpacity}
          />
        ))}

        {/* Horizontal x-axis reference line in subtle slate */}
        <line
          x1={1.8}
          y1={11.5}
          x2={18.2}
          y2={11.5}
          stroke={axisInk}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Smooth parabola crossing the x-axis cleanly at both roots */}
        <path
          d="M 2.5 3.5 Q 10 28.5 17.5 3.5"
          stroke={curveInk}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Two crisp Mafs green root dots with white stroke knockouts */}
        {ROOT_POINTS.map(({ cx, cy }) => (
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

RootsGlyph.displayName = "RootsGlyph";

export const rootsTool: GeometryToolModule = {
  id: "roots",
  i18nKey: "roots",
  mode: EuclidianMode.ROOTS,
  group: "basic",
  shortcut: "O",
  accent: ACCENT,
  steps: 1,
  cursor: "pointer",
  targetKind: "curve",
  Glyph: RootsGlyph,
};
