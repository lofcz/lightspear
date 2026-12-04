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

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
    if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`);
  });
  page.on("requestfailed", (req) => {
    const errText = req.failure()?.errorText ?? "failed";
    if (errText === "net::ERR_ABORTED" && req.resourceType() === "fetch" && req.url().startsWith(URL)) return;
    failedRequests.push(`${req.url()} (${errText})`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => Boolean(window.__lightspear && window.__lightspear.getState().objectCount >= 6),
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(500);

  // 1. UI craft & DOM audit
  const uiAudit = await page.evaluate(() => {
    const text = document.body.innerText;
    return {
      nativeRanges: document.querySelectorAll("input[type=range]").length,
      nativeCheckboxes: document.querySelectorAll("input[type=checkbox]").length,
      radixSliders: document.querySelectorAll("[role=slider]").length,
      brokenMathPlaceholder: [...document.querySelectorAll("math-field")].some((m) => m.hasAttribute("placeholder")),
      hasAgentBridgeUi: /agent bridge/i.test(text),
      hasCleanRoomUi: /clean.?room/i.test(text),
      hasUppercaseTypePill: /\bFUNCTION\b|\bPOINT\b|\bLINE\b/.test(text),
      fLatex: [...document.querySelectorAll("math-field")].map((m) => m.value).find((v) => v.startsWith("f(x)")) ?? "",
    };
  });

  // Optional screenshot 1: clean default Desmos-like Quadratic Explorer
  const outDir = process.env.QA_OUT_DIR;
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    await page.screenshot({ path: path.join(outDir, "final-01-main.png") });
  }

  // 2. Right-click colored badge -> verify StylePopover opens cleanly
  await page.locator(".ls-math-badge").first().click({ button: "right" });
  await page.waitForTimeout(250);
  const stylePopoverVisible = await page.locator(".ls-style-popover").isVisible();
  if (outDir) await page.screenshot({ path: path.join(outDir, "final-02-style.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);

  // 3. Bridge & math engine checks
  const report = await page.evaluate(async () => {
    const ctrl = window.__lightspear;
    const initial = ctrl.getState();

    const evalRes = await ctrl.objects.eval("p(x) = x^3 / 10");
    const latexRes = await ctrl.objects.evalLatex("q(x) = \\frac{1}{2}x^{2} + \\sqrt{x^{2}+1}");
    const updateRes = await ctrl.objects.update("h", { value: 2.5 });
    const boundsRes = await ctrl.sliders.update({ name: "a", min: -6, max: 6, step: 0.25 });
    const afterUpdate = ctrl.getState();
    const vertexV = afterUpdate.objects.find((o) => o.name === "V");
    const sliderA = afterUpdate.objects.find((o) => o.name === "a");

    const batchRes = await ctrl.executeBatch(
      [
        { type: "objects.eval", payload: { command: "TempPt = (1, 1)" } },
        { type: "objects.eval", payload: { command: "INVALID_SYNTAX((((" } },
      ],
      { atomic: true },
    );
    const afterRollback = ctrl.getState();
    const tempExists = afterRollback.objects.some((o) => o.name === "TempPt");

    const shotRes = await ctrl.view.screenshot({ scale: 1.5, transparent: false });
    const ggbRes = await ctrl.io.exportGgb();
    const ggbMagic = ggbRes.ok && ggbRes.data?.base64 ? atob(ggbRes.data.base64).slice(0, 2) : "";
    const modeRes = await ctrl.tools.setMode(1);

    return {
      initialCount: initial.objectCount,
      evalOk: evalRes.ok,
      latexOk: latexRes.ok,
      latexLabels: latexRes.data?.labels,
      updateOk: updateRes.ok,
      sliderBoundsOk: boundsRes.ok && sliderA?.slider?.min === -6 && sliderA?.slider?.max === 6,
      vertexCoords: vertexV?.coords,
      tempExistsAfterRollback: tempExists,
      screenshotBytes: shotRes.ok ? shotRes.data?.base64?.length ?? 0 : 0,
      ggbMagic,
      modeSet: modeRes.data?.mode,
      countBeforeClick: afterRollback.objectCount,
    };
  });

  // 4. Interactive canvas click in POINT mode
  const canvasBox = await page.locator("canvas").first().boundingBox({ timeout: 5000 });
  if (!canvasBox) throw new Error("Canvas element not found");
  await page.mouse.click(canvasBox.x + canvasBox.width * 0.65, canvasBox.y + canvasBox.height * 0.35);
  await page.waitForTimeout(350);
  const countAfterClick = await page.evaluate(() => window.__lightspear.getState().objectCount);

  // 5. Switch locale to Czech (cs) & load Triangle Circumcircle preset -> verify real Czech translation & circumcircle objects!
  await page.locator("header button").filter({ hasText: /^EN$/i }).first().click();
  await page.waitForTimeout(150);
  await page.getByRole("menuitem", { name: /Čeština|CS/i }).first().click();
  await page.waitForTimeout(250);

  const czechTextBeforePreset = await page.evaluate(() => document.body.innerText);
  const czechTranslated = /Ukázky/.test(czechTextBeforePreset) && /Základní/.test(czechTextBeforePreset);

  await page.locator("header button").filter({ hasText: /Ukázky/i }).first().click();
  await page.waitForTimeout(150);
  await page.getByRole("menuitem", { name: /Kružnice opsaná/i }).first().click();
  await page.waitForTimeout(600);

  const circumcircleState = await page.evaluate(() => {
    const s = window.__lightspear.getState();
    return {
      count: s.objectCount,
      hasCirc: s.objects.some((o) => o.name === "circ"),
      hasCenter: s.objects.some((o) => o.name === "O"),
    };
  });

  if (outDir) await page.screenshot({ path: path.join(outDir, "final-03-czech-circumcircle.png") });

  console.log(
    JSON.stringify(
      {
        uiAudit,
        stylePopoverVisible,
        report,
        countAfterClick,
        czechTranslated,
        circumcircleState,
        externalRequests,
        badResponses,
        failedRequests,
        consoleErrors,
        pageErrors,
      },
      null,
      2,
    ),
  );

  const failures = [];
  if (externalRequests.length > 0) failures.push(`External requests: ${externalRequests.join(", ")}`);
  if (badResponses.length > 0) failures.push(`HTTP >= 400: ${badResponses.join(", ")}`);
  if (failedRequests.length > 0) failures.push(`Failed requests: ${failedRequests.join(", ")}`);
  if (consoleErrors.length > 0) failures.push(`Console errors: ${consoleErrors.join("; ")}`);
  if (pageErrors.length > 0) failures.push(`Page errors: ${pageErrors.join("; ")}`);
  if (uiAudit.nativeRanges !== 0) failures.push(`Found ${uiAudit.nativeRanges} native range inputs`);
  if (uiAudit.nativeCheckboxes !== 0) failures.push(`Found ${uiAudit.nativeCheckboxes} native checkboxes`);
  if (uiAudit.radixSliders < 3) failures.push(`Expected >= 3 Radix sliders, got ${uiAudit.radixSliders}`);
  if (uiAudit.brokenMathPlaceholder) failures.push("Found placeholder attribute on <math-field>");
  if (uiAudit.hasAgentBridgeUi) failures.push("Found Agent Bridge text in UI");
  if (uiAudit.hasCleanRoomUi) failures.push("Found clean-room text in UI");
  if (uiAudit.hasUppercaseTypePill) failures.push("Found redundant uppercase type pill in UI");
  if (!stylePopoverVisible) failures.push("StylePopover did not open on badge right-click");
  if (!report.evalOk) failures.push("objects.eval failed");
  if (!report.latexOk || !report.latexLabels?.includes("q")) failures.push("objects.evalLatex failed");
  if (!report.sliderBoundsOk) failures.push("sliders.update failed");
  if (!report.vertexCoords || Math.abs(report.vertexCoords.x - 2.5) > 0.01) failures.push("Vertex V did not track h=2.5");
  if (report.tempExistsAfterRollback) failures.push("Atomic rollback failed");
  if (report.screenshotBytes < 5000) failures.push("Screenshot too small");
  if (report.ggbMagic !== "PK") failures.push("Invalid .ggb archive");
  if (countAfterClick <= report.countBeforeClick) failures.push("Interactive canvas click did not create point");
  if (!czechTranslated) failures.push("Czech locale switch did not translate UI");
  if (!circumcircleState.hasCirc || !circumcircleState.hasCenter) failures.push("Circumcircle preset failed to load");

  if (failures.length > 0) {
    console.error("E2E VERIFICATION FAILED:\n" + failures.map((f) => `  - ${f}`).join("\n"));
    process.exit(1);
  }
  console.log("E2E VERIFICATION PASSED!");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
