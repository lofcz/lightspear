import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#1e293b";
const POINTER_PATH =
  "M 4.5 2.8 L 4.5 14.8 L 7.4 11.9 L 9.6 16.5 L 11.3 15.7 L 9.1 11.1 L 13.6 10.5 Z";

const MoveGlyph: React.FC<GeometryToolGlyphProps> = ({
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
      {/* Subtle Mafs-style interactive drag dot & halo */}
      <circle
        cx={15.2}
        cy={14.6}
        r={2.7}
        fill={ACCENT}
        fillOpacity={active ? 0.18 : 0.1}
      />
      <circle
        cx={15.2}
        cy={14.6}
        r={1.35}
        fill={ACCENT}
        fillOpacity={active ? 0.9 : 0.65}
      />

      {/* Crisp white outline around the pointer arrow */}
      <path
        d={POINTER_PATH}
        stroke="#ffffff"
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sharp Desmos-style pointer cursor */}
      <path
        d={POINTER_PATH}
        fill={ink}
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const moveTool: GeometryToolModule = {
  id: "move",
  i18nKey: "move",
  mode: EuclidianMode.MOVE,
  group: "basic",
  shortcut: "V",
  accent: ACCENT,
  steps: 0,
  cursor: "default",
  Glyph: MoveGlyph,
};
