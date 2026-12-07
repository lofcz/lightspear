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

`mountLightspear` attaches a `ResizeObserver` to the host container and resizes the WebSimple canvas automatically (`>= 200x180`). Always give the host element an explicit width and height (e.g., `h-full w-full` or fixed dimensions).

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
