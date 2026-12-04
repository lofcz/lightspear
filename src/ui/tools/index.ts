import { moveTool } from "./move";
import { pointTool } from "./point";
import { intersectTool } from "./intersect";
import { midpointTool } from "./midpoint";
import { deleteTool } from "./delete";
import { segmentTool } from "./segment";
import { lineTool } from "./line";
import { rayTool } from "./ray";
import { vectorTool } from "./vector";
import { perpendicularTool } from "./perpendicular";
import { parallelTool } from "./parallel";
import { bisectorTool } from "./bisector";
import { angleBisectorTool } from "./angleBisector";
import { circleTool } from "./circle";
import { compassTool } from "./compass";
import { polygonTool } from "./polygon";
import { angleTool } from "./angle";
import { distanceTool } from "./distance";
import { areaTool } from "./area";
import { reflectTool } from "./reflect";
import type { GeometryToolModule, ToolGroupId } from "./types";

export type { GeometryToolGlyphProps, GeometryToolModule, ToolGroupId, ToolI18nKey } from "./types";

export const ALL_TOOLS: GeometryToolModule[] = [
  moveTool,
  pointTool,
  intersectTool,
  midpointTool,
  deleteTool,
  segmentTool,
  lineTool,
  rayTool,
  vectorTool,
  perpendicularTool,
  parallelTool,
  bisectorTool,
  angleBisectorTool,
  circleTool,
  compassTool,
  polygonTool,
  angleTool,
  distanceTool,
  areaTool,
  reflectTool,
];

export const PRIMARY_TOOLBAR_TOOLS: GeometryToolModule[] = [
  moveTool,
  pointTool,
  segmentTool,
  circleTool,
  polygonTool,
  angleTool,
];

export const TOOL_GROUPS: Array<{ id: ToolGroupId; tools: GeometryToolModule[] }> = [
  { id: "basic", tools: [moveTool, pointTool, intersectTool, midpointTool, deleteTool] },
  { id: "lines", tools: [segmentTool, lineTool, rayTool, vectorTool] },
  { id: "construct", tools: [perpendicularTool, parallelTool, bisectorTool, angleBisectorTool] },
  { id: "circles", tools: [circleTool, compassTool, polygonTool] },
  { id: "measure", tools: [angleTool, distanceTool, areaTool, reflectTool] },
];

export function findToolByMode(mode: number): GeometryToolModule | undefined {
  return ALL_TOOLS.find((t) => t.mode === mode);
}

export function findToolByShortcut(key: string): GeometryToolModule | undefined {
  const upper = key.toUpperCase();
  return ALL_TOOLS.find((t) => t.shortcut === upper);
}
