import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#16a34a";

const VectorGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? ACCENT : "#334155";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Interactive origin halo */}
      <circle
        cx={4.5}
        cy={15.5}
        r={active ? 3.8 : 3.2}
        fill={ACCENT}
        fillOpacity={active ? 0.22 : 0.14}
      />

      {/* Bold smooth vector shaft */}
      <line
        x1={4.5}
        y1={15.5}
        x2={13}
        y2={7}
        stroke={ink}
        strokeWidth={1.8}
        strokeLinecap="round"
      />

      {/* Filled triangular arrowhead at top-right */}
      <path
        d="M16.25 3.75L10.75 5.75L14.25 9.25Z"
        fill={ACCENT}
        stroke={ACCENT}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />

      {/* Origin anchor dot */}
      <circle cx={4.5} cy={15.5} r={2.1} fill={ACCENT} />
    </svg>
  );
};

export const vectorTool: GeometryToolModule = {
  id: "vector",
  i18nKey: "vector",
  mode: EuclidianMode.VECTOR,
  group: "lines",
  shortcut: "U",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: VectorGlyph,
};
