import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#7c3aed";

const ParallelGlyph: React.FC<GeometryToolGlyphProps> = ({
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
      {/* Reference base line */}
      <line
        x1={6.5}
        y1={17.5}
        x2={17.5}
        y2={6.5}
        stroke={ink}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      {/* Base parallel chevron mark */}
      <path
        d="M 12.2 9.5 L 14.5 9.5 L 14.5 11.8"
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Constructed parallel line */}
      <line
        x1={2.5}
        y1={13.5}
        x2={13.5}
        y2={2.5}
        stroke={ACCENT}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      {/* Constructed parallel chevron mark */}
      <path
        d="M 8.2 5.5 L 10.5 5.5 L 10.5 7.8"
        stroke={ACCENT}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Defining point halo & node on constructed line */}
      <circle
        cx={5.5}
        cy={10.5}
        r={3.8}
        fill={ACCENT}
        fillOpacity={active ? 0.24 : 0.14}
      />
      <circle
        cx={5.5}
        cy={10.5}
        r={2.2}
        fill="#ffffff"
        stroke={ACCENT}
        strokeWidth={1.7}
      />
    </svg>
  );
};

export const parallelTool: GeometryToolModule = {
  id: "parallel",
  i18nKey: "parallel",
  mode: EuclidianMode.PARALLEL,
  group: "construct",
  shortcut: "E",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: ParallelGlyph,
};
