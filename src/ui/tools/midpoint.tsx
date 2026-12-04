import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const MidpointGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? "#1d4ed8" : "#334155";
    const endpointInk = active ? "#334155" : "#475569";

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Diagonal segment */}
        <line
          x1={3.5}
          y1={16.5}
          x2={16.5}
          y2={3.5}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle congruence tick marks centered on each half */}
        <line
          x1={5.8}
          y1={12.3}
          x2={7.7}
          y2={14.2}
          stroke={ink}
          strokeOpacity={active ? 0.85 : 0.72}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1={12.3}
          y1={5.8}
          x2={14.2}
          y2={7.7}
          stroke={ink}
          strokeOpacity={active ? 0.85 : 0.72}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Slate endpoint handles with crisp white knockouts */}
        <circle
          cx={3.5}
          cy={16.5}
          r={2.05}
          fill={endpointInk}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
        <circle
          cx={16.5}
          cy={3.5}
          r={2.05}
          fill={endpointInk}
          stroke="#ffffff"
          strokeWidth={1.2}
        />

        {/* Highlighted cobalt midpoint halo and interactive handle */}
        <circle
          cx={10}
          cy={10}
          r={4.4}
          fill={ACCENT}
          fillOpacity={active ? 0.26 : 0.16}
        />
        <circle
          cx={10}
          cy={10}
          r={2.6}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

MidpointGlyph.displayName = "MidpointGlyph";

export const midpointTool: GeometryToolModule = {
  id: "midpoint",
  i18nKey: "midpoint",
  mode: EuclidianMode.MIDPOINT,
  group: "basic",
  shortcut: "M",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: MidpointGlyph,
};
