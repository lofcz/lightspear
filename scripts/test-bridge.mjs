#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = 5196;
const URL = `http://127.0.0.1:${PORT}/`;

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

async function waitForServer(url, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Dev server did not start at ${url}`);
}

function loadEuclidianModeFromSource() {
  const typesPath = path.join(ROOT, "src", "engine", "types.ts");
  const src = fs.readFileSync(typesPath, "utf8");
  const match = /export\s+const\s+EuclidianMode\s*=\s*(\{[\s\S]*?\})\s*as\s+const\s*;/.exec(src);
  if (!match) {
    throw new Error("Could not parse EuclidianMode from src/engine/types.ts");
  }
  return vm.runInNewContext(`(${match[1]})`, Object.create(null), {
    filename: "EuclidianMode",
    timeout: 1000,
  });
}

function loadDiskManifest() {
  const manifestPath = path.join(ROOT, "dist", "embed", "agentic-manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

// 1x1 PNG (indigo pixel) for synthesized .ggt macro icon
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function synthesizeMidCircleGgtBase64() {
  const macroXml = `<?xml version="1.0" encoding="utf-8"?>
<geogebra format="5.0">
<macro cmdName="MidCircle" toolName="Midpoint Circle" toolHelp="Select two points" iconFile="midcircle.png" showInToolBar="true" copyCaptions="false">
<macroInput a0="A" a1="B"/>
<macroOutput a0="c"/>
<construction title="" author="" date="">
  <element type="point" label="A">
    <show object="true" label="true"/>
    <coords x="0" y="0" z="1"/>
  </element>
  <element type="point" label="B">
    <show object="true" label="true"/>
    <coords x="4" y="0" z="1"/>
  </element>
  <command name="Midpoint">
    <input a0="A" a1="B"/>
    <output a0="M"/>
  </command>
  <element type="point" label="M">
    <show object="true" label="true"/>
  </element>
  <command name="Circle">
    <input a0="M" a1="A"/>
    <output a0="c"/>
  </command>
  <element type="conic" label="c">
    <show object="true" label="true"/>
  </element>
</construction>
</macro>
</geogebra>`;

  const pngBytes = new Uint8Array(Buffer.from(SAMPLE_PNG_BASE64, "base64"));
  const zipBytes = zipSync({
    "geogebra_macro.xml": strToU8(macroXml),
    "midcircle.png": pngBytes,
  });
  return Buffer.from(zipBytes).toString("base64");
}

const EuclidianMode = loadEuclidianModeFromSource();
const diskManifest = loadDiskManifest();
const sampleGgtBase64 = synthesizeMidCircleGgtBase64();

// Pre-browser static contract assertions on EuclidianMode constants
const staticFailures = [];
function assertStatic(condition, message) {
  if (!condition) staticFailures.push(message);
}
assertStatic(EuclidianMode.AREA === 49, `Expected EuclidianMode.AREA === 49, got ${EuclidianMode.AREA}`);
assertStatic(EuclidianMode.SLOPE === 50, `Expected EuclidianMode.SLOPE === 50, got ${EuclidianMode.SLOPE}`);
assertStatic(
  EuclidianMode.MIRROR_AT_LINE === 30,
  `Expected EuclidianMode.MIRROR_AT_LINE === 30, got ${EuclidianMode.MIRROR_AT_LINE}`,
);
assertStatic(EuclidianMode.ROOTS === 76, `Expected EuclidianMode.ROOTS === 76, got ${EuclidianMode.ROOTS}`);
assertStatic(
  EuclidianMode.EXTREMUM === 75,
  `Expected EuclidianMode.EXTREMUM === 75, got ${EuclidianMode.EXTREMUM}`,
);
assertStatic(
  EuclidianMode.MACRO_MODE_ID_OFFSET === 100001,
  `Expected EuclidianMode.MACRO_MODE_ID_OFFSET === 100001, got ${EuclidianMode.MACRO_MODE_ID_OFFSET}`,
);

if (staticFailures.length > 0) {
  console.error("STATIC CONTRACT CHECKS FAILED:\n" + staticFailures.map((f) => `  - ${f}`).join("\n"));
  process.exit(1);
}

const { chromium } = loadPlaywright();
const server = spawn("bun", ["run", "dev"], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), CI: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverReadyResolve;
const serverReady = new Promise((r) => (serverReadyResolve = r));
const onLog = (d) => {
  if (d.toString().includes("built in")) serverReadyResolve();
};
server.stdout.on("data", onLog);
server.stderr.on("data", onLog);

let browser;
try {
  await Promise.race([serverReady, new Promise((r) => setTimeout(r, 8000))]);
  await waitForServer(URL);

  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => Boolean(window.__lightspear && typeof window.__lightspear.manifest === "function"),
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(400);

  const suiteReport = await page.evaluate(
    async ({ euclidianMode, expectedManifest, ggtBase64 }) => {
      const ctrl = window.__lightspear;
      const results = [];

      function assert(cond, msg) {
        if (!cond) throw new Error(msg);
      }

      function assertApprox(actual, expected, tol, label) {
        assert(
          typeof actual === "number" && Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
          `${label}: expected ~${expected} (±${tol}), got ${actual}`,
        );
      }

      async function runTest(name, fn) {
        const t0 = performance.now();
        try {
          const detail = await fn();
          results.push({ name, ok: true, ms: Number((performance.now() - t0).toFixed(1)), detail });
        } catch (err) {
          results.push({
            name,
            ok: false,
            ms: Number((performance.now() - t0).toFixed(1)),
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // 1. Introspection: manifest(), domains(), docs(), describe(), canExecute()
      await runTest("introspection: manifest/domains/docs/describe/canExecute", async () => {
        const manifest = ctrl.manifest();
        const domains = ctrl.domains();
        const docs = ctrl.docs();
        assert(manifest.name === "lightspear", `manifest.name=${manifest.name}`);
        assert(typeof manifest.version === "string" && manifest.version.length > 0, "manifest.version missing");
        const expectedDomains = ["scene", "objects", "geometry", "sliders", "tools", "view", "history", "io", "cas"];
        assert(
          JSON.stringify(domains) === JSON.stringify(expectedDomains),
          `domains mismatch: ${JSON.stringify(domains)}`,
        );
        assert(docs.length === 40, `expected 40 command docs, got ${docs.length}`);
        assert(manifest.commands.length === 40, `expected 40 manifest commands, got ${manifest.commands.length}`);
        assert(
          docs.some((d) => d.type === "io.importGgt"),
          "command docs missing io.importGgt",
        );
        assert(
          manifest.commands.some((c) => c.type === "io.importGgt"),
          "manifest commands missing io.importGgt",
        );

        for (const d of docs) {
          const desc = ctrl.describe(d.type);
          assert(desc && desc.type === d.type, `describe(${d.type}) failed`);
          const cap = ctrl.canExecute({ type: d.type });
          assert(cap.ok === true, `canExecute(${d.type}) returned false`);
        }

        const unknownCap = ctrl.canExecute({ type: "nonexistent.command" });
        assert(unknownCap.ok === false && Boolean(unknownCap.reason), "canExecute(unknown) should be false");
        assert(ctrl.describe("nonexistent.command") === undefined, "describe(unknown) should be undefined");

        if (expectedManifest) {
          assert(
            JSON.stringify(manifest) === JSON.stringify(expectedManifest),
            "Runtime manifest() differs from dist/embed/agentic-manifest.json",
          );
        }
        return { domainCount: domains.length, commandCount: docs.length, matchesDiskManifest: Boolean(expectedManifest) };
      });

      // 2. Scene domain: scene.clear, scene.get, scene.summary
      await runTest("scene: clear, get, summary", async () => {
        const clr = await ctrl.scene.clear();
        assert(clr.ok && clr.data.objectCount === 0, "scene.clear failed");

        await ctrl.objects.eval(["P0 = (1, 2)", "f0(x) = x^2"]);
        const snapRes = await ctrl.scene.get();
        assert(snapRes.ok && snapRes.data.objectCount >= 2, "scene.get failed");

        const sumRes = await ctrl.scene.summary();
        assert(sumRes.ok, "scene.summary failed");
        assert(sumRes.data.objectCount === snapRes.data.objectCount, "summary objectCount mismatch");
        const p0 = sumRes.data.objects.find((o) => o.name === "P0");
        assert(p0 && p0.type === "point" && p0.coords?.x === 1 && p0.coords?.y === 2, "summary missing P0 coords");
        assert(typeof p0.expression === "string" && p0.expression.length > 0, "summary missing expression");
        return { objectCount: sumRes.data.objectCount };
      });

      // 3. Objects domain: eval, evalLatex (+ targetName redefinition), evalMathml, get, list, update, rename, delete
      await runTest("objects: eval, evalLatex (with targetName), evalMathml, get, list, update, rename, delete", async () => {
        await ctrl.scene.clear();

        // objects.eval
        const evalRes = await ctrl.objects.eval(["A = (1, 2)", "B = (5, 4)"]);
        assert(evalRes.ok && evalRes.data.labels.includes("A") && evalRes.data.labels.includes("B"), "objects.eval failed");

        // objects.evalLatex initial
        const latexRes = await ctrl.objects.evalLatex("q(x) = \\frac{1}{2}x^{2} + 1");
        assert(latexRes.ok && latexRes.data.labels.includes("q"), "objects.evalLatex create failed");

        // objects.evalLatex in-place targetName redefinition
        const redefRes = await ctrl.objects.evalLatex({
          latex: "q(x) = x^{3} - 3x",
          targetName: "q",
        });
        assert(redefRes.ok && redefRes.data.labels.includes("q"), "objects.evalLatex targetName redefinition failed");
        const qAfterRedef = await ctrl.objects.get("q");
        assert(
          qAfterRedef.ok && /x\^3|x³/.test(qAfterRedef.data.expressionInput),
          `Expected q redefined to cubic, got: ${qAfterRedef.data?.expressionInput}`,
        );

        // objects.evalLatex replacing targetName with a different LHS name
        const replaceRes = await ctrl.objects.evalLatex({
          latex: "r(x) = \\sin\\left(x\\right)",
          targetName: "q",
        });
        assert(replaceRes.ok && replaceRes.data.labels.includes("r"), "objects.evalLatex replace failed");
        const qAfterReplace = await ctrl.objects.get("q");
        assert(!qAfterReplace.ok, "Replaced targetName 'q' should have been removed");

        // objects.evalMathml
        const mathmlRes = await ctrl.objects.evalMathml(
          "<mrow><mi>m</mi><mo>=</mo><mn>7</mn></mrow>",
        );
        assert(mathmlRes.ok && mathmlRes.data.labels.length >= 1, "objects.evalMathml failed");

        // objects.get & inspectObjectFast
        const getA = await ctrl.objects.get("A");
        assert(getA.ok && getA.data.coords?.x === 1 && getA.data.coords?.y === 2, "objects.get(A) failed");
        const fastA = ctrl.inspectObjectFast("A");
        assert(fastA && fastA.name === "A" && fastA.coords?.x === 1, "inspectObjectFast(A) failed");

        // objects.list with filter
        const pointsList = await ctrl.objects.list({ type: "point", visible: true });
        assert(pointsList.ok && pointsList.data.length === 2, `Expected 2 points, got ${pointsList.data?.length}`);

        // objects.update
        const updA = await ctrl.objects.update("A", {
          coords: [3, -1],
          color: "#dc2626",
          pointSize: 7,
          caption: "Anchor",
        });
        assert(updA.ok, "objects.update failed");
        assertApprox(updA.data.coords.x, 3, 1e-6, "updated A.x");
        assertApprox(updA.data.coords.y, -1, 1e-6, "updated A.y");
        assert(updA.data.color.toLowerCase() === "#dc2626", `expected #dc2626, got ${updA.data.color}`);
        assert(updA.data.caption === "Anchor", `expected caption 'Anchor', got ${updA.data.caption}`);

        // objects.rename
        const renRes = await ctrl.objects.rename("A", "P");
        assert(renRes.ok && renRes.data.oldName === "A" && renRes.data.newName === "P", "objects.rename failed");
        assert(!(await ctrl.objects.get("A")).ok, "Old name A still exists after rename");
        assert((await ctrl.objects.get("P")).ok, "New name P missing after rename");

        // objects.delete
        const delRes = await ctrl.objects.delete(["P", "B"]);
        assert(
          delRes.ok && delRes.data.deleted.includes("P") && delRes.data.deleted.includes("B"),
          "objects.delete failed",
        );
        assert(!(await ctrl.objects.get("P")).ok, "P still exists after delete");
        return { renamedTo: "P", deleted: delRes.data.deleted };
      });

      // 4. Sliders domain + 60fps setNumericValueFast (< 5ms/call)
      await runTest("sliders: create, update, setNumericValueFast (<5ms/call), animate", async () => {
        await ctrl.scene.clear();

        const created = await ctrl.sliders.create({ name: "k", min: -5, max: 5, step: 0.1, value: 1 });
        assert(created.ok && created.data.name === "k", "sliders.create failed");
        assertApprox(created.data.value, 1, 1e-6, "slider initial value");
        assert(created.data.slider?.min === -5 && created.data.slider?.max === 5, "slider initial bounds");

        // Dependent function to ensure updates propagate without breaking dependents
        const depRes = await ctrl.objects.eval("h(x) = k * x");
        assert(depRes.ok, "dependent function creation failed");

        const updated = await ctrl.sliders.update({ name: "k", min: -10, max: 10, step: 0.25 });
        assert(updated.ok, "sliders.update failed");
        assert(
          updated.data.slider?.min === -10 &&
            updated.data.slider?.max === 10 &&
            updated.data.slider?.step === 0.25,
          `slider updated bounds mismatch: ${JSON.stringify(updated.data.slider)}`,
        );
        assert((await ctrl.objects.get("h")).ok, "Dependent function h broke after sliders.update");

        // Warm-up + 60fps timing benchmark for setNumericValueFast
        const fastEvents = [];
        const stopFastEvents = ctrl.subscribe((ev) => {
          if (ev.type === "objectUpdated" && ev.objectName === "k") fastEvents.push(ev);
        });
        ctrl.commitUndoPoint();
        fastEvents.length = 0;
        assert(ctrl.setNumericValueFast("k", 0) === true, "setNumericValueFast warmup returned false");
        const iterations = 60;
        const t0 = performance.now();
        for (let i = 0; i < iterations; i++) {
          const ok = ctrl.setNumericValueFast("k", -3 + i * 0.1);
          assert(ok === true, `setNumericValueFast failed at iteration ${i}`);
        }
        const elapsedMs = performance.now() - t0;
        const avgMs = elapsedMs / iterations;
        assert(avgMs < 5, `setNumericValueFast too slow: ${avgMs.toFixed(3)}ms/call (budget < 5ms)`);

        const afterFast = ctrl.inspectObjectFast("k");
        assertApprox(afterFast.value, -3 + (iterations - 1) * 0.1, 1e-6, "slider value after fast loop");

        // The drag is silent; the commit on release reports the moved slider once.
        assert(fastEvents.length === 0, `setNumericValueFast emitted ${fastEvents.length} events during the drag`);
        ctrl.commitUndoPoint();
        assert(fastEvents.length === 1, `commitUndoPoint after a drag emitted ${fastEvents.length} objectUpdated events, expected 1`);
        ctrl.commitUndoPoint();
        assert(fastEvents.length === 1, "commitUndoPoint with nothing moved emitted an event");
        stopFastEvents();

        // sliders.animate start & stop
        const animOn = await ctrl.sliders.animate("k", true, 1.5);
        assert(animOn.ok && animOn.data.animating === true, "sliders.animate(true) failed");
        const animOff = await ctrl.sliders.animate("k", false);
        assert(animOff.ok && animOff.data.animating === false, "sliders.animate(false) failed");

        return { avgFastMs: Number(avgMs.toFixed(3)), total60CallsMs: Number(elapsedMs.toFixed(2)) };
      });

      // 5. Geometry.construct: point, segment, midpoint, perpendicular, circumcircle, polygon, roots, extremum
      await runTest("geometry.construct: point, segment, midpoint, perpendicular, circumcircle, polygon, roots, extremum", async () => {
        await ctrl.scene.clear();

        const pA = await ctrl.geometry.construct({ kind: "point", args: [0, 0], name: "A" });
        const pB = await ctrl.geometry.construct({ kind: "point", args: [[4, 0]], name: "B" });
        const pC = await ctrl.geometry.construct({ kind: "point", args: [{ x: 0, y: 3 }], name: "C" });
        assert(pA.ok && pB.ok && pC.ok, "geometry.construct(point) failed");

        const seg = await ctrl.geometry.construct({
          kind: "segment",
          args: ["A", "B"],
          name: "sAB",
          color: "#2563eb",
          lineThickness: 4,
        });
        assert(seg.ok && seg.data.labels.includes("sAB"), "geometry.construct(segment) failed");
        assert(seg.data.objects[0].color.toLowerCase() === "#2563eb", "segment color not applied");

        const mid = await ctrl.geometry.construct({ kind: "midpoint", args: ["A", "B"], name: "M" });
        assert(mid.ok && mid.data.labels.includes("M"), "geometry.construct(midpoint) failed");
        assertApprox(mid.data.objects[0].coords.x, 2, 1e-6, "midpoint.x");
        assertApprox(mid.data.objects[0].coords.y, 0, 1e-6, "midpoint.y");

        const perp = await ctrl.geometry.construct({
          kind: "perpendicular",
          args: ["M", "sAB"],
          name: "perp",
        });
        assert(perp.ok && perp.data.labels.includes("perp"), "geometry.construct(perpendicular) failed");

        const circ = await ctrl.geometry.construct({
          kind: "circumcircle",
          args: ["A", "B", "C"],
          name: "circ",
        });
        assert(circ.ok && circ.data.labels.includes("circ"), "geometry.construct(circumcircle) failed");

        const poly = await ctrl.geometry.construct({
          kind: "polygon",
          args: ["A", "B", "C"],
          name: "tri",
        });
        assert(poly.ok && poly.data.labels.includes("tri"), "geometry.construct(polygon) failed");

        // Polynomial for roots & extremum: f(x) = x^2 - 4 -> roots (-2,0), (2,0); extremum (0,-4)
        const fnRes = await ctrl.objects.eval("f(x) = x^2 - 4");
        assert(fnRes.ok, "polynomial setup failed");

        const rootsRes = await ctrl.geometry.construct({ kind: "roots", args: ["f"] });
        assert(rootsRes.ok && rootsRes.data.objects.length === 2, `roots failed: ${JSON.stringify(rootsRes)}`);
        const rootXs = rootsRes.data.objects.map((o) => o.coords.x).sort((a, b) => a - b);
        assertApprox(rootXs[0], -2, 1e-4, "root[0].x");
        assertApprox(rootXs[1], 2, 1e-4, "root[1].x");

        const extRes = await ctrl.geometry.construct({ kind: "extremum", args: ["f"] });
        assert(extRes.ok && extRes.data.objects.length >= 1, `extremum failed: ${JSON.stringify(extRes)}`);
        assertApprox(extRes.data.objects[0].coords.x, 0, 1e-4, "extremum.x");
        assertApprox(extRes.data.objects[0].coords.y, -4, 1e-4, "extremum.y");

        return { constructed: ["A", "B", "C", "sAB", "M", "perp", "circ", "tri"], rootXs };
      });

      // 6. Geometry.measure: distance, area, angle, slope with keepObject: false AND keepObject: true
      await runTest("geometry.measure: distance, area, angle, slope (keepObject false & true)", async () => {
        await ctrl.scene.clear();
        await ctrl.geometry.construct({ kind: "point", args: [0, 0], name: "A" });
        await ctrl.geometry.construct({ kind: "point", args: [4, 0], name: "B" });
        await ctrl.geometry.construct({ kind: "point", args: [0, 3], name: "C" });
        await ctrl.geometry.construct({ kind: "polygon", args: ["A", "B", "C"], name: "tri" });
        await ctrl.geometry.construct({ kind: "line", args: ["A", [2, 4]], name: "lSlope" });

        const countBefore = ctrl.getState().objectCount;

        // keepObject: false -> scene objectCount must remain unchanged
        const distNoKeep = await ctrl.geometry.measure({
          kind: "distance",
          targets: ["A", "B"],
          keepObject: false,
        });
        assert(distNoKeep.ok && !distNoKeep.changed && !distNoKeep.data.objectName, "distance(keepObject:false) failed");
        assertApprox(distNoKeep.data.value, 4, 1e-5, "distance(A,B)");
        assert(ctrl.getState().objectCount === countBefore, "distance(keepObject:false) leaked object");

        const areaNoKeep = await ctrl.geometry.measure({
          kind: "area",
          targets: ["tri"],
          keepObject: false,
        });
        assert(areaNoKeep.ok && !areaNoKeep.changed && !areaNoKeep.data.objectName, "area(keepObject:false) failed");
        assertApprox(areaNoKeep.data.value, 6, 1e-5, "area(tri)");
        assert(ctrl.getState().objectCount === countBefore, "area(keepObject:false) leaked object");

        const angleNoKeep = await ctrl.geometry.measure({
          kind: "angle",
          targets: ["B", "A", "C"],
          keepObject: false,
        });
        assert(angleNoKeep.ok && !angleNoKeep.changed && !angleNoKeep.data.objectName, "angle(keepObject:false) failed");
        assertApprox(angleNoKeep.data.value, Math.PI / 2, 1e-4, "angle(B,A,C)");
        assert(ctrl.getState().objectCount === countBefore, "angle(keepObject:false) leaked object");

        const slopeNoKeep = await ctrl.geometry.measure({
          kind: "slope",
          targets: ["lSlope"],
          keepObject: false,
        });
        assert(slopeNoKeep.ok && !slopeNoKeep.changed && !slopeNoKeep.data.objectName, "slope(keepObject:false) failed");
        assertApprox(slopeNoKeep.data.value, 2, 1e-5, "slope(lSlope)");
        assert(ctrl.getState().objectCount === countBefore, "slope(keepObject:false) leaked object");

        // keepObject: true -> each measurement persists an object in the scene
        const distKeep = await ctrl.geometry.measure({
          kind: "distance",
          targets: ["B", "C"],
          keepObject: true,
        });
        assert(distKeep.ok && distKeep.changed && Boolean(distKeep.data.objectName), "distance(keepObject:true) failed");
        assertApprox(distKeep.data.value, 5, 1e-5, "distance(B,C)");
        assert((await ctrl.objects.get(distKeep.data.objectName)).ok, "Kept distance object missing");

        const areaKeep = await ctrl.geometry.measure({
          kind: "area",
          targets: ["tri"],
          keepObject: true,
        });
        assert(areaKeep.ok && areaKeep.changed && Boolean(areaKeep.data.objectName), "area(keepObject:true) failed");
        assertApprox(areaKeep.data.value, 6, 1e-5, "area(tri) kept");
        assert((await ctrl.objects.get(areaKeep.data.objectName)).ok, "Kept area object missing");

        const angleKeep = await ctrl.geometry.measure({
          kind: "angle",
          targets: ["B", "A", "C"],
          keepObject: true,
        });
        assert(angleKeep.ok && angleKeep.changed && Boolean(angleKeep.data.objectName), "angle(keepObject:true) failed");
        assertApprox(angleKeep.data.value, Math.PI / 2, 1e-4, "angle(B,A,C) kept");
        assert((await ctrl.objects.get(angleKeep.data.objectName)).ok, "Kept angle object missing");

        const slopeKeep = await ctrl.geometry.measure({
          kind: "slope",
          targets: ["lSlope"],
          keepObject: true,
        });
        assert(slopeKeep.ok && slopeKeep.changed && Boolean(slopeKeep.data.objectName), "slope(keepObject:true) failed");
        assertApprox(slopeKeep.data.value, 2, 1e-5, "slope(lSlope) kept");
        assert((await ctrl.objects.get(slopeKeep.data.objectName)).ok, "Kept slope object missing");

        return {
          keptObjects: [
            distKeep.data.objectName,
            areaKeep.data.objectName,
            angleKeep.data.objectName,
            slopeKeep.data.objectName,
          ],
        };
      });

      // 6b. geometry.stabilize: loose points are fixed, dependent figures stay draggable
      await runTest("geometry.stabilize: loose points fixed, point on a path moved off a vertex, sound figures untouched", async () => {
        const api = ctrl.api;
        const build = async (commands) => {
          await ctrl.scene.clear();
          for (const command of commands) {
            const res = await ctrl.objects.eval(command);
            assert(res.ok, `setup failed: ${command}: ${JSON.stringify(res.errors)}`);
          }
        };
        const sorted = (list) => [...list].sort().join(",");
        const dist = (a, b) => Math.hypot(api.getXcoord(a) - api.getXcoord(b), api.getYcoord(a) - api.getYcoord(b));

        // Thales without sliders: A, B and the centre are only on the circle by their numbers,
        // and GeoGebra puts Point(k) on B.
        await build(["S = (0, 0)", "A = (-4, 0)", "B = (4, 0)", "k = Circle(S, 4)", "AB = Segment(A, B)", "C = Point(k)", "tri = Polygon(A, B, C)", "g = Angle(A, C, B)"]);
        assert(dist("C", "B") < 1e-9, "expected GeoGebra to start Point(k) on B");
        const xmlBefore = ctrl.getXml();
        const dry = await ctrl.geometry.stabilize({ lock: false, separate: false });
        assert(dry.ok && dry.changed === false && ctrl.getXml() === xmlBefore, "stabilize with nothing to do changed the scene");
        const thales = await ctrl.geometry.stabilize();
        assert(thales.ok && thales.changed, `geometry.stabilize failed: ${JSON.stringify(thales)}`);
        assert(sorted(thales.data.moved) === "C", `expected C to be moved off B, got ${JSON.stringify(thales.data)}`);
        assert(dist("C", "B") > 2 && dist("C", "A") > 2 && Math.abs(dist("C", "S") - 4) < 1e-9, "C is not clear of the vertices on its circle");
        assert(api.getYcoord("C") > 0, "C should be moved to the upper half when both sides are equally clear");
        assert(sorted(thales.data.fixed) === "A,B,S", `expected S, A and B to be fixed, got ${JSON.stringify(thales.data.fixed)}`);
        assert(api.isMoveable("C") && !api.isMoveable("S") && !api.isMoveable("A") && !api.isMoveable("B"), "wrong points are draggable after stabilize");
        assertApprox(api.getValue("g"), Math.PI / 2, 1e-9, "Thales angle after stabilize");
        api.setCoords("C", -1, -5);
        assertApprox(api.getValue("g"), Math.PI / 2, 1e-9, "Thales angle after dragging C");
        assert(api.getAllObjectNames().every((n) => !/^lsStabilize/.test(n)), "helper object left behind");
        const again = await ctrl.geometry.stabilize();
        assert(again.ok && again.changed === false, "a second stabilize changed the scene again");

        // The same figure with a slider: only the free centre is loose.
        await build(["r = Slider(2, 6, 0.5)", "SetValue(r, 4)", "t = Slider(10, 170, 1)", "SetValue(t, 60)", "S = (0, 0)", "k = Circle(S, r)", "A = (-r, 0)", "B = (r, 0)", "C = (r * cos(t * pi / 180), r * sin(t * pi / 180))"]);
        const slid = await ctrl.geometry.stabilize();
        assert(slid.ok && sorted(slid.data.fixed) === "S" && slid.data.moved.length === 0, `expected only S to be fixed, got ${JSON.stringify(slid.data)}`);

        // A properly dependent figure keeps every free vertex draggable.
        await build(["A = (0, 0)", "B = (8, 0)", "C = (2, 6)", "tri = Polygon(A, B, C)", "Ma = Midpoint(B, C)", "Mb = Midpoint(A, C)", "ta = Segment(A, Ma)", "tb = Segment(B, Mb)", "T = Intersect(ta, tb)"]);
        const sound = await ctrl.geometry.stabilize();
        assert(sound.ok && sound.changed === false && sound.data.fixed.length === 0 && sound.data.moved.length === 0, `a sound figure was changed: ${JSON.stringify(sound.data)}`);
        assert(sorted(sound.data.checked) === "A,B,C", `expected A, B and C to be tried, got ${JSON.stringify(sound.data.checked)}`);
        assert(api.isMoveable("A") && api.isMoveable("B") && api.isMoveable("C"), "free vertices of a sound figure are no longer draggable");

        // lock: false only separates.
        await build(["S = (0, 0)", "A = (-4, 0)", "B = (4, 0)", "k = Circle(S, 4)", "C = Point(k)"]);
        const onlyMove = await ctrl.geometry.stabilize({ lock: false });
        assert(onlyMove.ok && sorted(onlyMove.data.moved) === "C" && onlyMove.data.fixed.length === 0 && api.isMoveable("S"), `lock: false fixed something: ${JSON.stringify(onlyMove.data)}`);
        return { thales: thales.data, slider: slid.data, sound: sound.data };
      });

      // 7. View domain: setBounds (1:1 equal aspect on XML coordSystem!), zoom, fitObjects, axes, grid, reset, screenshot
      await runTest("view: setBounds (1:1 XML xScale===yScale), zoom, fitObjects, axes, grid, reset, screenshot", async () => {
        await ctrl.scene.clear();
        await ctrl.geometry.construct({ kind: "point", args: [-2, -1], name: "P1" });
        await ctrl.geometry.construct({ kind: "point", args: [6, 5], name: "P2" });

        // Deliberately request non-square bounds with default lockAspect: true
        const setRes = await ctrl.view.setBounds({ xmin: -5, xmax: 5, ymin: -20, ymax: 20 });
        assert(setRes.ok, "view.setBounds failed");

        const xmlRes = await ctrl.io.exportXml();
        assert(xmlRes.ok, "exportXml for coordSystem check failed");
        const coordMatch = xmlRes.data.xml.match(/<coordSystem\b([^>]*)\/?>/);
        assert(coordMatch, "Missing <coordSystem> in GeoGebra XML");
        const attrs = coordMatch[1];
        const scaleMatch = attrs.match(/\bscale="([^"]+)"/);
        const yscaleMatch = attrs.match(/\byscale="([^"]+)"/);
        assert(scaleMatch, `Missing scale attribute in <coordSystem ${attrs}>`);
        const xScale = Number(scaleMatch[1]);
        const yScale = yscaleMatch ? Number(yscaleMatch[1]) : xScale;
        assert(
          Number.isFinite(xScale) && xScale > 0 && Math.abs(xScale - yScale) / xScale < 1e-3,
          `Expected 1:1 equal aspect xScale===yScale, got xScale=${xScale}, yScale=${yScale} (${coordMatch[0]})`,
        );

        // view.getBounds
        const b1 = await ctrl.view.getBounds();
        assert(b1.ok && b1.data.xmax > b1.data.xmin && b1.data.ymax > b1.data.ymin, "view.getBounds failed");
        const spanBeforeZoom = b1.data.xmax - b1.data.xmin;

        // view.zoom (2x in)
        const zoomRes = await ctrl.view.zoom({ factor: 2, centerX: 0, centerY: 0 });
        assert(zoomRes.ok, "view.zoom failed");
        const spanAfterZoom = zoomRes.data.xmax - zoomRes.data.xmin;
        assertApprox(spanAfterZoom, spanBeforeZoom / 2, spanBeforeZoom * 0.02, "zoomed x-span");

        // view.fitObjects
        const fitRes = await ctrl.view.fitObjects({ names: ["P1", "P2"], padding: 0.2 });
        assert(fitRes.ok && fitRes.data.fittedCount === 2, `view.fitObjects failed: ${JSON.stringify(fitRes)}`);
        assert(
          fitRes.data.bounds.xmin < -2 &&
            fitRes.data.bounds.xmax > 6 &&
            fitRes.data.bounds.ymin < -1 &&
            fitRes.data.bounds.ymax > 5,
          `fitObjects bounds did not contain points: ${JSON.stringify(fitRes.data.bounds)}`,
        );

        // view.setAxes, view.setGrid, view.reset
        const axesOff = await ctrl.view.setAxes(false, false);
        assert(axesOff.ok, "view.setAxes(false) failed");
        const gridOff = await ctrl.view.setGrid(false);
        assert(gridOff.ok, "view.setGrid(false) failed");
        assert(ctrl.getState().gridVisible === false, "gridVisible should be false");
        await ctrl.view.setAxes(true, true);
        await ctrl.view.setGrid(true);

        const resetRes = await ctrl.view.reset();
        assert(resetRes.ok, "view.reset failed");

        // view.screenshot
        const shot = await ctrl.view.screenshot({ scale: 1, transparent: false });
        assert(
          shot.ok &&
            typeof shot.data.base64 === "string" &&
            shot.data.base64.length > 2000 &&
            shot.data.dataUrl.startsWith("data:image/png;base64,"),
          "view.screenshot failed",
        );

        return { xScale, yScale, screenshotBase64Len: shot.data.base64.length };
      });

      // 8. executeBatch: atomic rollback + dryRun
      await runTest("batch: executeBatch atomic rollback & dryRun", async () => {
        await ctrl.scene.clear();
        await ctrl.objects.eval("KeepMe = (1, 1)");
        const beforeState = ctrl.getState();

        // Atomic rollback on mid-batch failure
        const rollbackResults = await ctrl.executeBatch(
          [
            { id: "b1", type: "objects.eval", payload: { command: "TempObj = (2, 3)" } },
            { id: "b2", type: "objects.eval", payload: { command: "INVALID_SYNTAX((((" } },
            { id: "b3", type: "objects.eval", payload: { command: "AfterFail = (4, 5)" } },
          ],
          { atomic: true },
        );
        assert(rollbackResults.length === 3, "Expected 3 batch results");
        assert(rollbackResults[0].ok === true && rollbackResults[0].changed === false, "First command should be rolled back");
        assert(
          rollbackResults[0].warnings?.some((w) => w.code === "BATCH_ROLLED_BACK"),
          "Missing BATCH_ROLLED_BACK warning",
        );
        assert(rollbackResults[1].ok === false, "Second command should have failed");
        assert(
          rollbackResults[2].ok === false && rollbackResults[2].errors?.[0]?.code === "BATCH_SKIPPED",
          "Third command should have been BATCH_SKIPPED",
        );

        const afterRollback = ctrl.getState();
        assert(afterRollback.sceneVersion === beforeState.sceneVersion, "sceneVersion did not revert on atomic rollback");
        assert(!afterRollback.objects.some((o) => o.name === "TempObj"), "TempObj leaked after atomic rollback");
        assert(!afterRollback.objects.some((o) => o.name === "AfterFail"), "AfterFail leaked after atomic rollback");
        assert(afterRollback.objects.some((o) => o.name === "KeepMe"), "KeepMe lost after atomic rollback");

        // dryRun: true -> commands validate & report ok, but scene is completely unchanged
        const dryResults = await ctrl.executeBatch(
          [
            { id: "d1", type: "objects.eval", payload: { command: "DryPt = (7, 8)" } },
            { id: "d2", type: "geometry.construct", payload: { kind: "segment", args: ["KeepMe", "DryPt"], name: "drySeg" } },
          ],
          { dryRun: true },
        );
        assert(dryResults.every((r) => r.ok && r.changed === false), "dryRun batch results should be ok & changed:false");
        const afterDry = ctrl.getState();
        assert(afterDry.sceneVersion === beforeState.sceneVersion, "sceneVersion changed during dryRun");
        assert(!afterDry.objects.some((o) => o.name === "DryPt"), "DryPt leaked during dryRun");
        assert(!afterDry.objects.some((o) => o.name === "drySeg"), "drySeg leaked during dryRun");

        return { rolledBackVersion: afterRollback.sceneVersion, dryRunVersion: afterDry.sceneVersion };
      });

      // 9. History domain: undo & redo
      await runTest("history: undo & redo", async () => {
        await ctrl.scene.clear();
        const addRes = await ctrl.objects.eval("H1 = (2, 2)");
        assert(addRes.ok && (await ctrl.objects.get("H1")).ok, "H1 creation failed");

        const undoRes = await ctrl.history.undo();
        assert(undoRes.ok, "history.undo failed");
        assert(!(await ctrl.objects.get("H1")).ok, "H1 should not exist after undo");

        const redoRes = await ctrl.history.redo();
        assert(redoRes.ok, "history.redo failed");
        assert((await ctrl.objects.get("H1")).ok, "H1 should exist again after redo");
        return { undoCount: undoRes.data.objectCount, redoCount: redoRes.data.objectCount };
      });

      // 10. IO domain: exportXml, importXml, exportGgb, importGgb, exportSvg
      await runTest("io: exportXml, importXml, exportGgb, importGgb, exportSvg", async () => {
        await ctrl.scene.clear();
        await ctrl.objects.eval(["IOA = (1, 1)", "IOB = (4, 3)", "ioSeg = Segment(IOA, IOB)"]);

        const expXml = await ctrl.io.exportXml();
        assert(expXml.ok && expXml.data.xml.includes("<geogebra"), "io.exportXml failed");

        const expGgb = await ctrl.io.exportGgb();
        assert(expGgb.ok && expGgb.data.base64.length > 50, "io.exportGgb failed");
        assert(atob(expGgb.data.base64).slice(0, 2) === "PK", "io.exportGgb did not return ZIP/PK archive");

        const expSvg = await ctrl.io.exportSvg();
        assert(
          expSvg.ok && typeof expSvg.data.svg === "string" && expSvg.data.svg.includes("<svg"),
          `io.exportSvg failed: ${JSON.stringify(expSvg.errors)}`,
        );

        // Clear and restore via importXml
        await ctrl.scene.clear();
        assert(ctrl.getState().objectCount === 0, "scene.clear before importXml failed");
        const impXml = await ctrl.io.importXml(expXml.data.xml);
        assert(impXml.ok && impXml.data.objects.some((o) => o.name === "ioSeg"), "io.importXml failed to restore ioSeg");

        // Clear and restore via importGgb
        await ctrl.scene.clear();
        const impGgb = await ctrl.io.importGgb(expGgb.data.base64);
        assert(impGgb.ok && impGgb.data.objects.some((o) => o.name === "ioSeg"), "io.importGgb failed to restore ioSeg");

        return {
          xmlBytes: expXml.data.xml.length,
          ggbBase64Bytes: expGgb.data.base64.length,
          svgBytes: expSvg.data.svg.length,
        };
      });

      // 10b. GGT custom macro tools: non-destructive io.importGgt, execution, setMode(100001), io.importGgb auto-route
      await runTest("ggt: non-destructive io.importGgt, MidCircle eval, setMode(100001), importGgb auto-route", async () => {
        await ctrl.scene.clear();
        const setupRes = await ctrl.objects.eval(["A = (0, 0)", "B = (4, 0)", "KeepPt = (2, 3)"]);
        assert(setupRes.ok, "Failed to seed non-empty scene before io.importGgt");
        const countBefore = ctrl.getState().objectCount;
        assert(countBefore >= 3, `Expected >= 3 objects before importGgt, got ${countBefore}`);

        // Non-destructive .ggt import
        const impGgt = await ctrl.io.importGgt(ggtBase64);
        assert(impGgt.ok, `io.importGgt failed: ${JSON.stringify(impGgt.errors)}`);

        // Existing scene objects must be preserved
        assert((await ctrl.objects.get("A")).ok, "Existing point A was wiped by io.importGgt");
        assert((await ctrl.objects.get("B")).ok, "Existing point B was wiped by io.importGgt");
        assert((await ctrl.objects.get("KeepPt")).ok, "Existing point KeepPt was wiped by io.importGgt");

        const stateAfterGgt = ctrl.getState();
        const findMidCircle = (list) =>
          Array.isArray(list) ? list.find((m) => m.cmdName === "MidCircle") : undefined;

        const macroFromRes = findMidCircle(impGgt.data?.macros);
        const macroFromState = findMidCircle(stateAfterGgt.macros);
        assert(macroFromRes, `MidCircle missing from io.importGgt result: ${JSON.stringify(impGgt.data)}`);
        assert(macroFromState, `MidCircle missing from controller.getState().macros: ${JSON.stringify(stateAfterGgt.macros)}`);

        for (const [label, macro] of [
          ["res.data.macros", macroFromRes],
          ["getState().macros", macroFromState],
        ]) {
          assert(
            macro.mode === 100001 && macro.mode === euclidianMode.MACRO_MODE_ID_OFFSET,
            `${label}: expected mode === 100001, got ${macro.mode}`,
          );
          assert(macro.cmdName === "MidCircle", `${label}: expected cmdName 'MidCircle', got ${macro.cmdName}`);
          assert(
            macro.toolName === "Midpoint Circle",
            `${label}: expected toolName 'Midpoint Circle', got ${macro.toolName}`,
          );
          assert(
            typeof macro.iconDataUrl === "string" && macro.iconDataUrl.startsWith("data:image/png;base64,"),
            `${label}: expected PNG data URL iconDataUrl, got ${macro.iconDataUrl}`,
          );
        }

        // Execute the custom macro tool via objects.eval
        const evalMacro = await ctrl.objects.eval("MidCircle(A, B)");
        assert(
          evalMacro.ok && Array.isArray(evalMacro.data?.labels) && evalMacro.data.labels.length >= 1,
          `MidCircle(A, B) execution failed: ${JSON.stringify(evalMacro)}`,
        );
        const createdCircleName = evalMacro.data.labels[0];
        const createdCircle = await ctrl.objects.get(createdCircleName);
        assert(
          createdCircle.ok &&
            (createdCircle.data.type === "circle" || createdCircle.data.type === "conic") &&
            createdCircle.data.valueString.includes("= 4"),
          `Expected MidCircle(A, B) to create a circle of radius 2 (r^2=4), got: ${JSON.stringify(createdCircle)}`,
        );

        // Switch cleanly to the custom macro mode (100001)
        const modeRes = await ctrl.tools.setMode(100001);
        assert(modeRes.ok && modeRes.data.mode === 100001, `tools.setMode(100001) failed: ${JSON.stringify(modeRes)}`);
        assert(ctrl.api.getMode() === 100001, `api.getMode() expected 100001, got ${ctrl.api.getMode()}`);
        await ctrl.tools.setMode(euclidianMode.MOVE);

        // Passing a .ggt archive to io.importGgb must auto-route non-destructively without wiping the scene
        const autoRouted = await ctrl.io.importGgb(ggtBase64);
        assert(autoRouted.ok, `io.importGgb(.ggt) auto-route failed: ${JSON.stringify(autoRouted.errors)}`);
        assert((await ctrl.objects.get("A")).ok, "Point A wiped when passing .ggt to io.importGgb");
        assert((await ctrl.objects.get("B")).ok, "Point B wiped when passing .ggt to io.importGgb");
        assert((await ctrl.objects.get("KeepPt")).ok, "KeepPt wiped when passing .ggt to io.importGgb");
        assert(
          (await ctrl.objects.get(createdCircleName)).ok,
          `Created macro output ${createdCircleName} wiped when passing .ggt to io.importGgb`,
        );
        const macroAfterAutoRoute = findMidCircle(autoRouted.data?.macros);
        assert(
          macroAfterAutoRoute && macroAfterAutoRoute.mode === 100001,
          `MidCircle missing after io.importGgb(.ggt): ${JSON.stringify(autoRouted.data?.macros)}`,
        );

        return {
          macroMode: macroFromState.mode,
          createdCircle: createdCircleName,
          preservedObjects: ctrl.getState().objectCount,
        };
      });

      // 11. Tools domain: tools.setMode verifying fixed EuclidianMode constants + subscribe events
      await runTest("tools: setMode verifying fixed EuclidianMode constants & subscribe", async () => {
        const receivedModes = [];
        const unsub = ctrl.subscribe((ev) => {
          if (ev.type === "modeChanged" && typeof ev.mode === "number") {
            receivedModes.push(ev.mode);
          }
        });

        const modesToVerify = [
          ["AREA", euclidianMode.AREA, 49],
          ["SLOPE", euclidianMode.SLOPE, 50],
          ["MIRROR_AT_LINE", euclidianMode.MIRROR_AT_LINE, 30],
          ["ROOTS", euclidianMode.ROOTS, 76],
          ["EXTREMUM", euclidianMode.EXTREMUM, 75],
          ["MOVE", euclidianMode.MOVE, 0],
        ];

        try {
          for (const [label, actualConst, expectedNum] of modesToVerify) {
            assert(actualConst === expectedNum, `EuclidianMode.${label} expected ${expectedNum}, got ${actualConst}`);
            const res = await ctrl.tools.setMode(actualConst);
            assert(res.ok && res.data.mode === expectedNum, `tools.setMode(${label}=${expectedNum}) failed`);
            const liveMode = ctrl.api.getMode();
            assert(liveMode === expectedNum, `api.getMode() after ${label} expected ${expectedNum}, got ${liveMode}`);
          }
        } finally {
          unsub();
        }

        assert(receivedModes.includes(49) && receivedModes.includes(76), `modeChanged events missing: ${JSON.stringify(receivedModes)}`);
        return { verifiedModes: modesToVerify.map(([l, v]) => `${l}=${v}`) };
      });

      // 12. Cortex CAS domain & transparent Solve/Factor/Expand/Simplify interception
      await runTest("cas: solve/factor/expand/simplify/differentiate/evaluate + evalLatex Solve()", async () => {
        const clear = await ctrl.scene.clear();
        assert(clear.ok, "scene.clear before cas failed");

        const solveRes = await ctrl.cas.solve({ latex: "x^2 - 5x + 6 = 0", plotSolutions: true });
        assert(solveRes.ok, `cas.solve failed: ${JSON.stringify(solveRes.errors)}`);
        assert(
          Array.isArray(solveRes.data?.numericSolutions) &&
            solveRes.data.numericSolutions.length === 2 &&
            Math.abs(solveRes.data.numericSolutions[0] - 2) < 1e-6 &&
            Math.abs(solveRes.data.numericSolutions[1] - 3) < 1e-6,
          `unexpected cas.solve roots: ${JSON.stringify(solveRes.data)}`,
        );

        const factorRes = await ctrl.cas.factor({ latex: "x^2 - 9" });
        assert(factorRes.ok && factorRes.data?.latex.includes("x-3"), `cas.factor failed: ${JSON.stringify(factorRes)}`);

        const expandRes = await ctrl.cas.expand({ latex: "(x + 1)^3" });
        assert(expandRes.ok && expandRes.data?.latex.includes("x^3"), `cas.expand failed: ${JSON.stringify(expandRes)}`);

        const simpRes = await ctrl.cas.simplify({ latex: "\\frac{x^2 - 1}{x - 1}" });
        assert(simpRes.ok && simpRes.data?.latex.includes("x+1"), `cas.simplify failed: ${JSON.stringify(simpRes)}`);

        const diffRes = await ctrl.cas.differentiate({ latex: "x^3", variable: "x", plot: true, name: "df" });
        assert(diffRes.ok && diffRes.data?.latex.includes("3"), `cas.differentiate failed: ${JSON.stringify(diffRes)}`);

        const evalRes = await ctrl.cas.evaluate({ latex: "\\sin(\\pi/6) + 2^3" });
        assert(evalRes.ok && Math.abs((evalRes.data?.numeric ?? 0) - 8.5) < 1e-6, `cas.evaluate failed: ${JSON.stringify(evalRes)}`);

        const transparentSolve = await ctrl.objects.evalLatex("Solve\\left(x^2 - 2 = 0\\right)");
        assert(transparentSolve.ok, `transparent Solve failed: ${JSON.stringify(transparentSolve.errors)}`);
        const solveObj = transparentSolve.data?.objects?.[0];
        assert(
          Boolean(solveObj?.evaluatedValue && solveObj.evaluatedValue.includes("1.4142")),
          `transparent Solve missing evaluatedValue: ${JSON.stringify(solveObj)}`,
        );

        // AST scene-function solving: f(x) = x^2 - 4 -> Solve(f(x) = 0)
        const fnDefRes = await ctrl.objects.evalLatex("f(x) = x^2 - 4");
        assert(fnDefRes.ok, `Scene function f(x) = x^2 - 4 failed: ${JSON.stringify(fnDefRes.errors)}`);
        const sceneSolveCas = await ctrl.cas.solve({ latex: "f(x) = 0" });
        assert(
          sceneSolveCas.ok &&
            Array.isArray(sceneSolveCas.data?.numericSolutions) &&
            sceneSolveCas.data.numericSolutions.length === 2 &&
            Math.abs(sceneSolveCas.data.numericSolutions[0] - -2) < 1e-6 &&
            Math.abs(sceneSolveCas.data.numericSolutions[1] - 2) < 1e-6,
          `cas.solve(f(x)=0) failed: ${JSON.stringify(sceneSolveCas)}`,
        );
        const transparentSceneSolve = await ctrl.objects.evalLatex("Solve(f(x) = 0)");
        assert(
          transparentSceneSolve.ok,
          `transparent Solve(f(x) = 0) failed: ${JSON.stringify(transparentSceneSolve.errors)}`,
        );
        const sceneSolveObj = transparentSceneSolve.data?.objects?.[0];
        assert(
          Boolean(
            sceneSolveObj?.evaluatedValue &&
              sceneSolveObj.evaluatedValue.includes("-2") &&
              sceneSolveObj.evaluatedValue.includes("2"),
          ),
          `transparent Solve(f(x) = 0) unexpected evaluatedValue: ${JSON.stringify(sceneSolveObj)}`,
        );

        // Transparent Factor(x^2 - 9), Expand((x + 1)^3), Simplify(\frac{x^2 - 1}{x - 1})
        const transparentFactor = await ctrl.objects.evalLatex("Factor(x^2 - 9)");
        assert(transparentFactor.ok, `transparent Factor failed: ${JSON.stringify(transparentFactor.errors)}`);
        const factorObj = transparentFactor.data?.objects?.[0];
        assert(
          Boolean(
            factorObj?.evaluatedValue &&
              factorObj.evaluatedValue.includes("x - 3") &&
              factorObj.evaluatedValue.includes("x + 3"),
          ),
          `transparent Factor unexpected evaluatedValue: ${JSON.stringify(factorObj)}`,
        );

        const transparentExpand = await ctrl.objects.evalLatex("Expand((x + 1)^3)");
        assert(transparentExpand.ok, `transparent Expand failed: ${JSON.stringify(transparentExpand.errors)}`);
        const expandObj = transparentExpand.data?.objects?.[0];
        assert(
          Boolean(
            expandObj?.evaluatedValue &&
              expandObj.evaluatedValue.includes("x^3") &&
              expandObj.evaluatedValue.includes("3x^2") &&
              expandObj.evaluatedValue.includes("3x"),
          ),
          `transparent Expand unexpected evaluatedValue: ${JSON.stringify(expandObj)}`,
        );

        const transparentSimplify = await ctrl.objects.evalLatex("Simplify(\\frac{x^2 - 1}{x - 1})");
        assert(transparentSimplify.ok, `transparent Simplify failed: ${JSON.stringify(transparentSimplify.errors)}`);
        const simplifyObj = transparentSimplify.data?.objects?.[0];
        assert(
          Boolean(simplifyObj?.evaluatedValue && simplifyObj.evaluatedValue.includes("x + 1")),
          `transparent Simplify unexpected evaluatedValue: ${JSON.stringify(simplifyObj)}`,
        );

        // ReDoS immunity: 50,000-char pathological inputs must reject swiftly without catastrophic backtracking
        const tRedos0 = performance.now();
        const redosRes = await ctrl.objects.evalLatex("(".repeat(50_000));
        const redosMs = performance.now() - tRedos0;
        assert(!redosRes.ok, "Expected malformed 50k '(' input to be rejected");
        assert(redosMs < 2000, `ReDoS check took too long (${redosMs.toFixed(1)}ms)`);

        const tRedosCas0 = performance.now();
        const redosCasRes = await ctrl.objects.evalLatex("Solve" + "(".repeat(50_000));
        const redosCasMs = performance.now() - tRedosCas0;
        assert(!redosCasRes.ok, "Expected malformed 50k 'Solve((...' input to be rejected");
        assert(redosCasMs < 2000, `ReDoS CAS-prefix check took too long (${redosCasMs.toFixed(1)}ms)`);

        return {
          roots: solveRes.data.numericSolutions,
          sceneFunctionRoots: sceneSolveCas.data.numericSolutions,
          factored: factorObj.evaluatedValue,
          expanded: expandObj.evaluatedValue,
          simplified: simplifyObj.evaluatedValue,
          evaluated: evalRes.data.numeric,
          transparentValue: solveObj.evaluatedValue,
          redosMs: Number(redosMs.toFixed(1)),
          redosCasMs: Number(redosCasMs.toFixed(1)),
        };
      });

      return results;
    },
    { euclidianMode: EuclidianMode, expectedManifest: diskManifest, ggtBase64: sampleGgtBase64 },
  );

  // Authored view vs. canvas-dependent live viewport (driven from Node: needs real resizes).
  {
    const t0 = Date.now();
    const name = "view: resizes never change exported XML; deliberate view changes do";
    try {
      const authoredXml = `<geogebra format="5.0"><gui><window width="900" height="700"/></gui><euclidianView>
	<size width="800" height="600"/>
	<coordSystem xZero="400" yZero="300" scale="50" yscale="50"/>
</euclidianView><construction title="" author="" date=""><element type="point" label="A"><show object="true" label="true"/><coords x="1" y="1" z="1"/></element></construction></geogebra>`;
      const readView = (xml) => {
        const size = /<euclidianView>[\s\S]*?<size width="([^"]+)" height="([^"]+)"/.exec(xml);
        const cs = /<coordSystem xZero="([^"]+)" yZero="([^"]+)" scale="([^"]+)"/.exec(xml);
        const win = /<window width="([^"]+)" height="([^"]+)"/.exec(xml);
        if (!size || !cs) return null;
        const [w, h, x0, y0, s] = [size[1], size[2], cs[1], cs[2], cs[3]].map(Number);
        return {
          w, h, scale: s,
          window: win ? `${win[1]}x${win[2]}` : null,
          xmin: -x0 / s, xmax: (w - x0) / s, ymin: -(h - y0) / s, ymax: y0 / s,
          cx: (w / 2 - x0) / s, cy: (y0 - h / 2) / s,
        };
      };
      const state = () =>
        page.evaluate(() => ({ exported: window.__lightspear.getXml(), live: window.__lightspear.api.getXML() }));
      const check = (cond, msg) => { if (!cond) throw new Error(msg); };
      const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

      const imported = await page.evaluate((xml) => window.__lightspear.io.importXml(xml), authoredXml);
      check(imported.ok, "io.importXml failed: " + JSON.stringify(imported.errors));
      await page.waitForTimeout(200);
      let s = await state();
      let exp = readView(s.exported);
      let live = readView(s.live);
      check(exp && exp.w === 800 && exp.h === 600 && near(exp.scale, 50), "exported view is not the authored one: " + JSON.stringify(exp));
      check(exp.window === "900x700", "exported <window> is not the authored one: " + exp.window);
      check(live && near(live.cx, 0, 1e-3) && near(live.cy, 0, 1e-3), "authored view is not centered in the canvas: " + JSON.stringify(live));
      check(live.xmin <= -8 + 1e-6 && live.xmax >= 8 - 1e-6 && live.ymin <= -6 + 1e-6 && live.ymax >= 6 - 1e-6, "authored region does not fit the canvas: " + JSON.stringify(live));
      const exportedBefore = s.exported;

      await page.setViewportSize({ width: 940, height: 640 });
      await page.waitForTimeout(700);
      s = await state();
      live = readView(s.live);
      check(s.exported === exportedBefore, "a window resize changed the exported XML");
      check(near(live.cx, 0, 1e-3) && near(live.cy, 0, 1e-3), "resize moved the authored center: " + JSON.stringify(live));
      check(live.xmin <= -8 + 1e-6 && live.xmax >= 8 - 1e-6 && live.ymin <= -6 + 1e-6 && live.ymax >= 6 - 1e-6, "authored region left the resized canvas: " + JSON.stringify(live));

      const added = await page.evaluate(() => window.__lightspear.objects.eval("B=(2,2)"));
      check(added.ok, "objects.eval failed");
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(700);
      const undone = await page.evaluate(() => window.__lightspear.history.undo());
      check(undone.ok, "history.undo failed");
      s = await state();
      check(s.exported === exportedBefore, "undo after a resize restored a different view than the authored one");

      const zoomed = await page.evaluate(() => window.__lightspear.view.zoom({ factor: 2 }));
      check(zoomed.ok, "view.zoom failed");
      s = await state();
      exp = readView(s.exported);
      live = readView(s.live);
      check(s.exported !== exportedBefore, "a deliberate zoom did not reach the exported XML");
      check(exp && near(exp.scale, live.scale) && exp.w === live.w, "exported view after zoom is not the live one: " + JSON.stringify({ exp, live }));

      const ggb = await page.evaluate(() => window.__lightspear.io.exportGgb());
      check(ggb.ok, "io.exportGgb failed");
      const archiveXml = strFromU8(unzipSync(new Uint8Array(Buffer.from(ggb.data.base64, "base64")))["geogebra.xml"]);
      const archiveView = readView(archiveXml);
      check(archiveView && near(archiveView.scale, exp.scale) && archiveView.w === exp.w, "exported .ggb does not carry the authored view");

      // A requested region is authored as given, not grown to the shape of the canvas it was requested on.
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(700);
      const wide = await page.evaluate(() => window.__lightspear.view.setBounds({ xmin: -5, xmax: 5, ymin: -2, ymax: 2 }));
      check(wide.ok, "view.setBounds failed");
      s = await state();
      exp = readView(s.exported);
      live = readView(s.live);
      const px = 1.01 / exp.scale;
      check(
        Math.abs(exp.xmin + 5) <= px && Math.abs(exp.xmax - 5) <= px && Math.abs(exp.ymin + 2) <= px && Math.abs(exp.ymax - 2) <= px,
        "view.setBounds authored more than the requested region: " + JSON.stringify(exp),
      );
      check(Number.isInteger(exp.w) && Number.isInteger(exp.h), "authored size is not whole pixels: " + JSON.stringify(exp));
      check(live.xmin <= -5 + 1e-6 && live.xmax >= 5 - 1e-6 && live.ymin <= -2 + 1e-6 && live.ymax >= 2 - 1e-6, "requested region is not on the canvas: " + JSON.stringify(live));
      check(near(live.cx, 0, 1e-3) && near(live.cy, 0, 1e-3), "requested region is not centered: " + JSON.stringify(live));
      check(near(wide.data.xmin, live.xmin, 1e-3) && near(wide.data.ymax, live.ymax, 1e-3), "view.setBounds did not return the live window: " + JSON.stringify({ data: wide.data, live }));
      const requestedXml = s.exported;
      const scaleOnWide = live.scale;
      // On a tall canvas the same region fills the width; a canvas-shaped authored view would stay small.
      await page.setViewportSize({ width: 900, height: 1000 });
      await page.waitForTimeout(700);
      s = await state();
      live = readView(s.live);
      check(s.exported === requestedXml, "a resize changed the requested region");
      check(live.xmin <= -5 + 1e-6 && live.xmax >= 5 - 1e-6, "requested region left the tall canvas: " + JSON.stringify(live));
      check(Math.abs(live.xmax - live.xmin - 10) <= 2 / live.scale, "requested region does not fill the tall canvas: " + JSON.stringify(live));
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(700);
      s = await state();
      check(near(readView(s.live).scale, scaleOnWide, 1e-6), "the view did not come back after the resize");

      // includeObjects grows the requested region to hold points and circles; no helper objects stay behind.
      const circle = await page.evaluate(() => window.__lightspear.objects.eval("k = Circle((0, 0), 4)"));
      check(circle.ok, "objects.eval circle failed");
      const cut = await page.evaluate(() => window.__lightspear.view.setBounds({ xmin: -5, xmax: 5, ymin: -2, ymax: 2 }));
      check(cut.ok, "view.setBounds failed");
      exp = readView((await state()).exported);
      check(exp.ymin > -3 && exp.ymax < 3, "plain view.setBounds changed the requested region: " + JSON.stringify(exp));
      const whole = await page.evaluate(() => window.__lightspear.view.setBounds({ xmin: -5, xmax: 5, ymin: -2, ymax: 2, includeObjects: true }));
      check(whole.ok, "view.setBounds includeObjects failed");
      exp = readView((await state()).exported);
      check(exp.ymin <= -4 && exp.ymax >= 4 && exp.ymin > -6 && exp.ymax < 6, "includeObjects did not grow the region around the circle: " + JSON.stringify(exp));
      check(Math.abs(exp.xmin + 5) <= 1.01 / exp.scale && Math.abs(exp.xmax - 5) <= 1.01 / exp.scale, "includeObjects changed the side that already held the circle: " + JSON.stringify(exp));
      const fitted = await page.evaluate(() => window.__lightspear.view.fitObjects({ names: ["k"], padding: 0.1 }));
      check(fitted.ok && fitted.data.fittedCount === 1, "view.fitObjects did not fit the circle: " + JSON.stringify(fitted));
      exp = readView((await state()).exported);
      check(
        exp.xmin <= -4 && exp.xmax >= 4 && exp.ymin <= -4 && exp.ymax >= 4 && exp.xmax < 6 && exp.ymax < 6,
        "view.fitObjects authored something else than the padded circle: " + JSON.stringify(exp),
      );
      const afterCircle = await page.evaluate(() => window.__lightspear.api.getAllObjectNames());
      check(afterCircle.every((n) => !/^lsFit/.test(n)), "helper objects left in the construction: " + afterCircle.join(", "));
      // Without points or circles the fit samples the functions across the visible x-range.
      const onlyFunction = await page.evaluate(async () => {
        const ctrl = window.__lightspear;
        await ctrl.scene.clear();
        await ctrl.view.setBounds({ xmin: -4, xmax: 4, ymin: -1, ymax: 1 });
        const fn = await ctrl.objects.eval("f(x) = x^2");
        const fit = await ctrl.view.fitObjects({ padding: 0.1 });
        return { fnOk: fn.ok, fit, names: ctrl.api.getAllObjectNames() };
      });
      check(onlyFunction.fnOk && onlyFunction.fit.ok && onlyFunction.fit.data.fittedCount === 1, "view.fitObjects did not sample the function: " + JSON.stringify(onlyFunction.fit));
      check(onlyFunction.fit.data.bounds.ymax >= 9 && onlyFunction.fit.data.bounds.ymin <= 0, "sampled function is not inside the fitted window: " + JSON.stringify(onlyFunction.fit.data.bounds));
      check(onlyFunction.names.join() === "f", "helper objects left in the construction: " + onlyFunction.names.join(", "));

      suiteReport.push({ name, ok: true, ms: Date.now() - t0 });
    } catch (err) {
      suiteReport.push({ name, ok: false, ms: Date.now() - t0, error: err instanceof Error ? err.message : String(err) });
    }
  }

  // Angles, captions and GeoGebra-reserved names
  {
    const t0 = Date.now();
    const name = "objects: 0–180° angles by default, scripting commands, captions shown, reserved names rejected";
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const detail = await page.evaluate(async () => {
        const ctrl = window.__lightspear;
        const api = ctrl.api;
        const check = (cond, msg) => { if (!cond) throw new Error(msg); };
        const near = (a, b) => Math.abs(a - b) < 1e-6;
        const style = (label) => (/<angleStyle val="(\d+)"/.exec(api.getXML(label)) || [])[1] ?? null;
        await ctrl.scene.clear();
        for (const c of ["A=(-4,0)", "B=(4,0)", "C=(0,4)"]) {
          const r = await ctrl.objects.eval(c);
          check(r.ok, "setup failed: " + c);
        }
        const g1 = await ctrl.objects.eval("γ = Angle(B, C, A)");
        const g2 = await ctrl.objects.eval("δ = Angle(A, C, B)");
        check(g1.ok && g2.ok, "Angle commands failed");
        check(near(api.getValue("γ"), Math.PI / 2) && near(api.getValue("δ"), Math.PI / 2), `Thales angles are not 90°: ${api.getValue("γ")}, ${api.getValue("δ")}`);
        check(style("γ") === "1" && style("δ") === "1", "new angles are not notReflex");
        await ctrl.objects.update("C", { coords: [0, -4] });
        check(near(api.getValue("γ"), Math.PI / 2) && near(api.getValue("δ"), Math.PI / 2), "angle flipped after dragging C across AB");

        const colored = await ctrl.objects.update("γ", { color: "#dc2626", caption: "úhel při C" });
        check(colored.ok, "objects.update color/caption failed");
        const reflexOptIn = await ctrl.objects.update("γ", { angleStyle: "anticlockwise" });
        check(reflexOptIn.ok, "angleStyle opt-in failed: " + JSON.stringify(reflexOptIn.errors));
        check(style("γ") === "0", "angleStyle opt-in not applied");
        check(api.getCaption("γ") === "úhel při C" && api.getColor("γ").toUpperCase() === "#DC2626", "angleStyle change reset caption or colour");
        check(api.getLabelStyle("γ") === 3, "caption from objects.update is not shown as the label");

        const measured = await ctrl.geometry.measure({ kind: "angle", targets: ["B", "C", "A"], keepObject: false });
        check(measured.ok && near(measured.data.value, Math.PI / 2), "geometry.measure angle is not 90°: " + JSON.stringify(measured.data));

        api.evalCommand("ε = Angle(A, C, B)");
        await new Promise((r) => setTimeout(r, 30));
        check(style("ε") === "1", "angle created outside commands (tool path) is not notReflex");

        const cap = await ctrl.objects.eval('SetCaption(A, "Střed")');
        check(cap.ok, "SetCaption reported as failure: " + JSON.stringify(cap.errors));
        check(api.getCaption("A") === "Střed" && api.getLabelStyle("A") === 3, "SetCaption was rolled back or not shown");
        await ctrl.objects.eval("D=(1,1)");
        const del = await ctrl.objects.eval("Delete(D)");
        check(del.ok && !api.exists("D"), "Delete scripting command failed");

        const before = api.getObjectNumber();
        const deg = await ctrl.sliders.create({ name: "deg", min: 0, max: 180, value: 30 });
        check(!deg.ok && deg.errors?.[0]?.code === "RESERVED_NAME", "reserved slider name accepted: " + JSON.stringify(deg));
        check(api.getObjectNumber() === before, "rejected slider left an object behind");
        const gamma = await ctrl.objects.eval("gamma = Angle(A, C, B)");
        check(!gamma.ok && gamma.errors?.[0]?.code === "RESERVED_NAME", "reserved object name accepted");
        check(api.getObjectNumber() === before, "rejected assignment left an object behind");
        const line = await ctrl.objects.eval("y = 2x + 1");
        check(line.ok, "equation y = 2x + 1 rejected");
        const sub = await ctrl.objects.eval("P_1 = (2, 2)");
        check(sub.ok, "subscripted name rejected: " + JSON.stringify(sub.errors));
        return { gamma: api.getValue("δ"), labels: api.getAllObjectNames() };
      });
      suiteReport.push({ name, ok: true, ms: Date.now() - t0, detail });
    } catch (err) {
      suiteReport.push({ name, ok: false, ms: Date.now() - t0, error: err instanceof Error ? err.message : String(err) });
    }
  }

  for (const r of suiteReport) {
    if (r.ok) {
      console.log(`  PASS  ${r.name} (${r.ms}ms)`);
    } else {
      console.error(`  FAIL  ${r.name} (${r.ms}ms): ${r.error}`);
    }
  }

  const failedTests = suiteReport.filter((r) => !r.ok);
  const failures = [
    ...failedTests.map((t) => `${t.name}: ${t.error}`),
    ...consoleErrors.map((e) => `Console error: ${e}`),
    ...pageErrors.map((e) => `Page error: ${e}`),
  ];

  console.log(`\nBridge contract suite: ${suiteReport.length - failedTests.length}/${suiteReport.length} passed.`);

  if (failures.length > 0) {
    console.error("\nBRIDGE CONTRACT TESTS FAILED:\n" + failures.map((f) => `  - ${f}`).join("\n"));
    process.exit(1);
  }
  console.log("ALL BRIDGE CONTRACT TESTS PASSED!");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
