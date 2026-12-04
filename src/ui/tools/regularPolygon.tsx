import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#4f46e5";
const SLATE_INK = "#334155";

/**
 * Symmetric flat-top / flat-bottom regular hexagon centered at (10, 9.5) with R = 7.
 * The bottom edge connects the two defining base vertices used by the 2-step tool.
 */
const HEXAGON_VERTICES: readonly [number, number][] = [
  [6.5, 3.44],
  [13.5, 3.44],
  [17, 9.5],
  [13.5, 15.56],
  [6.5, 15.56],
  [3, 9.5],
];

const BASE_VERTICES: readonly [number, number][] = [
  [6.5, 15.56],
  [13.5, 15.56],
];

const HEXAGON_POINTS = HEXAGON_VERTICES.map(([x, y]) => `${x},${y}`).join(" ");

const RegularPolygonGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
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
        {/* Symmetric regular hexagon with translucent indigo fill and crisp edges */}
        <polygon
          points={HEXAGON_POINTS}
          fill={ACCENT}
          fillOpacity={active ? 0.22 : 0.13}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Mafs-style interactive halos on the two defining base vertices */}
        {BASE_VERTICES.map(([cx, cy]) => (
          <circle
            key={`halo-${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={3.1}
            fill={ACCENT}
            fillOpacity={active ? 0.26 : 0.16}
          />
        ))}

        {/* Highlighted base vertex handles with crisp white knockouts */}
        {BASE_VERTICES.map(([cx, cy]) => (
          <circle
            key={`handle-${cx}-${cy}`}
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

RegularPolygonGlyph.displayName = "RegularPolygonGlyph";

export const regularPolygonTool: GeometryToolModule = {
  id: "regular-polygon",
  i18nKey: "regularPolygon",
  mode: EuclidianMode.REGULAR_POLYGON,
  group: "circles",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  targetKind: "canvas",
  Glyph: RegularPolygonGlyph,
};
