import { defineConfig } from "vite";

/** Packs the server and everything it needs into one file: `node server/dist/server.js` runs anywhere, without node_modules. */
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  ssr: { noExternal: true, external: ["bufferutil", "utf-8-validate"] },
  build: { ssr: "main.ts", target: "node22", outDir: "dist", emptyOutDir: true, rollupOptions: { output: { entryFileNames: "server.js" } } },
});
