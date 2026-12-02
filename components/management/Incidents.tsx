"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  CircleCheck,
  Download,
  FileImage,
  FileVideo,
  Search,
} from "lucide-react";
import {
  exportCsv,
  reviewIncident,
  type Incident,
  type Status,
} from "../../lib/data";
import Scene from "../Scene";
import {
  dateTime,
  Empty,
  Modal,
  Pagination,
  percent,
  useObjectUrl,
} from "./controls";
import type { ManagementProps as Props } from "./types";

const statuses: Record<Status, string> = {
  pending: "На проверке",
  confirmed: "Подтверждено",
  false: "Ложное срабатывание",
  resolved: "Закрыто",
};
const statusTag = (status: Status) => (
  <span className={`sv-status sv-status-${status}`}>{statuses[status]}</span>
);
const newest = (a: Incident, b: Incident) => b.time - a.time;

function IncidentDetails({
  incident,
  store,
  update,
  select,
  toast,
}: Pick<Props, "store" | "update" | "select" | "toast"> & { incident: Incident }) {
  const [note, setNote] = useState(incident.note);
  const clip = useObjectUrl(incident.video);
  function review(status: Status) {
    update((s) => reviewIncident(s, incident.id, status, note.trim()));
    toast(statuses[status]);
  }
  return (
    <Modal title="Карточка нарушения" close={() => select(null)}>
      <div className="sv-detail-title">
        <span className="sv-id">{incident.id}</span>
        {statusTag(incident.status)}
        {incident.mode === "demo" && (
          <span className="sv-demo-label">Демоданные</span>
        )}
      </div>
      <h3>{incident.type}</h3>
      <div className="sv-evidence">
        {incident.photo ? (
          <img src={incident.photo} alt={incident.mode === "demo" ? "Иллюстративное фото площадки, учебное событие" : "Кадр зафиксированного события"} />
        ) : incident.mode === "demo" ? (
          <Scene camera={incident.camera} alert />
        ) : (
          <Empty title="Фотография недоступна" />
        )}
      </div>
      {incident.mode === "demo" && <p className="sv-demo-evidence-note">Иллюстративное фото площадки · не является результатом ИИ или доказательством нарушения.</p>}
      <dl className="sv-meta">
        {[
          ["Время", dateTime(incident.time)],
          ["Камера", incident.camera],
          ["Зона", incident.zone],
          ["Уверенность модели", percent(incident.confidence)],
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {(clip || incident.photo) && (
        <div className="sv-evidence-downloads">
          {incident.photo && (
            <a
              className="sv-action"
              href={incident.photo}
              download={`${incident.id}-кадр.${incident.photo.startsWith("data:image/png") ? "png" : "jpg"}`}
            >
              <FileImage size={16} />
              Скачать кадр
            </a>
          )}
          {clip && (
            <a
              className="sv-action"
              href={clip}
              download={`${incident.id}.${incident.video?.type.includes("mp4") ? "mp4" : "webm"}`}
            >
              <FileVideo size={16} />
              Скачать видео
            </a>
          )}
        </div>
      )}
      {clip && <video className="sv-clip" src={clip} controls playsInline />}
      <label className="sv-field">Ответственный специалист<select value={incident.assignee || "Специалист ОТ"} disabled={incident.mode === "demo" && store.settings.role === "manager"} onChange={event=>update(s=>({...s,incidents:s.incidents.map(i=>i.id===incident.id?{...i,assignee:event.target.value}:i)}))}><option>Специалист ОТ</option><option>Дежурный специалист</option><option>Руководитель смены</option></select></label>
      {incident.history?.length ? <div className="sv-review-history"><strong>История проверки</strong>{incident.history.map((entry,index)=><p key={index}>{dateTime(entry.time)} · {statuses[entry.status]}{entry.note ? ` · ${entry.note}` : ""}</p>)}</div> : null}
      <label className="sv-field">
        Комментарий специалиста
        <textarea
          value={note}
          maxLength={1000}
          rows={2}
          placeholder="Результат проверки"
          onChange={(event) => setNote(event.target.value)}
          readOnly={
            incident.status === "resolved" || incident.status === "false"
          }
        />
      </label>
      <div className="sv-form-footer">
        {!(incident.mode === "demo" && store.settings.role === "manager") && incident.status === "pending" && (
          <>
            <button className="sv-action" onClick={() => review("false")}>
              Ложное срабатывание
            </button>
            <button
              className="sv-action sv-blue"
              onClick={() => review("confirmed")}
            >
              <Check size={16} />
              Подтвердить
            </button>
          </>
        )}
        {!(incident.mode === "demo" && store.settings.role === "manager") && incident.status === "confirmed" && (
          <button
            className="sv-action sv-blue"
            onClick={() => review("resolved")}
          >
            <CircleCheck size={16} />
            Закрыть нарушение
          </button>
        )}
        {(incident.status === "resolved" || incident.status === "false") && (
          <button className="sv-action" onClick={() => select(null)}>
            Готово
          </button>
        )}
      </div>
    </Modal>
  );
}

export default function IncidentList({
  store,
  select,
  selected,
  update,
  toast,
}: Props) {
  const items = useMemo(
    () => store.incidents.filter((x) => x.mode === store.settings.mode),
    [store.incidents, store.settings.mode],
  );
  const [text, setText] = useState(""),
    [status, setStatus] = useState(""),
    [camera, setCamera] = useState(""),
    [type, setType] = useState(""),
    [order, setOrder] = useState("new"),
    [requestedPage, setPage] = useState(1);
  const cameras = Array.from(new Set(items.map((x) => x.camera))).sort(),
    types = Array.from(new Set(items.map((x) => x.type))).sort();
  const results = useMemo(
    () =>
      items
        .filter(
          (x) =>
            (!status || x.status === status) &&
            (!camera || x.camera === camera) &&
            (!type || x.type === type) &&
            [x.id, x.type, x.zone, x.camera, x.note]
              .join(" ")
              .toLocaleLowerCase("ru")
              .includes(text.trim().toLocaleLowerCase("ru")),
        )
        .sort(
          order === "new"
            ? newest
            : order === "old"
              ? (a, b) => a.time - b.time
              : (a, b) => b.confidence - a.confidence,
        ),
    [items, text, status, camera, type, order],
  );
  const size = 8,
    page = Math.min(
      requestedPage,
      Math.max(1, Math.ceil(results.length / size)),
    );
  const selectedIncident = items.find((x) => x.id === selected);
  function csv() {
    exportCsv("SafeVision-нарушения.csv", [
      [
        "Номер",
        "Дата",
        "Камера",
        "Зона",
        "Событие",
        "Уверенность",
        "Статус",
        "Комментарий",
        "Режим",
      ],
      ...results.map((x) => [
        x.id,
        dateTime(x.time),
        x.camera,
        x.zone,
        x.type,
        percent(x.confidence),
        statuses[x.status],
        x.note,
        x.mode === "demo" ? "Демонстрация" : "Мониторинг",
      ]),
    ]);
    toast("Журнал экспортирован");
  }
  return (
    <section className="sv-manage">
      <div className="sv-section-head">
        <div>
          <h2>Журнал нарушений</h2>
          <p>Проверка событий и работа с доказательствами</p>
        </div>
        <button className="sv-action" onClick={csv} disabled={!results.length}>
          <Download size={16} />
          Экспорт CSV
        </button>
      </div>
      <div className="sv-surface">
        <div className="sv-management-filters">
          <label className="sv-search">
            <Search size={16} />
            <input
              aria-label="Поиск по журналу"
              value={text}
              placeholder="Номер, камера или зона"
              onChange={(e) => {
                setText(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Статус"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все статусы</option>
            {Object.entries(statuses).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Камера"
            value={camera}
            onChange={(e) => {
              setCamera(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все камеры</option>
            {cameras.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Тип нарушения"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все типы</option>
            {types.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Порядок сортировки"
            value={order}
            onChange={(e) => {
              setOrder(e.target.value);
              setPage(1);
            }}
          >
            <option value="new">Сначала новые</option>
            <option value="old">Сначала ранние</option>
            <option value="confidence">По уверенности</option>
          </select>
        </div>
        {results.length ? (
          <div className="sv-table-scroll">
            <table className="sv-table">
              <thead>
                <tr>
                  {[
                    "Событие",
                    "Дата и время",
                    "Камера и зона",
                    "Уверенность",
                    "Статус",
                    "",
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.slice((page - 1) * size, page * size).map((x) => (
                  <tr key={x.id}>
                    <td>
                      <button
                        className="sv-cell-link"
                        onClick={() => select(x.id)}
                      >
                        <strong>{x.type}</strong>
                        <small>{x.id}</small>
                      </button>
                    </td>
                    <td>{dateTime(x.time)}</td>
                    <td>
                      <strong>{x.camera}</strong>
                      <small>{x.zone}</small>
                    </td>
                    <td>{percent(x.confidence)}</td>
                    <td>{statusTag(x.status)}</td>
                    <td>
                      <button
                        className="sv-icon-btn"
                        onClick={() => select(x.id)}
                        aria-label={`Открыть ${x.id}`}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={items.length ? "Ничего не найдено" : "Журнал пока пуст"}
          >
            {items.length
              ? "Измените поисковый запрос или фильтры."
              : "Здесь появятся события, зафиксированные при мониторинге."}
          </Empty>
        )}
        <Pagination
          page={page}
          count={results.length}
          size={size}
          onPage={setPage}
        />
      </div>
      {selectedIncident && (
        <IncidentDetails
          key={selectedIncident.id}
          incident={selectedIncident}
          store={store}
          select={select}
          update={update}
          toast={toast}
        />
      )}
    </section>
  );
}
