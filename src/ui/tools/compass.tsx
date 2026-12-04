import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#0d9488";
const SLATE_INK = "#334155";

const CompassGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Subtle Mafs sector wash when active */}
        <path
          d="M 6.6 13.4 L 3.04 3.63 A 10.4 10.4 0 0 1 16.37 16.96 Z"
          fill={ACCENT}
          fillOpacity={active ? 0.08 : 0}
        />

        {/* Sweeping geometric circle arc centered at (6.6, 13.4), r = 10.4 */}
        <path
          d="M 3.04 3.63 A 10.4 10.4 0 0 1 16.37 16.96"
          stroke={strokeColor}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Dashed teal radius segment evoking geometric radius transfer */}
        <line
          x1={6.6}
          y1={13.4}
          x2={13.95}
          y2={6.05}
          stroke={ACCENT}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeDasharray="0.5 2.45"
          strokeDashoffset={2.43}
        />

        {/* Soft Mafs halos behind pivot center and circumference handle */}
        <circle
          cx={6.6}
          cy={13.4}
          r={3.2}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.16}
        />
        <circle
          cx={13.95}
          cy={6.05}
          r={3}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.14}
        />

        {/* Pivot center dot with crisp white knockout */}
        <circle
          cx={6.6}
          cy={13.4}
          r={1.75}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
          paintOrder="stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Circumference handle dot with crisp white knockout */}
        <circle
          cx={13.95}
          cy={6.05}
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
CompassGlyph.displayName = "CompassGlyph";

export const compassTool: GeometryToolModule = {
  id: "compass",
  i18nKey: "compass",
  mode: EuclidianMode.COMPASSES,
  group: "circles",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: CompassGlyph,
};
