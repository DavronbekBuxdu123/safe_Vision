"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  Activity,
  Bell,
  Building2,
  Camera as CameraIcon,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDot,
  Clapperboard,
  Clock3,
  Cpu,
  Focus,
  HardHat,
  LayoutDashboard,
  Menu,
  MapPinned,
  Sparkles,
  Sun,
  Moon,
  RotateCcw,
  Pause,
  SkipForward,
  Maximize,
  Search,
  Info,
  MonitorPlay,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Radio,
  ScanLine,
  Settings2,
  ShieldCheck,
  Siren,
  Video,
  X,
} from "lucide-react";
import {
  addIncident,
  loadStore,
  prune,
  saveStore,
  sendTelegram,
  setTelegramAccessKey,
  type Store,
  type Camera,
  type Mode,
  type Incident,
} from "@/lib/data";
import Scene from "./Scene";
import Blueprint from "./Blueprint";
import Project from "./Project";
import {FacilityMap,DataAssistant} from "./MapAndAssistant";
import { Button } from "./ui/button";
const Management = dynamic(() => import("./Management"));
const Monitor = dynamic(() => import("./Monitor"), { ssr: false });
const Trend = dynamic(() => import("./Charts").then((m) => m.Trend), {
  ssr: false,
});
const Analytics = dynamic(() => import("./Charts").then((m) => m.Analytics), {
  ssr: false,
});
const sections = [
  ["home", "Главная", LayoutDashboard],
  ["monitor", "Видеомониторинг", MonitorPlay],
  ["incidents", "Нарушения", Siren],
  ["cameras", "Камеры", Video],
  ["analytics", "Аналитика", ChartNoAxesCombined],
  ["map", "Карта объекта", MapPinned],
  ["assistant", "AI-ассистент", Sparkles],
  ["project", "О проекте", Info],
  ["notifications", "Уведомления", Bell],
  ["settings", "Настройки", Settings2],
] as const;
type Page = (typeof sections)[number][0];
const time = (t: number) =>
  new Date(t).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
const statusNames = {
  pending: "На проверке",
  confirmed: "Подтверждено",
  false: "Ложное",
  resolved: "Закрыто",
};
function Logo() {
  return (
    <svg viewBox="0 0 42 42" width="38" height="38" aria-hidden="true">
      <rect width="42" height="42" rx="12" fill="#3168f2" />
      <path
        d="M21 6.5 34 12v8c0 8-5.8 13-13 16-7.2-3-13-8-13-16v-8Z"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
      />
      <path
        d="m13.5 21 5 4.5L29 14"
        stroke="#fff"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function Heading({
  over,
  title,
  children,
}: {
  over: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        <div className="eyebrow">{over}</div>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}
function CameraFrame({ cam, alarm }: { cam: Camera; alarm: boolean }) {
  return (
    <div className="camera-frame">
      {cam.online ? (
        <Scene camera={cam.id} alert={alarm} />
      ) : (
        <div className="no-video">
          <Video />
          Нет сигнала
        </div>
      )}
      <div className="frame-top">
        <span>
          <i className={cam.online ? "dot" : "dot off"} />
          {cam.online ? "ФОТОАРХИВ · ДЕМО" : "НЕТ СИГНАЛА · ДЕМО"}
        </span>
        <span>{cam.id}</span>
      </div>
      <div className="frame-bottom">
        <div>
          <small>ПРОИЗВОДСТВЕННАЯ ЗОНА</small>
          <strong>{cam.zone}</strong>
        </div>
        <Focus size={22} />
      </div>
    </div>
  );
}
export default function Workspace() {
  const [store, setStore] = useState<Store | null>(null),
    current = useRef<Store | null>(null);
  const [fatal, setFatal] = useState(""),
    [page, setPage] = useState<Page>("home"),
    [collapsed, collapse] = useState(false),
    [mobile, setMobile] = useState(false),
    [message, setMessage] = useState(""),
    [selected, select] = useState<string | null>(null),
    [cameraId, setCameraId] = useState(""),
    [key, setKey] = useState(""),
    [stage, setStage] = useState(0),
    [demoId, setDemoId] = useState("");
  const [tourStep,setTourStep]=useState(-1),[tourPaused,setTourPaused]=useState(false);
  const [palette,setPalette]=useState(false),[paletteQuery,setPaletteQuery]=useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    demoBusy = useRef(false);
  const toast = useCallback((msg: string) => {
    setMessage(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMessage(""), 6000);
  }, []);
  const update = useCallback((fn: (s: Store) => Store) => {
    if (!current.current) return;
    const next = prune(fn(current.current));
    if (next === current.current) return;
    current.current = next;
    setStore(next);
    void saveStore(next).catch((e) => setFatal(e.message));
  }, []);
  useEffect(() => {
    let mounted = true;
    loadStore()
      .then((s) => {
        if (mounted) {
          current.current = s;
          setStore(s);
        }
      })
      .catch(() =>
        setFatal(
          "Не удалось открыть IndexedDB. Разрешите локальное хранение данных и обновите страницу.",
        ),
      );
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    const read = () => {
      const p = location.hash.slice(1);
      setPage(sections.find((x) => x[0] === p)?.[0] || "home");
      setMobile(false);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = !store || store.settings.theme === "dark" || (store.settings.theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    if (store) localStorage.setItem("safevision-theme", store.settings.theme);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [store?.settings.theme]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  useEffect(()=>{const onKey=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){event.preventDefault();setPalette(open=>!open)}if(event.key==="Escape")setPalette(false)};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[]);
  const mode = store?.settings.mode || "demo";
  useEffect(() => {
    const id = setInterval(() => update((s) => prune(s)), 60000);
    return () => clearInterval(id);
  }, [update]);
  const stopDemo = () => {
    if (timer.current) clearTimeout(timer.current);
    demoBusy.current = false;
    setStage(0);
    setDemoId("");
  };
  useEffect(() => {
    if (mode !== "demo") stopDemo();
  }, [mode]);
  const go = (p: Page) => {
    setPage(p);
    if (location.hash !== "#" + p) location.hash = p;
    setMobile(false);
  };
  const details = (id: string) => {
    select(id);
    go("incidents");
  };
  const changeMode = (m: Mode) => {
    stopDemo();
    setCameraId("");
    update((s) => ({ ...s, settings: { ...s.settings, mode: m } }));
  };
  const cameras = store?.cameras.filter((c) => c.mode === mode) || [],
    cam = cameras.find((c) => c.id === cameraId) || cameras[0];
  const rows = store?.incidents.filter((i) => i.mode === mode) || [],
    notes = store?.notices.filter((i) => i.mode === mode) || [];
  const setActive = useCallback(
    (online: boolean) => {
      if (!cam) return;
      update((s) =>
        s.cameras.some((c) => c.id === cam.id && c.online !== online)
          ? {
              ...s,
              cameras: s.cameras.map((c) =>
                c.id === cam.id ? { ...c, online } : c,
              ),
            }
          : s,
      );
    },
    [cam?.id, update],
  ); // Stream lifetime belongs to Monitor.
  function record(input: Parameters<typeof addIncident>[1]) {
    const old = current.current;
    if (!old) return;
    const next = addIncident(old, input);
    update(() => next);
    const item = next.incidents[0];
    if (item.mode === "live" && next.settings.telegram) {
      const delivered = (state: "sent" | "failed", error?: string) => {
        update((s) => ({
          ...s,
          incidents: s.incidents.map((i) =>
            i.id === item.id
              ? { ...i, telegram: { state, time: Date.now(), error } }
              : i,
          ),
        }));
        toast(error || "Уведомление отправлено в Telegram");
      };
      void sendTelegram(item, next.settings.attachPhoto)
        .then(() => delivered("sent"))
        .catch((e) => delivered("failed", e.message));
    }
    return item.id;
  }
  function startDemo() {
    if (demoBusy.current || !current.current) return;
    const camera = current.current.cameras.find(
      (c) => c.mode === "demo" && c.online,
    );
    if (!camera) {
      toast("Для сценария нужна активная учебная камера");
      return;
    }
    if (mode !== "demo") changeMode("demo");
    setCameraId(camera.id);
    go("monitor");
    setDemoId("");
    setStage(1);
    demoBusy.current = true;
    timer.current = setTimeout(() => {
      setStage(2);
      timer.current = setTimeout(() => {
        const n = Number(camera.id.match(/\d+$/)?.[0] || 1);
        const id = record({
          mode: "demo",
          camera: camera.name,
          zone: camera.zone,
          confidence: 0.94,
          photo: "/scenes/incident-" + (n >= 1 && n <= 4 ? n : 1) + ".jpg",
        });
        setDemoId(id || "");
        setStage(3);
        demoBusy.current = false;
        toast("Учебное событие сохранено и ожидает проверки");
      }, 1200);
    }, 1600);
  }
  const tourCaptions = ["Производственная площадка и сводка событий", "Учебная камера в зоне контроля", "Сценарий обнаружения без каски", "Доказательства и проверка специалистом", "Внутреннее уведомление о событии", "Аналитика по событиям и зонам"];
  function tourMove(next:number){
    if(next<0||next>=tourCaptions.length){setTourStep(-1);setTourPaused(false);return}
    setTourStep(next);
    if(next===0)go("home");
    if(next===1)go("monitor");
    if(next===2&&stage===0)startDemo();
    if(next===3&&demoId)details(demoId);
    if(next===4){select(null);go("notifications")}
    if(next===5)go("analytics");
  }
  const period = new Date().toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  if (fatal)
    return (
      <main className="loading">
        <ShieldCheck size={42} />
        <h1>Локальное хранилище недоступно</h1>
        <p>{fatal}</p>
        <Button onClick={() => location.reload()}>Обновить страницу</Button>
      </main>
    );
  if (!store)
    return (
      <main className="loading" aria-busy="true">
        <Logo />
        <h1>SafeVision</h1>
        <div className="skeleton" />
        <p>Открываем рабочее пространство…</p>
      </main>
    );
  const pending = rows.filter(
      (i) => i.status === "pending" || i.status === "confirmed",
    ).length,
    unread = notes.filter((n) => !n.read).length;
  const stats = [
    {
      label: "Всего событий",
      value: rows.length,
      icon: ScanLine,
      color: "blue",
      sub: "В журнале наблюдений",
      dest: "incidents",
    },
    {
      label: "Активные камеры",
      value: cameras.filter((c) => c.online).length,
      icon: Video,
      color: "cyan",
      sub: "Из " + cameras.length + " настроенных камер",
      dest: "cameras",
    },
    {
      label: "Открытые события",
      value: pending,
      icon: Siren,
      color: "amber",
      sub: "Требуют внимания",
      dest: "incidents",
    },
    {
      label: "Закрытые события",
      value: rows.filter((i) => i.status === "resolved").length,
      icon: CircleCheck,
      color: "green",
      sub: "Обработка завершена",
      dest: "analytics",
    },
  ] as const;
  const capture = (e: { photo: string; video?: Blob; confidence: number; type?: string }) => {
    if (!cam) return;
    record({ ...e, mode: "live", camera: cam.name, zone: cam.zone });
    toast("Снимок сохранён. Требуется проверка специалистом.");
  };
  return (
    <div
      className={
        "shell " + (collapsed ? "compact " : "") + (mobile ? "mobile-open" : "")
      }
    >
      {mobile && (
        <button
          className="scrim"
          aria-label="Закрыть меню"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <div className="brand">
          <Logo />
          <div>
            <b>
              Safe<span>Vision</span>
            </b>
            <small>Контроль охраны труда</small>
          </div>
        </div>
        <div className="side-label">Рабочее пространство</div>
        <nav aria-label="Основная навигация">
          {sections.map(([id, label, Icon], i) => (
            <div key={id}>
              {i === 8 && (
                <div className="side-label secondary">Управление</div>
              )}
              <button
                title={label}
                aria-current={page === id ? "page" : undefined}
                className={"navitem " + (page === id ? "active" : "")}
                onClick={() => {
                  select(null);
                  go(id);
                }}
              >
                <Icon size={19} />
                <span>{label}</span>
                {id === "notifications" && unread > 0 && <em>{unread}</em>}
              </button>
            </div>
          ))}
        </nav>
        <a className="navitem" href="/ai-test" title="Живой AI-тест" style={{margin:"0 12px 12px",textDecoration:"none"}}><Cpu size={19}/><span>Живой AI-тест</span></a>
        <div className="sidebar-foot">
          <div className="identity">
            <span className="avatar">
              <HardHat size={20} />
            </span>
            <div>
              <b>Специалист ОТ</b>
              <small>Рабочее место</small>
            </div>
          </div>
          <button
            className="collapse"
            onClick={() => {
              collapse(!collapsed);
              setMobile(false);
            }}
            title="Изменить ширину меню"
          >
            {collapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
            <span>Свернуть меню</span>
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <div className="top-location">
            <button
              className="mobile-toggle iconbtn"
              aria-label="Открыть меню"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <Building2 size={17} />
            <span>Промышленная площадка</span>
            <ChevronRight size={14} />
            <b>{sections.find((s) => s[0] === page)?.[1]}</b>
          </div>
          <div className="top-actions">{mode==="demo"&&<label className="role-selector">Учебная роль <select aria-label="Учебная роль" value={store.settings.role||"specialist"} onChange={e=>update(s=>({...s,settings:{...s.settings,role:e.target.value as "admin"|"specialist"|"manager"}}))}><option value="admin">Администратор</option><option value="specialist">Специалист ОТ</option><option value="manager">Руководитель</option></select></label>}<button className="command-trigger" onClick={()=>setPalette(true)}><Search size={16}/> Быстрый переход <kbd>Ctrl K</kbd></button>
            <button className="iconbtn theme-toggle" data-choice={store.settings.theme} title={`Тема: ${store.settings.theme === "dark" ? "тёмная" : store.settings.theme === "light" ? "светлая" : "системная"}. Нажмите для переключения`} aria-label="Переключить тему" onClick={()=>update(s=>({...s,settings:{...s.settings,theme:s.settings.theme==='light'?'dark':s.settings.theme==='dark'?'system':'light'}}))}><Sun size={17}/><Moon size={16}/></button>
            <label className="mode-selector">
              <i className="dot" />
              <select
                aria-label="Режим работы"
                value={mode}
                onChange={(e) => changeMode(e.target.value as Mode)}
              >
                <option value="demo">Деморежим</option>
                <option value="live">Рабочий режим</option>
              </select>
              <ChevronDown size={13} />
            </label>
            <button
              aria-label="Открыть уведомления"
              className="topbell"
              onClick={() => go("notifications")}
            >
              <Bell size={19} />
              {unread > 0 && <i />}
            </button>
          </div>
        </header>
        <motion.main
          className="content"
          key={page}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          {page === "home" ? (
            <>
              <div className="page-title">
                <div>
                  <div className="eyebrow">
                    <span className="blue-rule" /> Центр мониторинга
                  </div>
                  <h1>Оперативная сводка</h1>
                </div>
                <span className="date">
                  <Clock3 size={15} />
                  {period}
                </span>
              </div>
              <section className="hero">
                <Blueprint />
                <div className="hero-inner">
                  <div className="hero-tag">
                    <Radio size={14} /> SafeVision AI
                  </div>
                  <h2>Интеллектуальный контроль промышленной безопасности</h2>
                  <p>SafeVision анализирует разрешённые видеопотоки, выявляет возможные нарушения и помогает специалистам предотвращать риски.</p>
                  <Button className="hero-action" onClick={startDemo}>
                    <Play size={14} fill="currentColor" />
                    Запустить демонстрацию
                  </Button>
                </div>
              </section>
              {mode==="demo"&&store.settings.role==="manager"&&<div className="role-context">Сводка руководителя · {rows.length} событий в учебном журнале, {pending} открытых, {cameras.filter(c=>!c.online).length} камер без сигнала.</div>}
              <div className="stat-grid">
                {stats.map(({ label, value, icon: Icon, color, sub, dest }) => (
                  <button
                    key={label}
                    onClick={() => go(dest)}
                    className={"stat " + color}
                  >
                    <div className="stat-first">
                      <span className="stat-icon">
                        <Icon size={18} />
                      </span>
                      <span>{label}</span>
                    </div>
                    <motion.strong
                      initial={{ opacity: 0.3 }}
                      animate={{ opacity: 1 }}
                      key={value}
                    >
                      {value.toLocaleString("ru-RU")}
                    </motion.strong>
                    <small>{sub}</small>
                  </button>
                ))}
              </div>
              <div className="ops-strip"><span><CameraIcon size={16}/>Камер на объекте <b>{cameras.length}</b></span><span><Video size={16}/>Без сигнала <b>{cameras.filter(c=>!c.online).length}</b></span><span><Clock3 size={16}/>На проверке <b>{rows.filter(i=>i.status==='pending').length}</b></span><span><ShieldCheck size={16}/>Ложные сигналы <b>{rows.filter(i=>i.status==='false').length}</b></span><span><Cpu size={16}/>ИИ <b>{mode==='demo'?'Учебный сценарий':'Запускается в мониторинге'}</b></span></div>
              <div className="dash-grid">
                <section className="panel preview-panel">
                  <Heading over="Видеомониторинг" title="Обзор камеры">
                    <Button
                      variant="icon"
                      aria-label="Открыть видеомониторинг"
                      onClick={() => go("monitor")}
                    >
                      <Focus size={17} />
                    </Button>
                  </Heading>
                  {cam && mode === "demo" ? (
                    <CameraFrame cam={cam} alarm={true} />
                  ) : (
                    <div className="no-video">
                      <CameraIcon />
                      <span>Просмотр локального источника</span>
                      <Button onClick={() => go("monitor")}>
                        Открыть мониторинг
                      </Button>
                    </div>
                  )}
                  <div className="preview-footer">
                    <Radio size={15} />
                    <span>
                      {mode === "demo"
                        ? "Фотоархив · демо"
                        : "Локальный источник"}
                    </span>
                    <button onClick={() => go("cameras")}>
                      Все камеры <ChevronRight size={14} />
                    </button>
                  </div>
                </section>
                <section className="panel events">
                  <Heading over="Журнал наблюдений" title="Последние события">
                    <button className="textbtn" onClick={() => go("incidents")}>
                      Все события
                    </button>
                  </Heading>
                  {rows.length ? (
                    rows.slice(0, 3).map((r, i) => (
                      <button
                        className="event"
                        key={r.id}
                        onClick={() => details(r.id)}
                      >
                        <span
                          className={"eventicon " + (i === 0 ? "fresh" : "")}
                        >
                          {r.photo ? <img src={r.photo} alt="Снимок события" loading="lazy" /> : <HardHat size={19} />}
                        </span>
                        <span className="event-copy">
                          <strong>{r.type}</strong>
                          <small>
                            {r.zone} · {r.camera}
                          </small>
                          <em className={"tag " + r.status}>
                            {statusNames[r.status]}
                          </em>
                        </span>
                        <time>{time(r.time)}</time>
                      </button>
                    ))
                  ) : (
                    <p className="empty">Событий пока нет</p>
                  )}
                </section>
              </div>
              {mode==="demo"&&<section className="panel dash-camera-section"><Heading over="Объект" title="Камеры площадки"><button className="textbtn" onClick={()=>go("cameras")}>Парк камер</button></Heading><div className="dash-camera-list">{cameras.slice(0,4).map(c=><button key={c.id} onClick={()=>{setCameraId(c.id);go("monitor")}}><div className="dash-camera-visual">{c.online?<Scene camera={c.id}/>:<div className="no-video">Нет сигнала</div>}</div><strong>{c.zone}</strong><small>{c.id} · {c.online?'Фотоархив · демо':'Нет сигнала · демо'}</small></button>)}</div></section>}
              <div className="dash-grid lower">
                <Trend incidents={rows} />
                <section className="panel">
                  <Heading over="Рабочее место" title="Лента активности" />
                  {notes.slice(0, 3).map((n) => (
                    <button
                      key={n.id}
                      className="activity"
                      onClick={() => details(n.incidentId)}
                    >
                      <span>
                        <Activity size={15} />
                      </span>
                      <div>
                        <b>Создано уведомление</b>
                        <small>{n.text}</small>
                      </div>
                      <time>{time(n.time)}</time>
                    </button>
                  ))}
                  {!notes.length && (
                    <p className="empty">Уведомлений пока нет</p>
                  )}
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="page-title">
                <div>
                  <div className="eyebrow">
                    <span className="blue-rule" />
                    Рабочее пространство
                  </div>
                  <h1>{sections.find((s) => s[0] === page)?.[1]}</h1>
                </div>
              </div>
              {page === "monitor" ? (
                <>
                  <div className="monitor-bar">
                    <label>
                      Источник{" "}
                      <select
                        disabled={stage === 1 || stage === 2}
                        value={cam?.id || ""}
                        onChange={(e) => {
                          stopDemo();
                          setCameraId(e.target.value);
                        }}
                      >
                        {cameras.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} · {c.zone}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="muted">
                      {mode === "demo"
                        ? "Учебные камеры"
                        : "Разрешённые локальные источники"}
                    </span>
                  </div>
                  {!cam ? (
                    <div className="panel empty">
                      Добавьте конфигурацию камеры.{" "}
                      <Button onClick={() => go("cameras")}>Камеры</Button>
                    </div>
                  ) : mode === "live" ? (
                    <Monitor
                      key={cam.id}
                      camera={cam.name}
                      zone={cam.zone}
                      deviceId={cam.deviceId}
                      settings={store.settings}
                      onActive={setActive}
                      onIncident={capture}
                    />
                  ) : (
                    <div className="presentation">
                      <section className="panel">
                        <Heading
                          over="Демонстрационный режим"
                          title={cam.zone}
                        />
                        <CameraFrame cam={cam} alarm={stage >= 2} />
                      </section>
                      <section className="panel demo-script">
                        <div className="eyebrow">
                          <Clapperboard size={15} /> Презентация
                        </div>
                        <h2>От кадра до проверки</h2>
                        <p className="muted">
                          Учебная сцена показывает, как событие попадает к
                          специалисту по охране труда.
                        </p>
                        {[
                          "Источник подключён",
                          "Обнаружен рабочий без каски",
                          "Событие и снимок сохранены",
                          "Проверка специалистом",
                        ].map((x, i) => (
                          <div
                            className={"step " + (stage > i ? "done" : "")}
                            key={x}
                          >
                            {stage > i ? (
                              <CircleCheck size={17} />
                            ) : (
                              <CircleDot size={17} />
                            )}{" "}
                            {x}
                          </div>
                        ))}
                        {stage < 3 ? (
                          <Button
                            variant="primary"
                            disabled={stage > 0}
                            onClick={startDemo}
                          >
                            <Play size={15} />
                            {stage
                              ? "Сценарий выполняется…"
                              : "Запустить сценарий"}
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="primary"
                              onClick={() => details(demoId)}
                            >
                              <CheckCheck size={16} />
                              Проверить событие
                            </Button>
                            <Button onClick={stopDemo}>Начать заново</Button>
                          </>
                        )}
                        <button
                          className="textbtn"
                          onClick={() => go("analytics")}
                        >
                          Открыть аналитику
                        </button>
                      </section>
                    </div>
                  )}
                </>
              ) : page === "analytics" ? (
                <Analytics incidents={rows} />
              ) : page === "map" ? (
                <FacilityMap cameras={cameras} incidents={rows} onCamera={(id)=>{setCameraId(id);go("monitor")}}/>
              ) : page === "assistant" ? (
                <DataAssistant cameras={cameras} incidents={rows}/>
              ) : page === "project" ? (
                <Project/>
              ) : (
                <Management
                  page={page}
                  store={store}
                  update={update}
                  toast={toast}
                  selected={selected}
                  select={(id) => {
                    select(id);
                    if (id) go("incidents");
                  }}
                  accessKey={key}
                  setAccessKey={(v) => {
                    setKey(v);
                    setTelegramAccessKey(v);
                  }}
                  onCamera={(id) => {
                    setCameraId(id);
                    go("monitor");
                  }}
                />
              )}
            </>
          )}
        </motion.main>
        {mode==="demo" && <div className="jury-launch"><button className="btn primary" onClick={()=>{stopDemo();setTourPaused(false);tourMove(0)}}><Clapperboard size={17}/>Демонстрация для жюри</button></div>}
        <footer className="appfooter">
          <ShieldCheck size={14} />
          SafeVision <span>Промышленная безопасность</span>
        </footer>
      </div>
      {palette&&<div className="palette-backdrop" onClick={()=>setPalette(false)}><div className="palette-dialog" role="dialog" aria-modal="true" aria-label="Быстрый переход" onClick={e=>e.stopPropagation()}><label><Search size={19}/><input autoFocus aria-label="Найти раздел" placeholder="Найти раздел…" value={paletteQuery} onChange={e=>setPaletteQuery(e.target.value)}/></label><div>{sections.filter(([,label])=>label.toLocaleLowerCase("ru").includes(paletteQuery.toLocaleLowerCase("ru"))).map(([id,label,Icon])=><button key={id} onClick={()=>{go(id);setPalette(false);setPaletteQuery("")}}><Icon size={18}/>{label}<ChevronRight size={14}/></button>)}{!sections.some(([,label])=>label.toLocaleLowerCase("ru").includes(paletteQuery.toLocaleLowerCase("ru")))&&<p className="muted">Раздел не найден</p>}</div><small>Esc — закрыть</small></div></div>}
      {tourStep>=0&&<div className="jury-tour" role="region" aria-label="Демонстрация для жюри"><div className="jury-progress"><span>ДЕМОНСТРАЦИЯ ДЛЯ ЖЮРИ · УЧЕБНЫЕ ДАННЫЕ</span><strong>{tourStep+1} / {tourCaptions.length}</strong></div><div className="jury-track">{tourCaptions.map((_,i)=><i key={i} className={i<=tourStep?'current':''}/>)}</div><h3>{tourCaptions[tourStep]}</h3><div className="jury-actions"><button className="btn" onClick={()=>tourMove(tourStep-1)} disabled={tourStep===0}>Назад</button><button className="btn" onClick={()=>setTourPaused(!tourPaused)}>{tourPaused?<Play size={14}/>:<Pause size={14}/>} {tourPaused?'Продолжить':'Пауза'}</button><button className="btn" onClick={()=>{stopDemo();tourMove(0)}}><RotateCcw size={14}/>Сначала</button><button className="btn" onClick={async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen().catch(()=>toast('Полноэкранный режим недоступен'))}} title="Полный экран"><Maximize size={14}/></button><button className="btn primary" disabled={tourPaused||(tourStep===2&&stage!==3)} onClick={()=>tourMove(tourStep+1)}>{tourStep===tourCaptions.length-1?'Завершить':'Далее'}<SkipForward size={14}/></button><button className="btn" onClick={()=>{setTourStep(-1);if(document.fullscreenElement)void document.exitFullscreen()}}>Выход</button></div></div>}
      {message && (
        <div className="toast" role="status">
          {message}
          <button aria-label="Закрыть сообщение" onClick={() => setMessage("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
