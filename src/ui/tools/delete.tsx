import React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#c74440";
const SLATE_INK = "#334155";

const DeleteGlyph: React.FC<GeometryToolGlyphProps> = React.memo(
  ({ active = false, size = 20 }: GeometryToolGlyphProps) => {
    const ink = active ? ACCENT : SLATE_INK;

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
        {/* Outer Mafs active halo */}
        {active && (
          <circle cx={10} cy={10} r={8.5} fill={ACCENT} fillOpacity={0.12} />
        )}

        {/* Crisp geometric target circle with subtle crimson wash */}
        <circle
          cx={10}
          cy={10}
          r={6.35}
          fill={ACCENT}
          fillOpacity={active ? 0.11 : 0.045}
          stroke={ink}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Soft inner crimson halo behind the X mark */}
        <circle
          cx={10}
          cy={10}
          r={4.2}
          fill={ACCENT}
          fillOpacity={active ? 0.16 : 0.09}
        />

        {/* Crisp crimson X mark */}
        <path
          d="M 7.35 7.35 L 12.65 12.65 M 12.65 7.35 L 7.35 12.65"
          stroke={ACCENT}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  },
);
DeleteGlyph.displayName = "DeleteGlyph";

export const deleteTool: GeometryToolModule = {
  id: "delete",
  i18nKey: "delete",
  mode: EuclidianMode.DELETE,
  group: "basic",
  shortcut: "X",
  accent: ACCENT,
  steps: 1,
  cursor: "pointer",
  targetKind: "object",
  Glyph: DeleteGlyph,
};
