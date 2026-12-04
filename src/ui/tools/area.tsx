import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#fa7e19";

const TRAPEZOID_PATH = "M 5.5 4.5 L 14.5 4.5 L 17 15.5 L 3 15.5 Z";

const AreaGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";
    const fillOpacity = active ? 0.22 : 0.14;
    const hatchOpacity = active ? 0.78 : 0.56;
    const haloOpacity = active ? 0.26 : 0.16;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Warm translucent orange surface fill */}
        <path
          d={TRAPEZOID_PATH}
          fill={ACCENT}
          fillOpacity={fillOpacity}
        />

        {/* Crisp 45-degree diagonal hatch lines indicating measured area */}
        <g
          stroke={ACCENT}
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={hatchOpacity}
        >
          <line x1={4.62} y1={8.38} x2={8.5} y2={4.5} />
          <line x1={3.59} y1={12.91} x2={12} y2={4.5} />
          <line x1={4.5} y1={15.5} x2={14.69} y2={5.31} />
          <line x1={8} y1={15.5} x2={15.33} y2={8.17} />
          <line x1={11.5} y1={15.5} x2={15.98} y2={11.02} />
        </g>

        {/* Crisp geometric trapezoid perimeter */}
        <path
          d={TRAPEZOID_PATH}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs-style interactive interior selection halo & handle with white knockout */}
        <circle
          cx={10}
          cy={10}
          r={3.6}
          fill={ACCENT}
          fillOpacity={haloOpacity}
        />
        <circle
          cx={10}
          cy={10}
          r={1.9}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

AreaGlyph.displayName = "AreaGlyph";

export const areaTool: GeometryToolModule = {
  id: "area",
  i18nKey: "area",
  mode: EuclidianMode.AREA,
  group: "measure",
  accent: ACCENT,
  steps: 1,
  cursor: "pointer",
  targetKind: "object",
  Glyph: AreaGlyph,
};
