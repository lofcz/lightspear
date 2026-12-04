import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";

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
