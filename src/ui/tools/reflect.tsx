import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ReflectGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? "#1d4ed8" : "#334155";
  const accent = "#db2777";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {/* Solid source triangle on the left */}
      <polygon
        points="3,13 7.2,5.5 7.2,14.5"
        fill={ink}
        stroke={ink}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Vertical dashed mirror axis */}
      <line
        x1="10"
        y1="2.5"
        x2="10"
        y2="17.5"
        stroke={ink}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="2.2 2.4"
      />

      {/* Mirrored pink translucent reflection on the right */}
      <polygon
        points="17,13 12.8,5.5 12.8,14.5"
        fill={accent}
        fillOpacity={active ? 0.28 : 0.22}
        stroke={accent}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const reflectTool: GeometryToolModule = {
  id: "reflect",
  i18nKey: "reflect",
  mode: EuclidianMode.MIRROR_AT_LINE,
  group: "measure",
  shortcut: "F",
  accent: "#db2777",
  steps: 2,
  cursor: "crosshair",
  Glyph: ReflectGlyph,
};
