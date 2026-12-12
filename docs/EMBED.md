# Embedding Lightspear

Lightspear ships as a browser ESM library (`lightspear` / `lightspear/embed`) plus a self-hosted WebSimple engine asset bundle and a static JSON command manifest (`lightspear/agentic-manifest.json`). It mounts directly into a host `HTMLElement` without an iframe.

## Build Outputs

```bash
bun run engine:build   # Builds public/engine/webSimple
bun run build:embed    # Builds dist/types, dist/embed/lightspear-embed.js, engine assets, and agentic-manifest.json
```

| Artifact / Export | Path | Purpose |
| --- | --- | --- |
| `lightspear` / `lightspear/embed` | `dist/embed/lightspear-embed.js` | ESM exports: `mountLightspear`, `mountLightspearWorkbench`, `preloadLightspearAssets`, `EuclidianMode` |
| Stylesheet | `dist/embed/lightspear-embed.css` | Scoped workbench stylesheet (`.ls-embed-root`) |
| TypeScript declarations | `dist/types/embed/index.d.ts` | Full controller, command, progress, and engine types |
| `lightspear/agentic-manifest.json` | `dist/embed/agentic-manifest.json` | Static JSON manifest (`{ name, version, domains, commands }`) |
| Engine runtime assets | `dist/embed/engine/webSimple/*` | Self-hosted strict-CSP `webSimple.nocache.js`, `js/ggb-helpers.js`, and single compiled permutation |
| MathLive fonts | `dist/embed/mathlive-fonts/*` | Self-hosted MathLive `.woff2` fonts |

## Strict CSP Compatibility

WebSimple is compiled with `-XdisableRunAsync` (zero `deferredjs/` XHR split points, zero inline `__installRunAsyncCode`) and all runtime JS helpers are served externally from `engine/webSimple/js/ggb-helpers.js`, so Lightspear runs under strict `script-src 'self'` policies without `'unsafe-inline'` or `'unsafe-eval'`.

## Preloading Assets

Call `preloadLightspearAssets(assetBaseUrl)` ahead of mounting (e.g., on hover or while AI generates a graph) to inject `<link rel="preload">` hints for CSS, helpers, `webSimple.nocache.js`, and its compiled `.cache.js` permutation and warm up the runtime early:

```ts
import { preloadLightspearAssets, mountLightspearWorkbench } from "lightspear/embed";

void preloadLightspearAssets("/lightspear-assets");

const controller = new AbortController();
const mounted = await mountLightspearWorkbench(container, {
  assetBaseUrl: "/lightspear-assets",
  locale: "cs",
  hideLoadingOverlay: true,
  signal: controller.signal,
  onProgress: (ev) => console.log(ev.stage, ev.fraction),
});
```

## Serving Engine Assets

`mountLightspear` lazily loads `${assetBaseUrl}/webSimple.nocache.js` once per page (default `assetBaseUrl`: `"/engine/webSimple"`). Copy `node_modules/lightspear/dist/embed/engine/webSimple` into your app's static public directory, or serve it from your chosen asset base URL:

```bash
cp -r node_modules/lightspear/dist/embed/engine/webSimple public/engine/webSimple
```

## Vanilla ESM Usage

```ts
import { mountLightspear, EuclidianMode } from "lightspear/embed";

const host = document.getElementById("math-canvas")!;
const { controller } = await mountLightspear(host, {
  assetBaseUrl: "/engine/webSimple",
  showAxes: true,
  showGrid: true,
});

await controller.executeBatch([
  { type: "sliders.create", payload: { name: "a", min: -5, max: 5, step: 0.1, value: 1 } },
  { type: "objects.evalLatex", payload: { latex: "f(x) = a \\cdot x^{2}" } },
  { type: "view.setBounds", payload: { xmin: -8, xmax: 8, ymin: -5, ymax: 5 } },
]);

await controller.tools.setMode(EuclidianMode.POINT);

// Cleanup
controller.destroy();
```

### `EngineMountOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `assetBaseUrl` | `string` | `"/engine/webSimple"` | Base URL hosting `webSimple.nocache.js` |
| `width` | `number` | Host rect width (`>= 320`, fallback `800`) | Initial canvas width in px |
| `height` | `number` | Host rect height (`>= 240`, fallback `600`) | Initial canvas height in px |
| `showAxes` | `boolean` | Engine default | Initial visibility for both coordinate axes |
| `showGrid` | `boolean` | Engine default | Initial coordinate grid visibility |
| `enableRightClick` | `boolean` | `false` | Enables native canvas right-click menu |
| `enableShiftDragZoom` | `boolean` | `true` | Enables Shift-drag zoom/pan |
| `enableLabelDrags` | `boolean` | `true` | Enables dragging object labels on canvas |
| `xml` | `string` | — | Initial construction XML applied immediately after mount |
| `ggbBase64` | `string` | — | Initial base64-encoded `.ggb` archive passed to applet init |
| `resizeAnchor` | `() => "fit" \| "left"` | `"fit"` | How the next canvas resize treats the view: `"fit"` fits the authored view into the new canvas, `"left"` keeps the drawing pixel-locked to a moving left edge (your own sidebar sliding in or out) |

`mountLightspear` attaches a `ResizeObserver` to the host container and resizes the WebSimple canvas automatically (`>= 200x180`). Always give the host element an explicit width and height (e.g., `h-full w-full` or fixed dimensions).

### Authored view and persistence

GeoGebra XML stores the graphics view as pixel offsets of a canvas of one size. Lightspear keeps that **authored view** apart from the live viewport:

- Loaded XML or `.ggb` (`initialXml`, `io.importXml`, `io.importGgb`, undo/redo) sets the authored view, and Lightspear fits its whole region, centered, into the canvas it is shown on (a phone, a projector, a sidebar).
- Window, container and fullscreen resizes only move the live viewport. They never change `controller.getXml()`, `io.exportXml`, `io.exportGgb` or the workbench's `onChange` snapshot, so a saved graph does not change because someone resized it.
- A pan or zoom by the user sets the authored view to what the canvas shows. `view.setBounds`, `view.fitObjects` and `view.reset` author exactly the region they were given, not that region grown to the shape of the current canvas, so a narrower or wider canvas later shows it as large as it can. The bridge emits `viewChanged` for live view moves; the workbench `onChange` fires only when the exported XML actually differs.
- `controller.api.getXML()` still returns the live, canvas-dependent XML.

### Workbench layout on narrow screens

`mountLightspearWorkbench` measures its own box. When it is narrower than 720 px and at least as tall as it is wide (a phone held upright, a narrow split pane), the expression list docks under the canvas instead of beside it, so the graph keeps the full width while sliders move. The hide/show list buttons then collapse the list downwards and bring it back up. The `.ls-workspace` element carries `data-dock="side" | "bottom"` for host styling.

### Host controls on and under the canvas

A host that adds its own controls to the workbench (share buttons, a task list) should not position them against the workbench box: the canvas moves when the list docks under it. Two mount options hand out elements the workbench places itself:

| Option | Called with | Use |
| --- | --- | --- |
| `onCanvasOverlay` | An element covering the canvas, then `null` on `destroy()` | Floating controls. The layer is click-through; give your controls `pointer-events: auto`. |
| `onCanvasFooter` | An element directly under the canvas, then `null` on `destroy()` | Content that must not cover the drawing. It takes its content's height (at most 45 % of the stage, then it scrolls) and the canvas fits the authored view into the rest. On a short stage the canvas keeps 280 px or 60 % of the stage, whichever is less, and the strip gets what is left. |

Both are called as soon as the workbench is in the page, before the engine is ready. Render into them with `appendChild` or a React portal. Content inherits Lightspear's font and colour, so set your own on the element you add. Keyboard shortcuts of the workbench ignore keys pressed inside these elements.

```ts
const mounted = await mountLightspearWorkbench(container, {
  onCanvasOverlay: (el) => setOverlayElement(el),
  onCanvasFooter: (el) => setFooterElement(el),
});
```

## React Integration

Use a cancellation flag so React StrictMode double-mounts tear down cleanly:

```tsx
import { useEffect, useRef } from "react";
import { mountLightspear, type LightspearController } from "lightspear/embed";

interface LightspearCanvasProps {
  assetBaseUrl?: string;
  initialXml?: string;
  onReady?: (controller: LightspearController) => void;
}

export function LightspearCanvas({
  assetBaseUrl = "/engine/webSimple",
  initialXml,
  onReady,
}: LightspearCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<LightspearController | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;

    void mountLightspear(host, {
      assetBaseUrl,
      xml: initialXml,
      showAxes: true,
      showGrid: true,
    }).then(({ controller }) => {
      if (cancelled) {
        controller.destroy();
        return;
      }
      controllerRef.current = controller;
      onReady?.(controller);
    });

    return () => {
      cancelled = true;
      controllerRef.current?.destroy();
      controllerRef.current = null;
    };
  }, [assetBaseUrl, initialXml, onReady]);

  return <div ref={hostRef} className="h-full min-h-[240px] w-full" />;
}
```

### 60fps Slider Binding in React

During pointer drag, update numeric parameters with `setNumericValueFast` and commit an undo point once on release:

```ts
function onSliderInput(name: string, value: number) {
  controllerRef.current?.setNumericValueFast(name, value);
}

function onSliderCommit() {
  controllerRef.current?.commitUndoPoint();
}
```

## Static Manifest for Server / Agent Tooling

Server-side tool registries can inspect the full command catalog without loading browser code:

```ts
import manifest from "lightspear/agentic-manifest.json" with { type: "json" };

console.log(manifest.domains);   // ["scene", "objects", "geometry", "sliders", "tools", "view", "history", "io"]
console.log(manifest.commands);  // 32 command descriptors
```

See [`AGENTIC_BRIDGE.md`](./AGENTIC_BRIDGE.md) for the complete command reference, atomic rollback semantics, and event contract.
