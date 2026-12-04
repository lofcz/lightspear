import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const LineGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const haloOpacity = active ? 0.24 : 0.14;

  const definingPoints = [
    { cx: 7, cy: 13 },
    { cx: 13, cy: 7 },
  ] as const;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Infinite diagonal line spanning both corners */}
      <line
        x1={2.5}
        y1={17.5}
        x2={17.5}
        y2={2.5}
        stroke={ink}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle arrowheads indicating infinite extent */}
      <path
        d="M5.1 17.0 L2.5 17.5 L3.0 14.9"
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.9 3.0 L17.5 2.5 L17.0 5.1"
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Two defining points along the line */}
      {definingPoints.map(({ cx, cy }) => (
        <g key={`${cx}-${cy}`}>
          <circle
            cx={cx}
            cy={cy}
            r={3.75}
            fill={ACCENT}
            fillOpacity={haloOpacity}
          />
          <circle
            cx={cx}
            cy={cy}
            r={2.1}
            fill="#ffffff"
            stroke={ACCENT}
            strokeWidth={1.65}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}
    </svg>
  );
};

export const lineTool: GeometryToolModule = {
  id: "line",
  i18nKey: "line",
  mode: EuclidianMode.JOIN,
  group: "lines",
  shortcut: "L",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: LineGlyph,
};
