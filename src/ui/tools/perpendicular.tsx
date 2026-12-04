import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#6042a6";

const PerpendicularGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Subtle right-angle quadrant tint */}
        <rect
          x={8.5}
          y={10.5}
          width={4}
          height={4}
          fill={ACCENT}
          fillOpacity={active ? 0.16 : 0.09}
        />

        {/* Base horizontal line */}
        <line
          x1={2.5}
          y1={14.5}
          x2={17.5}
          y2={14.5}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
        />

        {/* Crisp 90-degree corner square at intersection */}
        <path
          d="M 8.5 10.5 H 12.5 V 14.5"
          stroke={ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Constructed purple perpendicular line rising vertically */}
        <line
          x1={8.5}
          y1={17.5}
          x2={8.5}
          y2={2.5}
          stroke={ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
        />

        {/* Interactive defining point halo & handle with white knockout */}
        <circle
          cx={8.5}
          cy={5.8}
          r={active ? 4.1 : 3.5}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.14}
        />
        <circle
          cx={8.5}
          cy={5.8}
          r={2.3}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

PerpendicularGlyph.displayName = "PerpendicularGlyph";

export const perpendicularTool: GeometryToolModule = {
  id: "perpendicular",
  i18nKey: "perpendicular",
  mode: EuclidianMode.ORTHOGONAL,
  group: "construct",
  shortcut: "T",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: PerpendicularGlyph,
};
