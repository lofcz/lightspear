import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#c74440";

const IntersectGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Intersecting diagonal line and smooth quadratic arc passing through (10, 10) */}
        <line
          x1={3.2}
          y1={16.8}
          x2={16.8}
          y2={3.2}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 3.2 6.4 Q 10.8 8.6 15.2 16.4"
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs-inspired glowing crimson halo and intersection handle with white knockout */}
        <circle
          cx={10}
          cy={10}
          r={5.2}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.14}
        />
        <circle
          cx={10}
          cy={10}
          r={3.8}
          fill={ACCENT}
          fillOpacity={active ? 0.28 : 0.18}
        />
        <circle
          cx={10}
          cy={10}
          r={2.5}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

IntersectGlyph.displayName = "IntersectGlyph";

export const intersectTool: GeometryToolModule = {
  id: "intersect",
  i18nKey: "intersect",
  mode: EuclidianMode.INTERSECT,
  group: "basic",
  shortcut: "I",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: IntersectGlyph,
};
