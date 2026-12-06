import fs from "node:fs";
import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

export default defineConfig({
  plugins: [pluginReact()],
  source: {
    entry: {
      "lightspear-embed": "./src/embed/index.ts",
    },
    define: {
      __LIGHTSPEAR_VERSION__: JSON.stringify(pkg.version),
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
  tools: {
    htmlPlugin: false,
    rspack(config) {
      config.output ??= {};
      config.output.library = { type: "module" };
    },
  },
});
