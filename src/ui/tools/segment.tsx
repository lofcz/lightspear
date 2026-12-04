import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const ENDPOINTS = [
  { cx: 4.5, cy: 15.5 },
  { cx: 15.5, cy: 4.5 },
] as const;

const SegmentGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";
    const haloOpacity = active ? 0.24 : 0.14;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Soft Mafs-style endpoint halos */}
        {ENDPOINTS.map(({ cx, cy }) => (
          <circle
            key={`halo-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={4.1}
            fill={ACCENT}
            fillOpacity={haloOpacity}
          />
        ))}
        {/* Crisp diagonal segment joining the two endpoints */}
        <line
          x1={4.5}
          y1={15.5}
          x2={15.5}
          y2={4.5}
          stroke={ink}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Mafs cobalt endpoint dots with white knockout rings */}
        {ENDPOINTS.map(({ cx, cy }) => (
          <circle
            key={`dot-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={2.4}
            fill={ACCENT}
            stroke="#ffffff"
            strokeWidth={1.2}
          />
        ))}
      </svg>
    );
  },
);

SegmentGlyph.displayName = "SegmentGlyph";

export const segmentTool: GeometryToolModule = {
  id: "segment",
  i18nKey: "segment",
  mode: EuclidianMode.SEGMENT,
  group: "lines",
  shortcut: "S",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: SegmentGlyph,
};
