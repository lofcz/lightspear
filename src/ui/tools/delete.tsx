import type React from "react";
import { EuclidianMode } from "../../engine/types";
import type { GeometryToolGlyphProps, GeometryToolModule } from "./types";

const ACCENT = "#dc2626";
const INACTIVE_INK = "#334155";

const DeleteGlyph: React.FC<GeometryToolGlyphProps> = ({
  active = false,
  size = 20,
}) => {
  const ink = active ? ACCENT : INACTIVE_INK;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      {active && (
        <circle cx={10} cy={10} r={8.5} fill={ACCENT} fillOpacity={0.1} />
      )}
      <circle
        cx={10}
        cy={10}
        r={6.5}
        fill={ACCENT}
        fillOpacity={active ? 0.1 : 0.04}
        stroke={ink}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 7.5L12.5 12.5M12.5 7.5L7.5 12.5"
        stroke={ACCENT}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const deleteTool: GeometryToolModule = {
  id: "delete",
  i18nKey: "delete",
  mode: EuclidianMode.DELETE,
  group: "basic",
  shortcut: "X",
  accent: ACCENT,
  steps: 1,
  cursor: "pointer",
  Glyph: DeleteGlyph,
};
