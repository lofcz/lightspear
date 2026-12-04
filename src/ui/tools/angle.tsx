import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#fa7e19";

const AngleGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Translucent Mafs orange angle sector wedge (exact 3-4-5, r = 7.5) */}
        <path
          d="M 4.5 14.5 L 12 14.5 A 7.5 7.5 0 0 0 9 8.5 Z"
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.16}
        />

        {/* Soft Mafs-style interactive vertex halo */}
        <circle
          cx={4.5}
          cy={14.5}
          r={active ? 4.2 : 3.8}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.14}
        />

        {/* Crisp Mafs orange angle arc */}
        <path
          d="M 12 14.5 A 7.5 7.5 0 0 0 9 8.5"
          stroke={ACCENT}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Two slate rays meeting at the bottom-left vertex */}
        <path
          d="M 12 4.5 L 4.5 14.5 L 17 14.5"
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Interactive vertex handle dot with crisp white knockout ring */}
        <circle
          cx={4.5}
          cy={14.5}
          r={2.3}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

AngleGlyph.displayName = "AngleGlyph";

export const angleTool: GeometryToolModule = {
  id: "angle",
  i18nKey: "angle",
  mode: EuclidianMode.ANGLE,
  group: "measure",
  shortcut: "A",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: AngleGlyph,
};
