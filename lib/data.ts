export type Mode = "demo" | "live";
export type Status = "pending" | "confirmed" | "false" | "resolved";
export interface Incident {
  id: string;
  time: number;
  camera: string;
  zone: string;
  type: string;
  confidence: number;
  status: Status;
  photo: string;
  video?: Blob;
  mode: Mode;
  note: string;
  assignee?: string;
  history?: { time: number; status: Status; note: string }[];
  telegram?: { state: "sent" | "failed"; time: number; error?: string };
}
export interface Camera {
  id: string;
  name: string;
  zone: string;
  online: boolean;
  mode: Mode;
}
export interface Notice {
  id: string;
  time: number;
  incidentId: string;
  text: string;
  read: boolean;
  mode: Mode;
}
export interface Settings {
  threshold: number;
  interval: number;
  cooldown: number;
  retention: number;
  telegram: boolean;
  attachPhoto: boolean;
  notify: boolean;
  theme: "light" | "dark" | "system";
  mode: Mode;
  role?: "admin" | "specialist" | "manager";
}
export interface Store {
  schemaVersion?: number;
  incidents: Incident[];
  cameras: Camera[];
  notices: Notice[];
  settings: Settings;
}

const DAY = 86_400_000;
const MINUTE = 60_000;
const defaultSettings: Settings = {
  threshold: 0.65,
  interval: 600,
  cooldown: 30,
  retention: 30,
  telegram: false,
  attachPhoto: false,
  notify: true,
  theme: "light",
  mode: "demo",
  role: "specialist",
};
const baseCameras: Camera[] = [
  {
    id: "CAM-01",
    name: "Камера 01",
    zone: "Сборочный цех",
    online: true,
    mode: "demo",
  },
  {
    id: "CAM-02",
    name: "Камера 02",
    zone: "Зона разгрузки",
    online: true,
    mode: "demo",
  },
  {
    id: "CAM-03",
    name: "Камера 03",
    zone: "Склад материалов",
    online: true,
    mode: "demo",
  },
  {
    id: "CAM-04",
    name: "Камера 04",
    zone: "Северный вход",
    online: false,
    mode: "demo",
  },
  {
    id: "LOCAL-01",
    name: "Локальная камера",
    zone: "Рабочая зона",
    online: false,
    mode: "live",
  },
];

const demoZones = ["Южный вход", "Производственная линия №1", "Производственная линия №2", "Металлообрабатывающий цех", "Сварочный участок", "Зона погрузчиков", "Строительная площадка", "Логистический центр", "Техническая зона", "Главный проход", "Ремонтная мастерская", "Зона повышенной опасности"];
for (const [index, zone] of demoZones.entries()) baseCameras.splice(4 + index, 0, {id: `CAM-${String(index + 5).padStart(2, "0")}`, name: `Камера ${String(index + 5).padStart(2, "0")}`, zone, online: index % 5 !== 0, mode: "demo"});

export function seedStore(now = Date.now()): Store {
  const cameras = baseCameras.map((camera) => ({ ...camera }));
  const counts = Array.from({length: 28}, (_, day) => 5 + day % 5);
  const incidents: Incident[] = [];
  for (const [day, count] of counts.entries()) {
    for (let sequence = 0; sequence < count; sequence++) {
      const n = incidents.length;
      const camera = cameras[(day * 3 + sequence) % 16];
      const time =
        now - day * DAY - (6 + sequence * 83 + (day % 3) * 67) * MINUTE;
      incidents.push({
        id: "DEMO-" + (1000 - n),
        time,
        camera: camera.name,
        zone: camera.zone,
        type: "Отсутствие защитной каски",
        confidence: [0.96, 0.91, 0.94, 0.88, 0.92][n % 5],
        status:
          n < 3 || n % 17 === 0
            ? "pending"
            : n % 23 === 0
              ? "false"
              : n % 11 === 0
                ? "confirmed"
                : "resolved",
        photo: "/scenes/incident-" + (((day * 3 + sequence) % 4) + 1) + ".jpg",
        mode: "demo",
        note: "",
      });
    }
  }
  return {
    schemaVersion: 3,
    settings: { ...defaultSettings },
    cameras,
    incidents,
    notices: incidents.slice(0, 8).map((incident, i) => ({
      id: "N-" + incident.id,
      mode: "demo",
      time: incident.time,
      incidentId: incident.id,
      text: incident.type + " · " + incident.zone,
      read: i >= 3,
    })),
  };
}

export function prune(store: Store, now = Date.now()): Store {
  const days = Math.max(1, Math.min(365, store.settings.retention || 30));
  const since = now - days * DAY;
  const incidents = store.incidents.filter((row) => row.time >= since);
  const ids = new Set(incidents.map((row) => row.id));
  const notices = store.notices.filter(
    (row) => row.time >= since && ids.has(row.incidentId),
  );
  if (
    incidents.length === store.incidents.length &&
    notices.length === store.notices.length
  )
    return store;
  return { ...store, incidents, notices };
}

export type IncidentInput = Pick<
  Incident,
  "camera" | "zone" | "mode" | "confidence" | "photo" | "video"
> & { type?: string; time?: number };
export function addIncident(store: Store, input: IncidentInput): Store {
  const incident: Incident = {
    ...input,
    type: input.type || "Отсутствие защитной каски",
    id: (input.mode === "demo" ? "DEMO-" : "SV-") + crypto.randomUUID(),
    status: "pending",
    note: "",
    time: input.time ?? Date.now(),
  };
  const notices = store.settings.notify
    ? [
        {
          id: "N-" + incident.id,
          incidentId: incident.id,
          text: incident.type + " · " + incident.zone,
          time: incident.time,
          mode: incident.mode,
          read: false,
        },
        ...store.notices,
      ]
    : store.notices;
  return prune({
    ...store,
    incidents: [incident, ...store.incidents],
    notices,
  });
}

const transitions: Record<Status, Status[]> = {
  pending: ["confirmed", "false"],
  confirmed: ["resolved"],
  false: [],
  resolved: [],
};
export function reviewIncident(
  store: Store,
  id: string,
  status: Status,
  note?: string,
): Store {
  return {
    ...store,
    incidents: store.incidents.map((row) => {
      if (
        row.id !== id ||
        (row.status !== status && !transitions[row.status].includes(status))
      )
        return row;
      const updatedNote = note?.trim().slice(0, 2000) ?? row.note;
      return { ...row, status, note: updatedNote, history: row.status === status ? row.history : [...(row.history ?? []), {time:Date.now(),status,note:updatedNote}] };
    }),
  };
}

let dbPromise: Promise<IDBDatabase> | undefined;
function database() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("safevision-workstation", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("workspace");
    req.onerror = () => {
      dbPromise = undefined;
      reject(req.error);
    };
    req.onblocked = () => {
      dbPromise = undefined;
      reject(
        new Error("Закройте другие вкладки SafeVision и обновите страницу."),
      );
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = undefined;
      };
      resolve(db);
    };
  });
  return dbPromise;
}

type Snapshot = { version: number; data: Store };
let version = 0;
export async function loadStore(): Promise<Store> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workspace", "readwrite");
    const storage = tx.objectStore("workspace");
    let result: Snapshot;
    const req = storage.get("current");
    req.onsuccess = () => {
      const prior = req.result as Snapshot | undefined;
      const existing = prior?.data ?? seedStore();
      const upgraded = (existing.schemaVersion ?? 1) < 3;
      const template = upgraded ? seedStore() : undefined;
      const knownCameras = new Set(existing.cameras.map(camera => camera.id));
      const knownIncidents = new Set(existing.incidents.map(incident => incident.id));
      const migrated = upgraded && template ? {
        ...existing,
        schemaVersion: 3,
        cameras: [...existing.cameras, ...template.cameras.filter(camera => !knownCameras.has(camera.id) && camera.mode === "demo")],
        incidents: [...existing.incidents, ...template.incidents.filter(incident => !knownIncidents.has(incident.id))].sort((a,b)=>b.time-a.time),
      } : existing;
      const data = prune(migrated);
      // A local input stream cannot remain connected across page loads.
      const wasLive = data.cameras.some(
        (camera) => camera.mode === "live" && camera.online,
      );
      const reset = wasLive
        ? {
            ...data,
            cameras: data.cameras.map((camera) =>
              camera.mode === "live" ? { ...camera, online: false } : camera,
            ),
          }
        : data;
      if (!prior || reset !== prior.data) {
        result = { version: (prior?.version ?? 0) + 1, data: reset };
        storage.put(result, "current");
      } else result = prior;
    };
    tx.oncomplete = () => {
      version = result.version;
      resolve(result.data);
    };
    tx.onabort = () =>
      reject(tx.error ?? new Error("Не удалось открыть хранилище."));
  });
}

let writeQueue: Promise<void> = Promise.resolve();
async function writeSnapshot(store: Store) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("workspace", "readwrite");
    const storage = tx.objectStore("workspace");
    const req = storage.get("current");
    let conflict = false;
    req.onsuccess = () => {
      if ((req.result?.version ?? 0) !== version) {
        conflict = true;
        tx.abort();
        return;
      }
      storage.put(
        { version: version + 1, data: prune(store) } satisfies Snapshot,
        "current",
      );
    };
    tx.oncomplete = () => {
      version++;
      resolve();
    };
    tx.onabort = () =>
      reject(
        conflict
          ? new Error("Данные изменились в другой вкладке. Обновите страницу.")
          : new Error(
              "Не удалось сохранить данные. Проверьте свободное место в браузере.",
            ),
      );
  });
}
export function saveStore(store: Store) {
  const write = writeQueue.then(() => writeSnapshot(store));
  writeQueue = write.catch(() => {});
  return write;
}

export function csvText(rows: string[][]): string {
  const cell = (raw: string) => {
    const value = /^[\s]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + value.replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(";")).join("\r\n");
}
export function exportCsv(filename: string, rows: string[][]) {
  const url = URL.createObjectURL(
    new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : filename + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let telegramAccessKey = "";
export function setTelegramAccessKey(key: string) {
  telegramAccessKey = key.trim();
}
export function hasTelegramAccessKey() {
  return Boolean(telegramAccessKey);
}
export async function sendTelegram(
  incident: Incident,
  attachPhoto: boolean,
  accessKey = telegramAccessKey,
) {
  if (incident.mode !== "live")
    throw new Error("Отправка учебных событий в Telegram отключена.");
  if (!accessKey) throw new Error("Введите ключ оператора в настройках.");
  const payload = {
    id: incident.id,
    time: incident.time,
    camera: incident.camera,
    zone: incident.zone,
    mode: incident.mode,
    photo: attachPhoto ? incident.photo : undefined,
  };
  const response = await fetch("/api/telegram", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + accessKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(18000),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(
      result.error || "Не удалось отправить уведомление в Telegram.",
    );
  }
}
