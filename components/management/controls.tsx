"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox, X } from "lucide-react";

export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sv-dialog"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="sv-dialog-body">
        <div className="sv-dialog-heading">
          <h2>{title}</h2>
          <button
            className="sv-icon-btn"
            onClick={close}
            aria-label="Закрыть окно"
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="sv-empty">
      <Inbox size={29} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Pagination({
  page,
  count,
  size,
  onPage,
}: {
  page: number;
  count: number;
  size: number;
  onPage: (page: number) => void;
}) {
  const last = Math.max(1, Math.ceil(count / size));
  return (
    <footer className="sv-pagination">
      <span>
        {count
          ? `${(page - 1) * size + 1}–${Math.min(page * size, count)} из ${count}`
          : "Записей нет"}
      </span>
      <div>
        <button
          className="sv-icon-btn"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Предыдущая страница"
        >
          <ChevronLeft size={17} />
        </button>
        <span>
          Страница {page} из {last}
        </span>
        <button
          className="sv-icon-btn"
          onClick={() => onPage(page + 1)}
          disabled={page >= last}
          aria-label="Следующая страница"
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </footer>
  );
}

export function useObjectUrl(value?: Blob | string | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (typeof value === "string" || !value) {
      setUrl(typeof value === "string" ? value : "");
      return;
    }
    const local = URL.createObjectURL(value);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [value]);
  return url;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className="sv-switch-row">
      <span>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <span className="sv-switch">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <i />
      </span>
    </label>
  );
}

export function dateTime(ts: number | string) {
  return new Date(ts).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const percent = (value: number) => Math.round(value * 100) + " %";
