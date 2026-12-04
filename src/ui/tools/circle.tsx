import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#0d9488";
const SLATE_INK = "#334155";

const CircleGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const strokeColor = active ? ACCENT : SLATE_INK;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Geometric circle with subtle Mafs area wash when active */}
      <circle
        cx={10}
        cy={10}
        r={6}
        fill={ACCENT}
        fillOpacity={active ? 0.09 : 0}
        stroke={strokeColor}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Mafs center halo + dot */}
      <circle
        cx={10}
        cy={10}
        r={3.25}
        fill={ACCENT}
        fillOpacity={active ? 0.24 : 0.16}
      />
      <circle cx={10} cy={10} r={1.75} fill={ACCENT} />

      {/* Circumference handle halo + crisp perimeter dot */}
      <circle
        cx={14.24}
        cy={5.76}
        r={2.85}
        fill={ACCENT}
        fillOpacity={active ? 0.22 : 0.12}
      />
      <circle
        cx={14.24}
        cy={5.76}
        r={1.9}
        fill={ACCENT}
        stroke="#ffffff"
        strokeWidth={1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const circleTool: GeometryToolModule = {
  id: "circle2",
  i18nKey: "circle2",
  mode: EuclidianMode.CIRCLE_TWO_POINTS,
  group: "circles",
  shortcut: "C",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: CircleGlyph,
};
