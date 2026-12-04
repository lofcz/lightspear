import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#db2777";

const ReflectGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Solid slate source triangle on the left */}
        <polygon
          points="3.2,13 7.2,5.4 7.2,14.6"
          fill={ink}
          stroke={ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Vertical dashed mirror axis centered at x = 10 */}
        <line
          x1={10}
          y1={2.5}
          x2={10}
          y2={17.5}
          stroke={ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1.5 3"
        />

        {/* Translucent pink mirrored reflection triangle on the right */}
        <polygon
          points="16.8,13 12.8,5.4 12.8,14.6"
          fill={ACCENT}
          fillOpacity={active ? 0.28 : 0.2}
          stroke={ACCENT}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs-inspired interactive halo & handle on the reflected apex with crisp white knockout */}
        <circle
          cx={16.8}
          cy={13}
          r={3.1}
          fill={ACCENT}
          fillOpacity={active ? 0.26 : 0.16}
        />
        <circle
          cx={16.8}
          cy={13}
          r={1.85}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

ReflectGlyph.displayName = "ReflectGlyph";

export const reflectTool: GeometryToolModule = {
  id: "reflect",
  i18nKey: "reflect",
  mode: EuclidianMode.MIRROR_AT_LINE,
  group: "measure",
  shortcut: "F",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: ReflectGlyph,
};
