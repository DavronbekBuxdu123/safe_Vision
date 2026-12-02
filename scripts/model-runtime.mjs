import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
const out = resolve("public/runtime");
await mkdir(out, { recursive: true });
for (const name of [
  "ort.wasm.min.js",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
]) {
  await copyFile(
    resolve("node_modules/onnxruntime-web/dist", name),
    resolve(out, name),
  );
}
