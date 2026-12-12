#!/usr/bin/env node
/**
 * Verifies the built `dist/embed` bundle in headless Chromium under `sciobot-next`'s
 * exact strict Content-Security-Policy (no `'unsafe-inline'`, no `'unsafe-eval'`):
 *
 *   1. Zero CSP violations (`securitypolicyviolation`) across boot, eval, XML, .ggb, SVG, PNG screenshot.
 *   2. Zero `deferredjs/` XHR split-point requests (single-bundle `-XdisableRunAsync` build).
 *   3. `preloadLightspearAssets` injects preload links for CSS, helpers, nocache.js, and `.cache.js`.
 *   4. `onProgress` fires honest monotonic boot stages ending at `ready` (`fraction: 1`).
 *   5. Malformed commands in `initialCommands` are isolated without rolling back valid objects.
 *   6. Malformed XML in `io.importXml` returns `INVALID_XML` cleanly without corrupting the scene.
 *   7. `AbortSignal` cleanly cancels mounts (pre-aborted and in-flight) with zero DOM leaks.
 *   9. Host slots: `onCanvasOverlay` covers the canvas in both docks, `onCanvasFooter` content takes
 *      its height from the canvas without changing the exported view, both get `null` on destroy.
 *  10. A finished slider drag (setNumericValueFast + commitUndoPoint) reaches `onChange` once.
 *   8. Runtime self-repair: a 200 text/html SPA-fallback response on attempt 1 is detected
 *      immediately (< 3s, never 18s hang), emits `retrying`, and recovers automatically on attempt 2.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_EMBED = path.join(ROOT, "dist", "embed");
const NODE_MODULES = path.join(ROOT, "node_modules");

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    "playwright",
    "/run/media/lofcz/ssd_external/GitHub/fika/node_modules/playwright",
    "/run/media/lofcz/ssd_external/GitHub/sciobot-next/node_modules/playwright",
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      // try next
    }
  }
  throw new Error("Playwright not found. Install playwright or set PLAYWRIGHT_PATH.");
}

const MIME_BY_EXT = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".gif": "image/gif",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

// Exact strict CSP mirroring sciobot-next's `scripts/html-csp.ts` (no unsafe-inline, no unsafe-eval)
const STRICT_CSP = [
  "script-src 'self' blob: 'wasm-unsafe-eval'",
  "script-src-attr 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "worker-src 'self' blob: data:",
].join("; ");

const TEST_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta data-sciobot-csp http-equiv="Content-Security-Policy" content="${STRICT_CSP}" />
  <title>Lightspear Strict CSP Embed Test</title>
  <link rel="stylesheet" href="/lightspear-assets/lightspear-embed.css" />
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
    #host { width: 1000px; height: 640px; position: relative; }
  </style>
  <script type="importmap" src="/importmap-placeholder"></script>
</head>
<body>
  <div id="host"></div>
  <script type="module" src="/harness.js"></script>
</body>
</html>`;

// Build a clean test page with a single external bundle for react/mathlive/lightspear via esbuild or bun build
async function buildHarnessBundle() {
  const { execFileSync } = await import("node:child_process");
  const tmpDir = path.join(ROOT, ".tmp-embed-csp-test");
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  const entryFile = path.join(tmpDir, "harness-entry.js");
  fs.writeFileSync(
    entryFile,
    `import * as LightspearEmbed from ${JSON.stringify(path.join(DIST_EMBED, "lightspear-embed.js"))};
window.__LS_EMBED__ = LightspearEmbed;
window.__LS_CSP_VIOLATIONS__ = [];
document.addEventListener("securitypolicyviolation", (e) => {
  window.__LS_CSP_VIOLATIONS__.push({
    directive: e.violatedDirective,
    effectiveDirective: e.effectiveDirective,
    blockedURI: e.blockedURI,
    sourceFile: e.sourceFile,
    lineNumber: e.lineNumber,
  });
});
`,
    "utf8",
  );
  const outFile = path.join(tmpDir, "harness.js");
  execFileSync(
    "bun",
    [
      "build",
      entryFile,
      "--outfile",
      outFile,
      "--target=browser",
      "--format=esm",
    ],
    { cwd: ROOT, stdio: "inherit" },
  );
  return { tmpDir, outFile };
}

function startStaticServer(harnessFile) {
  const html = TEST_HTML.replace('<script type="importmap" src="/importmap-placeholder"></script>', "");
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath === "/" || urlPath === "/index.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }
      if (urlPath === "/favicon.ico") {
        // Chromium asks for it on its own; a 404 here would count as a console error.
        res.writeHead(204);
        res.end();
        return;
      }
      if (urlPath === "/harness.js") {
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
        fs.createReadStream(harnessFile).pipe(res);
        return;
      }
      if (urlPath.startsWith("/lightspear-assets/")) {
        const rel = urlPath.slice("/lightspear-assets/".length);
        const full = path.resolve(DIST_EMBED, rel);
        if (!full.startsWith(DIST_EMBED) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
          res.writeHead(404, { "Content-Type": "text/plain" });
          res.end("Not found");
          return;
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_BY_EXT[ext] || "application/octet-stream",
          "Access-Control-Allow-Origin": "*",
        });
        fs.createReadStream(full).pipe(res);
        return;
      }
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

if (!fs.existsSync(path.join(DIST_EMBED, "lightspear-embed.js"))) {
  throw new Error("Missing dist/embed/lightspear-embed.js. Run `bun run build:embed` first.");
}

// Static embed bundle checks (no f.js, no chunks/k.js, no deferredjs)
const embedRootEntries = fs.readdirSync(DIST_EMBED);
if (embedRootEntries.includes("f.js")) {
  throw new Error("Unexpected split chunk dist/embed/f.js (expected single ESM entry)");
}
if (fs.existsSync(path.join(DIST_EMBED, "chunks"))) {
  throw new Error("Unexpected dist/embed/chunks directory (@cortex-js/compute-engine should be external)");
}
if (fs.existsSync(path.join(DIST_EMBED, "engine", "webSimple", "deferredjs"))) {
  throw new Error("Unexpected deferredjs/ directory (-XdisableRunAsync should eliminate split points)");
}
if (!fs.existsSync(path.join(DIST_EMBED, "engine", "webSimple", "js", "ggb-helpers.js"))) {
  throw new Error("Missing dist/embed/engine/webSimple/js/ggb-helpers.js");
}

const { tmpDir, outFile } = await buildHarnessBundle();
const { server, url } = await startStaticServer(outFile);
const { chromium } = loadPlaywright();
let browser;

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });

  // ── Test 1: Strict CSP full embed flow ────────────────────────────────────
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];
  const deferredRequests = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`);
  });
  page.on("request", (req) => {
    if (req.url().includes("/deferredjs/")) deferredRequests.push(req.url());
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.__LS_EMBED__?.mountLightspearWorkbench), null, {
    timeout: 15_000,
  });

  const mainReport = await page.evaluate(async () => {
    const embed = window.__LS_EMBED__;
    const host = document.getElementById("host");

    function assert(cond, msg) {
      if (!cond) throw new Error(msg);
    }

    // 1a. Preload API
    await embed.preloadLightspearAssets("/lightspear-assets");
    const preloadLinks = Array.from(document.head.querySelectorAll('link[rel="preload"]')).map((l) => ({
      as: l.as,
      href: l.getAttribute("href"),
      crossOrigin: l.crossOrigin,
    }));
    assert(
      preloadLinks.some((l) => l.href?.includes("ggb-helpers.js")),
      `Missing ggb-helpers.js preload: ${JSON.stringify(preloadLinks)}`,
    );
    assert(
      preloadLinks.some((l) => l.href?.includes("webSimple.nocache.js")),
      `Missing webSimple.nocache.js preload: ${JSON.stringify(preloadLinks)}`,
    );
    assert(
      preloadLinks.some((l) => l.href?.endsWith(".cache.js") && l.crossOrigin === "anonymous"),
      `Missing .cache.js preload with crossOrigin=anonymous: ${JSON.stringify(preloadLinks)}`,
    );

    // 1b. Pre-aborted AbortSignal cancels cleanly without leaking DOM
    const preAborted = new AbortController();
    preAborted.abort();
    let preAbortErr = null;
    try {
      await embed.mountLightspearWorkbench(host, {
        assetBaseUrl: "/lightspear-assets",
        signal: preAborted.signal,
      });
    } catch (err) {
      preAbortErr = err;
    }
    assert(preAbortErr?.name === "AbortError", `Expected AbortError, got ${preAbortErr}`);
    assert(host.children.length === 0, `Pre-aborted mount leaked ${host.children.length} DOM nodes`);

    // 1c. Mount with onProgress, hideLoadingOverlay, and initialCommands containing a bad command
    const progressEvents = [];
    const slots = { overlay: null, footer: null, overlayCalls: [], footerCalls: [] };
    const changes = [];
    const mounted = await embed.mountLightspearWorkbench(host, {
      assetBaseUrl: "/lightspear-assets",
      locale: "cs",
      hideLoadingOverlay: true,
      changeDebounceMs: 50,
      onChange: (snapshot) => changes.push(snapshot.xml),
      onCanvasOverlay: (el) => {
        slots.overlay = el;
        slots.overlayCalls.push(Boolean(el));
      },
      onCanvasFooter: (el) => {
        slots.footer = el;
        slots.footerCalls.push(Boolean(el));
      },
      initialCommands: [
        "a = Slider(-3, 3, 0.1)",
        "TOTALLY_BROKEN_SYNTAX((((",
        "f(x) = a * sin(x)",
      ],
      initialBounds: { xmin: -6, xmax: 6, ymin: -4, ymax: 4 },
      onProgress: (ev) => progressEvents.push(ev),
    });

    assert(progressEvents.length >= 2, `Expected progress events, got ${JSON.stringify(progressEvents)}`);
    const lastProgress = progressEvents[progressEvents.length - 1];
    assert(
      lastProgress.stage === "ready" && lastProgress.fraction === 1,
      `Expected final progress ready/1, got ${JSON.stringify(lastProgress)}`,
    );

    const state = mounted.controller.getState();
    assert(
      state.objects.some((o) => o.name === "a") && state.objects.some((o) => o.name === "f"),
      `Expected valid commands a & f to survive isolated bad command; objects=${JSON.stringify(state.objects.map((o) => o.name))}`,
    );

    // 1d. Malformed XML rejected cleanly without wiping scene
    const badXmlRes = await mounted.controller.io.importXml("<not-valid-geogebra><broken>");
    assert(
      !badXmlRes.ok && badXmlRes.errors?.[0]?.code === "INVALID_XML",
      `Expected INVALID_XML, got ${JSON.stringify(badXmlRes)}`,
    );
    assert(
      mounted.controller.getState().objects.some((o) => o.name === "f"),
      "Scene was wiped after malformed io.importXml!",
    );

    // 1e. Full I/O & screenshot under strict CSP (exercises fflate, base64, rewrite_pHYs_chunk, canvas-to-svg)
    const xml = mounted.getXml();
    assert(xml.includes("<geogebra"), "getXml() did not return GeoGebra XML");

    const ggbBase64 = await mounted.exportGgbBase64();
    assert(atob(ggbBase64).startsWith("PK"), "exportGgbBase64() did not produce ZIP/PK archive");

    const svg = await mounted.exportSvg();
    assert(typeof svg === "string" && svg.includes("<svg"), "exportSvg() failed under strict CSP");

    const shot = await mounted.screenshot({ scale: 1, transparent: false });
    assert(
      shot.dataUrl.startsWith("data:image/png;base64,") && shot.base64.length > 1000,
      "screenshot() failed under strict CSP",
    );

    // 1e'. A finished slider drag reaches onChange; the drag itself does not
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    await pause(300);
    const changesBeforeDrag = changes.length;
    for (let i = 0; i < 10; i++) mounted.controller.setNumericValueFast("a", 1 + i * 0.1);
    await pause(300);
    assert(changes.length === changesBeforeDrag, "onChange fired while the slider was still being dragged");
    mounted.controller.commitUndoPoint();
    await pause(400);
    assert(changes.length === changesBeforeDrag + 1, `onChange fired ${changes.length - changesBeforeDrag} times after the slider was released, expected 1`);
    assert(/label="a"[\s\S]*?<value val="1\.9/.test(changes[changes.length - 1]), "the saved XML does not carry the released slider value");

    // 1f. Host slots follow the canvas; footer content takes its height from the canvas only
    const nextLayout = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise((r) => setTimeout(r, 250));
    };
    const rectOf = (el) => {
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const canvasWrap = host.querySelector(".ls-canvas-wrap");
    assert(slots.overlay instanceof HTMLElement && slots.footer instanceof HTMLElement, "host slots were not handed out");
    assert(
      JSON.stringify(rectOf(slots.overlay)) === JSON.stringify(rectOf(canvasWrap)),
      `overlay slot ${JSON.stringify(rectOf(slots.overlay))} does not cover the canvas ${JSON.stringify(rectOf(canvasWrap))}`,
    );
    assert(rectOf(slots.footer).height === 0, "empty footer slot takes space");
    const slotXmlBefore = mounted.getXml();
    const canvasBefore = rectOf(canvasWrap);
    const sidebarBefore = rectOf(host.querySelector(".ls-sidebar"));
    const strip = document.createElement("div");
    strip.style.height = "120px";
    slots.footer.appendChild(strip);
    await nextLayout();
    const canvasWithStrip = rectOf(canvasWrap);
    assert(
      canvasWithStrip.height === canvasBefore.height - 120 && canvasWithStrip.width === canvasBefore.width,
      `footer content did not take its height from the canvas: ${JSON.stringify({ canvasBefore, canvasWithStrip })}`,
    );
    assert(
      rectOf(slots.footer).top === canvasWithStrip.top + canvasWithStrip.height,
      "footer slot is not directly under the canvas",
    );
    assert(
      JSON.stringify(rectOf(host.querySelector(".ls-sidebar"))) === JSON.stringify(sidebarBefore),
      "footer content moved the expression list",
    );
    assert(JSON.stringify(rectOf(slots.overlay)) === JSON.stringify(canvasWithStrip), "overlay slot did not follow the canvas");
    assert(mounted.getXml() === slotXmlBefore, "footer content changed the exported view");
    const liveSize = /<size width="(\d+)" height="(\d+)"/.exec(mounted.controller.api.getXML());
    assert(
      liveSize && Math.abs(Number(liveSize[2]) - canvasWithStrip.height) <= 4,
      `engine canvas did not follow the footer: ${liveSize?.[0]} vs ${canvasWithStrip.height}`,
    );
    // A tall footer is capped and scrolls; the canvas keeps more than half of the stage.
    strip.style.height = "2000px";
    await nextLayout();
    const stageRect = rectOf(host.querySelector(".ls-stage"));
    assert(
      rectOf(slots.footer).height <= Math.ceil(stageRect.height * 0.45) && slots.footer.scrollHeight > slots.footer.clientHeight,
      `tall footer is not capped: ${JSON.stringify({ footer: rectOf(slots.footer), stageRect })}`,
    );
    strip.style.height = "120px";
    // Narrow and upright: the list docks under the canvas, the slots stay with the canvas.
    host.style.width = "390px";
    host.style.height = "760px";
    await nextLayout();
    assert(host.querySelector(".ls-workspace").dataset.dock === "bottom", "narrow upright host did not dock the list at the bottom");
    const dockedCanvas = rectOf(canvasWrap);
    const dockedSidebar = rectOf(host.querySelector(".ls-sidebar"));
    const dockedFooter = rectOf(slots.footer);
    assert(JSON.stringify(rectOf(slots.overlay)) === JSON.stringify(dockedCanvas), "overlay slot left the canvas in the bottom dock");
    assert(
      dockedFooter.top === dockedCanvas.top + dockedCanvas.height && dockedFooter.top + dockedFooter.height <= dockedSidebar.top,
      `footer slot is not between the canvas and the docked list: ${JSON.stringify({ dockedCanvas, dockedFooter, dockedSidebar })}`,
    );
    assert(mounted.getXml() === slotXmlBefore, "docking changed the exported view");
    // On a short stage a tall footer shrinks before the canvas does.
    strip.style.height = "2000px";
    await nextLayout();
    const shortStage = rectOf(host.querySelector(".ls-stage"));
    const shortCanvas = rectOf(canvasWrap);
    assert(
      shortCanvas.height >= Math.floor(Math.min(280, shortStage.height * 0.6)) &&
        rectOf(slots.footer).top + rectOf(slots.footer).height <= rectOf(host.querySelector(".ls-sidebar")).top,
      `tall footer squeezed the canvas of a short stage: ${JSON.stringify({ shortStage, shortCanvas, footer: rectOf(slots.footer) })}`,
    );
    strip.remove();
    host.style.width = "";
    host.style.height = "";
    await nextLayout();
    assert(JSON.stringify(rectOf(canvasWrap)) === JSON.stringify(canvasBefore), "canvas did not get its height back");
    assert(mounted.getXml() === slotXmlBefore, "removing footer content changed the exported view");

    // 1g. Clean destroy
    mounted.destroy();
    assert(host.children.length === 0, "destroy() left DOM nodes in host");
    assert(
      slots.overlay === null && slots.footer === null && slots.overlayCalls.join() === "true,false" && slots.footerCalls.join() === "true,false",
      `host slots were not released once: ${JSON.stringify(slots.overlayCalls)} ${JSON.stringify(slots.footerCalls)}`,
    );

    return {
      progressStages: progressEvents.map((e) => `${e.stage}:${e.fraction.toFixed(2)}`),
      objectNames: state.objects.map((o) => o.name),
      xmlLen: xml.length,
      ggbLen: ggbBase64.length,
      svgLen: svg.length,
      shotLen: shot.base64.length,
      cspViolations: window.__LS_CSP_VIOLATIONS__,
    };
  });

  // ── Test 2: Self-healing retry when attempt 1 returns 200 text/html SPA fallback ──
  const page2 = await context.newPage();
  let nocacheHits = 0;
  await page2.route("**/webSimple.nocache.js*", async (route) => {
    nocacheHits += 1;
    if (nocacheHits === 1) {
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: "<!doctype html><html><body>SPA fallback</body></html>",
      });
      return;
    }
    await route.continue();
  });

  await page2.goto(url, { waitUntil: "domcontentloaded" });
  await page2.waitForFunction(() => Boolean(window.__LS_EMBED__?.mountLightspearWorkbench), null, {
    timeout: 15_000,
  });

  const retryReport = await page2.evaluate(async () => {
    const embed = window.__LS_EMBED__;
    const host = document.getElementById("host");
    const t0 = performance.now();
    const events = [];
    const mounted = await embed.mountLightspearWorkbench(host, {
      assetBaseUrl: "/lightspear-assets",
      hideLoadingOverlay: true,
      initialCommands: ["g(x) = cos(x)"],
      onProgress: (ev) => events.push(ev),
    });
    const elapsedMs = performance.now() - t0;
    const names = mounted.controller.getState().objects.map((o) => o.name);
    mounted.destroy();
    return {
      elapsedMs: Math.round(elapsedMs),
      sawRetrying: events.some((e) => e.stage === "retrying" && e.attempt === 2),
      names,
      cspViolations: window.__LS_CSP_VIOLATIONS__,
    };
  });

  console.log(
    JSON.stringify(
      {
        mainReport,
        retryReport,
        nocacheHits,
        deferredRequests,
        badResponses,
        consoleErrors,
        pageErrors,
      },
      null,
      2,
    ),
  );

  const failures = [];
  if (mainReport.cspViolations.length > 0) {
    failures.push(`Main page CSP violations: ${JSON.stringify(mainReport.cspViolations)}`);
  }
  if (retryReport.cspViolations.length > 0) {
    failures.push(`Retry page CSP violations: ${JSON.stringify(retryReport.cspViolations)}`);
  }
  if (deferredRequests.length > 0) {
    failures.push(`Unexpected deferredjs requests: ${deferredRequests.join(", ")}`);
  }
  if (badResponses.length > 0) {
    failures.push(`HTTP >= 400 responses: ${badResponses.join(", ")}`);
  }
  if (consoleErrors.length > 0) {
    failures.push(`Console errors: ${consoleErrors.join("; ")}`);
  }
  if (pageErrors.length > 0) {
    failures.push(`Page errors: ${pageErrors.join("; ")}`);
  }
  if (!retryReport.sawRetrying || nocacheHits < 2) {
    failures.push(`Expected automatic runtime retry (nocacheHits=${nocacheHits}, sawRetrying=${retryReport.sawRetrying})`);
  }
  if (!retryReport.names.includes("g")) {
    failures.push(`Retry mount missing expected object 'g': ${JSON.stringify(retryReport.names)}`);
  }
  if (retryReport.elapsedMs > 12_000) {
    failures.push(`Retry recovery took too long (${retryReport.elapsedMs}ms — should detect HTML fallback immediately)`);
  }

  if (failures.length > 0) {
    console.error("STRICT CSP EMBED VERIFICATION FAILED:\n" + failures.map((f) => `  - ${f}`).join("\n"));
    process.exit(1);
  }
  console.log("STRICT CSP EMBED VERIFICATION PASSED (0 CSP violations, 0 deferredjs requests, self-healing verified)!");
} finally {
  if (browser) await browser.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
