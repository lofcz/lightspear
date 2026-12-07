import fs from "node:fs";
import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

function readWebSimplePermutation(): string {
  try {
    const mappingsPath = new URL("./public/engine/webSimple/compilation-mappings.txt", import.meta.url);
    const firstLine = fs.readFileSync(mappingsPath, "utf8").split(/\r?\n/)[0]?.trim() ?? "";
    return firstLine.endsWith(".cache.js") ? firstLine : "";
  } catch {
    return "";
  }
}

const webSimplePermutation = readWebSimplePermutation();

/** Every embed rule that would otherwise target the host page is re-rooted here. */
const EMBED_ROOT = ".ls-embed-root";
/**
 * Radix portals (tooltips, popovers, dropdowns) render into `document.body`, outside the embed root.
 * Only namespaced `--ls-*` custom properties are copied onto their wrapper, so host poppers are unaffected.
 */
const PORTAL_VARS_SCOPE = "[data-radix-popper-content-wrapper]";

interface PostcssNode {
  type: string;
  parent?: PostcssNode;
  name?: string;
}
interface PostcssDecl extends PostcssNode {
  prop: string;
  clone(): PostcssDecl;
}
interface PostcssRule extends PostcssNode {
  selectors: string[];
  cloneBefore(overrides?: Record<string, unknown>): PostcssRule;
  removeAll(): PostcssRule;
  append(...nodes: PostcssNode[]): PostcssRule;
  remove(): void;
  each(cb: (node: PostcssNode) => void): void;
}
interface PostcssRoot {
  walkRules(cb: (rule: PostcssRule) => void): void;
}

/** Selectors already namespaced to Lightspear or the engine runtime are left untouched. */
function isNamespaced(selector: string): boolean {
  return /^(\.ls-|\.gwt-|\.GeoGebraFrame\b)/.test(selector);
}

function scopeSelector(selector: string): string {
  const s = selector.trim();
  if (isNamespaced(s)) return s;
  if (s === ":root" || s === "html" || s === "body" || s === "#root") return EMBED_ROOT;
  if (/^(:root|html|body)\s/.test(s)) return `${EMBED_ROOT} ${s.replace(/^(:root|html|body)\s+/, "")}`;
  return `${EMBED_ROOT} ${s}`;
}

function isInsideKeyframes(node: PostcssNode): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === "atrule" && /keyframes$/i.test(p.name ?? "")) return true;
  }
  return false;
}

/**
 * PostCSS plugin that confines the workbench stylesheet to `.ls-embed-root` so it never restyles
 * the host page (`:root`, `*`, `html`, `body`, bare `button`/`input`/`math-field` rules).
 */
function scopeLightspearEmbedCss() {
  return {
    postcssPlugin: "lightspear-embed-scope",
    Once(root: PostcssRoot) {
      root.walkRules((rule) => {
        if (isInsideKeyframes(rule)) return;
        const original = rule.selectors;

        if (original.some((sel) => sel.trim() === ":root")) {
          const vars: PostcssDecl[] = [];
          rule.each((node) => {
            if (node.type === "decl" && (node as PostcssDecl).prop.startsWith("--ls-")) {
              vars.push((node as PostcssDecl).clone());
            }
          });
          if (vars.length > 0) {
            rule.cloneBefore({ selectors: [PORTAL_VARS_SCOPE] }).removeAll().append(...vars);
          }
        }

        rule.selectors = Array.from(new Set(original.map(scopeSelector)));
      });
    },
  };
}
scopeLightspearEmbedCss.postcss = true;

export default defineConfig({
  plugins: [pluginReact()],
  source: {
    entry: {
      "lightspear-embed": "./src/embed/index.ts",
    },
    define: {
      __LIGHTSPEAR_VERSION__: JSON.stringify(pkg.version),
      __LIGHTSPEAR_WEBSIMPLE_PERMUTATION__: JSON.stringify(webSimplePermutation),
    },
  },
  server: {
    publicDir: {
      copyOnBuild: false,
    },
  },
  output: {
    target: "web",
    module: true,
    assetPrefix: "./",
    distPath: {
      root: "dist/embed",
      js: "",
      css: "",
      jsAsync: "chunks",
      cssAsync: "chunks",
      font: "fonts",
    },
    autoExternal: {
      dependencies: false,
      optionalDependencies: false,
      peerDependencies: true,
    },
    // MathLive registers the page-global `<math-field>` element and virtual keyboard; share the
    // host's copy so static configuration (fontsDirectory) and element identity stay consistent.
    // `@cortex-js/compute-engine` is dynamically imported on demand and listed in `dependencies`;
    // using Rspack's `"import ..."` external emits a native `import("@cortex-js/compute-engine")`
    // with zero nested chunk loader (`import("./" + ...)`), preventing host context-module bloat.
    externals: [
      /^mathlive(\/.*)?$/,
      { "@cortex-js/compute-engine": "import @cortex-js/compute-engine" },
    ],
    filenameHash: false,
    filename: {
      js: "[name].js",
      css: "[name].css",
      font: "[name][ext]",
    },
    sourceMap: false,
    cleanDistPath: true,
    legalComments: "none",
  },
  performance: {
    chunkSplit: {
      strategy: "all-in-one",
    },
  },
  tools: {
    htmlPlugin: false,
    postcss: (_config, { addPlugins }) => {
      addPlugins(scopeLightspearEmbedCss());
    },
    rspack(config) {
      config.output ??= {};
      config.output.library = { type: "module" };
    },
  },
});
