#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const UPSTREAM_DIR = path.join(ROOT, "upstream", "geogebra");
const UPSTREAM_REPO = "https://github.com/geogebra/geogebra.git";
export const UPSTREAM_COMMIT = "1c6b96f4939e25b2767cd5089663006329f4b922";

// Minimal placeholders (1x1 transparent PNG, 1x1 transparent GIF, empty SVG)
const BLANK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>\n`;
const BLANK_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const BLANK_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

function ensureUpstream() {
  const fresh = process.argv.includes("--fresh");
  if (!fs.existsSync(path.join(UPSTREAM_DIR, ".git"))) {
    fs.mkdirSync(UPSTREAM_DIR, { recursive: true });
    console.log(`[lightspear] Fetching geogebra/geogebra @ ${UPSTREAM_COMMIT}...`);
    execFileSync("git", ["init", UPSTREAM_DIR], { stdio: "inherit" });
    execFileSync("git", ["-C", UPSTREAM_DIR, "remote", "add", "origin", UPSTREAM_REPO], {
      stdio: "inherit",
    });
    execFileSync("git", ["-C", UPSTREAM_DIR, "fetch", "--depth", "1", "origin", UPSTREAM_COMMIT], {
      stdio: "inherit",
    });
    execFileSync("git", ["-C", UPSTREAM_DIR, "checkout", "--force", "FETCH_HEAD"], {
      stdio: "inherit",
    });
    return;
  }

  if (fresh) {
    console.log("[lightspear] Resetting upstream working tree...");
    execFileSync("git", ["-C", UPSTREAM_DIR, "reset", "--hard", "HEAD"], { stdio: "inherit" });
    execFileSync("git", ["-C", UPSTREAM_DIR, "clean", "-fdx"], { stdio: "inherit" });
  }

  const head = execFileSync("git", ["-C", UPSTREAM_DIR, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  if (head !== UPSTREAM_COMMIT) {
    console.log(`[lightspear] Fetching pinned commit ${UPSTREAM_COMMIT}...`);
    execFileSync("git", ["-C", UPSTREAM_DIR, "fetch", "--depth", "1", "origin", UPSTREAM_COMMIT], {
      stdio: "inherit",
    });
    execFileSync("git", ["-C", UPSTREAM_DIR, "checkout", "--force", UPSTREAM_COMMIT], {
      stdio: "inherit",
    });
  }
}

function rmIfExists(relPath) {
  const full = path.join(UPSTREAM_DIR, relPath);
  if (fs.existsSync(full)) {
    fs.rmSync(full, { recursive: true, force: true });
    console.log(`[strip] Removed ${relPath}`);
  }
}

function replaceText(relPath, target, replacement) {
  const full = path.join(UPSTREAM_DIR, relPath);
  const content = fs.readFileSync(full, "utf8");
  if (!content.includes(target)) {
    if (content.includes(replacement)) {
      console.log(`[patch] Already applied: ${relPath}`);
      return;
    }
    throw new Error(`Patch target not found in ${relPath}:\n${target}`);
  }
  fs.writeFileSync(full, content.replace(target, replacement), "utf8");
  console.log(`[patch] Patched ${relPath}`);
}

function generatePlaceholders() {
  const bundleFiles = [
    "source/web/web-common/src/main/java/org/geogebra/web/html5/css/GuiResourcesSimple.java",
    "source/web/web-common/src/main/java/org/geogebra/web/html5/css/ZoomPanelResources.java",
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/topbar/DefaultTopBarIconResources.java",
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/toolbox/DefaultToolboxIconResources.java",
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/general/DefaultGeneralIconResources.java",
  ];

  const sourceRegex = /@Source\(\s*"([^"]+)"\s*\)/g;
  const generated = new Set();

  for (const relFile of bundleFiles) {
    const src = fs.readFileSync(path.join(UPSTREAM_DIR, relFile), "utf8");
    for (const match of src.matchAll(sourceRegex)) {
      const assetPath = match[1];
      if (assetPath.endsWith(".js")) continue; // keep EUPL/MIT JS helpers

      const targetBase = assetPath.startsWith("org/geogebra/web/")
        ? path.join(UPSTREAM_DIR, "source/web/web-common/src/main/resources", assetPath)
        : path.join(UPSTREAM_DIR, "source/shared/common/src/main/resources", assetPath);

      fs.mkdirSync(path.dirname(targetBase), { recursive: true });
      if (assetPath.endsWith(".svg")) {
        fs.writeFileSync(targetBase, BLANK_SVG, "utf8");
      } else if (assetPath.endsWith(".png")) {
        fs.writeFileSync(targetBase, BLANK_PNG);
      } else if (assetPath.endsWith(".gif")) {
        fs.writeFileSync(targetBase, BLANK_GIF);
      }
      generated.add(assetPath);
    }
  }
  console.log(`[strip] Generated ${generated.size} placeholder assets for GWT @Resource bundles`);
}

function patchWebSettings() {
  const settingsPath = path.join(UPSTREAM_DIR, "source/web/settings.gradle.kts");
  const cleanSettings = `pluginManagement {
    repositories {
        gradlePluginPortal()
    }
    includeBuild("../build-logic")
}

plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

dependencyResolutionManagement {
    repositories {
        maven { url = uri("https://repo.geogebra.net/releases") }
        mavenCentral()
    }
    versionCatalogs {
        create("libs") {
            from(files("../../gradle/libs.versions.toml"))
        }
    }
}

include("canvas-web")
include("editor-web")
include("gwt-generator")
include("gwtutil")
include("renderer-web")
include("web-common")
include("web-dev")
includeBuild("../shared")
`;
  fs.writeFileSync(settingsPath, cleanSettings, "utf8");
  console.log("[patch] Rewrote source/web/settings.gradle.kts (WebSimple modules only, zero murok/web/scss)");
}

function patchRootSettings() {
  const settingsPath = path.join(UPSTREAM_DIR, "settings.gradle.kts");
  const cleanSettings = `pluginManagement {
    includeBuild("source/build-logic")
}
includeBuild("source/shared")
includeBuild("source/web")
`;
  fs.writeFileSync(settingsPath, cleanSettings, "utf8");
  console.log("[patch] Rewrote root settings.gradle.kts (dropped desktop)");
}

function patchSharedSettings() {
  const settingsPath = path.join(UPSTREAM_DIR, "source/shared/settings.gradle.kts");
  const content = fs.readFileSync(settingsPath, "utf8");
  if (content.includes('include("common-jre")')) {
    const updated = content
      .replace(/include\("common-jre"\)\r?\n?/g, "")
      .replace(/include\("giac-jni"\)\r?\n?/g, "")
      .replace(/include\("keyboard-scientific"\)\r?\n?/g, "")
      .replace(/include\("xr-base"\)\r?\n?/g, "");
    fs.writeFileSync(settingsPath, updated, "utf8");
    console.log("[patch] Trimmed source/shared/settings.gradle.kts to WebSimple-required EUPL modules");
  }
}

function applyEuplPatches() {
  // 1. Enable built-in undo/redo in WebSimple
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/gui/GeoGebraFrameSimple.java",
    "return new AppWsimple(article, parameters, this, false);",
    "return new AppWsimple(article, parameters, this, true);",
  );

  // 2. Disable GeoGebra splash logo
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/gui/GeoGebraFrameW.java",
    "boolean showLogo = (width >= LOGO_WIDTH) && (height >= LOGO_HEIGHT);",
    "boolean showLogo = false;",
  );

  // 3. Disable built-in ZoomPanel in AppWsimple (React UI renders zoom controls)
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/AppWsimple.java",
    "if (ZoomPanel.neededFor(this)) {",
    "if (false && ZoomPanel.neededFor(this)) {",
  );

  // 4. Disable dynamic properties_keys_<lang>.js fetches
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/LocalizationW.java",
    'JavaScriptInjector.loadJS(url + "js/properties_keys_" + preferredTag + ".js", scriptCallback);',
    "app.doSetLanguage(preferredTag, false);",
  );

  // 5. Remove Giac (GPLv3) from WebSimple — use GeoGebra's built-in CASFactoryDummy
  rmIfExists("source/web/web-common/src/main/java/org/geogebra/web/cas");
  replaceText(
    "source/web/web-common/build.gradle.kts",
    "    api(libs.giac.gwt)\n",
    "",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/WebSimple.gwt.xml",
    "  <inherits name='fr.grenoble.ujf.Giac'/>\n",
    "",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/WebSimple.gwt.xml",
    "  <source path='cas/giac'/>\n",
    "",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/simple/WebSimple.java",
    "import org.geogebra.web.cas.giac.CASFactoryW;",
    "import org.geogebra.common.factories.CASFactory;",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/simple/WebSimple.java",
    "GeoGebraFrameSimple.main(geoGebraMobileTags, new CASFactoryW());",
    "GeoGebraFrameSimple.main(geoGebraMobileTags, CASFactory.getPrototype());",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/simple/WebSimple.java",
    "AttributeProvider.as(el), callback, new CASFactoryW());",
    "AttributeProvider.as(el), callback, CASFactory.getPrototype());",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/AsyncModule.java",
    "import org.geogebra.web.cas.giac.CASgiacW;\n",
    "",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/AsyncModule.java",
    "GIAC(RunAsyncCode.runAsyncCode(CASgiacW.class));",
    "GIAC(null);",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/AsyncModule.java",
    "if (!asyncCode.isLoaded()",
    "if (asyncCode != null && !asyncCode.isLoaded()",
  );

  // 6. Enable Java 17 source level and disable GWT runAsync code splitting (eliminates
  // inline script eval in __installRunAsyncCode for strict CSP + eliminates 7 XHR boot roundtrips)
  {
    const gradlePath = path.join(UPSTREAM_DIR, "source/web/web-common/build.gradle.kts");
    let gradleSrc = fs.readFileSync(gradlePath, "utf8");
    const targetBlock = 'gwt {\n    modules.add("org.geogebra.web.WebSimple")\n}';
    const upgradedBlock =
      'gwt {\n    modules.add("org.geogebra.web.WebSimple")\n    sourceLevel = "17"\n}\n\ntasks.named<org.docstr.gwt.GwtCompileTask>("gwtCompile") {\n    args("-XdisableRunAsync")\n}';
    if (!gradleSrc.includes('args("-XdisableRunAsync")')) {
      if (gradleSrc.includes(targetBlock)) {
        gradleSrc = gradleSrc.replace(targetBlock, upgradedBlock);
      } else if (gradleSrc.includes('sourceLevel = "17"\n}')) {
        gradleSrc = gradleSrc.replace(
          'sourceLevel = "17"\n}',
          'sourceLevel = "17"\n}\n\ntasks.named<org.docstr.gwt.GwtCompileTask>("gwtCompile") {\n    args("-XdisableRunAsync")\n}',
        );
      } else {
        throw new Error("Could not patch gwtCompile block in source/web/web-common/build.gradle.kts");
      }
      fs.writeFileSync(gradlePath, gradleSrc, "utf8");
      console.log("[patch] Patched source/web/web-common/build.gradle.kts (Java 17 + -XdisableRunAsync)");
    } else {
      console.log("[patch] Already applied: source/web/web-common/build.gradle.kts");
    }
  }

  // 7. 60fps canvas rendering: direct coalesced rAF repaint + direct background draw (skip 14MB bgImage blit)
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/euclidian/EuclidianViewW.java",
    "\tprivate final FrameRequestCallback repaintCallback = ts -> doRepaint2();",
    "\tprivate boolean repaintScheduled = false;\n\tprivate final FrameRequestCallback repaintCallback = ts -> {\n\t\trepaintScheduled = false;\n\t\tdoRepaint2();\n\t};",
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/euclidian/EuclidianViewW.java",
    `\tif (isGridOrAxesShown()
\t\t\t\t|| hasBackgroundImages()
\t\t\t\t|| isTraceDrawn()
\t\t\t\t|| appW.showResetIcon()
\t\t\t\t|| kernel.needToShowAnimationButton()
\t\t\t\t|| getBackgroundType() != BackgroundType.NONE) {
\t\t\tg2.drawImage(bgImage, 0, 0);`,
    `\tif (g2 == g2p
\t\t\t\t&& !isTraceDrawn()
\t\t\t\t&& !hasBackgroundImages()
\t\t\t\t&& svgBackground == null
\t\t\t\t&& !appW.showResetIcon()
\t\t\t\t&& !kernel.needToShowAnimationButton()
\t\t\t\t&& getBackgroundType() == BackgroundType.NONE) {
\t\t\tdrawBackgroundWithImages(g2, isTransparent());
\t\t} else if (isGridOrAxesShown()
\t\t\t\t|| hasBackgroundImages()
\t\t\t\t|| isTraceDrawn()
\t\t\t\t|| appW.showResetIcon()
\t\t\t\t|| kernel.needToShowAnimationButton()
\t\t\t\t|| getBackgroundType() != BackgroundType.NONE) {
\t\t\tg2.drawImage(bgImage, 0, 0);`,
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/euclidian/EuclidianViewW.java",
    "\t\t\tg2p.resetLayer();\n\t\t\tupdateBackgroundIfNecessary();\n\t\t\tpaint(g2p);",
    `\t\t\tg2p.resetLayer();
\t\t\tif (isTraceDrawn()
\t\t\t\t\t|| hasBackgroundImages()
\t\t\t\t\t|| svgBackground != null
\t\t\t\t\t|| appW.showResetIcon()
\t\t\t\t\t|| kernel.needToShowAnimationButton()
\t\t\t\t\t|| getBackgroundType() != BackgroundType.NONE) {
\t\t\t\tupdateBackgroundIfNecessary();
\t\t\t}
\t\t\tpaint(g2p);`,
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/euclidian/EuclidianViewW.java",
    `\t@Override
\tpublic void repaint() {

\t\t// TODO: this is a temporary hack until the timer system can handle
\t\t// TextPreview view
\t\t// (or ignore timer system because text preview only draws one geo)
\t\tif (getViewID() == App.VIEW_TEXT_PREVIEW || getViewID() < 0) {
\t\t\tdoRepaint();
\t\t\treturn;
\t\t}

\t\tgetApplication().ensureTimerRunning();
\t\tif (waitForRepaint == TimerSystemW.SLEEPING_FLAG) {
\t\t\twaitForRepaint = TimerSystemW.EUCLIDIAN_LOOPS;
\t\t}
\t}

\t/**
\t * schedule a repaint
\t */
\tpublic void doRepaint() {
\t\tDomGlobal.requestAnimationFrame(repaintCallback);
\t}`,
    `\t@Override
\tpublic void repaint() {
\t\tdoRepaint();
\t}

\t/**
\t * schedule a coalesced vsync repaint
\t */
\tpublic void doRepaint() {
\t\tif (!repaintScheduled) {
\t\t\trepaintScheduled = true;
\t\t\tDomGlobal.requestAnimationFrame(repaintCallback);
\t\t}
\t}`,
  );

  // 8. Smooth proportional 60fps wheel zoom without fighting 10ms timer + allow wheel zoom on hover
  replaceText(
    "source/shared/common/src/main/java/org/geogebra/common/euclidian/EuclidianController.java",
    `\t\tdouble reverse = -1;

\t\tdouble factor = ((delta * reverse) > 0)
\t\t\t\t? EuclidianView.MOUSE_WHEEL_ZOOM_FACTOR * xFactor
\t\t\t\t: 1d / (EuclidianView.MOUSE_WHEEL_ZOOM_FACTOR * xFactor);

\t\t// make zooming a little bit smoother by having some steps

\t\tview.setAnimatedCoordSystem(px, py, factor, view.getXscale() * factor, 4, false);
\t\tapp.setUnsaved();
\t\treturn true;
\t}

\t/**
\t * @param shiftOrMeta
\t *            whether shift or meta is pressed
\t * @return whether zoom is allowed and app is focused
\t */
\tpublic boolean allowMouseWheel(boolean shiftOrMeta) {
\t\treturn !app.isApplet()
\t\t\t\t|| (mode == EuclidianConstants.MODE_ZOOM_IN)
\t\t\t\t|| (mode == EuclidianConstants.MODE_ZOOM_OUT)
\t\t\t\t|| (app.isShiftDragZoomEnabled() && (app.hasFocus() || shiftOrMeta));
\t}`,
    `\t\tdouble exp = -delta * xFactor * 0.0018;
\t\tif (exp > 0.35) {
\t\t\texp = 0.35;
\t\t} else if (exp < -0.35) {
\t\t\texp = -0.35;
\t\t}
\t\tdouble factor = Math.exp(exp);
\t\tdouble newScale = view.getXscale() * factor;
\t\tif (newScale >= 1e-4 && newScale <= 1e7) {
\t\t\tdouble dx = view.getXZero() - px;
\t\t\tdouble dy = view.getYZero() - py;
\t\t\tview.setCoordSystem(px + dx * factor, py + dy * factor, newScale, newScale * view.getScaleRatio());
\t\t}
\t\tapp.setUnsaved();
\t\treturn true;
\t}

\t/**
\t * @param shiftOrMeta
\t *            whether shift or meta is pressed
\t * @return whether zoom is allowed on wheel hover
\t */
\tpublic boolean allowMouseWheel(boolean shiftOrMeta) {
\t\treturn !app.isApplet()
\t\t\t\t|| (mode == EuclidianConstants.MODE_ZOOM_IN)
\t\t\t\t|| (mode == EuclidianConstants.MODE_ZOOM_OUT)
\t\t\t\t|| app.isShiftDragZoomEnabled();
\t}`,
  );

  // 9. Lock CoordSystemAnimationW to requestAnimationFrame instead of 10ms GTimerW
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/euclidian/CoordSystemAnimationW.java",
    `import org.geogebra.common.util.GTimerListener;
import org.geogebra.web.html5.sound.GTimerW;

public class CoordSystemAnimationW extends CoordSystemAnimation implements GTimerListener {
\tprotected GTimerW timer; // for animation

\t/**
\t * @param view
\t *            zoomed / panned Euclidian view
\t */
\tpublic CoordSystemAnimationW(EuclidianView view) {
\t\tsuper(view);
\t\ttimer = new GTimerW(this, CoordSystemAnimation.DELAY);
\t}

\t@Override
\tprotected void stopTimer() {
\t\ttimer.stop();
\t}

\t@Override
\tprotected boolean hasTimer() {
\t\treturn timer != null;
\t}

\t@Override
\tpublic synchronized void onRun() {
\t\tstep();
\t}

\t@Override
\tprotected void startTimer() {
\t\ttimer.startRepeat();
\t}
}`,
    `import elemental2.dom.DomGlobal;

public class CoordSystemAnimationW extends CoordSystemAnimation {
\tprivate boolean running = false;
\tprivate int rafId = 0;

\t/**
\t * @param view
\t *            zoomed / panned Euclidian view
\t */
\tpublic CoordSystemAnimationW(EuclidianView view) {
\t\tsuper(view);
\t}

\t@Override
\tprotected void stopTimer() {
\t\trunning = false;
\t\tif (rafId != 0) {
\t\t\tDomGlobal.cancelAnimationFrame(rafId);
\t\t\trafId = 0;
\t\t}
\t}

\t@Override
\tprotected boolean hasTimer() {
\t\treturn true;
\t}

\tprivate void scheduleNextFrame() {
\t\trafId = DomGlobal.requestAnimationFrame(ts -> {
\t\t\trafId = 0;
\t\t\tif (!running) {
\t\t\t\treturn;
\t\t\t}
\t\t\tstep();
\t\t\tif (running) {
\t\t\t\tscheduleNextFrame();
\t\t\t}
\t\t});
\t}

\t@Override
\tprotected void startTimer() {
\t\tif (running) {
\t\t\treturn;
\t\t}
\t\trunning = true;
\t\tscheduleNextFrame();
\t}
}`,
  );

  // 10. Expose non-destructive macro XML API on DefaultExportedApi (WebSimple .ggt support)
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/DefaultExportedApi.java",
    `import org.geogebra.common.gui.view.table.InvalidValuesException;
import org.geogebra.gwtutil.JsRunnable;`,
    `import org.geogebra.common.GeoGebraConstants;
import org.geogebra.common.gui.view.table.InvalidValuesException;
import org.geogebra.common.main.App;
import org.geogebra.common.main.MyError;
import org.geogebra.common.util.debug.Log;
import org.geogebra.gwtutil.JsRunnable;`,
  );
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/DefaultExportedApi.java",
    `\tpublic void evalXML(String xmlString) {
\t\tgetGgbAPI().evalXML(xmlString + "");
\t\tggbAPI.getApplication().getActiveEuclidianView().invalidateDrawableList();
\t}

\tpublic void setDisplayStyle(String objName, String style) {`,
    `\tpublic void evalXML(String xmlString) {
\t\tgetGgbAPI().evalXML(xmlString + "");
\t\tggbAPI.getApplication().getActiveEuclidianView().invalidateDrawableList();
\t}

\tpublic boolean addMacroXML(String xml) {
\t\tif (!Js.isTruthy(xml)) {
\t\t\treturn false;
\t\t}
\t\tString trimmed = (xml + "").trim();
\t\tif (trimmed.startsWith("\\uFEFF")) {
\t\t\ttrimmed = trimmed.substring(1).trim();
\t\t}
\t\tif (trimmed.isEmpty()) {
\t\t\treturn false;
\t\t}
\t\tApp app = getGgbAPI().getApplication();
\t\tint before = app.getKernel().getMacroNumber();
\t\tString payload = (trimmed.startsWith("<geogebra")
\t\t\t\t|| (trimmed.startsWith("<?xml") && trimmed.contains("<geogebra")))
\t\t\t\t? trimmed
\t\t\t\t: "<geogebra format=\\"" + GeoGebraConstants.XML_FILE_FORMAT + "\\">"
\t\t\t\t\t\t+ trimmed + "</geogebra>";
\t\ttry {
\t\t\tapp.getXMLio().processXMLString(payload, false, true);
\t\t} catch (MyError | Exception e) {
\t\t\tLog.debug(e);
\t\t\treturn false;
\t\t}
\t\tif (app.getKernel().getMacroNumber() > before) {
\t\t\tapp.updateCommandDictionary();
\t\t\treturn true;
\t\t}
\t\treturn false;
\t}

\tpublic String getMacroXML() {
\t\treturn getGgbAPI().getApplication().getAllMacrosXMLOrEmpty();
\t}

\tpublic void removeAllMacros() {
\t\tApp app = getGgbAPI().getApplication();
\t\tapp.getKernel().removeAllMacros();
\t\tapp.updateCommandDictionary();
\t}

\tpublic void setDisplayStyle(String objName, String style) {`,
  );

  // 11. Strict CSP compliance: remove inline <script> injection of runtime helpers
  // (clipboardJs, fflateJs, base64Js, domvas, xmlUtil, rewritePHYS are served externally
  // as `webSimple/js/ggb-helpers.js` and loaded via `<script src>` before renderGGBElement)
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/js/ResourcesInjector.java",
    `\t\tJavaScriptInjector.inject(GuiResourcesSimple.INSTANCE.clipboardJs());

\t\tJavaScriptInjector.inject(GuiResourcesSimple.INSTANCE.fflateJs(), true, false);
\t\tJavaScriptInjector.inject(GuiResourcesSimple.INSTANCE.base64Js());
\t\tJavaScriptInjector.inject(GuiResourcesSimple.INSTANCE.domvas());

\t\tinjectResourcesGUI(ae);

\t\tJavaScriptInjector.inject(GuiResourcesSimple.INSTANCE.xmlUtil());`,
    `\t\t// Runtime JS helpers are loaded externally via <script src=".../js/ggb-helpers.js"> for strict CSP.
\t\tinjectResourcesGUI(ae);`,
  );

  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/GgbAPIW.java",
    `\t\t\tJavaScriptInjector.inject(GuiResourcesSimple.INSTANCE.rewritePHYS());`,
    `\t\t\t// rewrite_pHYs.min.js is loaded externally via ggb-helpers.js for strict CSP.`,
  );

  // 12. Strict CSP compliance: load Opentype math fonts via external <script src> instead of inline injection
  replaceText(
    "source/web/renderer-web/src/main/java/com/himamis/retex/renderer/web/font/opentype/Opentype.java",
    `\t\tif (checkPreloadNative(familyName, PreloadFontResources.INSTANCE.jlm_cmss10())
\t\t\t\t|| checkPreloadNative(familyName, PreloadFontResources.INSTANCE.jlm_cmsy10())
\t\t\t\t|| checkPreloadNative(familyName, PreloadFontResources.INSTANCE.jlm_cmex10())) {
\t\t\treturn;
\t\t}`,
    `\t\t// Preloaded inline fonts disabled for strict CSP; external <script src> path below loads them cleanly.`,
  );

  // 13. Strict CSP compliance + bundle trim: disable QuickJS Emscripten inline injection (~732 KB saved)
  replaceText(
    "source/web/web-common/src/main/java/org/geogebra/web/html5/main/scripting/Sandbox.java",
    `\tstatic Promise<Object> loadContext(Object exportedApi, SandboxConverter converter) {
\t\tif (QuickJS.get() == null) {

\t\t\treturn new Promise<>((resolve, reject) -> {
\t\t\t\tGWT.runAsync(QuickJS.class, new RunAsyncCallback() {
\t\t\t\t\t@Override
\t\t\t\t\tpublic void onFailure(Throwable throwable) {
\t\t\t\t\t\tLog.error("Could not load sandbox");
\t\t\t\t\t}

\t\t\t\t\t@Override
\t\t\t\t\tpublic void onSuccess() {
\t\t\t\t\t\tJavaScriptInjector.inject(QuickJSResources.INSTANCE.qjs());
\t\t\t\t\t\tresolve.onInvoke(QuickJS.afterLibraryLoaded(exportedApi, converter));
\t\t\t\t\t}
\t\t\t\t});
\t\t\t});
\t\t} else {
\t\t\treturn QuickJS.afterLibraryLoaded(exportedApi, converter);
\t\t}
\t}`,
    `\tstatic Promise<Object> loadContext(Object exportedApi, SandboxConverter converter) {
\t\treturn Promise.reject("QuickJS sandbox disabled in Lightspear WebSimple");
\t}`,
  );

  // 14. Defense-in-depth: never emit inline <script> elements from JavaScriptInjector.inject
  replaceText(
    "source/web/gwtutil/src/main/java/org/geogebra/gwtutil/JavaScriptInjector.java",
    `\tpublic static void inject(TextResource scriptResource, boolean noDefine, boolean asModule) {
\t\tString name = scriptResource.getName();
\t\tif (DomGlobal.document.getElementById(name) == null) {
\t\t\tHTMLScriptElement element = createScriptElement(name);
\t\t\tif (asModule) {
\t\t\t\telement.type = "module";
\t\t\t}
\t\t\tif (noDefine) {
\t\t\t\telement.text = "(function(define){" + scriptResource.getText() + "})()";
\t\t\t} else {
\t\t\t\telement.text = scriptResource.getText();
\t\t\t}
\t\t\tDomGlobal.document.head.appendChild(element);
\t\t}
\t}`,
    `\tpublic static void inject(TextResource scriptResource, boolean noDefine, boolean asModule) {
\t\t// Inline <script> injection is disabled for strict CSP compliance; external scripts are loaded via loadJS.
\t}`,
  );
}

function auditSourceTree() {
  const forbiddenExt = [".scss", ".properties"];
  const violations = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === ".git" || entry.name === "build" || entry.name === ".gradle") continue;
        walk(full);
      } else {
        const rel = path.relative(UPSTREAM_DIR, full);
        if (forbiddenExt.some((ext) => entry.name.endsWith(ext))) {
          // gradle.properties is Gradle build config, not GeoGebra language files
          if (entry.name !== "gradle.properties" && entry.name !== "gradle-wrapper.properties") {
            violations.push(`Forbidden file: ${rel}`);
          }
        }
        if (entry.name.startsWith("properties_keys_")) {
          violations.push(`Forbidden language bundle: ${rel}`);
        }
        if (/\.(java|xml|js|ts|txt|md)$/i.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          if (/by-nc-sa|creativecommons\.org/i.test(text)) {
            violations.push(`Disallowed license header in ${rel}`);
          }
        }
      }
    }
  }

  walk(path.join(UPSTREAM_DIR, "source"));
  if (violations.length > 0) {
    console.error("[audit] FAILED — Disallowed assets still present:");
    for (const v of violations.slice(0, 30)) console.error("  -", v);
    process.exit(1);
  }
  console.log("[audit] PASSED — source tree verified");
}

ensureUpstream();

// Strip unused modules and excluded asset trees
rmIfExists("source/web/web");
rmIfExists("source/web/carota-web");
rmIfExists("source/web/keyboard-web");
rmIfExists("source/web/uitest");
rmIfExists("source/desktop");
rmIfExists("source/shared/common-jre");
rmIfExists("source/shared/giac-jni");
rmIfExists("source/shared/keyboard-scientific");
rmIfExists("source/shared/xr-base");
rmIfExists("source/shared/common/src/main/resources/org/geogebra/common");
rmIfExists("source/web/web-common/src/main/resources/org/geogebra/web/resources/images/spinner.gif");

generatePlaceholders();
patchRootSettings();
patchSharedSettings();
patchWebSettings();
applyEuplPatches();
auditSourceTree();
