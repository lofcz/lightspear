import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#ea580c";

const DistanceGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const haloOpacity = active ? 0.22 : 0.12;
  const haloRadius = active ? 3.2 : 2.8;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Caliper / drafting vertical end-ticks */}
      <path
        d="M 3.5 4.5 V 14.5 M 16.5 4.5 V 14.5"
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Double-ended orange measurement span */}
      <path
        d="M 5.6 8 H 14.4 M 7.8 5.8 L 5.4 8 L 7.8 10.2 M 12.2 5.8 L 14.6 8 L 12.2 10.2"
        stroke={ACCENT}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Measured endpoint halos */}
      <circle
        cx={3.5}
        cy={14.5}
        r={haloRadius}
        fill={ACCENT}
        fillOpacity={haloOpacity}
      />
      <circle
        cx={16.5}
        cy={14.5}
        r={haloRadius}
        fill={ACCENT}
        fillOpacity={haloOpacity}
      />

      {/* Measured endpoint dots */}
      <circle
        cx={3.5}
        cy={14.5}
        r={1.8}
        fill={ACCENT}
        stroke="#ffffff"
        strokeWidth={0.8}
      />
      <circle
        cx={16.5}
        cy={14.5}
        r={1.8}
        fill={ACCENT}
        stroke="#ffffff"
        strokeWidth={0.8}
      />
    </svg>
  );
};

export const distanceTool: GeometryToolModule = {
  id: "distance",
  i18nKey: "distance",
  mode: EuclidianMode.DISTANCE,
  group: "measure",
  shortcut: "D",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: DistanceGlyph,
};
