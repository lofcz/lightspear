import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#db2777";

const ReflectPointGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Dashed reflection axis connecting source point to its reflected image */}
        <line
          x1={3.5}
          y1={16.5}
          x2={16.5}
          y2={3.5}
          stroke={ink}
          strokeOpacity={active ? 0.9 : 0.8}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1 3.6"
          strokeDashoffset={0.5}
        />

        {/* Glowing pink center symmetry halo */}
        <circle
          cx={10}
          cy={10}
          r={active ? 5.0 : 4.6}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.14}
        />
        <circle
          cx={10}
          cy={10}
          r={active ? 3.7 : 3.4}
          fill={ACCENT}
          fillOpacity={active ? 0.3 : 0.22}
        />

        {/* Subtle halo behind reflected pink image top-right */}
        <circle
          cx={16.5}
          cy={3.5}
          r={3.2}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.14}
        />

        {/* Slate source point bottom-left with crisp white knockout */}
        <circle
          cx={3.5}
          cy={16.5}
          r={2.1}
          fill={ink}
          stroke="#ffffff"
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Center symmetry point with crisp white knockout */}
        <circle
          cx={10}
          cy={10}
          r={2.4}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Reflected pink image point top-right with crisp white knockout */}
        <circle
          cx={16.5}
          cy={3.5}
          r={2.1}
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

ReflectPointGlyph.displayName = "ReflectPointGlyph";

export const reflectPointTool: GeometryToolModule = {
  id: "reflect-point",
  i18nKey: "reflectPoint",
  mode: EuclidianMode.MIRROR_AT_POINT,
  group: "measure",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: ReflectPointGlyph,
};
