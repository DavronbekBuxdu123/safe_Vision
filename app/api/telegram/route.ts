import { createHash, timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
const BODY_LIMIT = 4_000_000;
const MINUTE = 60_000;
// One bot/chat per deployment. Shared durable rate limits belong at the reverse proxy in a cluster.
const delivered = new Map<string, number>();
const inFlight = new Set<string>();
let attempts: number[] = [];

function error(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
function keyMatches(provided: string, configured: string) {
  const digest = (value: string) =>
    createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(provided), digest("Bearer " + configured));
}
async function boundedJSON(request: Request) {
  if (Number(request.headers.get("content-length")) > BODY_LIMIT)
    throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new Error();
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > BODY_LIMIT) {
        await reader.cancel();
        throw new RangeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function cleanLabel(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 120 &&
    !/[\x00-\x1f\x7f]/.test(value)
  );
}
function decodePhoto(uri: string) {
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    uri,
  );
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length < 16 || bytes.length > 2_900_000) return null;
  const isPng = match[1] === "png";
  const signature = isPng ? "89504e470d0a1a0a" : "ffd8ff";
  if (
    !bytes
      .subarray(0, signature.length / 2)
      .equals(Buffer.from(signature, "hex"))
  )
    return null;
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: "image/" + match[1] }),
    name: isPng ? "incident.png" : "incident.jpg",
  };
}

export async function POST(request: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  const key = process.env.SAFEVISION_OPERATOR_KEY;
  if (!token || !chat || !key || key.length < 24)
    return error("Интеграция Telegram не настроена на сервере.", 503);

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return error("Источник запроса не разрешён.", 403);
  if (!keyMatches(request.headers.get("authorization") || "", key))
    return error("Неверный ключ оператора.", 401);
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/json"
  ) {
    return error("Требуется формат JSON.", 415);
  }
  let body;
  try {
    body = await boundedJSON(request);
  } catch (cause) {
    return cause instanceof RangeError
      ? error("Файл слишком большой.", 413)
      : error("Некорректный запрос.", 400);
  }
  if (
    !body ||
    body.mode !== "live" ||
    typeof body.id !== "string" ||
    !/^SV-[0-9a-f-]{36}$/i.test(body.id) ||
    !Number.isSafeInteger(body.time) ||
    body.time < 1 ||
    body.time > Date.now() + MINUTE ||
    !cleanLabel(body.camera) ||
    !cleanLabel(body.zone)
  ) {
    return error("Проверьте параметры реального события.", 400);
  }

  let image;
  if (body.photo !== undefined) {
    if (process.env.TELEGRAM_ALLOW_PHOTOS !== "true")
      return error("Передача фотографий отключена на сервере.", 403);
    if (typeof body.photo !== "string" || !(image = decodePhoto(body.photo)))
      return error("Требуется снимок PNG или JPEG.", 400);
  }
  const now = Date.now();
  for (const [id, at] of delivered)
    if (now - at > 10 * MINUTE) delivered.delete(id);
  if (delivered.has(body.id)) return Response.json({ delivered: true });
  if (inFlight.has(body.id)) return error("Уведомление уже отправляется.", 409);
  attempts = attempts.filter((time) => now - time < MINUTE);
  if (attempts.length >= 10)
    return error("Достигнут лимит уведомлений за минуту.", 429);
  attempts.push(now);
  inFlight.add(body.id);
  const localTime = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Europe/Moscow",
  }).format(new Date(body.time));
  const message = [
    "🚨 SafeVision — Обнаружено возможное нарушение!",
    "",
    "Тип: Отсутствие защитной каски",
    "Зона: " + body.zone,
    "Камера: " + body.camera,
    "Время: " + localTime + " (МСК)",
    "",
    "Требуется проверка специалистом.",
  ].join("\n");
  try {
    const form = new FormData();
    form.set("chat_id", chat);
    form.set(image ? "caption" : "text", message);
    if (image) form.set("photo", image.blob, image.name);
    const upstream = await fetch(
      "https://api.telegram.org/bot" +
        token +
        (image ? "/sendPhoto" : "/sendMessage"),
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      },
    );
    const result = await upstream.json();
    if (!upstream.ok || result.ok !== true)
      return error(
        "Telegram отклонил уведомление. Проверьте конфигурацию бота.",
        502,
      );
    delivered.set(body.id, now);
    return Response.json({ delivered: true });
  } catch {
    return error("Нет подтверждения доставки от Telegram.", 502);
  } finally {
    inFlight.delete(body.id);
  }
}
