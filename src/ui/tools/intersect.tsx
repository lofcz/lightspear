import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#dc2626";

const IntersectGlyph: React.FC<GeometryToolGlyphProps> = ({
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
      {/* Intersecting geometric diagonal line and smooth arc passing through (10, 10) */}
      <line
        x1={3.2}
        y1={16.8}
        x2={16.8}
        y2={3.2}
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 3.2 6.4 Q 10.8 8.6 15.2 16.4"
        stroke={ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Mafs-inspired glowing intersection point and halo */}
      <circle
        cx={10}
        cy={10}
        r={4.8}
        fill={ACCENT}
        fillOpacity={active ? 0.2 : 0.14}
      />
      <circle
        cx={10}
        cy={10}
        r={3.4}
        fill={ACCENT}
        fillOpacity={active ? 0.24 : 0.18}
      />
      <circle
        cx={10}
        cy={10}
        r={2.3}
        fill={ACCENT}
        stroke="#ffffff"
        strokeWidth={0.85}
      />
    </svg>
  );
};

export const intersectTool: GeometryToolModule = {
  id: "intersect",
  i18nKey: "intersect",
  mode: EuclidianMode.INTERSECT,
  group: "basic",
  shortcut: "I",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: IntersectGlyph,
};
