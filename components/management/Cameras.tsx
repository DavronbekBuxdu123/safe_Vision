"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Camera as CameraIcon,
  Check,
  MonitorPlay,
  Maximize2,
  Play,
  Pause,
  Pencil,
  Plus,
  Trash2,
  VideoOff,
} from "lucide-react";
import { type Camera, type Settings } from "../../lib/data";
import Scene from "../Scene";
import { Empty, Modal, Switch } from "./controls";
import type { ManagementProps as Props } from "./types";

function CameraForm({
  camera,
  cameras,
  mode,
  save,
  close,
}: {
  camera?: Camera;
  cameras: Camera[];
  mode: Settings["mode"];
  save: (name: string, zone: string, online: boolean) => void;
  close: () => void;
}) {
  const [name, setName] = useState(camera?.name ?? ""),
    [zone, setZone] = useState(camera?.zone ?? ""),
    [online, setOnline] = useState(camera?.online ?? true),
    [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !zone.trim()) {
      setError("Введите название и зону наблюдения");
      return;
    }
    if (
      cameras.some(
        (c) =>
          c.id !== camera?.id &&
          c.name.toLocaleLowerCase("ru") ===
            name.trim().toLocaleLowerCase("ru"),
      )
    ) {
      setError("Камера с таким названием уже существует");
      return;
    }
    save(
      name.trim(),
      zone.trim(),
      mode === "demo" ? online : (camera?.online ?? false),
    );
  }
  return (
    <Modal title={camera ? "Параметры камеры" : "Новая камера"} close={close}>
      <form className="sv-form" onSubmit={submit}>
        <label className="sv-field">
          Название камеры
          <input
            autoFocus
            required
            maxLength={70}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Цех № 2"
          />
        </label>
        <label className="sv-field">
          Зона наблюдения
          <input
            required
            maxLength={90}
            list="sv-zones"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            placeholder="Например, Линия упаковки"
          />
        </label>
        <datalist id="sv-zones">
          {Array.from(new Set(cameras.map((c) => c.zone))).map((z) => (
            <option key={z}>{z}</option>
          ))}
        </datalist>
        {mode === "demo" ? (
          <Switch
            checked={online}
            onChange={setOnline}
            label="Демонстрационный сигнал"
          />
        ) : (
          <p className="sv-hint">
            Название и зона будут указаны в журнале. Источник видео выберите при
            запуске мониторинга.
          </p>
        )}
        {error && (
          <p className="sv-error" role="alert">
            {error}
          </p>
        )}
        <div className="sv-form-footer">
          <button type="button" className="sv-action" onClick={close}>
            Отмена
          </button>
          <button type="submit" className="sv-action sv-blue">
            <Check size={16} />
            Сохранить
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Cameras({ store, update, toast, onCamera }: Props) {
  const canEdit = store.settings.mode !== "demo" || store.settings.role !== "manager";
  const cameras = store.cameras.filter((c) => c.mode === store.settings.mode);
  const [query, setQuery] = useState(""), [status, setStatus] = useState("all"), [layout, setLayout] = useState(10), [favorites, setFavorites] = useState<string[]>([]), [onlyFavorites, setOnlyFavorites] = useState(false);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [viewTime, setViewTime] = useState("");
  useEffect(() => { const tick = () => setViewTime(new Date().toLocaleTimeString("ru-RU")); tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer); }, []);
  const visible = cameras.filter(c => (!query || `${c.name} ${c.zone}`.toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru"))) && (status === "all" || (c.online ? "online" : "offline") === status) && (!onlyFavorites || favorites.includes(c.id)));
  const [edit, setEdit] = useState<Camera | "new" | null>(null),
    [remove, setRemove] = useState<Camera | null>(null);
  function save(name: string, zone: string, online: boolean) {
    const changed: Camera = {
      id:
        edit && edit !== "new"
          ? edit.id
          : `CAM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      name,
      zone,
      online,
      mode: store.settings.mode,
    };
    update((s) => ({
      ...s,
      cameras: s.cameras.some((c) => c.id === changed.id)
        ? s.cameras.map((c) => (c.id === changed.id ? changed : c))
        : [...s.cameras, changed],
    }));
    setEdit(null);
    toast("Параметры камеры сохранены");
  }
  return (
    <section className="sv-manage">
      <div className="sv-section-head">
        <div>
          <h2>Парк камер</h2>
          <p>
            {cameras.length} камер · В сети{" "}
            {cameras.filter((c) => c.online).length}
          </p>
        </div>
        {canEdit && <button className="sv-action sv-blue" onClick={() => setEdit("new")}>
          <Plus size={16} />
          Добавить камеру
        </button>}
      </div>
      <div className="camera-toolbar"><input aria-label="Поиск камер" placeholder="Поиск камеры или зоны" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Статус камер" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Все статусы</option><option value="online">В сети</option><option value="offline">Офлайн</option></select><button className="btn" aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(!onlyFavorites)}>★ Избранные</button><div className="camera-layout" aria-label="Камер в сетке">{[1,4,9,10].map(n=><button key={n} className={layout===n?'chosen':''} aria-pressed={layout===n} onClick={()=>setLayout(n)}>{n}</button>)}</div></div>
      {visible.length ? (
        <div className="sv-camera-grid sv-monitor-wall" data-layout={layout} style={{gridTemplateColumns:`repeat(${layout===10?5:Math.sqrt(layout)},minmax(0,1fr))`}}>
          {visible.slice(0,layout).map((c) => (
            <article key={c.id} className="sv-camera-card">
              <div className="sv-camera-image">
                {c.mode === "demo" ? (
                  activeVideo === c.id && c.id === "CAM-03" ? (
                    <video src="/scenes/industrial-test.mp4" poster="/scenes/camera-03.webp" autoPlay muted loop playsInline controls preload="none" aria-label="Демонстрационная видеозапись строительной площадки" onError={() => {setActiveVideo(null);toast("Не удалось воспроизвести видеозапись");}} />
                  ) : <Scene camera={c.id} />
                ) : <div className="sv-no-camera"><CameraIcon size={34}/><span>Источник выбирается в мониторинге</span></div>}
                <div className="sv-camera-overlay-top"><span>{c.id}</span><span className={c.online ? "sv-signal" : "sv-signal off"}><i/>{c.mode === "demo" ? c.online ? "Учебный сигнал" : "Нет сигнала" : "Локальный источник"}</span></div>
                <div className="sv-camera-overlay-bottom"><span>{c.mode === "demo" ? activeVideo === c.id ? "ВИДЕОЗАПИСЬ · ДЕМО" : "ФОТОАРХИВ · ДЕМО" : "ЛОКАЛЬНЫЙ ИСТОЧНИК"}</span><time title="Время просмотра, не время съёмки">Просмотр {viewTime}</time></div>
                {c.mode === "demo" && c.id === "CAM-03" && c.online && <button className="sv-camera-play" onClick={() => setActiveVideo(activeVideo === c.id ? null : c.id)} aria-label={activeVideo === c.id ? "Остановить видеозапись" : "Воспроизвести видеозапись"}>{activeVideo === c.id ? <Pause size={17}/> : <Play size={17}/>}</button>}
                <button className="camera-favorite" title="В избранное" aria-label={`Избранное ${c.name}`} aria-pressed={favorites.includes(c.id)} onClick={() => setFavorites(previous => previous.includes(c.id) ? previous.filter(id => id !== c.id) : [...previous, c.id])}>{favorites.includes(c.id) ? "★" : "☆"}</button>
                <button className="sv-camera-fullscreen" title="Полный экран" aria-label={`Полный экран ${c.id}`} onClick={async event => {const target = event.currentTarget.closest(".sv-camera-card");try {if(document.fullscreenElement) await document.exitFullscreen(); else await target?.requestFullscreen();}catch {toast("Полноэкранный режим недоступен");}}}><Maximize2 size={16}/></button>
              </div>
              <div className="sv-camera-body">
                <div className="sv-camera-title">
                  <h3>{c.name}</h3>
                  <span
                    className={`sv-status sv-status-${c.online ? "confirmed" : "false"}`}
                  >
                    {c.mode === "demo" ? c.online ? "Демо · доступна" : "Демо · нет сигнала" : c.online ? "В сети" : "Офлайн"}
                  </span>
                </div>
                <p>{c.zone}</p>
                <div className="sv-camera-actions">
                  <button className="sv-action" onClick={() => onCamera(c.id)}>
                    <MonitorPlay size={16} />
                    Мониторинг
                  </button>
                  {canEdit && <div>
                    <button
                      aria-label={`Изменить камеру ${c.name}`}
                      className="sv-icon-btn"
                      onClick={() => setEdit(c)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      aria-label={`Удалить камеру ${c.name}`}
                      className="sv-icon-btn"
                      onClick={() => setRemove(c)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title={cameras.length ? "Камеры не найдены" : "Камер пока нет"}>
          Добавьте первую камеру и укажите зону наблюдения.
        </Empty>
      )}
      {edit && (
        <CameraForm
          camera={edit === "new" ? undefined : edit}
          cameras={cameras}
          mode={store.settings.mode}
          save={save}
          close={() => setEdit(null)}
        />
      )}
      {remove && (
        <Modal title="Удалить камеру?" close={() => setRemove(null)}>
          <p>
            Камера «{remove.name}» будет удалена из списка. Материалы
            зарегистрированных событий останутся в журнале.
          </p>
          <div className="sv-form-footer">
            <button className="sv-action" onClick={() => setRemove(null)}>
              Отмена
            </button>
            <button
              className="sv-action sv-danger"
              onClick={() => {
                update((s) => ({
                  ...s,
                  cameras: s.cameras.filter((c) => c.id !== remove.id),
                }));
                setRemove(null);
                toast("Камера удалена");
              }}
            >
              Удалить
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
