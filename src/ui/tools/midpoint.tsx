import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const MidpointGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const endpointInk = active ? "#475569" : "#64748b";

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
        x1={3}
        y1={17}
        x2={17}
        y2={3}
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Equal congruence tick marks on both halves */}
      <line
        x1={5.25}
        y1={12.25}
        x2={7.75}
        y2={14.75}
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1={12.25}
        y1={5.25}
        x2={14.75}
        y2={7.75}
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Subtle slate endpoint dots */}
      <circle cx={3} cy={17} r={1.65} fill={endpointInk} />
      <circle cx={17} cy={3} r={1.65} fill={endpointInk} />

      {/* Highlighted midpoint halo and interactive center dot */}
      <circle
        cx={10}
        cy={10}
        r={3.8}
        fill={ACCENT}
        fillOpacity={active ? 0.24 : 0.16}
      />
      <circle cx={10} cy={10} r={2.15} fill={ACCENT} />
    </svg>
  );
};

export const midpointTool: GeometryToolModule = {
  id: "midpoint",
  i18nKey: "midpoint",
  mode: EuclidianMode.MIDPOINT,
  group: "basic",
  shortcut: "M",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: MidpointGlyph,
};
