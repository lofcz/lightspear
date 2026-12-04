import type React from "react";
import type { EuclidianModeValue } from "../../engine/types";

export type ToolGroupId = "basic" | "lines" | "construct" | "circles" | "measure";

export type ToolI18nKey =
  | "move"
  | "point"
  | "intersect"
  | "midpoint"
  | "extremum"
  | "roots"
  | "delete"
  | "segment"
  | "line"
  | "ray"
  | "vector"
  | "perpendicular"
  | "parallel"
  | "bisector"
  | "angleBisector"
  | "tangent"
  | "circle2"
  | "circle3"
  | "compass"
  | "polygon"
  | "regularPolygon"
  | "angle"
  | "distance"
  | "area"
  | "slope"
  | "reflect"
  | "reflectPoint"
  | "translateVector";

export interface GeometryToolGlyphProps {
  active?: boolean;
  size?: number;
}

export interface GeometryToolModule {
  id: string;
  i18nKey: ToolI18nKey;
  mode: EuclidianModeValue;
  group: ToolGroupId;
  shortcut?: string;
  /** Mafs-inspired semantic accent color for interactive handles/points in the glyph */
  accent: string;
  /** Click steps required to construct (0 = direct manipulation) */
  steps: number;
  /** Canvas cursor hint */
  cursor: "default" | "crosshair" | "pointer";
  /** Whether the tool works best on curves/functions (e.g., roots, extremum, tangent) */
  targetKind?: "canvas" | "curve" | "object";
  /** Bespoke 20x20 geometric SVG glyph */
  Glyph: React.FC<GeometryToolGlyphProps>;
}
