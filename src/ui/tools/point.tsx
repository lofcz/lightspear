import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const PointGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const dotColor = active ? "#1d4ed8" : ACCENT;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx={10} cy={10} r={6.5} fill={ACCENT} fillOpacity={0.22} />
      {active && (
        <circle
          cx={10}
          cy={10}
          r={6.5}
          stroke="#1d4ed8"
          strokeWidth={1.6}
          strokeOpacity={0.35}
        />
      )}
      <circle
        cx={10}
        cy={10}
        r={3.2}
        stroke="#ffffff"
        strokeWidth={1.6}
        strokeOpacity={0.95}
      />
      <circle cx={10} cy={10} r={3.2} fill={dotColor} />
    </svg>
  );
};

export const pointTool: GeometryToolModule = {
  id: "point",
  i18nKey: "point",
  mode: EuclidianMode.POINT,
  group: "basic",
  shortcut: "P",
  accent: ACCENT,
  steps: 1,
  cursor: "crosshair",
  Glyph: PointGlyph,
};
