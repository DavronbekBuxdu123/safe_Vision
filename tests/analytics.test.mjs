import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSeries,
  dateKey,
  inSpan,
  plusDays,
  recent,
  reportRows,
  summaries,
} from "../lib/analytics.ts";
import { csvText } from "../lib/data.ts";

process.env.TZ = "Europe/Moscow";
function item(at, status = "pending", zone = "Цех", type = "Отсутствие каски") {
  return { time: new Date(at).getTime(), status, zone, type };
}

test("rolling week includes the first midnight and the final day, excludes next midnight", () => {
  const span = recent(7, new Date("2026-12-02T18:00:00+03:00"));
  assert.equal(dateKey(span.start), "2026-11-26");
  assert.equal(dateKey(span.end), "2026-12-03");
  const items = [
    item("2026-11-25T23:59:59+03:00"),
    item("2026-11-26T00:00:00+03:00"),
    item("2026-12-02T23:59:59+03:00", "resolved"),
    item("2026-12-03T00:00:00+03:00"),
  ];
  assert.equal(inSpan(items, span).length, 2);
  const series = buildSeries(items, span);
  assert.equal(series.length, 7);
  assert.deepEqual(
    series.map((p) => p.total),
    [1, 0, 0, 0, 0, 0, 1],
  );
  assert.equal(series[6].resolved, 1);
});

test("one-day bins use local hours and cannot count an event from the previous day", () => {
  const span = recent(1, new Date("2026-12-02T12:01:00+03:00"));
  const series = buildSeries(
    [item("2026-12-01T22:30:00Z"), item("2026-11-30T22:30:00Z")],
    span,
  );
  assert.equal(series.length, 24);
  assert.equal(series[1].label, "01:00");
  assert.equal(series[1].total, 1);
});

test("from and through dates respect local calendar days over the DST transition", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "Europe/Berlin";
    const start = new Date("2026-03-29T00:00:00");
    const end = plusDays(start, 1);
    assert.equal((end - start) / 3600000, 23);
    const series = buildSeries([item("2026-03-29T22:30:00+02:00")], {
      start,
      end,
    });
    assert.equal(series.length, 23);
    assert.equal(series.find((p) => p.label === "22:00").total, 1);
  } finally {
    process.env.TZ = original;
  }
});

test("custom multi-month intervals keep partial boundary months and empty buckets", () => {
  const span = {
    start: new Date("2026-01-21T00:00:00"),
    end: new Date("2026-04-04T00:00:00"),
  };
  const series = buildSeries(
    [
      item("2026-01-02T12:00:00"),
      item("2026-04-03T20:00:00"),
      item("2026-04-04T20:00:00"),
    ],
    span,
  );
  assert.deepEqual(
    series.map((p) => p.total),
    [0, 0, 0, 1],
  );
});

test("summary and exported totals are filtered to the selected zone and dates; false positives are not resolved", () => {
  const span = recent(7, new Date("2026-12-02T12:00:00+03:00"));
  const items = [
    item("2026-11-29T11:00:00", "false"),
    item("2026-11-29T11:30:00", "pending"),
    item("2026-12-02T12:15:00", "resolved"),
    item("2026-11-29T11:45:00", "confirmed", "Склад"),
    item("2026-12-04T14:00:00", "resolved"),
  ];
  const { hours, peak, byType } = summaries(inSpan(items, span));
  assert.equal(peak, 3);
  assert.equal(hours[11].count, 3);
  assert.equal(byType[0][1], 4);
  const rows = reportRows(items, span, "Цех");
  assert.deepEqual(rows[1], [
    "2026-11-26",
    "2026-12-02",
    "Цех",
    "Итоги",
    "Все события",
    "3",
  ]);
  assert.equal(
    rows.find((r) => r[3] === "Статус" && r[4] === "Устранено")[5],
    "1",
  );
  assert.equal(
    rows.find((r) => r[3] === "Статус" && r[4] === "Ложное срабатывание")[5],
    "1",
  );
  assert.equal(
    rows
      .filter((r) => r[3] === "Динамика")
      .reduce((n, r) => n + Number(r[5]), 0),
    3,
  );
  assert.equal(csvText(rows).charCodeAt(0), 0xfeff);
});

test("empty interval supports a zero report and an empty chart", () => {
  const span = recent(7);
  assert.equal(reportRows([], span, "")[1].at(-1), "0");
  assert.equal(buildSeries([], { start: span.end, end: span.start }).length, 0);
});
