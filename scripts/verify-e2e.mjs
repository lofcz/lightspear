#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = 5189;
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

const { chromium } = loadPlaywright();
const server = spawn("bun", ["run", "dev"], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), CI: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverLogs = "";
let serverReadyResolve;
const serverReady = new Promise((r) => (serverReadyResolve = r));
const onLog = (d) => {
  const txt = d.toString();
  serverLogs += txt;
  if (txt.includes("built in")) serverReadyResolve();
};
server.stdout.on("data", onLog);
server.stderr.on("data", onLog);

let browser;
try {
  await Promise.race([serverReady, new Promise((r) => setTimeout(r, 8000))]);
  await waitForServer(URL);
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1400, height: 860 } });
  const page = await context.newPage();

  const externalRequests = [];
  const failedRequests = [];
  const badResponses = [];
  const consoleErrors = [];
  const pageErrors = [];

  page.on("request", (req) => {
    const u = req.url();
    if (!u.startsWith("http://127.0.0.1") && !u.startsWith("http://localhost") && !u.startsWith("data:") && !u.startsWith("blob:")) {
      externalRequests.push(u);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      badResponses.push(`${res.status()} ${res.url()}`);
    }
  });
  page.on("requestfailed", (req) => {
    const errText = req.failure()?.errorText ?? "failed";
    if (errText === "net::ERR_ABORTED" && req.resourceType() === "fetch" && req.url().startsWith(URL)) {
      return;
    }
    failedRequests.push(`${req.url()} (${errText})`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await page.goto(URL, { waitUntil: "domcontentloaded" });

  // 1. Wait for engine & initial Quadratic Explorer preset
  await page.waitForFunction(
    () => {
      const ctrl = window.__lightspear;
      return Boolean(ctrl && ctrl.getState().objectCount >= 6);
    },
    null,
    { timeout: 30_000 },
  );

  const report = await page.evaluate(async () => {
    const ctrl = window.__lightspear;
    const initial = ctrl.getState();

    // 2. Evaluate new expression via native engine command AND native LaTeX parser
    const evalRes = await ctrl.objects.eval("g(x) = cos(x)");
    const latexRes = await ctrl.objects.evalLatex("q(x) = \\frac{1}{2}x^{2} + \\sqrt{x^{2}+1}");

    // 3. Update slider h -> check dependent vertex V moves
    const updateRes = await ctrl.objects.update("h", { value: 2.5 });
    const afterUpdate = ctrl.getState();
    const vertexV = afterUpdate.objects.find((o) => o.name === "V");

    // 4. Atomic batch rollback test
    const batchRes = await ctrl.executeBatch(
      [
        { type: "objects.eval", payload: { command: "TempPt = (1, 1)" } },
        { type: "objects.eval", payload: { command: "INVALID_SYNTAX((((" } },
      ],
      { atomic: true },
    );
    const afterRollback = ctrl.getState();
    const tempExists = afterRollback.objects.some((o) => o.name === "TempPt");

    // 5. Screenshot via GgbAPIW
    const shotRes = await ctrl.view.screenshot({ scale: 1.5, transparent: false });

    // 6. Export .ggb archive
    const ggbRes = await ctrl.io.exportGgb();
    const ggbMagic = ggbRes.ok && ggbRes.data?.base64 ? atob(ggbRes.data.base64).slice(0, 2) : "";

    // 7. Set interactive POINT mode (mode=1)
    const modeRes = await ctrl.tools.setMode(1);

    return {
      initialObjects: initial.objects.map((o) => `${o.name}:${o.type}`),
      evalOk: evalRes.ok,
      evalLabels: evalRes.data?.labels,
      latexOk: latexRes.ok,
      latexLabels: latexRes.data?.labels,
      updateOk: updateRes.ok,
      vertexCoords: vertexV?.coords,
      batchResultsOk: batchRes.map((r) => r.ok),
      tempExistsAfterRollback: tempExists,
      screenshotBytes: shotRes.ok ? shotRes.data?.base64?.length ?? 0 : 0,
      ggbBytes: ggbRes.ok ? ggbRes.data?.base64?.length ?? 0 : 0,
      ggbMagic,
      modeSet: modeRes.data?.mode,
      countBeforeClick: afterRollback.objectCount,
    };
  });

  // 8. Real mouse click on canvas in POINT mode -> verify interactive point creation!
  const canvasBox = await page.locator("canvas").first().boundingBox({ timeout: 5000 }).catch(() => null);
  if (!canvasBox) {
    throw new Error("Canvas element not found");
  }
  await page.mouse.click(canvasBox.x + canvasBox.width * 0.65, canvasBox.y + canvasBox.height * 0.35);
  await page.waitForTimeout(400);

  const afterClick = await page.evaluate(() => {
    const s = window.__lightspear.getState();
    return {
      countAfterClick: s.objectCount,
      objects: s.objects.map((o) => `${o.name}:${o.type}`),
    };
  });

  // Save visual screenshot if requested
  const screenshotPath = process.env.SCREENSHOT_OUT;
  if (screenshotPath) {
    fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
    await page.screenshot({ path: screenshotPath });
  }

  console.log(JSON.stringify({ report, afterClick, externalRequests, badResponses, failedRequests, consoleErrors, pageErrors }, null, 2));

  const failures = [];
  if (externalRequests.length > 0) failures.push(`External requests detected: ${externalRequests.join(", ")}`);
  if (badResponses.length > 0) failures.push(`HTTP >= 400 responses: ${badResponses.join(", ")}`);
  if (failedRequests.length > 0) failures.push(`Failed network requests: ${failedRequests.join(", ")}`);
  if (consoleErrors.length > 0) failures.push(`Console errors: ${consoleErrors.join("; ")}`);
  if (pageErrors.length > 0) failures.push(`Page errors: ${pageErrors.join("; ")}`);
  if (!report.evalOk) failures.push("objects.eval failed");
  if (!report.latexOk || !report.latexLabels?.includes("q")) {
    failures.push(`objects.evalLatex failed: ${JSON.stringify(report.latexLabels)}`);
  }
  if (!report.vertexCoords || Math.abs(report.vertexCoords.x - 2.5) > 0.01) {
    failures.push(`Vertex V did not track slider h=2.5: ${JSON.stringify(report.vertexCoords)}`);
  }
  if (report.tempExistsAfterRollback) failures.push("Atomic batch rollback failed (TempPt remained)");
  if (report.screenshotBytes < 5000) failures.push(`Screenshot too small: ${report.screenshotBytes}`);
  if (report.ggbMagic !== "PK") failures.push(`Exported .ggb is not a valid ZIP archive: ${report.ggbMagic}`);
  if (afterClick.countAfterClick <= report.countBeforeClick) {
    failures.push(`Interactive canvas click in POINT mode did not create a point (${report.countBeforeClick} -> ${afterClick.countAfterClick})`);
  }

  if (failures.length > 0) {
    console.error("E2E VERIFICATION FAILED:\n" + failures.map((f) => `  - ${f}`).join("\n"));
    process.exit(1);
  }
  console.log("E2E VERIFICATION PASSED!");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
