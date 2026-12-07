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

export default defineConfig(({ command }) => {
  const isDev = command === "dev";
  const isCI = process.env.CI === "true" || process.env.CI === "1";

  return {
    plugins: [pluginReact()],
    dev: { hmr: !isCI, liveReload: !isCI },
    html: {
      template: "./index.html",
      inject: "body",
      favicon: "./public/favicon.svg",
    },
    source: {
      entry: {
        index: "./src/main.tsx",
      },
      define: {
        __LIGHTSPEAR_VERSION__: JSON.stringify(pkg.version),
        __LIGHTSPEAR_WEBSIMPLE_PERMUTATION__: JSON.stringify(webSimplePermutation),
      },
    },
    output: {
      assetPrefix: isDev ? "/" : "./",
    },
    server: {
      host: "127.0.0.1",
      port: Number(process.env.PORT) || 5179,
    },
  };
});
