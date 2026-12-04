import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const RAY_ACCENT = "#2f72dc";

const RayGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Origin anchor halo */}
        <circle
          cx={4.5}
          cy={15.5}
          r={active ? 4.2 : 3.8}
          fill={RAY_ACCENT}
          fillOpacity={active ? 0.24 : 0.15}
        />

        {/* Ray shaft extending from origin through secondary handle toward tip */}
        <line
          x1={4.5}
          y1={15.5}
          x2={15.75}
          y2={4.25}
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Sharp directional arrowhead */}
        <path
          d="M12.5 4.5 L16.5 3.5 L15.5 7.5"
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Origin dot with crisp white knockout */}
        <circle
          cx={4.5}
          cy={15.5}
          r={2.4}
          fill={RAY_ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />

        {/* Secondary directional handle with crisp white knockout */}
        <circle
          cx={10.25}
          cy={9.75}
          r={2.1}
          fill={RAY_ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

RayGlyph.displayName = "RayGlyph";

export const rayTool: GeometryToolModule = {
  id: "ray",
  i18nKey: "ray",
  mode: EuclidianMode.RAY,
  group: "lines",
  shortcut: "R",
  accent: RAY_ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: RayGlyph,
};
