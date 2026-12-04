import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const RAY_ACCENT = "#2f72dc";

const RayGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Origin point halo */}
      <circle
        cx={4.5}
        cy={15.5}
        r={3.5}
        fill={RAY_ACCENT}
        fillOpacity={active ? 0.22 : 0.14}
      />

      {/* Ray shaft from origin through second point toward tip */}
      <line
        x1={4.5}
        y1={15.5}
        x2={15.75}
        y2={4.25}
        stroke={ink}
        strokeWidth={1.75}
        strokeLinecap="round"
      />

      {/* Sharp directional arrowhead */}
      <path
        d="M12.5 4.5 L16.5 3.5 L15.5 7.5"
        stroke={ink}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Origin point */}
      <circle cx={4.5} cy={15.5} r={1.9} fill={RAY_ACCENT} />

      {/* Second defining point along the ray */}
      <circle cx={10} cy={10} r={1.7} fill={RAY_ACCENT} />
    </svg>
  );
};

export const rayTool: GeometryToolModule = {
  id: "ray",
  i18nKey: "ray",
  mode: EuclidianMode.RAY,
  group: "lines",
  shortcut: "R",
  accent: RAY_ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: RayGlyph,
};
