import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const TRANSLATE_ACCENT = "#db2777";

const TranslateVectorGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Translucent pink translated square (top-right) */}
        <rect
          x={13.4}
          y={2.2}
          width={4.4}
          height={4.4}
          rx={0.65}
          fill={TRANSLATE_ACCENT}
          fillOpacity={active ? 0.28 : 0.2}
          stroke={TRANSLATE_ACCENT}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Small slate source square (bottom-left) */}
        <rect
          x={2.2}
          y={13.4}
          width={4.4}
          height={4.4}
          rx={0.65}
          fill={ink}
          stroke={ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Interactive translation origin halo */}
        <circle
          cx={6.6}
          cy={13.4}
          r={active ? 3.5 : 3.0}
          fill={TRANSLATE_ACCENT}
          fillOpacity={active ? 0.24 : 0.15}
        />

        {/* Crisp pink translation vector shaft */}
        <line
          x1={6.6}
          y1={13.4}
          x2={11.75}
          y2={8.25}
          stroke={TRANSLATE_ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp pink vector arrowhead pointing toward translated square */}
        <path
          d="M9.1 8.1 L11.9 8.1 L11.9 10.9"
          stroke={TRANSLATE_ACCENT}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Vector origin handle dot with crisp white knockout */}
        <circle
          cx={6.6}
          cy={13.4}
          r={1.8}
          fill={TRANSLATE_ACCENT}
          stroke="#ffffff"
          strokeWidth={1.2}
        />
      </svg>
    );
  },
);

TranslateVectorGlyph.displayName = "TranslateVectorGlyph";

export const translateVectorTool: GeometryToolModule = {
  id: "translate-vector",
  i18nKey: "translateVector",
  mode: EuclidianMode.TRANSLATE_BY_VECTOR,
  group: "measure",
  accent: TRANSLATE_ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "object",
  Glyph: TranslateVectorGlyph,
};
