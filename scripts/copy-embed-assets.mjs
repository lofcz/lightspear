#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_EMBED = path.join(ROOT, "dist", "embed");

const SRC_ENGINE = path.join(ROOT, "public", "engine");
const DST_ENGINE = path.join(DIST_EMBED, "engine");

if (!fs.existsSync(path.join(SRC_ENGINE, "webSimple", "webSimple.nocache.js"))) {
  throw new Error("Missing public/engine/webSimple/webSimple.nocache.js. Run `bun run engine:build` first.");
}
if (!fs.existsSync(path.join(SRC_ENGINE, "webSimple", "js", "ggb-helpers.js"))) {
  throw new Error("Missing public/engine/webSimple/js/ggb-helpers.js. Run `bun run engine:build` first.");
}

fs.rmSync(DST_ENGINE, { recursive: true, force: true });
fs.mkdirSync(DST_ENGINE, { recursive: true });
fs.cpSync(SRC_ENGINE, DST_ENGINE, { recursive: true });
console.log("[lightspear] Copied engine assets -> dist/embed/engine");

// MathLive fonts: `public/mathlive-fonts` is refreshed by `postinstall`; fall back to the package copy.
const FONT_SOURCES = [
  path.join(ROOT, "public", "mathlive-fonts"),
  path.join(ROOT, "node_modules", "mathlive", "fonts"),
];
const SRC_FONTS = FONT_SOURCES.find(
  (dir) => fs.existsSync(dir) && fs.readdirSync(dir).some((name) => name.endsWith(".woff2")),
);
if (!SRC_FONTS) {
  throw new Error("Missing MathLive fonts (public/mathlive-fonts or node_modules/mathlive/fonts). Run `bun install` first.");
}
const DST_FONTS = path.join(DIST_EMBED, "mathlive-fonts");
fs.rmSync(DST_FONTS, { recursive: true, force: true });
fs.mkdirSync(DST_FONTS, { recursive: true });
fs.cpSync(SRC_FONTS, DST_FONTS, { recursive: true });
console.log(`[lightspear] Copied MathLive fonts (${path.relative(ROOT, SRC_FONTS)}) -> dist/embed/mathlive-fonts`);
