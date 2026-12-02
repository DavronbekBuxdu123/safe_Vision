import * as ort from "onnxruntime-web/wasm";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
ort.env.wasm.numThreads = 1;
const bytes = await readFile("public/models/ppe.onnx");
const session = await ort.InferenceSession.create(bytes, {
  executionProviders: ["wasm"],
});
const input = new ort.Tensor(
  "float32",
  new Float32Array(3 * 640 * 640).fill(114 / 255),
  [1, 3, 640, 640],
);
try {
  const { output0 } = await session.run({ images: input });
  assert.deepEqual(output0.dims, [1, 18, 8400]);
  assert.ok(output0.data.every(Number.isFinite));
  console.log(
    "ONNX Runtime Web / WASM: проверен реальный проход графа, выход [1,18,8400].",
  );
  output0.dispose();
} finally {
  input.dispose();
  await session.release();
}
