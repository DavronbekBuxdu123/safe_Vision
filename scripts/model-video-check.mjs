import * as ort from "onnxruntime-web/wasm";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { decode, SIZE } from "../lib/vision-math.ts";

const source = process.argv[2] || "public/scenes/analysis-example.mp4";
const width = Number(process.argv[3] || 1280);
const height = Number(process.argv[4] || 720);
const isImage = /\.(jpe?g|png|webp)$/i.test(source);
const result = spawnSync("ffmpeg", ["-v", "error", "-i", source, "-vf", `${isImage ? "" : "fps=1,"}scale=${SIZE}:${SIZE}:force_original_aspect_ratio=decrease,pad=${SIZE}:${SIZE}:(ow-iw)/2:(oh-ih)/2:color=0x727272`, "-frames:v", isImage ? "1" : "100", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 80 * 1024 * 1024 });
if (result.status !== 0) throw Error(result.stderr.toString());
ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(await readFile("public/models/ppe.onnx"), { executionProviders: ["wasm"] });
const frameBytes = SIZE * SIZE * 3;
let total = 0;
try {
  for (let offset = 0; offset + frameBytes <= result.stdout.length; offset += frameBytes) {
    const rgb = new Float32Array(frameBytes);
    for (let i = 0; i < SIZE * SIZE; i++) for (let channel = 0; channel < 3; channel++) rgb[channel * SIZE * SIZE + i] = result.stdout[offset + 3 * i + channel] / 255;
    const input = new ort.Tensor("float32", rgb, [1, 3, SIZE, SIZE]);
    const output = (await session.run({ images: input })).output0;
    const boxes = decode(output.data, 8400, width, height, 0.25);
    console.log(`Кадр ${offset / frameBytes + 1}: ${boxes.map(b => `${b.missing ? "без каски" : "каска"} ${b.confidence.toFixed(2)}`).join(", ") || "объекты не обнаружены"}`);
    total += boxes.length;
    input.dispose(); output.dispose();
  }
} finally { await session.release(); }
console.log(`Всего обнаружений: ${total}`);
