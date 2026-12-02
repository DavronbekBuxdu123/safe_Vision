"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Bell,
  Camera as CameraIcon,
  Check,
  ChevronRight,
  Settings2,
  ShieldAlert,
} from "lucide-react";
import { prune, seedStore, type Settings } from "../../lib/data";
import { exportArchive, importArchive } from "../../lib/archive";

import { Modal, Switch, percent } from "./controls";
import type { ManagementProps as Props } from "./types";

type SettingsSection = "monitor" | "alerts" | "app";
export default function Preferences({
  store,
  update,
  toast,
  accessKey,
  setAccessKey,
  onCamera,
}: Props) {
  const archiveInput=useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<SettingsSection>("monitor"),
    [draft, setDraft] = useState(store.settings),
    [key, setKey] = useState(accessKey),
    [error, setError] = useState(""),
    [retentionConfirm, setRetentionConfirm] = useState(false), [demoConfirm,setDemoConfirm]=useState(false);
  const [telegramServer, setTelegramServer] = useState(true);
  useEffect(() => {
    let mounted = true;
    fetch("/deployment.json")
      .then((r) => r.json())
      .then((data) => {
        if (mounted) setTelegramServer(data.telegramServer !== false);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  const cameras = store.cameras.filter((x) => x.mode === store.settings.mode);
  function setting<K extends keyof Settings>(k: K, v: Settings[K]) {
    setDraft((s) => ({ ...s, [k]: v }));
    setError("");
  }
  function apply() {
    setAccessKey(key.trim());
    update((s) => prune({ ...s, settings: { ...draft } }));
    setRetentionConfirm(false);
    toast("Настройки сохранены");
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (
      !Number.isFinite(draft.threshold) ||
      draft.threshold < 0.1 ||
      draft.threshold > 0.99 ||
      !Number.isInteger(draft.interval) ||
      draft.interval < 100 ||
      draft.interval > 10000 ||
      !Number.isInteger(draft.cooldown) ||
      draft.cooldown < 1 ||
      draft.cooldown > 3600 ||
      !Number.isInteger(draft.retention) ||
      draft.retention < 1 ||
      draft.retention > 365
    ) {
      setError("Проверьте диапазоны параметров анализа и хранения");
      return;
    }
    if (draft.telegram && key.trim().length < 24) {
      setTab("alerts");
      setError("Введите ключ оператора длиной не менее 24 символов");
      return;
    }
    if (
      draft.retention < store.settings.retention &&
      store.incidents.some(
        (x) => Date.now() - x.time > draft.retention * 86400000,
      )
    ) {
      setRetentionConfirm(true);
      return;
    }
    apply();
  }
  return (
    <section className="sv-manage">
      <div className="sv-section-head">
        <div>
          <h2>Параметры платформы</h2>
          <p>Анализ, оповещения и рабочее пространство</p>
        </div>
      </div>
      <div className="sv-surface">
        <div className="sv-tabs">
          {(
            [
              ["monitor", "Мониторинг"],
              ["alerts", "Уведомления"],
              ["app", "Приложение"],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              className={tab === v ? "sv-selected" : ""}
              aria-pressed={tab === v}
              onClick={() => setTab(v)}
            >
              {t}
            </button>
          ))}
        </div>
        <form className="sv-settings-form" onSubmit={submit}>
          {tab === "monitor" && (
            <>
              <div className="sv-group-heading">
                <ShieldAlert size={19} />
                <h3>Параметры распознавания</h3>
              </div>
              <label className="sv-field">
                Порог уверенности · {percent(draft.threshold)}
                <input
                  type="range"
                  min={10}
                  max={99}
                  step={1}
                  value={Math.round(draft.threshold * 100)}
                  onChange={(e) =>
                    setting("threshold", Number(e.target.value) / 100)
                  }
                />
                <small>Минимальная уверенность для учёта обнаружения</small>
              </label>
              <div className="sv-input-pair">
                <label className="sv-field">
                  Интервал анализа, мс
                  <input
                    required
                    type="number"
                    min={100}
                    max={10000}
                    value={draft.interval || ""}
                    onChange={(e) =>
                      setting("interval", Number(e.target.value))
                    }
                  />
                </label>
                <label className="sv-field">
                  Пауза между событиями, с
                  <input
                    required
                    type="number"
                    min={1}
                    max={3600}
                    value={draft.cooldown || ""}
                    onChange={(e) =>
                      setting("cooldown", Number(e.target.value))
                    }
                  />
                </label>
              </div>
              <div className="sv-group-heading">
                <CameraIcon size={19} />
                <h3>Камеры и зоны</h3>
              </div>
              {cameras.length ? (
                cameras.map((c) => (
                  <button
                    type="button"
                    className="sv-camera-setting"
                    key={c.id}
                    onClick={() => onCamera(c.id)}
                  >
                    <span>
                      <strong>{c.name}</strong>
                      <small>{c.zone}</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))
              ) : (
                <p className="sv-hint">
                  Сначала добавьте камеру в разделе «Камеры».
                </p>
              )}
            </>
          )}
          {tab === "alerts" && (
            <>
              <div className="sv-group-heading">
                <Bell size={19} />
                <h3>Правила оповещений</h3>
              </div>
              <Switch
                checked={draft.notify}
                onChange={(v) => setting("notify", v)}
                label="Внутренние уведомления"
                description="Добавлять запись в центр уведомлений при обнаружении события"
              />
              <Switch
                disabled={!telegramServer}
                checked={draft.telegram && telegramServer}
                onChange={(v) => setting("telegram", v)}
                label="Отправлять в Telegram"
                description="Только для событий рабочего режима"
              />
              {!telegramServer && (
                <p className="muted">
                  Отправка в Telegram доступна в серверной сборке. В этом стенде
                  работают внутренние уведомления.
                </p>
              )}
              {draft.telegram && telegramServer && (
                <>
                  <label className="sv-field">
                    Ключ доступа оператора
                    <input
                      type="password"
                      autoComplete="off"
                      maxLength={512}
                      value={key}
                      onChange={(e) => setKey(e.target.value)}
                      placeholder="Введите ключ оператора"
                    />
                    <small>
                      Ключ действует в этой вкладке. Токен бота и чат
                      назначаются на сервере.
                    </small>
                  </label>
                  <Switch
                    checked={draft.attachPhoto}
                    onChange={(v) => setting("attachPhoto", v)}
                    label="Прикладывать кадр"
                    description="Разрешаю передачу кадра в настроенный чат Telegram"
                  />
                </>
              )}
            </>
          )}
          {tab === "app" && (
            <>
              <div className="sv-group-heading">
                <Settings2 size={19} />
                <h3>Рабочее пространство</h3>
              </div>
              <label className="sv-field">
                Тема интерфейса
                <select
                  value={draft.theme}
                  onChange={(e) =>
                    setting("theme", e.target.value as Settings["theme"])
                  }
                >
                  <option value="light">Светлая</option>
                  <option value="dark">Тёмная</option>
                  <option value="system">Системная</option>
                </select>
              </label>
              <label className="sv-field">
                Режим работы
                <select
                  value={draft.mode}
                  onChange={(e) =>
                    setting("mode", e.target.value as Settings["mode"])
                  }
                >
                  <option value="demo">Демонстрационный стенд</option>
                  <option value="live">Рабочий мониторинг</option>
                </select>
              </label>
              <label className="sv-field">
                Срок хранения, дней
                <input
                  type="number"
                  required
                  min={1}
                  max={365}
                  value={draft.retention || ""}
                  onChange={(e) => setting("retention", Number(e.target.value))}
                />
                <small>
                  Записи и доказательства старше указанного срока удаляются.
                </small>
              </label>
            </>
          )}
          {tab === "app" && <div className="sv-reset-demo"><strong>Резервная копия</strong><p>Экспорт камер, событий, доказательств и уведомлений в JSON. Импорт заменяет локальный журнал после проверки файла.</p><div className="row"><button type="button" className="sv-action" onClick={()=>void exportArchive(store).catch(e=>toast(e.message))}>Экспортировать архив</button><button type="button" className="sv-action" onClick={()=>archiveInput.current?.click()}>Импортировать архив</button><input ref={archiveInput} type="file" accept="application/json,.json" hidden onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const archive=await importArchive(file);if(confirm(`Заменить локальные данные? Камер: ${archive.cameras.length}, событий: ${archive.incidents.length}.`)){update(s=>({...s,...archive}));toast('Архив импортирован')}}catch(error){toast(error instanceof Error?error.message:'Ошибка импорта')}}}/></div></div>}
          {tab === "app" && <div className="sv-reset-demo"><strong>Учебные данные</strong><p>Повторно создаёт демонстрационные камеры, события и уведомления. Рабочие события остаются в журнале.</p><button type="button" className="sv-action" onClick={()=>setDemoConfirm(true)}>Сбросить демоданные</button></div>}
          {error && (
            <div role="alert" className="sv-error">
              {error}
            </div>
          )}
          <div className="sv-form-footer">
            <button type="submit" className="sv-action sv-blue">
              <Check size={16} />
              Сохранить настройки
            </button>
          </div>
        </form>
      </div>
      {demoConfirm && <Modal title="Сбросить учебный стенд?" close={()=>setDemoConfirm(false)}><p>Все изменения учебных событий и камер будут заменены новым демонстрационным набором.</p><div className="sv-form-footer"><button className="sv-action" onClick={()=>setDemoConfirm(false)}>Отмена</button><button className="sv-action sv-danger" onClick={()=>{const demo=seedStore();update(s=>({...s,incidents:[...s.incidents.filter(i=>i.mode==='live'),...demo.incidents],cameras:[...s.cameras.filter(c=>c.mode==='live'),...demo.cameras.filter(c=>c.mode==='demo')],notices:[...s.notices.filter(n=>n.mode==='live'),...demo.notices]}));setDemoConfirm(false);toast('Учебный стенд обновлён')}}>Сбросить</button></div></Modal>}
      {retentionConfirm && (
        <Modal
          title="Сократить срок хранения?"
          close={() => setRetentionConfirm(false)}
        >
          <p>
            События и материалы старше {draft.retention} дн. будут удалены из
            локального хранилища.
          </p>
          <div className="sv-form-footer">
            <button
              className="sv-action"
              onClick={() => setRetentionConfirm(false)}
            >
              Отмена
            </button>
            <button className="sv-action sv-danger" onClick={apply}>
              Применить срок
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
