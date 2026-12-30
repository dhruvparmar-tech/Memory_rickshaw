import { defineConfig } from "vite";

/** `npm run crazygames` makes the version for crazygames.com: it also loads their script. */
export default defineConfig(({ mode }) => ({
  // Relative paths, so the same build works on Vercel and inside a game portal's iframe.
  base: "./",
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
  build: { target: "es2022", chunkSizeWarningLimit: 1000, outDir: mode === "crazygames" ? "release/crazygames" : "dist" },
  plugins: [{
    name: "crazygames",
    // "defer" keeps the order: their script first, then the game. If it cannot load, the game starts without it.
    transformIndexHtml: () => (mode === "crazygames" ? [{ tag: "script", attrs: { src: "https://sdk.crazygames.com/crazygames-sdk-v3.js", defer: true }, injectTo: "head-prepend" as const }] : []),
  }],
}));
