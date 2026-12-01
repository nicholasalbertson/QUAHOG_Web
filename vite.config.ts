import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import path from "node:path";
import type { Plugin } from "vite";

// DBG panel frame timing: rewrite useFrame( calls in src/ so each file's
// per-frame work is timed under its own name (see src/perf/frameTiming.ts).
function frameTimingPlugin(): Plugin {
  const src = path.resolve(__dirname, "src") + path.sep;
  const timing = path.resolve(__dirname, "src/perf/frameTiming.ts");
  return {
    name: "quahog-frame-timing",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (!file.startsWith(src) || !/\.(t|j)sx?$/.test(file)) return null;
      if (file === timing || /\.test\.|__tests__/.test(file)) return null;
      if (!/\buseFrame\(/.test(code)) return null;
      const label = path.relative(src, file).replace(/\.(t|j)sx?$/, "");
      const out = code.replace(/\buseFrame\(/g, `__useTimedFrame(${JSON.stringify(label)}, `);
      return { code: `import { useTimedFrame as __useTimedFrame } from ${JSON.stringify(timing)};\n${out}`, map: null };
    },
  };
}

// Build stamp: prefer Vercel's injected commit SHA; fall back to local git so a
// dev build is still identifiable. Surfaced in-game (HUD corner) so it's obvious
// which build is live after a deploy + hard refresh.
function commitSha(): string {
  const env = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "dev";
  }
}

export default defineConfig({
  plugins: [frameTimingPlugin(), react()],
  base: "./",
  resolve: {
    alias: {
      "@sim": path.resolve(__dirname, "src/sim"),
      "@ui": path.resolve(__dirname, "src/ui"),
      "@content": path.resolve(__dirname, "src/content"),
    },
  },
  define: {
    __BUILD_SHA__: JSON.stringify(commitSha()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: "index.html", // the game slice
        earth: "earth.html", // Google Photorealistic 3D Tiles test
      },
      output: {
        // Split the heavy engine deps into their own long-lived vendor chunks so
        // they cache across deploys and don't bloat the main app chunk. Each only
        // re-downloads when that library actually changes, not on every game edit.
        manualChunks(id) {
          if (id.includes("postprocessing") || id.includes("/n8ao")) return "vendor-post";
          if (!id.includes("node_modules")) {
            // Keep Vite's shared import helper out of the three.js chunk.
            // Otherwise the title screen downloads the renderer before Play.
            if (id.includes("preload-helper")) return "preload";
            return;
          }
          // order matters: match the more specific scoped packages before the
          // bare "three"/"react" substrings (which they also contain).
          if (id.includes("rapier")) return "vendor-rapier";
          if (
            id.includes("@react-three")
            || id.includes("@react-spring/three")
            || id.includes("@use-gesture")
          ) return "vendor-r3f";
          if (id.includes("3d-tiles-renderer")) return "vendor-tiles";
          if (id.includes("node_modules/three")) return "vendor-three";
          if (id.includes("node_modules/react") || id.includes("react-dom") || id.includes("/scheduler/")) return "vendor-react";
          return "vendor";
        },
      },
    },
  },
});
