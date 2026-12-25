import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  optimizeDeps: {
    include: [
      "sucrase",
      "@wllama/wllama",
      "tesseract.js",
      "@jitl/quickjs-singlefile-browser-release-sync",
      "quickjs-emscripten-core",
    ],
  },
  worker: { format: "es" },
  resolve: { alias: { "@": import.meta.dirname + "/src" } },
  plugins: [react(), tailwind()],
  server: { proxy: { "/api": "http://127.0.0.1:4000" } },
});
// Serve the compiler locally. The lab loads this bundle only on first run.
import { cpSync, copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
const dist = dirname(
  fileURLToPath(import.meta.resolve("@live-codes/java-wasm")),
);
// All OCR code and language data come from pinned npm packages.
const ocr = import.meta.dirname + "/public/ocr";
mkdirSync(ocr, { recursive: true });
for (const [source, name] of [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["tesseract.js/dist/worker.min.js.LICENSE.txt", "worker.min.js.LICENSE.txt"],
  [
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
    "tesseract-core-lstm.wasm.js",
  ],
  ["tesseract.js-core/LICENSE", "LICENSE.txt"],
  [
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    "eng.traineddata.gz",
  ],
]) {
  copyFileSync(fileURLToPath(import.meta.resolve(source)), ocr + "/" + name);
}
const target = import.meta.dirname + "/public/java";
cpSync(dist, target, { recursive: true, force: true });
for (const file of ["LICENSE", "THIRD-PARTY-NOTICES.md"])
  copyFileSync(dist + "/../" + file, target + "/" + file);
