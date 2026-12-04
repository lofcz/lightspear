import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#fa7e19";

const DistanceGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";
    const haloOpacity = active ? 0.24 : 0.14;
    const haloRadius = active ? 3.5 : 3.0;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Caliper vertical end-ticks */}
        <path
          d="M 3.8 4 V 14.2 M 16.2 4 V 14.2"
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Double-ended orange measurement span */}
        <path
          d="M 6 7.6 H 14 M 8.2 5.4 L 5.9 7.6 L 8.2 9.8 M 11.8 5.4 L 14.1 7.6 L 11.8 9.8"
          stroke={ACCENT}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Measured endpoint halos */}
        <circle
          cx={3.8}
          cy={14.2}
          r={haloRadius}
          fill={ACCENT}
          fillOpacity={haloOpacity}
        />
        <circle
          cx={16.2}
          cy={14.2}
          r={haloRadius}
          fill={ACCENT}
          fillOpacity={haloOpacity}
        />

        {/* Measured endpoint dots with crisp white knockouts */}
        <circle
          cx={3.8}
          cy={14.2}
          r={2.15}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
        <circle
          cx={16.2}
          cy={14.2}
          r={2.15}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

DistanceGlyph.displayName = "DistanceGlyph";

export const distanceTool: GeometryToolModule = {
  id: "distance",
  i18nKey: "distance",
  mode: EuclidianMode.DISTANCE,
  group: "measure",
  shortcut: "D",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: DistanceGlyph,
};
