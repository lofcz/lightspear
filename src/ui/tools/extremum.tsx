import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#fa7e19";
const SLATE_INK = "#334155";
const ACTIVE_INK = "#1d4ed8";

const ExtremumGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? ACTIVE_INK : SLATE_INK;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Mafs-style glowing halo centered on the local maximum */}
        <circle
          cx={10}
          cy={6.5}
          r={4.2}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.16}
        />

        {/* Horizontal dashed tangent guide at the peak (y = 6.5) */}
        <path
          d="M 2.6 6.5 H 3.7 M 6.5 6.5 H 7.6 M 12.4 6.5 H 13.5 M 16.3 6.5 H 17.4"
          stroke={ACCENT}
          strokeWidth={1.6}
          strokeOpacity={active ? 0.92 : 0.78}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Smooth inverted parabola with exact vertex at (10, 6.5) */}
        <path
          d="M 2.8 16.6 Q 10 -3.6 17.2 16.6"
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Bright Mafs orange extremum handle with crisp white knockout */}
        <circle
          cx={10}
          cy={6.5}
          r={2.15}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
          paintOrder="stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  },
);
ExtremumGlyph.displayName = "ExtremumGlyph";

export const extremumTool: GeometryToolModule = {
  id: "extremum",
  i18nKey: "extremum",
  mode: EuclidianMode.EXTREMUM,
  group: "basic",
  shortcut: "E",
  accent: ACCENT,
  steps: 1,
  cursor: "pointer",
  targetKind: "curve",
  Glyph: ExtremumGlyph,
};
