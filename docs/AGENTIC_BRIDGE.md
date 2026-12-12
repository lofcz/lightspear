# Lightspear AgenticBridge

`LightspearController` provides a typed, serialized command and inspection bridge over the WebSimple math engine. Host applications and AI agents use it for deterministic scene reads, mutations, atomic batches, 60fps parameter updates, and visual/XML/SVG/GGB exports.

The canonical command registry lives in `src/bridge/createAgenticBridge.ts` (`COMMAND_DOCS`), mirrored in `lightspear/agentic-manifest.json` (`39` commands across `9` domains: `scene`, `objects`, `geometry`, `sliders`, `tools`, `view`, `history`, `io`, `cas`).

## Controller Surface

```ts
// Introspection
controller.manifest()              // { name: "lightspear", version, domains, commands }
controller.domains()               // ["scene", "objects", "geometry", "sliders", "tools", "view", "history", "io", "cas"]
controller.docs()                  // LightspearCommandDescriptor[]
controller.describe(type)          // LightspearCommandDescriptor | undefined
controller.canExecute({ type })    // { ok: boolean; reason?: string }

// Command execution (FIFO-serialized)
await controller.execute(command)
await controller.executeBatch(commands, { atomic?: boolean, commit?: boolean, dryRun?: boolean })

// Synchronous state & 60fps fast paths
controller.getState()                        // LightspearSceneSnapshot
controller.inspectObjectFast(name)           // LightspearSceneObject | null
controller.inspectObjectsFast(names?)        // LightspearSceneObject[]
controller.setNumericValueFast(name, value)  // boolean
controller.commitUndoPoint()                 // void

// Events & lifecycle
const unsubscribe = controller.subscribe(listener)
controller.destroy()

// Low-level runtime handle
controller.api // GgbApi

// Typed domain wrappers (delegate to execute())
controller.scene.*
controller.objects.*
controller.geometry.*
controller.sliders.*
controller.tools.*
controller.view.*
controller.history.*
controller.io.*
controller.cas.*
```

## Command Envelope & Result

All commands use a JSON-serializable envelope:

```ts
interface LightspearAgentCommand<TPayload = unknown> {
  id?: string;
  type: LightspearCommandType | `${string}.${string}`;
  payload?: TPayload;
  meta?: {
    commit?: boolean;                // default: true (writes undo checkpoint after mutating command)
    dryRun?: boolean;                // default: false (validates & computes result, then restores pre-command XML)
    source?: "agent" | "host" | "ui";
    label?: string;
  };
}

interface LightspearCommandResult<TData = unknown> {
  ok: boolean;
  commandId?: string;
  type: string;
  changed: boolean;
  sceneVersion: number;
  data?: TData;
  errors?: Array<{ code: string; message: string; path?: string; recoverable?: boolean }>;
  warnings?: Array<{ code: string; message: string; path?: string; recoverable?: boolean }>;
}
```

Commands executed through `execute()` and `executeBatch()` are queued sequentially so concurrent calls cannot interleave XML state or undo checkpoints.

## Atomic Batches, Rollback & `dryRun`

- **Single-command rollback**: Before any command with `mutates: true` runs, the bridge snapshots full scene XML and internal symbolic LaTeX metadata. If the command fails (`!result.ok`) or `meta.dryRun === true`, the engine is restored to the pre-command XML, caches are cleared, and `result.changed` is set to `false`.
- **Atomic batch rollback (`executeBatch`)**:
  - Options: `{ atomic = true, commit = true, dryRun = false }`.
  - When `atomic: true` (default) and any command fails:
    1. Subsequent commands in the batch are skipped with error code `BATCH_SKIPPED`.
    2. Scene XML, `symbolicLatexMap`, slider cache, and `sceneVersion` revert to the pre-batch snapshot.
    3. Earlier commands that succeeded with `changed: true` are marked `changed: false` and receive warning `BATCH_ROLLED_BACK`.
    4. Emits `commandFailed` (no `sceneChanged`, no undo checkpoint).
  - When `dryRun: true`: every command runs against the live engine to verify syntax, object resolution, and return values, then the entire pre-batch XML and `sceneVersion` are restored (`changed: false`, no undo point, no `sceneChanged`).
  - When the batch succeeds and at least one command mutated the scene: calls `commitUndoPoint()` once (if `commit !== false`) and emits a single `sceneChanged` event.

```ts
const results = await controller.executeBatch(
  [
    { type: "sliders.create", payload: { name: "a", min: -5, max: 5, step: 0.1, value: 1 } },
    { type: "objects.eval", payload: { command: "f(x) = a * x^2" } },
    { type: "view.fitObjects", payload: { padding: 0.15 } },
  ],
  { atomic: true, commit: true },
);
```

## 60fps Fast Paths

For interactive slider drags, animations, or per-frame reads where XML serialization and async queue hops are unnecessary:

- `setNumericValueFast(name: string, value: number): boolean`
  - Synchronously calls `api.setValue(name, value)` with native listener suppression enabled, skipping queue scheduling, XML capture, and undo checkpoints (typically `< 1ms` per call).
  - Call `controller.commitUndoPoint()` once on pointer-up to record a single undo step. That call also emits one `objectUpdated` per number moved since the last commit, so the workbench `onChange` saves a finished slider drag like any other edit. The drag itself stays silent.
- `inspectObjectFast(name: string): LightspearSceneObject | null`
- `inspectObjectsFast(names?: string[]): LightspearSceneObject[]`
  - Reads object properties synchronously while reusing an internal `sliderMetaCache` instead of re-parsing per-object XML on every read.

## Equal-Aspect Viewport (`view.*`)

`view.setBounds` enforces a 1:1 world-to-pixel aspect ratio (`xScale === yScale`) by default (`lockAspect !== false`):

- Reads live canvas dimensions (`<size width="..." height="..."/>`) from the engine XML.
- Expands whichever world axis is narrower symmetrically around the requested center so circles remain geometrically circular and angles remain visually true.
- The requested region itself becomes the authored view (what `io.exportXml` saves); the symmetric expansion is only how the current canvas shows it. Another canvas shows the same region as large as it can.
- Pass `includeObjects: true` to grow the region so every visible point and circle is inside it, with a small margin. Use it when the bounds were chosen without seeing the construction.
- Pass `{ xmin, xmax, ymin, ymax, lockAspect: false }` to apply exact non-uniform axis bounds.
- `view.zoom`, `view.fitObjects`, and `view.reset` always preserve 1:1 aspect ratio.
- `view.fitObjects` fits around defined visible `point` and `circle` objects first; if there are none, it samples visible `function` objects across 21 x-values in the current x-range.

## Command Reference

### `scene` (3 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `scene.get` | `false` | — | `LightspearSceneSnapshot` (`sceneVersion`, `mode`, `gridVisible`, `axesVisible`, `bounds`, `objectCount`, `objects`, `macros`) |
| `scene.summary` | `false` | — | `LightspearSceneSummary` (compact LLM-friendly list with `name`, `type`, `expression`, `value?`, `coords?`, `visible`, `color`, `slider?`, plus `macros`) |
| `scene.clear` | `true` | — | Empty `LightspearSceneSnapshot` |

### `objects` (8 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `objects.get` | `false` | `{ name: string }` | `LightspearSceneObject` |
| `objects.list` | `false` | `{ type?: string, visible?: boolean, independent?: boolean }` | `LightspearSceneObject[]` |
| `objects.eval` | `true` | `{ command: string }` or `{ commands: string[] }`, optional `targetName?: string` | `{ labels: string[], objects: LightspearSceneObject[] }` |
| `objects.evalLatex` | `true` | `{ latex: string, targetName?: string, mode?: number }` | `{ labels: string[], objects: LightspearSceneObject[] }` |
| `objects.evalMathml` | `true` | `{ mathml: string }` | `{ labels: string[], objects: LightspearSceneObject[] }` |
| `objects.update` | `true` | `{ name: string, patch: LightspearObjectPatch }` | `LightspearSceneObject` |
| `objects.delete` | `true` | `{ name: string }` or `{ names: string[] }` | `{ deleted: string[] }` |
| `objects.rename` | `true` | `{ oldName: string, newName: string }` | `{ oldName: string, newName: string }` |

Notes:
- `objects.evalLatex` uses the engine's native `TeXFormula`/`TeXAtomSerializer` (`api.evalLaTeX(latex, mode ?? 0)`). When `targetName` is supplied, in-place redefinitions update that object cleanly (preserving its symbolic LaTeX even when helper sliders are auto-created); if the expression creates a differently named object and `targetName` was untouched, `targetName` is cleaned up safely without cascading onto the new object.
- `LightspearObjectPatch` fields: `coords?: [number, number] | { x: number; y: number }`, `value?: number`, `color?: string` (6-digit hex `#rrggbb`), `lineThickness?: number`, `lineStyle?: number`, `pointSize?: number`, `visible?: boolean`, `labelVisible?: boolean`, `caption?: string`, `fixed?: boolean`, `animating?: boolean`, `animationSpeed?: number`.

### `geometry` (2 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `geometry.construct` | `true` | `{ kind, args, name?, color?, lineThickness?, labelVisible? }` | `{ labels: string[], objects: LightspearSceneObject[] }` |
| `geometry.measure` | `true` | `{ kind, targets: string[], keepObject?: boolean }` | `{ kind, targets, value, valueString, objectName? }` |
| `geometry.stabilize` | `true` | `{ lock?: boolean, separate?: boolean }` | `{ checked: string[], fixed: string[], moved: string[] }` |

`geometry.construct` `args` accepts `string | number | [number, number] | { x: number; y: number }`. Supported `kind` values (21):

| `kind` | Engine Command | Required `args` |
| --- | --- | --- |
| `point` | `(x, y)` or `Point(...)` | `[x, y]`, `[{ x, y }]`, `[x, y]` as 2 numbers, or object/path ref |
| `segment` | `Segment(...)` | 2 endpoints |
| `line` | `Line(...)` | 2 points (or point + line) |
| `ray` | `Ray(...)` | 2 points |
| `vector` | `Vector(...)` | 1 or 2 points |
| `midpoint` | `Midpoint(...)` | 2 points or 1 segment/conic |
| `perpendicular` | `PerpendicularLine(...)` | `[point, lineOrSegment]` |
| `parallel` | `Line(...)` | `[point, line]` |
| `bisector` | `PerpendicularBisector(...)` | 2 points or 1 segment |
| `angleBisector` | `AngleBisector(...)` | 3 points or 2 lines |
| `tangent` | `Tangent(...)` | `[pointOrLine, conicOrFunction]` |
| `circle` | `Circle(...)` | `[center, radiusOrPoint]` (or 3 points) |
| `circumcircle` | `Circle(...)` | 3 points |
| `polygon` | `Polygon(...)` | 3+ vertices (or 1 list) |
| `regularPolygon` | `Polygon(...)` | `[pointA, pointB, vertexCount]` |
| `intersect` | `Intersect(...)` | 2+ objects (optional index/point) |
| `reflect` | `Reflect(...)` | `[object, mirror]` |
| `translate` | `Translate(...)` | `[object, vector]` |
| `rotate` | `Rotate(...)` | `[object, angle]` or `[object, angle, center]` |
| `extremum` | `Extremum(...)` | `[polynomial]` or `[function, startX, endX]` |
| `roots` | `Root(...)` / `Roots(...)` | `[polynomial]` (`Root`) or `[function, startX, endX]` (`Roots`) |

`geometry.stabilize` makes a construction hold when its points are dragged. Use it after building a figure whose coordinates were chosen without trying it (a generated plan):
- A point on a path that sits exactly on another point is moved along its path to where it is clear (`moved`). GeoGebra puts `Point(circle)` on the circle's first point, which is often a vertex.
- Every movable point is nudged in two directions. If something that touches now stops touching (a point leaves the line, segment, ray or circle it lies on; two coinciding points part), the point is fixed in place (`fixed`). Incidences the construction keeps by itself survive the nudge, so properly dependent figures stay fully draggable.
- Where a point on a path sits along its path is free, so what it happens to touch there does not count.
- Checks incidences only, not tangency, parallels or equal lengths. Scenes with more than 40 points or 40 lines and circles are left alone.

`geometry.measure`:
- `kind`: `"distance" | "angle" | "area" | "slope"`.
- `keepObject`: defaults to `true` (returns `objectName` and `changed: true`). When `keepObject: false`, deletes the temporary measurement object immediately and returns `changed: false` with `{ kind, targets, value, valueString }`.

### `sliders` (3 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `sliders.create` | `true` | `{ name: string, min?: number, max?: number, step?: number, value?: number }` | `LightspearSceneObject` |
| `sliders.update` | `true` | `{ name: string, min?: number, max?: number, step?: number }` | `LightspearSceneObject` |
| `sliders.animate` | `true` | `{ name: string, animating: boolean, speed?: number }` | `{ name: string, animating: boolean }` |

Notes:
- `sliders.create` defaults to `min: -5`, `max: 5`, `step: 0.1`, `value: (min + max) / 2` and hides the native on-canvas slider overlay (`visible: false`) by default.
- `sliders.update` patches `<slider>` and `<animation>` XML in-place via `api.evalXML`, preserving all dependent formulas/geometry and clamping the current value into `[min, max]`.

### `tools` (1 command)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `tools.setMode` | `false` | `{ mode: EuclidianModeValue \| number }` | `{ mode: number }` |

Key `EuclidianMode` constants (exported from `lightspear` / `lightspear/embed`):

| Constant | Value | Constant | Value | Constant | Value |
| --- | --- | --- | --- | --- | --- |
| `MOVE` | `0` | `MIDPOINT` | `19` | `ZOOM_OUT` | `42` |
| `POINT` | `1` | `SLIDER` | `25` | `AREA` | `49` |
| `JOIN` | `2` | `MIRROR_AT_POINT` | `29` | `SLOPE` | `50` |
| `PARALLEL` | `3` | `MIRROR_AT_LINE` | `30` | `REGULAR_POLYGON` | `51` |
| `ORTHOGONAL` | `4` | `TRANSLATE_BY_VECTOR` | `31` | `COMPASSES` | `53` |
| `INTERSECT` | `5` | `ROTATE_BY_ANGLE` | `32` | `FREEHAND_SHAPE` | `73` |
| `DELETE` | `6` | `CIRCLE_POINT_RADIUS` | `34` | `EXTREMUM` | `75` |
| `VECTOR` | `7` | `ANGLE` | `36` | `ROOTS` | `76` |
| `LINE_BISECTOR` | `8` | `DISTANCE` | `38` | `SEGMENT` | `15` |
| `ANGULAR_BISECTOR` | `9` | `TRANSLATE_VIEW` | `40` | `POLYGON` | `16` |
| `CIRCLE_TWO_POINTS` | `10` | `ZOOM_IN` | `41` | `RAY` | `18` |
| `CIRCLE_THREE_POINTS` | `11` | `TANGENTS` | `13` | `TEXT` | `17` |
| `MACRO_MODE_ID_OFFSET` | `100001` | — | — | — | — |

Custom macro tools loaded from `.ggt` or `.ggb` archives use mode IDs starting at `EuclidianMode.MACRO_MODE_ID_OFFSET + index` (`100001 + index`), reported in `snapshot.macros`.

### `view` (8 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `view.getBounds` | `false` | — | `{ xmin, xmax, ymin, ymax }` |
| `view.setBounds` | `true` | `{ xmin, xmax, ymin, ymax, lockAspect?: boolean, includeObjects?: boolean }` | Effective `{ xmin, xmax, ymin, ymax }` |
| `view.zoom` | `true` | `{ factor: number, centerX?: number, centerY?: number }` | `{ xmin, xmax, ymin, ymax }` |
| `view.fitObjects` | `true` | `{ names?: string[], padding?: number }` | `{ bounds: LightspearViewBounds, fittedCount: number }` |
| `view.setAxes` | `true` | `{ x?: boolean, y?: boolean }` | `{ x: boolean, y: boolean }` |
| `view.setGrid` | `true` | `{ visible: boolean }` | `{ visible: boolean }` |
| `view.reset` | `true` | — | Default equal-aspect `{ xmin, xmax, ymin, ymax }` |
| `view.screenshot` | `false` | `{ scale?: number, transparent?: boolean }` | `{ base64: string, dataUrl: string }` |

### `history` (2 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `history.undo` | `true` | — | `LightspearSceneSnapshot` |
| `history.redo` | `true` | — | `LightspearSceneSnapshot` |

### `io` (6 commands)

| Command | Mutates | Payload | Result `data` |
| --- | --- | --- | --- |
| `io.exportXml` | `false` | — | `{ xml: string }` |
| `io.importXml` | `true` | `{ xml: string }` | `LightspearSceneSnapshot` |
| `io.exportGgb` | `false` | — | `{ base64: string }` |
| `io.importGgb` | `true` | `{ base64: string }` | `LightspearSceneSnapshot` |
| `io.importGgt` | `true` | `{ base64: string }` | `{ macros: LightspearMacroTool[], addedCount: number }` |
| `io.exportSvg` | `false` | `{ timeoutMs?: number }` (default `5000`) | `{ svg: string }` |

Notes:
- `io.importGgt` unpacks a base64-encoded `.ggt` archive (or raw `<macro>` XML), extracts embedded tool icons, and registers the custom tools non-destructively without clearing existing scene objects.
- `io.importGgb` inspects the ZIP archive first: if a `.ggt` archive (containing `geogebra_macro.xml` without `geogebra.xml`) is passed, it automatically routes to the non-destructive macro import path; for `.ggb` constructions, embedded macro icons and custom tools are extracted and surfaced in `snapshot.macros`.

## Events (`subscribe`)

`controller.subscribe(listener)` returns an unsubscribe function. Events carry `sceneVersion` and one of:

- Native scene events: `objectAdded`, `objectRemoved`, `objectUpdated`, `objectRenamed` (`oldName`, `objectName`), `modeChanged` (`mode`), `clientEvent` (`raw`), `sceneChanged`.
- Bridge lifecycle events: `commandApplied` (`command`, `result`), `commandFailed` (`command?`, `result?`), `destroyed`.

## Error & Warning Codes

Errors: `UNSUPPORTED_COMMAND`, `EXECUTION_ERROR`, `INVALID_PAYLOAD`, `NOT_FOUND`, `INVALID_COMMAND`, `EVAL_FAILED`, `EVAL_LATEX_FAILED`, `EVAL_MATHML_FAILED`, `INVALID_COLOR`, `RENAME_FAILED`, `CONSTRUCT_FAILED`, `MEASURE_FAILED`, `SLIDER_CREATE_FAILED`, `INVALID_TARGET`, `INVALID_BOUNDS`, `INVALID_ARCHIVE`, `INVALID_GGT`, `IMPORT_GGT_FAILED`, `UNSUPPORTED_OPERATION`, `BATCH_SKIPPED`.

Warnings: `BATCH_ROLLED_BACK`.
