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

  // 6. Enable Java 17 source level for GWT compiler in web-common (required by common Java 17 code)
  replaceText(
    "source/web/web-common/build.gradle.kts",
    'gwt {\n    modules.add("org.geogebra.web.WebSimple")\n}',
    'gwt {\n    modules.add("org.geogebra.web.WebSimple")\n    sourceLevel = "17"\n}',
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
