import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { spawn } from "node:child_process";
const source =
  "https://huggingface.co/constructelligence/construction-site-safety-hazards/resolve/79673cff5a8bb249fc8ec9cca3daa19e2ef95191/buildvision-hazards-v0.3.onnx";
const hash = "55f4dd2f53158eac4ff093d938b9fbda80c99454a03672145bbc36f539988249";
const file = "public/models/ppe.onnx";
const valid = async (path) =>
  createHash("sha256")
    .update(await readFile(path))
    .digest("hex") === hash;
await mkdir("public/models", { recursive: true });
if (!(await valid(file).catch(() => false))) {
  const tmp = `${file}.${randomUUID()}.part`;
  try {
    try {
      const response = await fetch(source, {
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok || !response.body)
        throw new Error(String(response.status));
      await pipeline(Readable.fromWeb(response.body), createWriteStream(tmp));
    } catch {
      await new Promise((ok, fail) => {
        const proc = spawn(
          "curl",
          ["-fL", "--max-time", "180", "-o", tmp, source],
          { stdio: "inherit" },
        );
        proc.on("error", fail);
        proc.on("exit", (code) =>
          code === 0 ? ok() : fail(new Error("Не удалось загрузить модель")),
        );
      });
    }
    if (!(await valid(tmp)))
      throw new Error("Контрольная сумма ONNX не совпала");
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}
console.log("Модель SafeVision готова. SHA-256 проверен.");
