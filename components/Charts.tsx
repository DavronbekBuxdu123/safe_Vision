"use client";

import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarDays,
  ChevronDown,
  Download,
  MapPin,
  Timer,
  ListFilter,
  CircleCheck,
} from "lucide-react";
import { exportCsv, type Incident } from "../lib/data";
import {
  buildSeries,
  dateKey,
  fmt,
  inSpan,
  localMidnight,
  number,
  plusDays,
  recent,
  reportRows,
  summaries,
  type Point,
} from "../lib/analytics";
import "./charts.css";

type Props = { incidents: Incident[] };
const tick = { fill: "var(--sv-plot-muted)", fontSize: 11 };
const tip = {
  border: "1px solid var(--sv-plot-line)",
  borderRadius: 12,
  background: "var(--sv-plot-paper)",
  color: "var(--sv-plot-ink)",
  boxShadow: "0 6px 25px #0f274815",
  fontSize: 13,
};

function Plot({ data }: { data: Point[] }) {
  const id = "sv" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <>
      <div className="sv-plot-legend">
        <span>
          <i />
          Все события
        </span>
        <span>
          <i />
          Из них устранено
        </span>
      </div>
      <div
        className="sv-trend-plot"
        role="img"
        aria-label={`Динамика за период: ${data.reduce((sum, p) => sum + p.total, 0)} событий, из них устранено ${data.reduce((sum, p) => sum + p.resolved, 0)}`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={data}
            margin={{ left: 0, right: 12, top: 10, bottom: 0 }}
          >
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#3169ed" stopOpacity={0.24} />
                <stop offset="100%" stopColor="#3169ed" stopOpacity={0.018} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--sv-plot-line)"
              strokeDasharray="3 5"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={9}
              minTickGap={23}
              tick={tick}
              interval="preserveStartEnd"
            />
            <YAxis
              width={30}
              tickLine={false}
              axisLine={false}
              tick={tick}
              allowDecimals={false}
              tickCount={5}
              domain={[0, (max: number) => Math.max(max, 1)]}
            />
            <Tooltip
              contentStyle={tip}
              cursor={{ stroke: "#7c99de", strokeDasharray: "3 4" }}
            />
            <Area
              dataKey="total"
              name="Все события"
              type="monotone"
              stroke="#3268ed"
              fill={`url(#${id})`}
              strokeWidth={2.7}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
            <Area
              dataKey="resolved"
              name="Из них устранено"
              type="monotone"
              stroke="#14a78e"
              fill="transparent"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="sv-screenreader">
        <table>
          <caption>Динамика событий по времени регистрации</caption>
          <thead>
            <tr>
              <th>Период</th>
              <th>Все события</th>
              <th>Из них устранено</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.full}>
                <th scope="row">{p.full}</th>
                <td>{p.total}</td>
                <td>{p.resolved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Trend({ incidents }: Props) {
  const [days, setDays] = useState(7);
  const span = recent(days);
  const data = buildSeries(incidents, span);
  return (
    <section className="sv-chart-card sv-trend">
      <div className="sv-chart-head">
        <div>
          <h2>Динамика событий</h2>
          <p>Регистрация и устранение нарушений</p>
        </div>
        <label className="sv-span-select">
          <CalendarDays size={14} />
          <select
            aria-label="Период графика"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>7 дней</option>
            <option value={14}>14 дней</option>
            <option value={30}>30 дней</option>
          </select>
          <ChevronDown size={13} />
        </label>
      </div>
      <Plot data={data} />
    </section>
  );
}

function Ranking({
  title,
  icon,
  rows,
  color,
}: {
  title: string;
  icon: React.ReactNode;
  rows: [string, number][];
  color: string;
}) {
  const max = rows.reduce((value, [, count]) => Math.max(value, count), 0);
  return (
    <section className="sv-chart-card">
      <div className="sv-chart-head">
        <h2>{title}</h2>
        <span className="sv-chart-icon">{icon}</span>
      </div>
      {rows.length ? (
        <ul className="sv-ranks">
          {rows.map(([name, count]) => (
            <li key={name}>
              <div>
                <span>{name}</span>
                <b>{number.format(count)}</b>
              </div>
              <div className="sv-track">
                <i
                  style={{
                    width: (100 * count) / max + "%",
                    background: color,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sv-plot-empty">За этот период событий нет.</p>
      )}
    </section>
  );
}

export function Analytics({ incidents }: Props) {
  const [period, setPeriod] = useState<number | "custom">(7);
  const [from, setFrom] = useState(() => dateKey(recent(7).start));
  const [until, setUntil] = useState(() => dateKey(localMidnight(new Date())));
  const [zone, setZone] = useState("");
  const span =
    period === "custom"
      ? {
          start: new Date(from + "T00:00:00"),
          end: plusDays(new Date(until + "T00:00:00"), 1),
        }
      : recent(period);
  const valid =
    isFinite(span.start.getTime()) &&
    isFinite(span.end.getTime()) &&
    span.start < span.end;
  const zones = [...new Set(incidents.map((i) => i.zone))].sort();
  const items = valid
    ? inSpan(incidents, span).filter((i) => !zone || zone === i.zone)
    : [];
  const series = valid ? buildSeries(items, span) : [];
  const { hours, peak, byZone, byType, byStatus } = summaries(items);
  function download() {
    const rows = reportRows(incidents, span, zone);
    exportCsv(
      `SafeVision-отчёт-${dateKey(span.start)}-${dateKey(plusDays(span.end, -1))}.csv`,
      rows,
    );
  }
  return (
    <div className="sv-analytics">
      <div className="sv-filters">
        <div className="sv-segments" aria-label="Период отчёта">
          {(
            [
              [1, "День"],
              [7, "Неделя"],
              [30, "Месяц"],
              ["custom", "Период"],
            ] as const
          ).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={period === id}
              onClick={() => setPeriod(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="sv-span-select">
          <MapPin size={15} />
          <select
            value={zone}
            aria-label="Зона мониторинга"
            onChange={(e) => setZone(e.target.value)}
          >
            <option value="">Все зоны</option>
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
          <ChevronDown size={13} />
        </label>
        <button className="sv-export" onClick={download} disabled={!valid}>
          <Download size={15} /> Скачать отчёт
        </button>
      </div>
      {period === "custom" && (
        <div className="sv-date-fields">
          <label>
            С{" "}
            <input
              type="date"
              value={from}
              max={until || undefined}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            По{" "}
            <input
              type="date"
              value={until}
              min={from || undefined}
              onChange={(e) => setUntil(e.target.value)}
            />
          </label>
        </div>
      )}
      {!valid ? (
        <p className="sv-chart-card" role="alert">
          Укажите начальную и конечную даты периода в хронологическом порядке.
        </p>
      ) : (
        <>
          <section className="sv-chart-card">
            <div className="sv-chart-head">
              <div>
                <h2>Динамика событий</h2>
                <p>
                  {fmt.format(span.start)} —{" "}
                  {fmt.format(plusDays(span.end, -1))} · {zone || "Все зоны"}
                </p>
              </div>
              <b className="sv-total">
                {number.format(items.length)} <small>всего</small>
              </b>
            </div>
            <Plot data={series} />
          </section>
          <div className="sv-report-grid">
            <Ranking
              title="События по зонам"
              icon={<MapPin size={17} />}
              rows={byZone}
              color="#4779f2"
            />
            <Ranking
              title="Результаты проверки"
              icon={<CircleCheck size={17} />}
              rows={items.length ? byStatus : []}
              color="#24a993"
            />
            <section className="sv-chart-card">
              <div className="sv-chart-head">
                <div>
                  <h2>Часы регистрации</h2>
                  <p>
                    {peak
                      ? `Пик событий — ${hours.find((h) => h.count === peak)?.hour}`
                      : "За этот период событий нет."}
                  </p>
                </div>
                <span className="sv-chart-icon">
                  <Timer size={17} />
                </span>
              </div>
              <div className="sv-hour-plot">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={hours}
                    margin={{ left: 0, right: 9, top: 15, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--sv-plot-line)"
                      strokeDasharray="3 5"
                    />
                    <XAxis
                      dataKey="hour"
                      tick={tick}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={12}
                    />
                    <YAxis
                      tick={tick}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                      width={26}
                      domain={[0, Math.max(1, peak)]}
                    />
                    <Tooltip
                      contentStyle={tip}
                      cursor={{ fill: "#7999ed18" }}
                    />
                    <Bar
                      dataKey="count"
                      name="События"
                      radius={[4, 4, 0, 0]}
                      fill="#4779f2"
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <Ranking
              title="Типы событий"
              icon={<ListFilter size={17} />}
              rows={byType}
              color="#6994dc"
            />
          </div>
        </>
      )}
    </div>
  );
}
