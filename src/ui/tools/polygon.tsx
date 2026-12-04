import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#4f46e5";

const VERTICES: readonly [number, number][] = [
  [10, 3.8],
  [16.4, 8.4],
  [14, 15.8],
  [6, 15.8],
  [3.6, 8.4],
];

const POLYGON_POINTS = VERTICES.map(([x, y]) => `${x},${y}`).join(" ");

const PolygonGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const stroke = active ? ACCENT : "#334155";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      <polygon
        points={POLYGON_POINTS}
        fill={ACCENT}
        fillOpacity={active ? 0.22 : 0.14}
        stroke={stroke}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {active && (
        <circle cx={10} cy={3.8} r={3.2} fill={ACCENT} fillOpacity={0.2} />
      )}
      {VERTICES.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r={1.75}
          fill={ACCENT}
          stroke="#ffffff"
          strokeWidth={0.9}
        />
      ))}
    </svg>
  );
};

export const polygonTool: GeometryToolModule = {
  id: "polygon",
  i18nKey: "polygon",
  mode: EuclidianMode.POLYGON,
  group: "circles",
  shortcut: "G",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  Glyph: PolygonGlyph,
};
