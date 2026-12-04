import type { LightspearAgentCommand } from "../bridge/types";

export {
  ALL_TOOLS,
  PRIMARY_TOOLBAR_TOOLS,
  TOOL_GROUPS,
  findToolByMode,
  findToolByShortcut,
} from "./tools";
export type {
  GeometryToolGlyphProps,
  GeometryToolModule,
  ToolGroupId,
  ToolI18nKey,
} from "./tools";

export const DESMOS_COLORS: string[] = [
  "#2d70b3",
  "#c74440",
  "#388c46",
  "#6042a6",
  "#fa7e19",
  "#0d9488",
  "#1e293b",
];

export type DemoPresetId = "quadratic" | "circumcircle" | "unitCircle" | "blank";

export interface DemoPreset {
  id: DemoPresetId;
  i18nKey: DemoPresetId;
  commands: LightspearAgentCommand[];
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "quadratic",
    i18nKey: "quadratic",
    commands: [
      { type: "scene.clear" },
      { type: "view.setBounds", payload: { xmin: -8, xmax: 8, ymin: -5, ymax: 7 } },
      { type: "sliders.create", payload: { name: "a", min: -3, max: 3, step: 0.1, value: 0.6 } },
      { type: "sliders.create", payload: { name: "h", min: -5, max: 5, step: 0.1, value: 1 } },
      { type: "sliders.create", payload: { name: "k", min: -4, max: 4, step: 0.1, value: -1.5 } },
      { type: "objects.eval", payload: { command: "f(x) = a (x - h)^2 + k" } },
      { type: "objects.eval", payload: { command: "V = (h, k)" } },
      { type: "objects.eval", payload: { command: "g(x) = cos(x)" } },
      {
        type: "objects.update",
        payload: { name: "f", patch: { color: "#2d70b3", lineThickness: 4 } },
      },
      {
        type: "objects.update",
        payload: { name: "V", patch: { color: "#c74440", pointSize: 5 } },
      },
      {
        type: "objects.update",
        payload: {
          name: "g",
          patch: { color: "#388c46", lineThickness: 3 },
        },
      },
    ],
  },
  {
    id: "circumcircle",
    i18nKey: "circumcircle",
    commands: [
      { type: "scene.clear" },
      { type: "view.setBounds", payload: { xmin: -7, xmax: 7, ymin: -5, ymax: 6 } },
      {
        type: "objects.eval",
        payload: { commands: ["A = (-3, -1)", "B = (3, -1)", "C = (0.5, 3.5)"] },
      },
      { type: "objects.eval", payload: { command: "poly = Polygon(A, B, C)" } },
      { type: "objects.eval", payload: { command: "circ = Circle(A, B, C)" } },
      { type: "objects.eval", payload: { command: "O = Center(circ)" } },
      {
        type: "objects.update",
        payload: { name: "circ", patch: { color: "#2d70b3", lineThickness: 3 } },
      },
      {
        type: "objects.update",
        payload: { name: "O", patch: { color: "#c74440", pointSize: 5 } },
      },
      {
        type: "objects.update",
        payload: { name: "poly", patch: { color: "#388c46", lineThickness: 3 } },
      },
      {
        type: "objects.update",
        payload: { name: "A", patch: { color: "#2d70b3", pointSize: 5 } },
      },
      {
        type: "objects.update",
        payload: { name: "B", patch: { color: "#2d70b3", pointSize: 5 } },
      },
      {
        type: "objects.update",
        payload: { name: "C", patch: { color: "#2d70b3", pointSize: 5 } },
      },
    ],
  },
  {
    id: "unitCircle",
    i18nKey: "unitCircle",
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
      {
        type: "objects.eval",
        payload: { command: "wave(x) = If(x >= 1.2 && x <= 4.2, sin(2 (x - 1.2)))" },
      },
      {
        type: "objects.update",
        payload: { name: "c", patch: { color: "#64748b", lineThickness: 2 } },
      },
      {
        type: "objects.update",
        payload: { name: "P", patch: { color: "#c74440", pointSize: 5 } },
      },
      {
        type: "objects.update",
        payload: { name: "sinSeg", patch: { color: "#c74440", lineThickness: 4 } },
      },
      {
        type: "objects.update",
        payload: { name: "cosSeg", patch: { color: "#2d70b3", lineThickness: 4 } },
      },
      {
        type: "objects.update",
        payload: { name: "r", patch: { color: "#1e293b", lineThickness: 2 } },
      },
      {
        type: "objects.update",
        payload: { name: "wave", patch: { color: "#6042a6", lineThickness: 3 } },
      },
    ],
  },
  {
    id: "blank",
    i18nKey: "blank",
    commands: [
      { type: "scene.clear" },
      { type: "view.setBounds", payload: { xmin: -10, xmax: 10, ymin: -6, ymax: 6 } },
    ],
  },
];
