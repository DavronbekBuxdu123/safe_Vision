"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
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
  save: (name: string, zone: string, online: boolean, deviceId?: string) => void;
  close: () => void;
}) {
  const [name, setName] = useState(camera?.name ?? ""),
    [zone, setZone] = useState(camera?.zone ?? ""),
    [online, setOnline] = useState(camera?.online ?? true),
    [error, setError] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(camera?.deviceId ?? "");
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    let mounted = true;
    const refresh = () => void navigator.mediaDevices.enumerateDevices().then(items => {
      if (mounted) setDevices(items.filter(item => item.kind === "videoinput"));
    }).catch(() => {});
    refresh();
    navigator.mediaDevices.addEventListener?.("devicechange", refresh);
    return () => { mounted = false; navigator.mediaDevices.removeEventListener?.("devicechange", refresh); };
  }, []);
  async function authorize() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error("Требуется HTTPS или localhost");
      const stream = await navigator.mediaDevices.getUserMedia({video:true,audio:false});
      stream.getTracks().forEach(track => track.stop());
      setDevices((await navigator.mediaDevices.enumerateDevices()).filter(item => item.kind === "videoinput"));
      setError("");
    } catch { setError("Не удалось получить доступ к камерам. Проверьте разрешение браузера и подключение устройства."); }
  }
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
      mode === "demo" ? online : false,
      mode === "live" ? deviceId : undefined,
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
          <div className="sv-field">
            <label htmlFor="registered-device">Зарегистрированное видеоустройство</label>
            <select id="registered-device" value={deviceId} onChange={e => setDeviceId(e.target.value)}>
              <option value="">Камера по умолчанию</option>
              {deviceId && !devices.some(d => d.deviceId === deviceId) && <option value={deviceId}>Ранее выбранная камера · сейчас недоступна</option>}
              {devices.map((d,i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Видеоустройство ${i+1}`}</option>)}
            </select>
            <button type="button" className="sv-action" onClick={authorize}>Разрешить доступ и обновить список</button>
            <small>Телефон с DroidCam появится как виртуальная веб-камера. Соединение запускается только вручную.</small>
          </div>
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

function LiveTile({camera, onStatus}:{camera:Camera;onStatus:(id:string,connected:boolean)=>void}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state,setState] = useState<"idle"|"connecting"|"live"|"error">("idle");
  const [message,setMessage] = useState("");
  const [fps,setFps] = useState(0);
  const current = useRef(0);
  const close = () => {
    current.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) { video.current.pause(); video.current.srcObject = null; }
    setState("idle"); setFps(0); onStatus(camera.id,false);
  };
  const statusRef = useRef(onStatus); statusRef.current = onStatus;
  useEffect(() => () => {
    current.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    statusRef.current(camera.id,false);
  }, [camera.id]);
  async function connect() {
    close();
    const attempt = ++current.current;
    setState("connecting");setMessage("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error("Камера доступна только через HTTPS или localhost");
      const opened = await navigator.mediaDevices.getUserMedia({ video:{...(camera.deviceId?{deviceId:{exact:camera.deviceId}}:{}),width:{ideal:640},height:{ideal:360},frameRate:{ideal:15,max:20}},audio:false });
      if (attempt !== current.current) {opened.getTracks().forEach(track=>track.stop());return;}
      stream.current = opened;
      const el = video.current;
      if (!el) { close(); return; }
      el.srcObject = opened;
      await el.play();
      if (attempt !== current.current) return;
      setState("live");onStatus(camera.id,true);
      opened.getVideoTracks()[0]?.addEventListener("ended",()=>{if(attempt===current.current){close();setMessage("Устройство отключено");}}, {once:true});
      if (el.requestVideoFrameCallback) {
        let last = 0, count = 0;
        const measure = (now:number) => {
          if (attempt !== current.current) return;
          count++;
          if (now-last >= 1000) {setFps(Math.round(count*1000/(now-last)));last=now;count=0;}
          el.requestVideoFrameCallback(measure);
        };
        el.requestVideoFrameCallback(measure);
      }
    } catch (e) {
      if (attempt !== current.current) return;
      close();setState("error");setMessage(e instanceof Error && e.name === "NotAllowedError" ? "Доступ к камере запрещён" : "Камера недоступна. Проверьте DroidCam и разрешения браузера.");
    }
  }
  return <>
    <video ref={video} muted playsInline aria-label={`Живой сигнал · ${camera.name}`} style={{display:state==="live"?"block":"none"}}/>
    {state!=="live" && <div className="sv-no-camera"><CameraIcon size={34}/><span>{state==="connecting"?"Подключение…":message||"Локальная камера · отключена"}</span></div>}
    <div className="sv-live-controls"><button className="sv-action" disabled={state==="connecting"} onClick={state==="live"?close:connect}>{state==="live"?"Отключить":state==="error"?"Переподключить":"Подключить LIVE"}</button>{state==="live"&&<small>{fps?`${fps} FPS`:"FPS: измерение"} · задержка передачи: нет данных</small>}</div>
  </>;
}

export default function Cameras({ store, update, toast, onCamera }: Props) {
  const canEdit = store.settings.mode !== "demo" || store.settings.role !== "manager";
  const cameras = store.settings.mode === "live"
    ? [...store.cameras.filter(c => c.mode === "live"), ...store.cameras.filter(c => c.mode === "demo")]
    : store.cameras.filter(c => c.mode === "demo");
  const [query, setQuery] = useState(""), [status, setStatus] = useState("all"), [layout, setLayout] = useState(10), [favorites, setFavorites] = useState<string[]>([]), [onlyFavorites, setOnlyFavorites] = useState(false);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [connected, setConnected] = useState<string[]>([]);
  const onLiveStatus = (id:string, live:boolean) => setConnected(prev => live ? prev.includes(id)?prev:[...prev,id] : prev.filter(item=>item!==id));
  const [viewTime, setViewTime] = useState("");
  useEffect(() => { const tick = () => setViewTime(new Date().toLocaleTimeString("ru-RU")); tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer); }, []);
  const visible = cameras.filter(c => (!query || `${c.name} ${c.zone}`.toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru"))) && (status === "all" || ((c.mode === "demo" ? c.online : connected.includes(c.id)) ? "online" : "offline") === status) && (!onlyFavorites || favorites.includes(c.id)));
  const [edit, setEdit] = useState<Camera | "new" | null>(null),
    [remove, setRemove] = useState<Camera | null>(null);
  function save(name: string, zone: string, online: boolean, deviceId?: string) {
    const changed: Camera = {
      id:
        edit && edit !== "new"
          ? edit.id
          : `CAM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      name,
      zone,
      online,
      mode: store.settings.mode,
      deviceId,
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
            {cameras.filter((c) => c.mode === "demo" ? c.online : connected.includes(c.id)).length} <small>({connected.length} LIVE)</small>
          </p>
        </div>
        {canEdit && <button className="sv-action sv-blue" onClick={() => setEdit("new")}>
          <Plus size={16} />
          Добавить камеру
        </button>}
      </div>
      <div className="camera-toolbar"><input aria-label="Поиск камер" placeholder="Поиск камеры или зоны" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Статус камер" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Все статусы</option><option value="online">В сети</option><option value="offline">Офлайн</option></select><button className="btn" aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(!onlyFavorites)}>★ Избранные</button><div className="camera-layout" aria-label="Камер в сетке">{[1,4,9,10].map(n=><button key={n} className={layout===n?'chosen':''} aria-pressed={layout===n} onClick={()=>setLayout(n)}>{n}</button>)}</div></div>
      <p className="sv-hint">LIVE: локальная или виртуальная камера с разрешённым доступом. ДЕМО: архивные материалы. Предпросмотр LIVE не запускает ИИ; для анализа нажмите «Мониторинг».</p>
      {visible.length ? (
        <div className="sv-camera-grid sv-monitor-wall" data-layout={layout} style={{gridTemplateColumns:`repeat(${layout===10?5:Math.sqrt(layout)},minmax(0,1fr))`}}>
          {visible.slice(0,layout).map((c) => (
            <article key={c.id} className="sv-camera-card">
              <div className="sv-camera-image">
                {c.mode === "demo" ? (
                  activeVideo === c.id && c.id === "CAM-03" ? (
                    <video src="/scenes/industrial-test.mp4" poster="/scenes/camera-03.webp" autoPlay muted loop playsInline controls preload="none" aria-label="Демонстрационная видеозапись строительной площадки" onError={() => {setActiveVideo(null);toast("Не удалось воспроизвести видеозапись");}} />
                  ) : <Scene camera={c.id} />
                ) : <LiveTile camera={c} onStatus={onLiveStatus}/>}
                <div className="sv-camera-overlay-top"><span>{c.id}</span><span className={(c.mode==="demo"?c.online:connected.includes(c.id)) ? "sv-signal" : "sv-signal off"}><i/>{c.mode === "demo" ? c.online ? "Учебный сигнал" : "Нет сигнала" : connected.includes(c.id)?"LIVE · подключена":"LIVE · отключена"}</span></div>
                <div className="sv-camera-overlay-bottom"><span>{c.mode === "demo" ? activeVideo === c.id ? "ВИДЕОЗАПИСЬ · ДЕМО" : "ФОТОАРХИВ · ДЕМО" : connected.includes(c.id)?"ЖИВАЯ КАМЕРА · LIVE":"ЛОКАЛЬНЫЙ ИСТОЧНИК · LIVE"}</span><time title={c.mode==="demo"?"Время просмотра, не время съёмки":"Текущее время устройства"}>{c.mode==="demo"?"Просмотр ":""}{viewTime}</time></div>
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
                    {c.mode === "demo" ? c.online ? "Демо · доступна" : "Демо · нет сигнала" : connected.includes(c.id) ? "LIVE · в сети" : "LIVE · отключена"}
                  </span>
                </div>
                <p>{c.zone}</p>
                <div className="sv-camera-actions">
                  {c.mode === store.settings.mode && <button className="sv-action" onClick={() => onCamera(c.id)}>
                    <MonitorPlay size={16} />
                    Мониторинг
                  </button>}
                  {canEdit && c.mode === store.settings.mode && <div>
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
