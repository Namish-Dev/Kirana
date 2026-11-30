/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

/** Write the built JS/CSS bundle names into dist/sw.js so they are cached at install. */
function precacheAssets(): Plugin {
  let outDir = "dist";
  let files: string[] = [];
  return {
    name: "kvk-precache-assets",
    apply: "build",
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    generateBundle(_opts, bundle) {
      files = Object.keys(bundle).filter((f) => /\.(js|css|woff2?)$/.test(f)).map((f) => "/" + f);
    },
    closeBundle() {
      const sw = resolve(outDir, "sw.js");
      if (!existsSync(sw)) return;
      const id = Date.now().toString(36);
      const src = readFileSync(sw, "utf8")
        .replace('"__BUILD_ID__"', JSON.stringify(id))
        .replace("const ASSETS = []; /* __PRECACHE_ASSETS__ */", `const ASSETS = ${JSON.stringify(files)};`);
      writeFileSync(sw, src);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), precacheAssets()],
  server: { host: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
