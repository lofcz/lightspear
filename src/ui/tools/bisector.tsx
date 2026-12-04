import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#7c3aed";

const BisectorGlyph: React.FC<GeometryToolGlyphProps> = ({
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
      {/* Subtle right-angle square fill */}
      <rect
        x={10}
        y={7.2}
        width={2.8}
        height={2.8}
        fill={ACCENT}
        fillOpacity={active ? 0.16 : 0.08}
      />

      {/* Right-angle corner mark */}
      <path
        d="M 10 7.2 H 12.8 V 10"
        stroke={ink}
        strokeWidth={1.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={0.85}
      />

      {/* Horizontal base segment */}
      <line
        x1={3.5}
        y1={10}
        x2={16.5}
        y2={10}
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
      />

      {/* Dashed perpendicular bisector cutting vertically through center */}
      <path
        d="M 10 2.5 V 4.3 M 10 7.2 V 12.8 M 10 15.7 V 17.5"
        stroke={ACCENT}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Mafs-style interactive endpoint halos */}
      <circle
        cx={3.5}
        cy={10}
        r={3}
        fill={ACCENT}
        fillOpacity={active ? 0.24 : 0.14}
      />
      <circle
        cx={16.5}
        cy={10}
        r={3}
        fill={ACCENT}
        fillOpacity={active ? 0.24 : 0.14}
      />

      {/* Endpoint dots */}
      <circle cx={3.5} cy={10} r={1.8} fill={ACCENT} />
      <circle cx={16.5} cy={10} r={1.8} fill={ACCENT} />
    </svg>
  );
};

export const bisectorTool: GeometryToolModule = {
  id: "bisector",
  i18nKey: "bisector",
  mode: EuclidianMode.LINE_BISECTOR,
  group: "construct",
  shortcut: "B",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: BisectorGlyph,
};
