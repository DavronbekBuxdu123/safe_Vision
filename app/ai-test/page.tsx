"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cpu, HardHat, ShieldAlert } from "lucide-react";
import Monitor from "@/components/Monitor";
import { addIncident, loadStore, saveStore, type Incident, type Store } from "@/lib/data";

export default function AiTestPage() {
  const current = useRef<Store | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Incident[]>([]);
  const [zone, setZone] = useState("Испытательный участок");
  const [camera, setCamera] = useState("AI-TEST-01");
  const [threshold, setThreshold] = useState(0.25);
  const [interval, setIntervalMs] = useState(600);
  useEffect(() => {
    let active = true;
    loadStore().then(async store => {
      if (!active) return;
      const next = { ...store, settings: { ...store.settings, mode: "live" as const } };
      current.current = next;
      await saveStore(next);
      if (active) setReady(true);
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Недоступно локальное хранилище"); });
    return () => { active = false; };
  }, []);
  const record = (e: { photo: string; video?: Blob; confidence: number; time: number; type?: string }) => {
    if (!current.current) return;
    const next = addIncident(current.current, { ...e, mode: "live", camera, zone });
    current.current = next;
    setSaved(previous => [next.incidents[0], ...previous]);
    void saveStore(next).catch(err => setError(`Не удалось сохранить событие: ${err.message}`));
  };
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-8" style={{color:"var(--text)"}}>
      <Link href="/dashboard#monitor" className="inline-flex items-center gap-2 text-sm mb-7" style={{color:"var(--blue)"}}><ArrowLeft size={16}/> Рабочее пространство</Link>
      <div className="flex flex-wrap justify-between gap-5 items-end mb-7">
        <div><p className="text-xs font-bold tracking-widest uppercase mb-2" style={{color:"var(--blue)"}}>SafeVision · локальный анализ</p><h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Живой AI-тест</h1><p className="mt-2" style={{color:"var(--muted)"}}>Загрузите изображение или MP4, включите веб-камеру либо откройте тестовое видео. Рамки рисует модель ONNX.</p></div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm" style={{background:"var(--soft)",color:"var(--blue)"}}><Cpu size={16}/> Обработка на этом устройстве</div>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_290px] gap-5">
        <section className="rounded-2xl p-4 md:p-6 border" style={{background:"var(--card)",borderColor:"var(--line)",boxShadow:"var(--shadow)"}}>
          {ready ? <Monitor camera={camera} zone={zone} settings={{threshold,interval,cooldown:30}} onActive={() => {}} onIncident={record}/> : <p role={error ? "alert" : undefined}>{error || "Подготовка локального хранилища…"}</p>}
        </section>
        <aside className="space-y-5">
          <section className="rounded-2xl p-5 border space-y-4" style={{background:"var(--card)",borderColor:"var(--line)"}}>
            <h2 className="font-semibold text-lg">Параметры проверки</h2>
            <label className="block text-sm">Камера<input className="block w-full mt-1 p-2 rounded-lg border" style={{background:"var(--bg)",borderColor:"var(--line)"}} value={camera} maxLength={60} onChange={e=>setCamera(e.target.value)}/></label>
            <label className="block text-sm">Зона<input className="block w-full mt-1 p-2 rounded-lg border" style={{background:"var(--bg)",borderColor:"var(--line)"}} value={zone} maxLength={80} onChange={e=>setZone(e.target.value)}/></label>
            <label className="block text-sm">Порог уверенности: {Math.round(threshold*100)}%<input className="block w-full mt-2" type="range" min="0.15" max="0.90" step="0.05" value={threshold} onChange={e=>setThreshold(Number(e.target.value))}/></label>
            <label className="block text-sm">Интервал: {interval} мс<input className="block w-full mt-2" type="range" min="250" max="2000" step="50" value={interval} onChange={e=>setIntervalMs(Number(e.target.value))}/></label>
            <p className="text-xs" style={{color:"var(--muted)"}}>На видео событие создаётся после трёх последовательных обнаружений. Изображение анализируется один раз. Все события ожидают проверки специалистом.</p>
          </section>
          <section className="rounded-2xl p-5 border" style={{background:"var(--card)",borderColor:"var(--line)"}}>
            <div className="flex items-center gap-2 mb-3"><ShieldAlert size={18} style={{color:"var(--blue)"}}/><h2 className="font-semibold">Результаты этой сессии</h2></div>
            {saved.length ? <><p className="text-sm mb-3">Сохранено событий: {saved.length}. Уведомления и статистика обновлены.</p><div className="space-y-3">{saved.slice(0,3).map(item=><div key={item.id} className="flex gap-3 text-xs"><img alt="Снимок события" src={item.photo} className="w-20 h-14 object-cover rounded"/><span><b>{item.type} · {Math.round(item.confidence*100)}%</b><br/>{new Date(item.time).toLocaleTimeString("ru-RU")}<br/>На проверке</span></div>)}</div><Link href="/dashboard#incidents" className="inline-block mt-4 text-sm font-medium" style={{color:"var(--blue)"}}>Открыть журнал →</Link></> : <p className="text-sm" style={{color:"var(--muted)"}}>Пока нет обнаруженных нарушений.</p>}
          </section>
          <p className="text-xs flex gap-2" style={{color:"var(--muted)"}}><HardHat size={17} className="shrink-0"/> Тестовый ролик показывает реальную строительную площадку. Результат зависит от модели и выбранного порога.</p>
        </aside>
      </div>
      {error && ready && <p role="alert" className="mt-5 text-red-600">{error}</p>}
    </main>
  );
}
