import { createHash } from "node:crypto";
import { readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
const out = process.argv[2];
if (!out)
  throw Error(
    "Укажите каталог статической сборки, например: node scripts/model-split.mjs out",
  );
const base = path.resolve(out, "models");
if (base === path.resolve("public/models"))
  throw Error("Выберите каталог готовой сборки.");
const whole = path.join(base, "ppe.onnx");
const pieces = [1, 2, 3].map((n) => path.join(base, `ppe-${n}.bin`));
const expected =
  "55f4dd2f53158eac4ff093d938b9fbda80c99454a03672145bbc36f539988249";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bytes = await readFile(whole).catch((e) => {
  if (e.code !== "ENOENT") throw e;
});
if (bytes) {
  if (digest(bytes) !== expected)
    throw Error("Неверная контрольная сумма исходного файла ONNX.");
  const chunk = 16 * 1024 * 1024;
  for (const [i, file] of pieces.entries())
    await writeFile(file, bytes.subarray(i * chunk, (i + 1) * chunk));
}
const rebuilt = Buffer.concat(
  await Promise.all(pieces.map((file) => readFile(file))),
);
if (digest(rebuilt) !== expected)
  throw Error("Неверная контрольная сумма статических частей.");
if (bytes) await unlink(whole);
console.log(
  "Готовы три части ONNX для статической площадки. SHA-256 проверен.",
);
