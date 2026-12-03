"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Aperture,
  Camera,
  Cpu,
  FileVideo,
  ImageUp,
  Maximize,
  Play,
  Square,
  Video,
} from "lucide-react";
import { Button } from "./ui/button";
import { createDetector, drawBoxes } from "../lib/vision";
import { ConfirmationGate } from "../lib/vision-math";
import { PersonTracker, crowdAlert } from "../lib/person-tracker";
import { drawZone, zoneEntries, type ZoneRect } from "../lib/safety-zones";

type Evidence = { photo: string; video?: Blob; confidence: number; time: number; type?: string };
type Props = {
  settings: { threshold: number; interval: number; cooldown: number };
  camera: string;
  zone: string;
  deviceId?: string;
  onIncident: (e: Evidence) => void;
  onActive: (v: boolean) => void;
};
type Source =
  | { kind: "camera" }
  | { kind: "example" }
  | { kind: "industrial" }
  | { kind: "image"; file: File }
  | { kind: "file"; file: File };
function snapshot(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2)
    return false;
  const scale = Math.min(1, 1280 / video.videoWidth, 960 / video.videoHeight);
  const w = Math.round(video.videoWidth * scale),
    h = Math.round(video.videoHeight * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.getContext("2d")!.drawImage(video, 0, 0, w, h);
  return true;
}
function recordClip(
  video: HTMLVideoElement,
  signal: AbortSignal,
): Promise<Blob | undefined> {
  if (!window.MediaRecorder || signal.aborted)
    return Promise.resolve(undefined);
  let stream: MediaStream | undefined;
  try {
    const canvas = document.createElement("canvas");
    if (!snapshot(video, canvas) || !canvas.captureStream)
      return Promise.resolve(undefined);
    stream = canvas.captureStream(12);
    const mimeType = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find(
      (t) => MediaRecorder.isTypeSupported(t),
    );
    const recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType, videoBitsPerSecond: 1100000 } : undefined,
    );
    return new Promise((resolve) => {
      const chunks: Blob[] = [];
      let finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        clearInterval(redraw);
        clearTimeout(timeout);
        clearTimeout(watchdog);
        signal.removeEventListener("abort", stop);
        stream?.getTracks().forEach((t) => t.stop());
        resolve(
          chunks.some((c) => c.size)
            ? new Blob(chunks, { type: recorder.mimeType })
            : undefined,
        );
      }
      function stop() {
        try {
          if (recorder.state !== "inactive") recorder.stop();
          else finish();
        } catch {
          finish();
        }
      }
      const redraw = setInterval(() => {
        if (video.ended || video.paused) stop();
        else snapshot(video, canvas);
      }, 85);
      const timeout = setTimeout(stop, 3000),
        watchdog = setTimeout(finish, 4200);
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = finish;
      recorder.onerror = stop;
      signal.addEventListener("abort", stop, { once: true });
      try {
        recorder.start(500);
      } catch {
        finish();
      }
    });
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    return Promise.resolve(undefined);
  }
}
function incidentType(classId?: number) {
  return classId === 101 ? "Превышение лимита людей" : classId === 100 ? "Вход в ограниченную зону" : classId === 4 ? "Отсутствие защитного жилета" : "Отсутствие защитной каски";
}
function reason(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError")
      return "Доступ к камере запрещён. Разрешите видеозахват в настройках браузера.";
    if (error.name === "NotFoundError")
      return "Веб-камера не найдена. Подключите устройство или выберите видеофайл.";
    if (error.name === "NotReadableError")
      return "Камера занята или отключена.";
    if (error.name === "NotSupportedError")
      return "Этот формат видео не поддерживается браузером.";
  }
  if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message))
    return error.message;
  return "Не удалось запустить анализ. Проверьте доступность локальной модели и поддержку WebAssembly в браузере.";
}
export default function Monitor(props: Props) {
  const latest = useRef(props);
  latest.current = props;
  const video = useRef<HTMLVideoElement>(null),
    screen = useRef<HTMLDivElement>(null),
    ink = useRef<HTMLCanvasElement>(null),
    capture = useRef<HTMLCanvasElement | null>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const controller = useRef<AbortController | null>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source>({ kind: "camera" }),
    [status, setStatus] = useState("Ожидание запуска"),
    [busy, setBusy] = useState(false),
    [active, setActive] = useState(false),
    [previewing, setPreviewing] = useState(false),
    [error, setError] = useState(""),
    [fps, setFps] = useState(0),
    [pct, setPct] = useState<number | null>(null),
    [captured, setCaptured] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(props.deviceId ?? "");
  const [displayDelay, setDisplayDelay] = useState<number | null>(null);
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    let mounted = true;
    const refresh = () => void navigator.mediaDevices.enumerateDevices().then(all => {
      if (mounted) setDevices(all.filter(d => d.kind === "videoinput"));
    }).catch(() => {});
    refresh();
    navigator.mediaDevices.addEventListener?.("devicechange", refresh);
    return () => { mounted = false; navigator.mediaDevices.removeEventListener?.("devicechange", refresh); };
  }, []);
  useEffect(() => { setDeviceId(props.deviceId ?? ""); }, [props.deviceId]);
  const [occupancyEnabled, setOccupancyEnabled] = useState(false);
  const [maxPeople, setMaxPeople] = useState(2);
  const occupancyNow = useRef({enabled:occupancyEnabled,limit:maxPeople});
  occupancyNow.current={enabled:occupancyEnabled,limit:maxPeople};
  const [peopleCount, setPeopleCount] = useState(0);
  const [zoneEnabled, setZoneEnabled] = useState(false);
  const [restricted, setRestricted] = useState<ZoneRect>({x:.3,y:.4,w:.4,h:.55});
  const zoneNow = useRef({ enabled: zoneEnabled, rect: restricted });
  zoneNow.current = { enabled: zoneEnabled, rect: restricted };
  const [zoneHits, setZoneHits] = useState(0);
  const [detections, setDetections] = useState<{ helmets: number; missing: number; vests: number; missingVests: number } | null>(null);
  const stop = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    latest.current.onActive(false);
    setActive(false);
    setPreviewing(false);
    setBusy(false);
    setPct(null);
    setFps(0);
    setDisplayDelay(null);
    setCaptured(false);
    setDetections(null);
    setZoneHits(0);
    setPeopleCount(0);
    setStatus("Мониторинг остановлен");
    capture.current = null;
    if (ink.current)
      ink.current
        .getContext("2d")
        ?.clearRect(0, 0, ink.current.width, ink.current.height);
  }, []);
  useEffect(
    () => () => {
      controller.current?.abort();
      controller.current = null;
      latest.current.onActive(false);
    },
    [],
  );
  useEffect(() => {
    if (controller.current) stop();
  }, [props.camera, props.zone, stop]);
  async function start() {
    if (controller.current || !video.current) return;
    const abort = new AbortController(),
      { signal } = abort;
    controller.current = abort;
    const el = video.current,
      sourceConfig = source,
      receive = props.onIncident;
    let stream: MediaStream | undefined,
      url: string | undefined,
      detector: Awaited<ReturnType<typeof createDetector>> | undefined;
    const releaseSource = () => {
      stream?.getTracks().forEach((t) => t.stop());
      el.pause();
      el.removeAttribute("src");
      el.srcObject = null;
      el.load();
      if (url) URL.revokeObjectURL(url);
    };
    signal.addEventListener("abort", releaseSource, { once: true });
    setError("");
    setBusy(true);
    setStatus("Подготовка источника");
    setCaptured(false);
    setDetections(null);
    try {
      if (sourceConfig.kind === "camera") {
        if (!navigator.mediaDevices?.getUserMedia)
          throw Error("Для камеры требуется HTTPS или localhost.");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } },
          audio: false,
        });
        if (signal.aborted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        el.srcObject = stream;
        await el.play();
        signal.throwIfAborted();
        void navigator.mediaDevices.enumerateDevices().then(all => { if (!signal.aborted) setDevices(all.filter(d => d.kind === "videoinput")); }).catch(() => {});
        if (el.requestVideoFrameCallback) {
          const sample = (now: number, metadata: VideoFrameCallbackMetadata) => {
            if (signal.aborted) return;
            if (Number.isFinite(metadata.expectedDisplayTime)) setDisplayDelay(Math.max(0, Math.round(metadata.expectedDisplayTime - now)));
            el.requestVideoFrameCallback(sample);
          };
          el.requestVideoFrameCallback(sample);
        }
        setPreviewing(true);
        stream.getVideoTracks()[0]?.addEventListener(
          "ended",
          () => {
            if (!signal.aborted) {
              stop();
              setError("Камера отключена.");
            }
          },
          { once: true, signal },
        );
      } else if (sourceConfig.kind === "example") {
        el.src = "/scenes/industrial-test.mp4";
      } else if (sourceConfig.kind === "industrial") {
        el.src = "/scenes/industrial-test.mp4";
      } else if (sourceConfig.kind === "file") {
        url = URL.createObjectURL(sourceConfig.file);
        el.src = url;
      }
      el.loop = sourceConfig.kind === "example";
      setStatus("Загрузка модели");
      setPct(0);
      detector = await createDetector((p) => {
        if (!signal.aborted) {
          setPct(p);
          if (p === 99) setStatus("Подготовка модели");
        }
      }, signal);
      signal.throwIfAborted();
      if (sourceConfig.kind === "image") {
        const bitmap = await createImageBitmap(sourceConfig.file);
        try {
          const scale = Math.min(1, 1280 / bitmap.width, 960 / bitmap.height);
          const frame = document.createElement("canvas");
          frame.width = Math.max(1, Math.round(bitmap.width * scale));
          frame.height = Math.max(1, Math.round(bitmap.height * scale));
          frame.getContext("2d")!.drawImage(bitmap, 0, 0, frame.width, frame.height);
          const threshold = latest.current.settings.threshold;
          const boxes = await detector.run(frame, threshold > 1 ? threshold / 100 : threshold);
          signal.throwIfAborted();
          const people = new PersonTracker().step(boxes);
          setPeopleCount(people.length);
          const display = still.current;
          if (display) {
            display.width = frame.width;
            display.height = frame.height;
            display.getContext("2d")!.drawImage(frame, 0, 0);
          }
          const entered = zoneNow.current.enabled ? zoneEntries(boxes, zoneNow.current.rect) : [];
          if (zoneNow.current.enabled) drawZone(frame.getContext("2d")!, zoneNow.current.rect, entered.length > 0);
          drawBoxes(frame.getContext("2d")!, boxes);
          const photo = frame.toDataURL("image/jpeg", 0.84);
          if (ink.current) {
            ink.current.width = frame.width;
            ink.current.height = frame.height;
            if (zoneNow.current.enabled) drawZone(ink.current.getContext("2d")!, zoneNow.current.rect, entered.length > 0);
            drawBoxes(ink.current.getContext("2d")!, boxes);
          }
          capture.current = frame;
          setCaptured(true);
          setZoneHits(entered.length);
          setDetections({ helmets: boxes.filter(b => b.classId === 1).length, missing: boxes.filter(b => b.classId === 2).length, vests: boxes.filter(b => b.classId === 3).length, missingVests: boxes.filter(b => b.classId === 4).length });
          setPct(null);
          setStatus(boxes.length ? "Анализ изображения завершён" : "Объекты не обнаружены");
          setActive(true);
          const missing = boxes.filter(b => b.missing);
          for (const box of [...missing, ...entered, ...(occupancyNow.current.enabled ? crowdAlert(people,occupancyNow.current.limit) : [])]) receive({ photo, confidence: box.confidence, time: Date.now(), type: incidentType(box.classId) });
          await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
        } finally { bitmap.close(); }
        return;
      }
      await el.play();
      signal.throwIfAborted();
      setPct(null);
      setStatus("Анализ выполняется");
      setActive(true);
      setPreviewing(false);
      latest.current.onActive(true);
      const frame = document.createElement("canvas"),
        gate = new ConfirmationGate(), zoneGate = new ConfirmationGate(), crowdGate = new ConfirmationGate(), personTracker = new PersonTracker();
      let previous = performance.now(),
        lastTime = -1;
      while (!signal.aborted && !el.ended) {
        const tick = performance.now(),
          cfg = latest.current.settings;
        if (el.currentTime !== lastTime && snapshot(el, frame)) {
          lastTime = el.currentTime;
          const boxes = await detector.run(
            frame,
            cfg.threshold > 1 ? cfg.threshold / 100 : cfg.threshold,
          );
          signal.throwIfAborted();
          const people = personTracker.step(boxes);
          setPeopleCount(people.length);
          setDetections({ helmets: boxes.filter(b => b.classId === 1).length, missing: boxes.filter(b => b.classId === 2).length, vests: boxes.filter(b => b.classId === 3).length, missingVests: boxes.filter(b => b.classId === 4).length });
          const entered = zoneNow.current.enabled ? zoneEntries(boxes, zoneNow.current.rect) : [];
          setZoneHits(entered.length);
          const overlay = ink.current;
          if (overlay) {
            overlay.width = frame.width;
            overlay.height = frame.height;
            if (zoneNow.current.enabled) drawZone(overlay.getContext("2d")!, zoneNow.current.rect, entered.length > 0);
            drawBoxes(overlay.getContext("2d")!, boxes);
          }
          if (zoneNow.current.enabled) drawZone(frame.getContext("2d")!, zoneNow.current.rect, entered.length > 0);
          drawBoxes(frame.getContext("2d")!, boxes);
          capture.current = frame;
          setCaptured(true);
          const now = performance.now();
          setFps(Math.min(99, 1000 / Math.max(1, now - previous)));
          previous = now;
          const confirmed = [...gate.step(
            boxes,
            now,
            Math.max(1, cfg.cooldown) * 1000,
          ), ...zoneGate.step(entered, now, Math.max(1, cfg.cooldown) * 1000), ...crowdGate.step(occupancyNow.current.enabled ? crowdAlert(people,occupancyNow.current.limit) : [],now,Math.max(1,cfg.cooldown)*1000)];
          if (confirmed.length && sourceConfig.kind !== "example") {
            const time = Date.now();
            const photo = frame.toDataURL("image/jpeg", 0.84);
            void recordClip(el, signal).then((video) => {
              for (const box of confirmed)
                receive({ photo, video, confidence: box.confidence, time, type: incidentType(box.classId) });
            });
          }
        }
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            Math.max(15, cfg.interval - (performance.now() - tick)),
          ),
        );
      }
    } catch (e) {
      if (!signal.aborted) setError(reason(e));
    } finally {
      if (controller.current === abort) {
        const completed = sourceConfig.kind === "file" && el.ended;
        stop();
        if (completed) setStatus("Видео обработано");
      }
      if (detector) await detector.release().catch(() => {});
    }
  }
  function download() {
    if (!capture.current) return;
    const a = document.createElement("a");
    a.href = capture.current.toDataURL("image/jpeg", 0.9);
    a.download = `SafeVision-${Date.now()}.jpg`;
    a.click();
  }
  return (
    <section className="space-y-4" aria-label="Рабочий мониторинг">
      <div className="sv-zone-settings">
        <label><input type="checkbox" checked={occupancyEnabled} onChange={e=>setOccupancyEnabled(e.target.checked)}/> Контроль количества людей</label>
        {occupancyEnabled && <label className="sv-occupancy-limit">Допустимо людей: <input type="number" min="1" max="30" value={maxPeople} onChange={e=>setMaxPeople(Math.max(1,Math.min(30,Number(e.target.value)||1)))}/></label>}
        <small>Людей в кадре: {peopleCount}. Временные ID сбрасываются при смене источника. Превышение лимита создаёт событие после трёх кадров видео.</small>
      </div>
      <div className="sv-zone-settings">
        <label><input type="checkbox" checked={zoneEnabled} onChange={e=>setZoneEnabled(e.target.checked)}/> Контроль ограниченной зоны (геометрия кадра)</label>
        {zoneEnabled && <div className="sv-zone-sliders">{(["x","y","w","h"] as const).map((key)=><label key={key}>{({x:"Слева",y:"Сверху",w:"Ширина",h:"Высота"})[key]}: {Math.round(restricted[key]*100)}%<input type="range" min="0" max={key==="x"||key==="y"?90:100} step="5" value={Math.round(restricted[key]*100)} onChange={e=>setRestricted(prev=>{const value=Number(e.target.value)/100;return {...prev,[key]:key==="x"||key==="y"?Math.min(value,1-prev[key==="x"?"w":"h"]):Math.min(value,1-prev[key==="w"?"x":"y"])};})}/></label>)}</div>}
        {zoneEnabled && <small>Зона задана долями изображения; вход определяется по нижней точке рамки человека. Для видео требуется три кадра подряд.</small>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={busy}
          aria-pressed={source.kind === "camera"}
          variant={source.kind === "camera" ? "primary" : "default"}
          onClick={() => setSource({ kind: "camera" })}
        >
          <Video size={16} /> Веб-камера
        </Button>
        <Button
          disabled={busy}
          aria-pressed={source.kind === "file"}
          variant={source.kind === "file" ? "primary" : "default"}
          onClick={() => fileInput.current?.click()}
        >
          <FileVideo size={16} /> Выбрать видео
        </Button>
        <Button disabled={busy} aria-pressed={source.kind === "image"} variant={source.kind === "image" ? "primary" : "default"} onClick={() => document.getElementById("safevision-image-input")?.click()}>
          <ImageUp size={16} /> Выбрать изображение
        </Button>
        <Button disabled={busy} onClick={async () => { try { const response = await fetch("/scenes/tests/vest.webp"); if (!response.ok) throw Error(); setSource({ kind: "image", file: new File([await response.blob()], "Тест · защитный жилет.webp", { type: "image/webp" }) }); setStatus("Тестовое изображение жилета выбрано"); } catch { setError("Тестовое изображение недоступно"); } }}>
          <ImageUp size={16}/> Тест: жилет
        </Button>
        <Button disabled={busy} onClick={async () => { try { const response = await fetch("/scenes/tests/zone.webp"); if (!response.ok) throw Error(); setZoneEnabled(true); setRestricted({x:.3,y:.4,w:.4,h:.55}); setSource({kind:"image",file:new File([await response.blob()],"Тест · ограниченная зона.webp",{type:"image/webp"})}); setStatus("Тестовое изображение зоны выбрано"); } catch {setError("Тестовое изображение недоступно");} }}><ImageUp size={16}/> Тест: зона</Button>
        <Button disabled={busy} onClick={async()=>{try{const response=await fetch("/scenes/tests/people.webp");if(!response.ok)throw Error();setOccupancyEnabled(true);setMaxPeople(2);setSource({kind:"image",file:new File([await response.blob()],"Тест · подсчёт людей.webp",{type:"image/webp"})});setStatus("Тестовое изображение людей выбрано");}catch{setError("Тестовое изображение недоступно");}}}><ImageUp size={16}/> Тест: люди</Button>
        <input hidden id="safevision-image-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const file=e.target.files?.[0]; if(file) setSource({kind:"image",file}); e.target.value=""; }} />
        <Button
          disabled={busy}
          aria-pressed={source.kind === "example"}
          variant={source.kind === "example" ? "primary" : "default"}
          onClick={() => setSource({ kind: "example" })}
        >
          <Cpu size={16} /> Пример для ИИ
        </Button>
        <Button disabled={busy} aria-pressed={source.kind === "industrial"} variant={source.kind === "industrial" ? "primary" : "default"} onClick={() => setSource({kind:"industrial"})}>
          <FileVideo size={16} /> Промышленное видео
        </Button>
        <input
          hidden
          ref={fileInput}
          type="file"
          accept="video/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) setSource({ kind: "file", file });
            e.target.value = "";
          }}
        />
        {source.kind === "file" && (
          <small className="break-all">{source.file.name}</small>
        )}
        {source.kind === "image" && <small className="break-all">{source.file.name}</small>}
      </div>
      {source.kind === "camera" && <div className="sv-device-selector">
        <label htmlFor="sv-video-device">Видеоустройство · телефон через DroidCam отображается как веб-камера</label>
        <select id="sv-video-device" value={deviceId} disabled={busy} onChange={e => setDeviceId(e.target.value)}>
          <option value="">Камера по умолчанию</option>
          {devices.map((d, index) => <option key={d.deviceId || index} value={d.deviceId}>{d.label || `Видеоустройство ${index + 1}`}</option>)}
        </select>
        <small>Подключите телефон как виртуальную камеру, затем выберите устройство и нажмите «Начать анализ». Названия могут появиться после разрешения доступа.</small>
      </div>}
      {source.kind === "example" && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Демонстрационная видеозапись строительной площадки по кругу. Рамки вычисляет модель ONNX.
          Этот пример не создаёт рабочих событий и уведомлений.
        </p>
      )}
      {source.kind === "industrial" && <p className="text-sm" style={{color:"var(--muted)"}}>Реальная разрешённая запись строительной площадки. Обнаружения вычисляет ONNX. Если модель найдёт отсутствие каски в трёх кадрах подряд, событие попадёт в рабочий журнал.</p>}
      <div
        ref={screen}
        style={{
          background: "#101c30",
          borderRadius: 15,
          overflow: "hidden",
          color: "#f4f8ff",
        }}
      >
        <div
          className="relative grid place-items-center"
          style={{ height: "min(54vh,560px)", minHeight: 230 }}
        >
          <video
            ref={video}
            muted
            playsInline
            aria-label="Источник видео"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              opacity: (active || previewing) && source.kind !== "image" ? 1 : 0,
            }}
            onError={() => {
              if (controller.current && video.current?.error) {
                stop();
                setError("Браузер не смог прочитать источник видео.");
              }
            }}
          />
          <canvas ref={still} aria-label="Анализируемое изображение" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"contain",opacity:active && source.kind==="image" ? 1 : 0}} />
          <canvas
            aria-hidden
            ref={ink}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              pointerEvents: "none",
            }}
          />
          {!active && !previewing && (
            <div className="text-center p-4" style={{ zIndex: 1 }}>
              <Aperture
                size={40}
                style={{ margin: "0 auto 12px", color: "#8aaaff" }}
              />
              <b>{busy ? status : "Источник готов к подключению"}</b>
              <p style={{ color: "#bbcae2", marginTop: 5 }}>
                {busy && pct !== null
                  ? `${pct} %`
                  : source.kind === "camera"
                    ? "Веб-камера этого устройства"
                    : source.kind === "example"
                      ? "Архивная видеозапись · демо"
                      : source.kind === "industrial" ? "Промышленное видео"
                      : source.kind === "image" ? "Локальное изображение" : "Локальный видеофайл"}
              </p>
            </div>
          )}
          {previewing && !active && <div className="absolute top-3 left-3 rounded-lg px-3 py-2 text-sm" style={{background:"#10233ec9",color:"white",zIndex:2}} aria-live="polite">Камера подключена · {status}{pct !== null ? ` ${pct}%` : ""}</div>}
        </div>
        <div
          className="flex justify-between flex-wrap gap-2 p-3"
          style={{ background: "#152339" }}
        >
          <strong>
            {source.kind === "camera" ? "LIVE · " : ""}{props.camera} · {props.zone}
          </strong>
          <span aria-live="polite">
            {active ? "Источник подключён" : status}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {busy ? (
          <Button onClick={stop}>
            <Square size={15} /> Остановить
          </Button>
        ) : (
          <Button variant="primary" onClick={start}>
            <Play size={15} /> {status === "Мониторинг остановлен" && source.kind === "camera" ? "Переподключить и анализировать" : "Начать анализ"}
          </Button>
        )}
        <Button onClick={download} disabled={!captured}>
          <Camera size={16} /> Сохранить кадр
        </Button>
        <Button
          onClick={async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await screen.current?.requestFullscreen();
            } catch {
              setError("Полноэкранный режим недоступен.");
            }
          }}
        >
          <Maximize size={16} /> Полный экран
        </Button>
        <span className="inline-flex items-center gap-2 text-sm">
          <Cpu size={15} />{" "}
          {active ? source.kind === "image" ? "ИИ · изображение обработано" : `ИИ · ${fps.toFixed(1)} кадр/с` : "ИИ ожидает запуска"}
        </span>
        {active && source.kind === "camera" && <span className="text-sm" title="Время до вывода кадра по данным браузера; не задержка передачи от телефона">Задержка вывода: {displayDelay === null ? "нет данных" : `${displayDelay} мс`}</span>}
        {detections && <span className="text-sm" aria-live="polite">Людей: {peopleCount} · Зона: {zoneEnabled ? zoneHits : "выкл."} · Каски: {detections.helmets} · Без каски: {detections.missing} · Жилеты: {detections.vests} · Без жилета: {detections.missingVests}</span>}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border p-3"
          style={{ color: "var(--text)", borderColor: "#d97474" }}
        >
          {error}
        </p>
      )}
      <small style={{ color: "var(--muted)" }}>
        Используйте разрешённые записи. Кадры анализируются на этом устройстве.
        Событие после трёх последовательных обнаружений проверяет специалист.
      </small>
    </section>
  );
}
