import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#2f72dc";

const SegmentGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const haloOpacity = active ? 0.24 : 0.14;

  const endpoints = [
    { cx: 4.5, cy: 15.5 },
    { cx: 15.5, cy: 4.5 },
  ] as const;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      <line
        x1={4.5}
        y1={15.5}
        x2={15.5}
        y2={4.5}
        stroke={ink}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {endpoints.map(({ cx, cy }) => (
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

export const segmentTool: GeometryToolModule = {
  id: "segment",
  i18nKey: "segment",
  mode: EuclidianMode.SEGMENT,
  group: "lines",
  shortcut: "S",
  accent: ACCENT,
  steps: 2,
  cursor: "crosshair",
  Glyph: SegmentGlyph,
};
