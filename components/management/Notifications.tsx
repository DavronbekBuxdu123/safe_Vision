"use client";

import { useState } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import { dateTime, Empty, Pagination } from "./controls";
import type { ManagementProps as Props } from "./types";

export default function Notices({ store, update, select, toast }: Props) {
  const [onlyUnread, setOnlyUnread] = useState(false),
    [deliveries, setDeliveries] = useState(false),
    [requestedPage, setPage] = useState(1);
  const items = store.notices
      .filter((n) => n.mode === store.settings.mode)
      .sort((a, b) => b.time - a.time),
    unread = items.filter((n) => !n.read).length;
  const telegramRows = store.incidents
    .filter((row) => row.mode === store.settings.mode && row.telegram)
    .sort((a, b) => (b.telegram?.time ?? 0) - (a.telegram?.time ?? 0));
  const filtered = onlyUnread ? items.filter((n) => !n.read) : items,
    size = 10;
  const count = deliveries ? telegramRows.length : filtered.length;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(count / size)));
  function mark(id?: string) {
    update((s) => ({
      ...s,
      notices: s.notices.map((n) =>
        n.mode === s.settings.mode && (!id || id === n.id)
          ? { ...n, read: true }
          : n,
      ),
    }));
  }
  return (
    <section className="sv-manage">
      <div className="sv-section-head">
        <div>
          <h2>Центр уведомлений</h2>
          <p>История событий и уведомления специалисту</p>
        </div>
        <button
          className="sv-action"
          disabled={!unread}
          onClick={() => {
            mark();
            toast("Все уведомления прочитаны");
          }}
        >
          <CheckCheck size={16} />
          Прочитать все
        </button>
      </div>
      <div className="sv-surface">
        <div className="sv-tabs">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              aria-pressed={!deliveries && onlyUnread === value}
              className={
                !deliveries && onlyUnread === value ? "sv-selected" : ""
              }
              onClick={() => {
                setDeliveries(false);
                setOnlyUnread(value);
                setPage(1);
              }}
            >
              {value ? "Непрочитанные" : "Все уведомления"}{" "}
              <span>{value ? unread : items.length}</span>
            </button>
          ))}
          {store.settings.mode === "live" && (
            <button
              className={deliveries ? "sv-selected" : ""}
              aria-pressed={deliveries}
              onClick={() => {
                setDeliveries(true);
                setPage(1);
              }}
            >
              Telegram <span>{telegramRows.length}</span>
            </button>
          )}
        </div>
        {deliveries ? (
          telegramRows.length ? (
            <ul className="sv-notices">
              {telegramRows.slice((page - 1) * size, page * size).map((row) => (
                <li key={row.id}>
                  <div className="sv-notice-icon">
                    <Bell size={18} />
                  </div>
                  <div>
                    <strong>
                      {row.telegram?.state === "sent"
                        ? "Доставлено в Telegram"
                        : "Сбой доставки"}{" "}
                      · {row.zone}
                    </strong>
                    <small>
                      {dateTime(row.telegram?.time ?? row.time)}
                      {row.telegram?.error && " · " + row.telegram.error}
                    </small>
                    <button
                      className="sv-text-btn"
                      onClick={() => select(row.id)}
                    >
                      Открыть событие
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Отправок пока нет">
              История пополнится при отправке оповещения о событии.
            </Empty>
          )
        ) : filtered.length ? (
          <ul className="sv-notices">
            {filtered.slice((page - 1) * size, page * size).map((n) => (
              <li key={n.id} className={n.read ? "" : "sv-unread"}>
                <div className="sv-notice-icon">
                  <Bell size={18} />
                </div>
                <div>
                  <strong>{n.text}</strong>
                  <small>{dateTime(n.time)}</small>
                  {store.incidents.some(
                    (x) => x.id === n.incidentId && x.mode === n.mode,
                  ) && (
                    <button
                      className="sv-text-btn"
                      onClick={() => {
                        mark(n.id);
                        select(n.incidentId);
                      }}
                    >
                      Открыть событие
                    </button>
                  )}
                </div>
                {!n.read && (
                  <button
                    aria-label="Отметить как прочитанное"
                    title="Отметить как прочитанное"
                    className="sv-icon-btn"
                    onClick={() => mark(n.id)}
                  >
                    <Check size={17} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            title={
              onlyUnread ? "Все уведомления прочитаны" : "Уведомлений пока нет"
            }
          />
        )}
        <Pagination page={page} count={count} size={size} onPage={setPage} />
      </div>
    </section>
  );
}
