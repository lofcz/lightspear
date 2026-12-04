import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#7c3aed";

const AngleBisectorGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Vertex interactive halo */}
      <circle
        cx={3.5}
        cy={16}
        r={3.2}
        fill={ACCENT}
        fillOpacity={active ? 0.22 : 0.14}
      />

      {/* Dual congruent angle arcs (0°..21° and 45°..66° around bisector at 33°) */}
      <path
        d="M 11.3 16 A 7.8 7.8 0 0 0 10.78 13.2"
        stroke={ink}
        strokeOpacity={0.55}
        strokeWidth={1.35}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 9.02 10.48 A 7.8 7.8 0 0 0 6.67 8.87"
        stroke={ink}
        strokeOpacity={0.55}
        strokeWidth={1.35}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Acute angle rays from bottom-left vertex (0° and 66°) */}
      <path
        d="M 9.19 3.21 L 3.5 16 L 17.2 16"
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Bisecting ray splitting the 66° angle evenly at 33° */}
      <line
        x1={3.5}
        y1={16}
        x2={16.58}
        y2={7.5}
        stroke={ACCENT}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Vertex anchor point */}
      <circle cx={3.5} cy={16} r={2} fill={ACCENT} />
    </svg>
  );
};

export const angleBisectorTool: GeometryToolModule = {
  id: "angle-bisector",
  i18nKey: "angleBisector",
  mode: EuclidianMode.ANGULAR_BISECTOR,
  group: "construct",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  Glyph: AngleBisectorGlyph,
};
