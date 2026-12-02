import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { addIncident, loadStore, saveStore } from "../lib/data.ts";

test("IndexedDB round trip persists review and Blob, queues saves, protects writes across tabs", async () => {
  const first = await loadStore();
  const clip = new Blob(["video bytes"], { type: "video/webm" });
  const data = addIncident(first, {
    camera: "Локальная камера",
    zone: "Склад",
    mode: "live",
    photo: "data:image/jpeg;base64,abc",
    video: clip,
    confidence: 0.89,
  });
  const reviewed = {
    ...data,
    incidents: data.incidents.map((row, i) =>
      i === 0 ? { ...row, status: "confirmed", note: "Кадр проверен" } : row,
    ),
  };
  await Promise.all([saveStore(data), saveStore(reviewed)]);
  const restored = await loadStore();
  assert.equal(restored.incidents[0].note, "Кадр проверен");
  assert.equal(restored.incidents[0].video.type, "video/webm");
  assert.equal(await restored.incidents[0].video.text(), "video bytes");

  const tab = await import("../lib/data.ts?tab=other");
  const otherState = await tab.loadStore();
  await saveStore({
    ...restored,
    settings: { ...restored.settings, theme: "dark" },
  });
  await assert.rejects(tab.saveStore(otherState), /другой вкладке/);
  const updated = await tab.loadStore();
  assert.equal(updated.settings.theme, "dark");
  await tab.saveStore({
    ...updated,
    notices: updated.notices.map((n) => ({ ...n, read: true })),
  });
  assert.ok((await loadStore()).notices.every((n) => n.read));
});
