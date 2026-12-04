import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#6042a6";

const TangentGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Clean reference circle in slate, grazed at (12.09, 7.91) */}
        <circle
          cx={8.2}
          cy={11.8}
          r={5.5}
          fill={ACCENT}
          fillOpacity={active ? 0.08 : 0}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp tangent line grazing the circle smoothly at 45 degrees */}
        <line
          x1={6.79}
          y1={2.61}
          x2={17.39}
          y2={13.21}
          stroke={ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Glowing tangency halo */}
        <circle
          cx={12.09}
          cy={7.91}
          r={active ? 4.8 : 4.2}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.15}
        />

        {/* Tangency contact point with crisp white knockout ring */}
        <circle
          cx={12.09}
          cy={7.91}
          r={2.35}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  },
);

TangentGlyph.displayName = "TangentGlyph";

export const tangentTool: GeometryToolModule = {
  id: "tangent",
  i18nKey: "tangent",
  mode: EuclidianMode.TANGENTS,
  group: "construct",
  shortcut: "K",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "curve",
  Glyph: TangentGlyph,
};
