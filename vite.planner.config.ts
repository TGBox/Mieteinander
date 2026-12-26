import { defineConfig } from "vite";

// PocketBase only runs CommonJS, so the rotation from shared/ is compiled for it.
export default defineConfig({
  publicDir: false,
  build: {
    target: "es2017",
    minify: false,
    outDir: "pocketbase/pb_hooks/lib",
    emptyOutDir: false,
    lib: {
      entry: "shared/planner.ts",
      formats: ["cjs"],
      fileName: () => "planner.js",
    },
  },
});
