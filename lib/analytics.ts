import type { Incident } from "./data";

export type Span = { start: Date; end: Date };
export type Point = {
  label: string;
  full: string;
  total: number;
  resolved: number;
};

export const fmt = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
});
const monthFmt = new Intl.DateTimeFormat("ru-RU", {
  month: "short",
  year: "numeric",
});
export const number = new Intl.NumberFormat("ru-RU");
export const statuses = {
  pending: "На проверке",
  confirmed: "Подтверждено",
  false: "Ложное срабатывание",
  resolved: "Устранено",
};

export function localMidnight(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
export function plusDays(date: Date, count: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function recent(days: number, asOf = new Date()): Span {
  const today = localMidnight(asOf);
  return { start: plusDays(today, 1 - days), end: plusDays(today, 1) };
}
export function inSpan(items: Incident[], span: Span) {
  return items.filter(
    (item) =>
      item.time >= span.start.getTime() && item.time < span.end.getTime(),
  );
}
export function buildSeries(items: Incident[], { start, end }: Span): Point[] {
  const count = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (!Number.isFinite(count) || count < 1) return [];
  const group =
    count === 1 ? "hour" : count <= 45 ? "day" : count < 400 ? "month" : "year";
  const labelKey = (d: Date) =>
    group === "hour"
      ? String(d.getHours())
      : group === "day"
        ? dateKey(d)
        : group === "month"
          ? dateKey(d).slice(0, 7)
          : String(d.getFullYear());
  const points = new Map<string, Point>();
  let cursor = new Date(start);
  while (cursor < end) {
    const full =
      group === "hour"
        ? String(cursor.getHours()).padStart(2, "0") + ":00"
        : group === "day"
          ? fmt.format(cursor)
          : group === "month"
            ? monthFmt.format(cursor)
            : String(cursor.getFullYear());
    points.set(labelKey(cursor), {
      label: full.replace(/\.$/, ""),
      full,
      total: 0,
      resolved: 0,
    });
    if (group === "hour") cursor = new Date(cursor.getTime() + 3600000);
    if (group === "day") cursor = plusDays(cursor, 1);
    if (group === "month")
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    if (group === "year") cursor = new Date(cursor.getFullYear() + 1, 0, 1);
  }
  for (const item of inSpan(items, { start, end })) {
    const point = points.get(labelKey(new Date(item.time)));
    if (point) {
      point.total += 1;
      if (item.status === "resolved") point.resolved += 1;
    }
  }
  return [...points.values()];
}

export function groupCount(items: Incident[], key: "zone" | "type") {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i[key], (counts.get(i[key]) || 0) + 1);
  return [...counts].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"),
  );
}

export function reportRows(
  items: Incident[],
  span: Span,
  zone: string,
): string[][] {
  const filtered = inSpan(items, span).filter((i) => !zone || i.zone === zone);
  const { hours, byZone, byType, byStatus } = summaries(filtered);
  const series = buildSeries(filtered, span);
  const rows = [
    [
      "Начало периода",
      "Конец периода",
      "Зона",
      "Раздел",
      "Показатель",
      "Количество",
    ],
  ];
  const prefix = [
    dateKey(span.start),
    dateKey(plusDays(span.end, -1)),
    zone || "Все зоны",
  ];
  const add = (section: string, name: string, value: number) =>
    rows.push([...prefix, section, name, String(value)]);
  add("Итоги", "Все события", filtered.length);
  for (const p of series) {
    add("Динамика", p.full, p.total);
    add("Устранено по дате регистрации", p.full, p.resolved);
  }
  for (const [k, v] of byStatus) add("Статус", k, v);
  for (const [k, v] of byType) add("Тип события", k, v);
  for (const [k, v] of byZone) add("Зона", k, v);
  for (const h of hours) add("Час регистрации", h.hour, h.count);
  return rows;
}

export function summaries(items: Incident[]) {
  const hours = Array.from({ length: 24 }, (_, h) => ({
    hour: String(h).padStart(2, "0") + ":00",
    count: 0,
  }));
  for (const i of items) hours[new Date(i.time).getHours()].count++;
  const peak = Math.max(...hours.map((h) => h.count));
  const byZone = groupCount(items, "zone");
  const byType = groupCount(items, "type");
  const byStatus: [string, number][] = Object.entries(statuses).map(
    ([key, title]) => [title, items.filter((i) => i.status === key).length],
  );
  return { hours, peak, byZone, byType, byStatus };
}
