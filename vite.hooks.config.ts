import { defineConfig } from "vite";

// PocketBase only runs CommonJS, so shared/ is compiled for it.
export default defineConfig({
  publicDir: false,
  build: {
    target: "es2017",
    minify: false,
    outDir: "pocketbase/pb_hooks/lib",
    emptyOutDir: false,
    lib: {
      entry: "shared/server.ts",
      formats: ["cjs"],
      fileName: () => "shared.js",
    },
  },
});
