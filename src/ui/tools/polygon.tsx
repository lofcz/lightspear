import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#4f46e5";
const SLATE_INK = "#334155";

const VERTICES: readonly [number, number][] = [
  [10, 3.8],
  [16.4, 8.4],
  [14, 15.8],
  [6, 15.8],
  [3.6, 8.4],
];

const POLYGON_POINTS = VERTICES.map(([x, y]) => `${x},${y}`).join(" ");

const PolygonGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? ACCENT : SLATE_INK;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        {/* Mafs translucent indigo pentagon with crisp edges */}
        <polygon
          points={POLYGON_POINTS}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.14}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs interactive halo on the primary closing vertex */}
        <circle
          cx={10}
          cy={3.8}
          r={active ? 3.3 : 3.0}
          fill={ACCENT}
          fillOpacity={active ? 0.24 : 0.14}
        />

        {/* Circular indigo vertex handles with crisp white knockouts */}
        {VERTICES.map(([cx, cy]) => (
          <circle
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={1.85}
            fill={ACCENT}
            stroke="#ffffff"
            strokeWidth={1.2}
          />
        ))}
      </svg>
    );
  },
);

PolygonGlyph.displayName = "PolygonGlyph";

export const polygonTool: GeometryToolModule = {
  id: "polygon",
  i18nKey: "polygon",
  mode: EuclidianMode.POLYGON,
  group: "circles",
  shortcut: "G",
  accent: ACCENT,
  steps: 3,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: PolygonGlyph,
};
