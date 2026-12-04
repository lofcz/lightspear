import { EuclidianMode } from "../engine/types";
import type { LightspearAgentCommand } from "../bridge/types";

export interface GeometryToolDef {
  id: string;
  mode: number;
  label: string;
  hint: string;
  group: "basic" | "lines" | "construct" | "circles" | "measure";
  icon:
    | "mouse-pointer"
    | "circle-dot"
    | "minus"
    | "slash"
    | "move-up-right"
    | "arrow-up-right"
    | "pentagon"
    | "circle"
    | "compass"
    | "crosshair"
    | "git-commit-horizontal"
    | "corner-down-right"
    | "equal"
    | "split"
    | "triangle-right"
    | "ruler"
    | "square"
    | "flip-horizontal"
    | "trash-2";
}

export const GEOMETRY_TOOLS: GeometryToolDef[] = [
  {
    id: "move",
    mode: EuclidianMode.MOVE,
    label: "Move",
    hint: "Drag points, sliders, or pan canvas",
    group: "basic",
    icon: "mouse-pointer",
  },
  {
    id: "point",
    mode: EuclidianMode.POINT,
    label: "Point",
    hint: "Click on canvas or curve to place a point",
    group: "basic",
    icon: "circle-dot",
  },
  {
    id: "intersect",
    mode: EuclidianMode.INTERSECT,
    label: "Intersect",
    hint: "Select two objects or click their intersection",
    group: "basic",
    icon: "crosshair",
  },
  {
    id: "midpoint",
    mode: EuclidianMode.MIDPOINT,
    label: "Midpoint",
    hint: "Select two points or a segment",
    group: "basic",
    icon: "git-commit-horizontal",
  },
  {
    id: "delete",
    mode: EuclidianMode.DELETE,
    label: "Delete",
    hint: "Click an object to delete it",
    group: "basic",
    icon: "trash-2",
  },

  {
    id: "segment",
    mode: EuclidianMode.SEGMENT,
    label: "Segment",
    hint: "Select two endpoints",
    group: "lines",
    icon: "minus",
  },
  {
    id: "line",
    mode: EuclidianMode.JOIN,
    label: "Line",
    hint: "Select two points",
    group: "lines",
    icon: "slash",
  },
  {
    id: "ray",
    mode: EuclidianMode.RAY,
    label: "Ray",
    hint: "Select starting point, then direction point",
    group: "lines",
    icon: "move-up-right",
  },
  {
    id: "vector",
    mode: EuclidianMode.VECTOR,
    label: "Vector",
    hint: "Select start point, then end point",
    group: "lines",
    icon: "arrow-up-right",
  },

  {
    id: "perpendicular",
    mode: EuclidianMode.ORTHOGONAL,
    label: "Perpendicular",
    hint: "Select a point and a perpendicular line",
    group: "construct",
    icon: "corner-down-right",
  },
  {
    id: "parallel",
    mode: EuclidianMode.PARALLEL,
    label: "Parallel",
    hint: "Select a point and a parallel line",
    group: "construct",
    icon: "equal",
  },
  {
    id: "bisector",
    mode: EuclidianMode.LINE_BISECTOR,
    label: "Perp. Bisector",
    hint: "Select two points or a segment",
    group: "construct",
    icon: "split",
  },
  {
    id: "angle-bisector",
    mode: EuclidianMode.ANGULAR_BISECTOR,
    label: "Angle Bisector",
    hint: "Select three points or two lines",
    group: "construct",
    icon: "split",
  },

  {
    id: "circle2",
    mode: EuclidianMode.CIRCLE_TWO_POINTS,
    label: "Circle",
    hint: "Select center, then a point on circle",
    group: "circles",
    icon: "circle",
  },
  {
    id: "compass",
    mode: EuclidianMode.COMPASSES,
    label: "Compass",
    hint: "Select segment/two points for radius, then center",
    group: "circles",
    icon: "compass",
  },
  {
    id: "polygon",
    mode: EuclidianMode.POLYGON,
    label: "Polygon",
    hint: "Select vertices, then click the first vertex again",
    group: "circles",
    icon: "pentagon",
  },

  {
    id: "angle",
    mode: EuclidianMode.ANGLE,
    label: "Angle",
    hint: "Select three points or two lines",
    group: "measure",
    icon: "triangle-right",
  },
  {
    id: "distance",
    mode: EuclidianMode.DISTANCE,
    label: "Distance",
    hint: "Select two points or a segment",
    group: "measure",
    icon: "ruler",
  },
  {
    id: "area",
    mode: EuclidianMode.AREA,
    label: "Area",
    hint: "Select a polygon or circle",
    group: "measure",
    icon: "square",
  },
  {
    id: "reflect",
    mode: EuclidianMode.MIRROR_AT_LINE,
    label: "Reflect",
    hint: "Select object to reflect, then mirror line",
    group: "measure",
    icon: "flip-horizontal",
  },
];

export const TOOL_GROUPS: Array<{ id: GeometryToolDef["group"]; label: string }> = [
  { id: "basic", label: "Basic" },
  { id: "lines", label: "Lines" },
  { id: "construct", label: "Construct" },
  { id: "circles", label: "Circles & Polygons" },
  { id: "measure", label: "Measure & Transform" },
];

export const COLOR_SWATCHES = [
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#9333ea",
  "#ea580c",
  "#0891b2",
  "#1e293b",
];

export interface DemoPreset {
  id: string;
  title: string;
  subtitle: string;
  commands: LightspearAgentCommand[];
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "quadratic",
    title: "Quadratic Explorer",
    subtitle: "Interactive parabola with vertex & sliders",
    commands: [
      { type: "scene.clear" },
      { type: "view.setBounds", payload: { xmin: -8, xmax: 8, ymin: -5, ymax: 7 } },
      { type: "sliders.create", payload: { name: "a", min: -3, max: 3, step: 0.1, value: 0.6 } },
      { type: "sliders.create", payload: { name: "h", min: -5, max: 5, step: 0.1, value: 1 } },
      { type: "sliders.create", payload: { name: "k", min: -4, max: 4, step: 0.1, value: -1.5 } },
      { type: "objects.eval", payload: { command: "f(x) = a * (x - h)^2 + k" } },
      { type: "objects.eval", payload: { command: "V = (h, k)" } },
      { type: "objects.eval", payload: { command: "axis = Line(V, (h, k + 1))" } },
      { type: "objects.update", payload: { name: "f", patch: { color: "#2563eb", lineThickness: 4 } } },
      { type: "objects.update", payload: { name: "V", patch: { color: "#dc2626", pointSize: 6 } } },
      { type: "objects.update", payload: { name: "axis", patch: { color: "#94a3b8", lineStyle: 1, lineThickness: 2 } } },
    ],
  },
  {
    id: "circumcircle",
    title: "Triangle Circumcircle",
    subtitle: "Draggable vertices A, B, C with live circumcenter",
    commands: [
      { type: "scene.clear" },
      { type: "view.setBounds", payload: { xmin: -7, xmax: 7, ymin: -5, ymax: 6 } },
      { type: "objects.eval", payload: { commands: ["A = (-3, -1)", "B = (3, -1)", "C = (0.5, 3.5)"] } },
      { type: "objects.eval", payload: { command: "poly = Polygon(A, B, C)" } },
      { type: "objects.eval", payload: { command: "c = Circle(A, B, C)" } },
      { type: "objects.eval", payload: { command: "O = Center(c)" } },
      { type: "objects.update", payload: { name: "c", patch: { color: "#2563eb", lineThickness: 3 } } },
      { type: "objects.update", payload: { name: "O", patch: { color: "#dc2626", pointSize: 5 } } },
      { type: "objects.update", payload: { name: "poly", patch: { color: "#16a34a", lineThickness: 3 } } },
    ],
  },
  {
    id: "unit-circle",
    title: "Unit Circle & Sine",
    subtitle: "Animated angle slider driving cos/sin projection",
    commands: [
      { type: "scene.clear" },
      { type: "view.setBounds", payload: { xmin: -2.2, xmax: 4.5, ymin: -1.8, ymax: 1.8 } },
      { type: "sliders.create", payload: { name: "t", min: 0, max: 6.28, step: 0.05, value: 0.85 } },
      { type: "objects.eval", payload: { command: "c = Circle((0, 0), 1)" } },
      { type: "objects.eval", payload: { command: "P = (cos(t), sin(t))" } },
      { type: "objects.eval", payload: { command: "Px = (cos(t), 0)" } },
      { type: "objects.eval", payload: { command: "r = Segment((0, 0), P)" } },
      { type: "objects.eval", payload: { command: "sinSeg = Segment(Px, P)" } },
      { type: "objects.eval", payload: { command: "cosSeg = Segment((0, 0), Px)" } },
      { type: "objects.eval", payload: { command: "wave(x) = If(x >= 1.2 && x <= 4.2, sin((x - 1.2) * 2))" } },
      { type: "objects.update", payload: { name: "c", patch: { color: "#64748b", lineThickness: 2 } } },
      { type: "objects.update", payload: { name: "P", patch: { color: "#dc2626", pointSize: 6 } } },
      { type: "objects.update", payload: { name: "sinSeg", patch: { color: "#dc2626", lineThickness: 4 } } },
      { type: "objects.update", payload: { name: "cosSeg", patch: { color: "#2563eb", lineThickness: 4 } } },
      { type: "objects.update", payload: { name: "wave", patch: { color: "#9333ea", lineThickness: 3 } } },
    ],
  },
];
