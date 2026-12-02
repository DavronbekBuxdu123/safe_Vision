import test from "node:test";
import assert from "node:assert/strict";
import {
  seedStore,
  addIncident,
  reviewIncident,
  prune,
  csvText,
  sendTelegram,
} from "../lib/data.ts";
import { POST } from "../app/api/telegram/route.ts";

test("seed has local offline camera and marked demo evidence only", () => {
  const store = seedStore();
  assert.ok(store.incidents.length >= 150 && store.incidents.length <= 250);
  assert.equal(store.cameras.filter(c => c.mode === "demo").length, 10);
  assert.equal(new Set(store.cameras.filter(c => c.mode === "demo").map(c => c.zone)).size, 10);
  assert.ok(
    store.incidents.every(
      (i) => i.mode === "demo" && i.photo.startsWith("/scenes/"),
    ),
  );
  assert.ok(store.cameras.some((c) => c.mode === "live" && !c.online));
  assert.equal(
    new Set(store.incidents.map((i) => i.id)).size,
    store.incidents.length,
  );
});

test("recording creates one pending incident, retains evidence, requires review before resolution", () => {
  const seed = seedStore();
  const video = new Blob(["clip"], { type: "video/webm" });
  const data = addIncident(seed, {
    camera: "Камера",
    zone: "Склад",
    mode: "live",
    photo: "photo",
    video,
    confidence: 0.86,
  });
  const first = data.incidents[0];
  assert.equal(first.status, "pending");
  assert.equal(first.video, video);
  assert.equal(data.notices[0].incidentId, first.id);
  assert.equal(
    reviewIncident(data, first.id, "resolved").incidents[0].status,
    "pending",
  );
  const reviewed = reviewIncident(
    data,
    first.id,
    "confirmed",
    " Кадр проверен ",
  );
  assert.equal(reviewed.incidents[0].note, "Кадр проверен");
  assert.equal(
    reviewIncident(reviewed, first.id, "resolved").incidents[0].status,
    "resolved",
  );
  assert.equal(
    reviewIncident(data, first.id, "false").incidents[0].status,
    "false",
  );
  assert.equal(seed.incidents.length + 1, data.incidents.length);
});

test("retention removes old photos, clips and linked notifications; notification rules respected", () => {
  const initial = seedStore();
  initial.settings.retention = 1;
  initial.settings.notify = false;
  const data = addIncident(initial, {
    camera: "Камера",
    zone: "Склад",
    mode: "live",
    photo: "photo",
    confidence: 0.86,
  });
  assert.ok(data.incidents.length < initial.incidents.length);
  assert.ok(!data.notices.some((n) => n.incidentId === data.incidents[0].id));
  const empty = prune(data, Date.now() + 2 * 86400_000);
  assert.equal(empty.incidents.length + empty.notices.length, 0);
});

test("CSV preserves Cyrillic/quotes and protects spreadsheet formula cells", () => {
  assert.equal(
    csvText([["Склад", '"А"', "  =42"]]),
    `\uFEFF"Склад";"""А""";"'  =42"`,
  );
});

test("Telegram rejects demo dispatch in client", async () => {
  await assert.rejects(
    sendTelegram(seedStore().incidents[0], false),
    /учебных/,
  );
});

test("Telegram handler enforces configuration, authorization, consent and duplicate suppression", async () => {
  const keys = [
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "SAFEVISION_OPERATOR_KEY",
    "TELEGRAM_ALLOW_PHOTOS",
  ];
  const old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const originalFetch = globalThis.fetch;
  const operatorKey = "test-operator-key-with-enough-length";
  const body = {
    id: "SV-" + crypto.randomUUID(),
    time: Date.now(),
    mode: "live",
    zone: "Склад",
    camera: "Камера",
  };
  const request = (
    payload,
    bearer = operatorKey,
    origin = "https://safevision.test",
  ) =>
    new Request("https://safevision.test/api/telegram", {
      method: "POST",
      headers: {
        authorization: "Bearer " + bearer,
        "content-type": "application/json",
        origin,
      },
      body: JSON.stringify(payload),
    });
  let calls = 0;
  try {
    delete process.env.TELEGRAM_BOT_TOKEN;
    assert.equal((await POST(request(body))).status, 503);
    Object.assign(process.env, {
      TELEGRAM_BOT_TOKEN: "test-token",
      TELEGRAM_CHAT_ID: "test-chat",
      SAFEVISION_OPERATOR_KEY: operatorKey,
      TELEGRAM_ALLOW_PHOTOS: "false",
    });
    globalThis.fetch = async (url, opts) => {
      calls++;
      assert.match(String(url), /\/sendMessage$/);
      assert.match(opts.body.get("text"), /Требуется проверка/);
      return Response.json({ ok: true });
    };
    assert.equal((await POST(request(body, "wrong"))).status, 401);
    assert.equal(
      (await POST(request(body, operatorKey, "https://other.test"))).status,
      403,
    );
    assert.equal((await POST(request({ ...body, mode: "demo" }))).status, 400);
    assert.equal((await POST(request({ ...body, photo: "no" }))).status, 403);
    assert.equal((await POST(request(body))).status, 200);
    assert.equal((await POST(request(body))).status, 200);
    assert.equal(calls, 1);
    process.env.TELEGRAM_ALLOW_PHOTOS = "true";
    assert.equal(
      (
        await POST(
          request({
            ...body,
            id: "SV-" + crypto.randomUUID(),
            photo: "data:text/html;base64,YQ==",
          }),
        )
      ).status,
      400,
    );
    globalThis.fetch = async (url, opts) => {
      assert.match(String(url), /\/sendPhoto$/);
      assert.equal(opts.body.get("photo").type, "image/png");
      return Response.json({ ok: true });
    };
    const png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBAoRxJxkAAAAASUVORK5CYII=";
    assert.equal(
      (
        await POST(
          request({ ...body, id: "SV-" + crypto.randomUUID(), photo: png }),
        )
      ).status,
      200,
    );
    globalThis.fetch = async () =>
      Response.json(
        { ok: false, description: "internal-provider-detail" },
        { status: 400 },
      );
    const failed = await POST(
      request({ ...body, id: "SV-" + crypto.randomUUID() }),
    );
    assert.equal(failed.status, 502);
    assert.ok(!(await failed.text()).includes("internal-provider-detail"));
  } finally {
    globalThis.fetch = originalFetch;
    for (const k of keys) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  }
});
