#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC_ENGINE = path.join(ROOT, "public", "engine");
const DST_ENGINE = path.join(ROOT, "dist", "embed", "engine");

if (!fs.existsSync(path.join(SRC_ENGINE, "webSimple", "webSimple.nocache.js"))) {
  throw new Error("Missing public/engine/webSimple/webSimple.nocache.js. Run `bun run engine:build` first.");
}

fs.rmSync(DST_ENGINE, { recursive: true, force: true });
fs.mkdirSync(DST_ENGINE, { recursive: true });
fs.cpSync(SRC_ENGINE, DST_ENGINE, { recursive: true });
console.log("[lightspear] Copied clean-room engine assets -> dist/embed/engine");
