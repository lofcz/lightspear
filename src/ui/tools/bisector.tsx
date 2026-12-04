import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#6042a6";

const BisectorGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
          x={10}
          y={7}
          width={3}
          height={3}
          fill={ACCENT}
          fillOpacity={active ? 0.16 : 0.09}
        />

        {/* Right-angle corner mark */}
        <path
          d="M 10 7 H 13 V 10"
          stroke={ink}
          strokeWidth={1.3}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={0.85}
        />

        {/* Horizontal base segment */}
        <line
          x1={3.5}
          y1={10}
          x2={16.5}
          y2={10}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp purple perpendicular bisector cutting vertically through midpoint */}
        <line
          x1={10}
          y1={2.5}
          x2={10}
          y2={17.5}
          stroke={ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs-style interactive endpoint halos */}
        <circle
          cx={3.5}
          cy={10}
          r={active ? 3.2 : 2.7}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.13}
        />
        <circle
          cx={16.5}
          cy={10}
          r={active ? 3.2 : 2.7}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.13}
        />

        {/* Slate endpoint dots with crisp white stroke knockouts */}
        <circle
          cx={3.5}
          cy={10}
          r={1.85}
          fill={ink}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
        <circle
          cx={16.5}
          cy={10}
          r={1.85}
          fill={ink}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

BisectorGlyph.displayName = "BisectorGlyph";

export const bisectorTool: GeometryToolModule = {
  id: "bisector",
  i18nKey: "bisector",
  mode: EuclidianMode.LINE_BISECTOR,
  group: "construct",
  shortcut: "B",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: BisectorGlyph,
};
