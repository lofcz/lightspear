import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const AREA_ACCENT = "#ea580c";

const AreaGlyph: React.FC<GeometryToolGlyphProps> = ({ active = false, size = 20 }) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const hatchOpacity = active ? 0.72 : 0.5;
  const fillOpacity = active ? 0.2 : 0.12;
  const haloOpacity = active ? 0.24 : 0.16;

  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {/* Translucent surface fill */}
      <rect
        x="3.5"
        y="3.5"
        width="13"
        height="13"
        rx="0.75"
        fill={AREA_ACCENT}
        fillOpacity={fillOpacity}
      />

      {/* Fine diagonal hatch lines indicating surface area */}
      <g
        stroke={AREA_ACCENT}
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeOpacity={hatchOpacity}
      >
        <line x1="4" y1="8" x2="8" y2="4" />
        <line x1="4" y1="12" x2="12" y2="4" />
        <line x1="4" y1="16" x2="16" y2="4" />
        <line x1="8" y1="16" x2="16" y2="8" />
        <line x1="12" y1="16" x2="16" y2="12" />
      </g>

      {/* Crisp polygon boundary */}
      <rect
        x="3.5"
        y="3.5"
        width="13"
        height="13"
        rx="0.75"
        stroke={ink}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Mafs-style interactive interior selection point & halo */}
      <circle cx="10" cy="10" r="3" fill={AREA_ACCENT} fillOpacity={haloOpacity} />
      <circle
        cx="10"
        cy="10"
        r="1.5"
        fill={AREA_ACCENT}
        stroke="#ffffff"
        strokeWidth="0.9"
      />
    </svg>
  );
};

export const areaTool: GeometryToolModule = {
  id: "area",
  i18nKey: "area",
  mode: EuclidianMode.AREA,
  group: "measure",
  accent: AREA_ACCENT,
  steps: 1,
  cursor: "pointer",
  Glyph: AreaGlyph,
};
