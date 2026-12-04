import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const COMPASS_ACCENT = "#0d9488";

const CompassGlyph: React.FC<GeometryToolGlyphProps> = ({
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
      {/* Transferred circle arc */}
      <path
        d="M 15.8 10.4 A 7.5 7.5 0 0 1 3.48 16.15"
        stroke={ink}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Subtle drafting compass head & legs spanning center to arc */}
      <g
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={active ? 0.9 : 0.82}
      >
        <line x1={12.05} y1={1.8} x2={12.05} y2={2.4} />
        <circle cx={12.05} cy={3.65} r={1.25} />
        <path d="M 11.45 4.8 L 9.55 8.15" />
        <path d="M 12.65 4.8 L 14.55 8.15" />
      </g>

      {/* Dashed radius segment from center dot to circle arc */}
      <line
        x1={11.0}
        y1={10.4}
        x2={13.3}
        y2={10.4}
        stroke={COMPASS_ACCENT}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeDasharray="0.2 2.1"
      />

      {/* Interactive center point with Mafs-style halo & arc handle */}
      <circle
        cx={8.3}
        cy={10.4}
        r={3.1}
        fill={COMPASS_ACCENT}
        fillOpacity={active ? 0.22 : 0.14}
      />
      <circle cx={8.3} cy={10.4} r={1.65} fill={COMPASS_ACCENT} />
      <circle cx={15.8} cy={10.4} r={1.4} fill={COMPASS_ACCENT} />
    </svg>
  );
};

export const compassTool: GeometryToolModule = {
  id: "compass",
  i18nKey: "compass",
  mode: EuclidianMode.COMPASSES,
  group: "circles",
  accent: COMPASS_ACCENT,
  steps: 3,
  cursor: "crosshair",
  Glyph: CompassGlyph,
};
