import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export interface InspectedGgbArchive {
  kind: "ggb" | "ggt";
  constructionXml?: string;
  macroXml?: string;
  /** Map from archive entry path AND basename to `data:image/...;base64,...` data URL */
  icons: Map<string, string>;
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

const BASE64_CHUNK_SIZE = 0x8000;

function stripDataUrlPrefix(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith("data:")) {
    const commaIdx = trimmed.indexOf(",");
    if (commaIdx !== -1) {
      return trimmed.slice(commaIdx + 1);
    }
  }
  return trimmed;
}

function stripAsciiWhitespace(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    // Skip space, tab, LF, CR, VT, FF
    if (code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12) {
      continue;
    }
    out += input[i];
  }
  return out;
}

/**
 * Decodes a base64 string (optionally prefixed with `data:...;base64,`) into bytes.
 */
export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = stripAsciiWhitespace(stripDataUrlPrefix(base64));
  if (!cleaned) {
    return new Uint8Array(0);
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes bytes into a base64 string using chunked conversion to avoid call-stack limits.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + BASE64_CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Strips an optional `data:...;base64,` prefix and whitespace so raw base64
 * can be passed directly to `api.setBase64(...)`.
 */
export function normalizeArchiveBase64(base64: string): string {
  return stripAsciiWhitespace(stripDataUrlPrefix(base64));
}

function normalizeEntryPath(entryName: string): string {
  let normalized = entryName.replaceAll("\\", "/");
  while (normalized.startsWith("./")) {
    normalized = normalized.slice(2);
  }
  while (normalized.startsWith("/")) {
    normalized = normalized.slice(1);
  }
  return normalized;
}

function getBasename(normalizedPath: string): string {
  const slashIdx = normalizedPath.lastIndexOf("/");
  return slashIdx === -1 ? normalizedPath : normalizedPath.slice(slashIdx + 1);
}

function getImageMimeType(basename: string): string | undefined {
  const lower = basename.toLowerCase();
  const dotIdx = lower.lastIndexOf(".");
  if (dotIdx === -1) return undefined;
  return IMAGE_MIME_BY_EXT[lower.slice(dotIdx)];
}

/**
 * Unpacks and inspects a `.ggb` (construction) or `.ggt` (custom tool / macro) ZIP archive.
 */
export function inspectGgbArchive(base64OrBytes: string | Uint8Array): InspectedGgbArchive {
  const bytes = typeof base64OrBytes === "string" ? base64ToBytes(base64OrBytes) : base64OrBytes;

  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("Invalid .ggb/.ggt archive: expected ZIP binary payload");
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
  } catch (err) {
    throw new Error(
      `Failed to unpack .ggb/.ggt archive: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let constructionXml: string | undefined;
  let macroXml: string | undefined;
  const icons = new Map<string, string>();

  for (const [rawKey, entryBytes] of Object.entries(unzipped)) {
    if (!entryBytes || entryBytes.length === 0) continue;
    const normalized = normalizeEntryPath(rawKey);
    if (!normalized || normalized.endsWith("/")) continue;

    const basename = getBasename(normalized);
    const lowerBase = basename.toLowerCase();

    if (lowerBase === "geogebra.xml") {
      if (constructionXml === undefined || normalized.toLowerCase() === "geogebra.xml") {
        constructionXml = strFromU8(entryBytes);
      }
      continue;
    }

    if (lowerBase === "geogebra_macro.xml") {
      if (macroXml === undefined || normalized.toLowerCase() === "geogebra_macro.xml") {
        macroXml = strFromU8(entryBytes);
      }
      continue;
    }

    if (lowerBase === "geogebra_thumbnail.png") {
      continue;
    }

    const mime = getImageMimeType(basename);
    if (mime) {
      const dataUrl = `data:${mime};base64,${bytesToBase64(entryBytes)}`;
      icons.set(normalized, dataUrl);
      if (rawKey !== normalized) {
        icons.set(rawKey, dataUrl);
      }
      if (!icons.has(basename)) {
        icons.set(basename, dataUrl);
      }
    }
  }

  if (constructionXml !== undefined) {
    return {
      kind: "ggb",
      constructionXml,
      ...(macroXml !== undefined ? { macroXml } : {}),
      icons,
    };
  }

  if (macroXml !== undefined) {
    return {
      kind: "ggt",
      macroXml,
      icons,
    };
  }

  throw new Error(
    "Invalid .ggb/.ggt archive: missing geogebra.xml and geogebra_macro.xml",
  );
}

/**
 * Rewrites the construction XML (`geogebra.xml`) inside a `.ggb` archive and returns the
 * re-packed archive as base64. Returns the input unchanged when it is not a `.ggb` archive.
 */
export function rewriteArchiveConstructionXml(base64: string, rewrite: (xml: string) => string): string {
  try {
    const bytes = base64ToBytes(base64);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return base64;
    const entries = unzipSync(bytes);
    const key =
      Object.keys(entries).find((k) => normalizeEntryPath(k).toLowerCase() === "geogebra.xml") ??
      Object.keys(entries).find((k) => getBasename(normalizeEntryPath(k)).toLowerCase() === "geogebra.xml");
    if (!key) return base64;
    const before = strFromU8(entries[key]);
    const after = rewrite(before);
    if (after === before) return base64;
    entries[key] = strToU8(after);
    return bytesToBase64(zipSync(entries));
  } catch {
    return base64;
  }
}
