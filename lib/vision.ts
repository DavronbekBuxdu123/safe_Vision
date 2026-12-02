import type * as ORT from "onnxruntime-web";
import { decode, letterbox, SIZE, type Box } from "./vision-math";
type Runtime = typeof ORT;
declare global {
  interface Window {
    ort?: Runtime;
  }
}
let loading: Promise<Runtime> | undefined;
let sharedSession: ORT.InferenceSession | undefined;
function runtime() {
  if (!loading)
    loading = new Promise<Runtime>((resolve, reject) => {
      if (window.ort) return resolve(window.ort);
      const script = document.createElement("script");
      script.src = "/runtime/ort.wasm.min.js";
      script.onload = () =>
        window.ort
          ? resolve(window.ort)
          : reject(Error("Модуль анализа недоступен"));
      script.onerror = () => {
        script.remove();
        reject(Error("Не удалось загрузить локальную среду ONNX"));
      };
      document.head.appendChild(script);
    }).catch((e) => {
      loading = undefined;
      throw e;
    });
  return loading;
}
export async function createDetector(
  progress: (pct: number) => void,
  signal: AbortSignal,
) {
  const ort = await runtime();
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = true;
  ort.env.wasm.wasmPaths = `${location.origin}/runtime/`;
  if (!sharedSession) {
    const bytes = new Uint8Array(44766819);
    let received = 0;
    async function append(response: Response) {
      if (
        !response.ok ||
        !response.body ||
        response.headers.get("content-type")?.includes("text/html")
      )
        throw Error(
          "Модель не установлена. Выполните node scripts/model-download.mjs на сервере.",
        );
      const reader = response.body.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (received + value.byteLength > bytes.length)
          throw Error("Размер файла модели не совпал.");
        bytes.set(value, received);
        received += value.byteLength;
        progress(Math.min(99, Math.floor((received / bytes.length) * 100)));
      }
    }
    const response = await fetch("/models/ppe.onnx", { signal });
    if (
      response.ok &&
      !response.headers.get("content-type")?.includes("text/html")
    ) {
      await append(response);
    } else {
      // Static hosts may limit an individual asset to 25 MiB.
      for (let part = 1; part <= 3; part++)
        await append(await fetch(`/models/ppe-${part}.bin`, { signal }));
    }
    if (received !== bytes.length)
      throw Error("Файл модели повреждён. Повторите установку модели.");
    signal.throwIfAborted();
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    if (signal.aborted) {
      await session.release();
      signal.throwIfAborted();
    }
    sharedSession = session;
  }
  const session = sharedSession;
  progress(100);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  return {
    // The session remains warm until the page closes. Reopening the monitor does
    // not re-download 45 MB or recompile the WASM graph.
    release: async () => {},
    async run(frame: HTMLCanvasElement, threshold: number): Promise<Box[]> {
      const p = letterbox(frame.width, frame.height);
      ctx.fillStyle = "#727272";
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.drawImage(frame, p.x, p.y, p.w, p.h);
      const rgba = ctx.getImageData(0, 0, SIZE, SIZE).data,
        plane = SIZE * SIZE,
        rgb = new Float32Array(plane * 3);
      for (let i = 0; i < plane; i++) {
        rgb[i] = rgba[4 * i] / 255;
        rgb[plane + i] = rgba[4 * i + 1] / 255;
        rgb[2 * plane + i] = rgba[4 * i + 2] / 255;
      }
      const tensor = new ort.Tensor("float32", rgb, [1, 3, SIZE, SIZE]);
      try {
        const out = (await session.run({ images: tensor })).output0;
        try {
          if (out.dims.join(",") !== "1,18,8400" || out.type !== "float32")
            throw Error("Несовместимый формат вывода ONNX");
          return decode(
            out.data as Float32Array,
            8400,
            frame.width,
            frame.height,
            threshold,
            [0, 1, 2, 3, 4],
          );
        } finally {
          out.dispose();
        }
      } finally {
        tensor.dispose();
      }
    },
  };
}
export function drawBoxes(ctx: CanvasRenderingContext2D, boxes: Box[]) {
  const { width: w, height: h } = ctx.canvas;
  const size = Math.max(12, Math.round(w / 64));
  ctx.font = `600 ${size}px system-ui`;
  ctx.lineWidth = Math.max(2, w / 340);
  for (const b of boxes) {
    const color = b.missing ? "#d7263d" : b.classId === 0 ? "#2589ff" : "#048756",
      x = b.x * w,
      y = b.y * h;
    ctx.strokeStyle = color;
    ctx.strokeRect(x, y, b.w * w, b.h * h);
    const name = b.classId === 0 ? `Человек #${b.trackId ?? "?"}` : b.classId === 3 ? "Жилет" : b.classId === 4 ? "Без жилета" : b.missing ? "Без каски" : "Каска";
    const label = `${name} ${Math.round(b.confidence * 100)}%`;
    const textW = ctx.measureText(label).width + 10,
      lx = Math.max(0, Math.min(x, w - textW)),
      ly = y > size + 8 ? y - size - 8 : y;
    ctx.fillStyle = color;
    ctx.fillRect(lx, ly, textW, size + 8);
    ctx.fillStyle = "white";
    ctx.fillText(label, lx + 5, ly + size + 2);
  }
}
