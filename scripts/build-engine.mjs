#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const UPSTREAM_DIR = path.join(ROOT, "upstream", "geogebra");
const WAR_OUT = path.join(UPSTREAM_DIR, "source", "web", "web-common", "build", "gwt", "war", "webSimple");
const PUBLIC_ENGINE = path.join(ROOT, "public", "engine", "webSimple");

// 1. Prepare and verify upstream source
execFileSync(process.execPath, [path.join(import.meta.dirname, "prepare-upstream.mjs")], {
  stdio: "inherit",
});

function resolveJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, "bin", "javac"))) {
    return process.env.JAVA_HOME;
  }
  const candidates = ["/opt/rider/jbr", "/usr/lib/jvm/java-17-openjdk", "/usr/lib/jvm/java-21-openjdk"];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "bin", "javac"))) return dir;
  }
  return process.env.JAVA_HOME;
}

// 2. Compile WebSimple GWT module
console.log("[lightspear] Compiling WebSimple GWT bundle...");
const javaHome = resolveJavaHome();
execFileSync("./gradlew", ["-p", "source/web", ":web-common:gwtCompile", "--no-daemon"], {
  cwd: UPSTREAM_DIR,
  env: javaHome ? { ...process.env, JAVA_HOME: javaHome } : process.env,
  stdio: "inherit",
});

// Locate GWT output (handles both build/gwt/out/webSimple and war/webSimple)
const candidates = [
  WAR_OUT,
  path.join(UPSTREAM_DIR, "source", "web", "web-common", "war", "webSimple"),
];
const sourceDir = candidates.find((p) => fs.existsSync(path.join(p, "webSimple.nocache.js")));
if (!sourceDir) {
  throw new Error(`Could not find webSimple.nocache.js in:\n${candidates.join("\n")}`);
}

fs.rmSync(PUBLIC_ENGINE, { recursive: true, force: true });
fs.mkdirSync(PUBLIC_ENGINE, { recursive: true });
fs.cpSync(sourceDir, PUBLIC_ENGINE, { recursive: true });

// Remove any leftover symbolMaps / non-runtime artifacts
fs.rmSync(path.join(PUBLIC_ENGINE, "WEB-INF"), { recursive: true, force: true });

// Provide an empty stylesheet for WebSimple's relative StyleInjector request.
const bundleCssPath = path.join(ROOT, "public", "engine", "css", "bundles", "simple-bundle.css");
fs.mkdirSync(path.dirname(bundleCssPath), { recursive: true });
fs.writeFileSync(bundleCssPath, "\n", "utf8");

// Include MIT canvas-to-svg runtime helper so api.exportSVG works offline.
const svgHelperDst = path.join(PUBLIC_ENGINE, "js", "canvas-to-svg.umd.min.js");
fs.mkdirSync(path.dirname(svgHelperDst), { recursive: true });
const svgHelperContent = execFileSync(
  "git",
  ["-C", UPSTREAM_DIR, "show", "HEAD:source/web/web/src/main/resources/org/geogebra/web/pub/js/canvas-to-svg.umd.min.js"],
  { encoding: "utf8" },
);
fs.writeFileSync(svgHelperDst, svgHelperContent, "utf8");

let totalBytes = 0;
let fileCount = 0;
function measure(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      measure(full);
    } else {
      fileCount++;
      totalBytes += fs.statSync(full).size;
      if (entry.name.startsWith("properties_keys_") || entry.name.endsWith(".scss")) {
        throw new Error(`Audit failed: unexpected asset in output: ${full}`);
      }
    }
  }
}
measure(PUBLIC_ENGINE);

console.log(
  `[lightspear] Copied WebSimple runtime -> public/engine/webSimple (${fileCount} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`,
);
