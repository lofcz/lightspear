import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const AngleGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const accent = "#ea580c";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Shaded Mafs orange angle sector wedge */}
      <path
        d="M 4 15 L 11.5 15 A 7.5 7.5 0 0 0 8.5 9 Z"
        fill={accent}
        fillOpacity={active ? 0.24 : 0.16}
      />

      {/* Crisp angle arc curve */}
      <path
        d="M 11.5 15 A 7.5 7.5 0 0 0 8.5 9"
        stroke={accent}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Two rays meeting at bottom-left vertex */}
      <path
        d="M 11.2 5.4 L 4 15 L 16 15"
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Interactive vertex halo and handle */}
      <circle
        cx={4}
        cy={15}
        r={3.1}
        fill={accent}
        fillOpacity={active ? 0.28 : 0.16}
      />
      <circle cx={4} cy={15} r={1.8} fill={accent} />
    </svg>
  );
};

export const angleTool: GeometryToolModule = {
  id: "angle",
  i18nKey: "angle",
  mode: EuclidianMode.ANGLE,
  group: "measure",
  shortcut: "A",
  accent: "#ea580c",
  steps: 3,
  cursor: "crosshair",
  Glyph: AngleGlyph,
};
