#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const BRIDGE_SRC = path.join(ROOT, "src", "bridge", "createAgenticBridge.ts");
const TYPES_SRC = path.join(ROOT, "src", "bridge", "types.ts");
const PKG_PATH = path.join(ROOT, "package.json");
const OUT_PATH = path.join(ROOT, "dist", "embed", "agentic-manifest.json");

/**
 * Extracts a balanced `[...]` or `{...}` literal starting at `openIndex`,
 * skipping string literals and JS/TS comments.
 */
function extractBalanced(source, openIndex) {
  const openChar = source[openIndex];
  const closeChar = openChar === "[" ? "]" : openChar === "{" ? "}" : null;
  if (!closeChar) {
    throw new Error(`Expected '[' or '{' at index ${openIndex}`);
  }

  let depth = 0;
  let quote = null;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIndex; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      continue;
    }

    if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return source.slice(openIndex, i + 1);
      }
    }
  }

  throw new Error(`Unterminated '${openChar}...${closeChar}' block starting at index ${openIndex}`);
}

function extractCommandDocs(bridgeSource) {
  const declMatch = /\bconst\s+COMMAND_DOCS\b[^=]*=\s*/.exec(bridgeSource);
  if (!declMatch) {
    throw new Error("Could not find `const COMMAND_DOCS = [...]` in src/bridge/createAgenticBridge.ts");
  }
  const openBracket = bridgeSource.indexOf("[", declMatch.index + declMatch[0].length);
  if (openBracket === -1) {
    throw new Error("Could not find opening '[' for COMMAND_DOCS");
  }
  const arrayLiteral = extractBalanced(bridgeSource, openBracket);
  const parsed = vm.runInNewContext(`(${arrayLiteral})`, Object.create(null), {
    filename: "COMMAND_DOCS",
    timeout: 1000,
  });

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Parsed COMMAND_DOCS is empty or not an array");
  }
  return parsed;
}

function extractBridgeVersion(bridgeSource) {
  const m = /\bconst\s+BRIDGE_VERSION\s*=\s*["']([^"']+)["']/.exec(bridgeSource);
  return m ? m[1] : null;
}

function extractDispatchedCommands(bridgeSource) {
  const fnIdx = bridgeSource.indexOf("async function dispatchCommand");
  if (fnIdx === -1) return null;
  const openBrace = bridgeSource.indexOf("{", fnIdx);
  const body = extractBalanced(bridgeSource, openBrace);
  const cases = new Set();
  const re = /\bcase\s+["']([a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)["']\s*:/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    cases.add(m[1]);
  }
  return cases;
}

function extractCommandTypeUnion(typesSource) {
  const match = /\bexport\s+type\s+LightspearCommandType\s*=([\s\S]*?);/.exec(typesSource);
  if (!match) return null;
  const types = new Set();
  const re = /["']([a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)["']/g;
  let m;
  while ((m = re.exec(match[1])) !== null) {
    types.add(m[1]);
  }
  return types;
}

function buildManifest() {
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, "utf8"));
  const bridgeSource = fs.readFileSync(BRIDGE_SRC, "utf8");
  const typesSource = fs.readFileSync(TYPES_SRC, "utf8");

  const bridgeVersion = extractBridgeVersion(bridgeSource);
  if (bridgeVersion && pkg.version && bridgeVersion !== pkg.version) {
    throw new Error(
      `Version mismatch: BRIDGE_VERSION (${bridgeVersion}) !== package.json version (${pkg.version})`,
    );
  }

  const rawCommands = extractCommandDocs(bridgeSource);
  const seen = new Set();
  const commands = rawCommands.map((entry, idx) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`COMMAND_DOCS[${idx}] is not an object`);
    }
    const { type, domain, description, mutates, payloadExample } = entry;
    if (typeof type !== "string" || !/^[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+$/.test(type)) {
      throw new Error(`COMMAND_DOCS[${idx}] has invalid type: ${String(type)}`);
    }
    if (seen.has(type)) {
      throw new Error(`Duplicate command descriptor in COMMAND_DOCS: ${type}`);
    }
    seen.add(type);

    const expectedDomain = type.split(".")[0];
    if (typeof domain !== "string" || domain !== expectedDomain) {
      throw new Error(`COMMAND_DOCS[${idx}] (${type}) domain '${String(domain)}' !== '${expectedDomain}'`);
    }
    if (typeof description !== "string" || !description.trim()) {
      throw new Error(`COMMAND_DOCS[${idx}] (${type}) missing non-empty description`);
    }
    if (typeof mutates !== "boolean") {
      throw new Error(`COMMAND_DOCS[${idx}] (${type}) mutates must be boolean`);
    }

    const descriptor = {
      type,
      domain,
      description,
      mutates,
    };
    if (payloadExample !== undefined) {
      descriptor.payloadExample = payloadExample;
    }
    return descriptor;
  });

  // Cross-check COMMAND_DOCS against dispatchCommand switch cases
  const dispatched = extractDispatchedCommands(bridgeSource);
  if (dispatched) {
    const missingFromDocs = [...dispatched].filter((c) => !seen.has(c));
    const missingFromDispatch = [...seen].filter((c) => !dispatched.has(c));
    if (missingFromDocs.length > 0 || missingFromDispatch.length > 0) {
      throw new Error(
        `COMMAND_DOCS out of sync with dispatchCommand: missingFromDocs=[${missingFromDocs.join(", ")}], missingFromDispatch=[${missingFromDispatch.join(", ")}]`,
      );
    }
  }

  // Cross-check COMMAND_DOCS against LightspearCommandType union
  const unionTypes = extractCommandTypeUnion(typesSource);
  if (unionTypes) {
    const missingFromDocs = [...unionTypes].filter((c) => !seen.has(c));
    const missingFromTypes = [...seen].filter((c) => !unionTypes.has(c));
    if (missingFromDocs.length > 0 || missingFromTypes.length > 0) {
      throw new Error(
        `COMMAND_DOCS out of sync with LightspearCommandType: missingFromDocs=[${missingFromDocs.join(", ")}], missingFromTypes=[${missingFromTypes.join(", ")}]`,
      );
    }
  }

  const domains = [...new Set(commands.map((c) => c.domain))];

  return {
    name: pkg.name || "lightspear",
    version: bridgeVersion || pkg.version || "0.1.0",
    domains,
    commands,
  };
}

const manifest = buildManifest();
const json = `${JSON.stringify(manifest, null, 2)}\n`;
const checkOnly = process.argv.includes("--check");

if (checkOnly) {
  if (!fs.existsSync(OUT_PATH)) {
    console.error(`[lightspear] Missing manifest at ${OUT_PATH}. Run \`bun run agentic:manifest\`.`);
    process.exit(1);
  }
  const existing = fs.readFileSync(OUT_PATH, "utf8");
  if (existing !== json) {
    console.error(`[lightspear] ${OUT_PATH} is out of date. Run \`bun run agentic:manifest\`.`);
    process.exit(1);
  }
  console.log(
    `[lightspear] Manifest is up to date (${manifest.commands.length} commands across ${manifest.domains.length} domains)`,
  );
} else {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, json, "utf8");
  console.log(
    `[lightspear] Generated ${path.relative(ROOT, OUT_PATH)} (${manifest.commands.length} commands across ${manifest.domains.length} domains)`,
  );
}
