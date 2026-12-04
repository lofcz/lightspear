import { moveTool } from "./move";
import { pointTool } from "./point";
import { intersectTool } from "./intersect";
import { midpointTool } from "./midpoint";
import { extremumTool } from "./extremum";
import { rootsTool } from "./roots";
import { deleteTool } from "./delete";
import { segmentTool } from "./segment";
import { lineTool } from "./line";
import { rayTool } from "./ray";
import { vectorTool } from "./vector";
import { perpendicularTool } from "./perpendicular";
import { parallelTool } from "./parallel";
import { bisectorTool } from "./bisector";
import { angleBisectorTool } from "./angleBisector";
import { tangentTool } from "./tangent";
import { circleTool } from "./circle";
import { circle3Tool } from "./circle3";
import { compassTool } from "./compass";
import { polygonTool } from "./polygon";
import { regularPolygonTool } from "./regularPolygon";
import { angleTool } from "./angle";
import { distanceTool } from "./distance";
import { areaTool } from "./area";
import { slopeTool } from "./slope";
import { reflectTool } from "./reflect";
import { reflectPointTool } from "./reflectPoint";
import { translateVectorTool } from "./translateVector";
import type { GeometryToolModule, ToolGroupId } from "./types";

export type { GeometryToolGlyphProps, GeometryToolModule, ToolGroupId, ToolI18nKey } from "./types";

export const ALL_TOOLS: GeometryToolModule[] = [
  moveTool,
  pointTool,
  intersectTool,
  midpointTool,
  extremumTool,
  rootsTool,
  deleteTool,
  segmentTool,
  lineTool,
  rayTool,
  vectorTool,
  perpendicularTool,
  parallelTool,
  bisectorTool,
  angleBisectorTool,
  tangentTool,
  circleTool,
  circle3Tool,
  compassTool,
  polygonTool,
  regularPolygonTool,
  angleTool,
  distanceTool,
  areaTool,
  slopeTool,
  reflectTool,
  reflectPointTool,
  translateVectorTool,
];

export const PRIMARY_TOOLBAR_TOOLS: GeometryToolModule[] = [
  moveTool,
  pointTool,
  segmentTool,
  circleTool,
  polygonTool,
  angleTool,
  rootsTool,
  extremumTool,
];

export const TOOL_GROUPS: Array<{ id: ToolGroupId; tools: GeometryToolModule[] }> = [
  { id: "basic", tools: [moveTool, pointTool, intersectTool, midpointTool, extremumTool, rootsTool, deleteTool] },
  { id: "lines", tools: [segmentTool, lineTool, rayTool, vectorTool] },
  { id: "construct", tools: [perpendicularTool, parallelTool, bisectorTool, angleBisectorTool, tangentTool] },
  { id: "circles", tools: [circleTool, circle3Tool, compassTool, polygonTool, regularPolygonTool] },
  { id: "measure", tools: [angleTool, distanceTool, areaTool, slopeTool, reflectTool, reflectPointTool, translateVectorTool] },
];

export function findToolByMode(mode: number): GeometryToolModule | undefined {
  return ALL_TOOLS.find((t) => t.mode === mode);
}

export function findToolByShortcut(key: string): GeometryToolModule | undefined {
  const upper = key.toUpperCase();
  return ALL_TOOLS.find((t) => t.shortcut === upper);
}
