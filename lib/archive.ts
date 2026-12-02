import type { Camera, Incident, Notice, Store } from './data';

const archiveVersion = 1;
const supportedPhoto = (value: string) => /^\/scenes\/incident-[1-4]\.jpg$/.test(value) || /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value);
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length <= limit;
const modes = ['demo', 'live'];
const statuses = ['pending', 'confirmed', 'false', 'resolved'];

async function encodeVideo(blob?: Blob) {
  if (!blob) return undefined;
  if (blob.size > 12_000_000) throw Error('Видео превышает 12 МБ. Удалите большой фрагмент перед экспортом.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { type: blob.type, base64: btoa(binary) };
}

export async function exportArchive(store: Store) {
  const incidents = await Promise.all(store.incidents.map(async ({video, ...incident}) => ({...incident, video: await encodeVideo(video)})));
  const content = JSON.stringify({format:'safevision-archive',version:archiveVersion,exportedAt:new Date().toISOString(),cameras:store.cameras,incidents,notices:store.notices});
  const url = URL.createObjectURL(new Blob([content], {type:'application/json'}));
  const link = document.createElement('a'); link.href=url; link.download='safevision-archive.json'; document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export async function importArchive(file: File): Promise<Pick<Store,'cameras'|'incidents'|'notices'>> {
  if (file.size > 50_000_000) throw Error('Архив превышает 50 МБ.');
  let value: unknown;
  try { value = JSON.parse(await file.text()); } catch {throw Error('Не удалось прочитать JSON архив.');}
  if (!value || typeof value !== 'object') throw Error('Неверный формат архива.');
  const archive = value as Record<string,unknown>;
  if (archive.format !== 'safevision-archive' || archive.version !== archiveVersion || !Array.isArray(archive.cameras) || !Array.isArray(archive.incidents) || !Array.isArray(archive.notices) || archive.cameras.length>256 || archive.incidents.length>10000 || archive.notices.length>10000) throw Error('Формат или размер архива не поддерживается.');
  const cameras: Camera[] = archive.cameras.map((item:unknown) => {
    const c=item as Camera;
    if (!c || !text(c.id,80)|| !c.id || !text(c.name,70)|| !c.name || !text(c.zone,90)|| !c.zone || typeof c.online!=='boolean'|| !modes.includes(c.mode)) throw Error('Некорректная запись камеры.');
    return {id:c.id,name:c.name,zone:c.zone,online:c.mode==='live'?false:c.online,mode:c.mode};
  });
  if (new Set(cameras.map(c=>c.id)).size!==cameras.length) throw Error('Повторяющиеся идентификаторы камер.');
  const incidents: Incident[] = await Promise.all(archive.incidents.map(async (item:unknown) => {
    const i=item as Incident & {video?: {type:string;base64:string}};
    if (!i || !text(i.id,90)||!i.id || !Number.isFinite(i.time) || i.time<0 || !text(i.camera,70)|| !text(i.zone,90)|| !text(i.type,120)|| typeof i.confidence!=='number'||i.confidence<0||i.confidence>1|| !modes.includes(i.mode)||!statuses.includes(i.status)||!text(i.note,2000)|| !text(i.photo,4_000_000)|| !supportedPhoto(i.photo)) throw Error('Некорректная запись события.');
    let video: Blob|undefined;
    if (i.video) {
      if (!['video/webm','video/mp4'].includes(i.video.type) || !text(i.video.base64,17_000_000) || !/^[A-Za-z0-9+/]+={0,2}$/.test(i.video.base64)) throw Error('Некорректный видеофрагмент.');
      const binary=atob(i.video.base64); video=new Blob([Uint8Array.from(binary,ch=>ch.charCodeAt(0))],{type:i.video.type});
    }
    const assignee = i.assignee && text(i.assignee,70) ? i.assignee : undefined;
    const history = Array.isArray(i.history) && i.history.length < 1000 && i.history.every(entry=>Number.isFinite(entry.time) && statuses.includes(entry.status) && text(entry.note,2000)) ? i.history.map(entry=>({time:entry.time,status:entry.status,note:entry.note})) : undefined;
    return {id:i.id,time:i.time,camera:i.camera,zone:i.zone,type:i.type,confidence:i.confidence,status:i.status,note:i.note,photo:i.photo,video,mode:i.mode,assignee,history};
  }));
  if (new Set(incidents.map(i=>i.id)).size!==incidents.length) throw Error('Повторяющиеся идентификаторы событий.');
  const ids=new Set(incidents.map(i=>i.id));
  const notices: Notice[]=archive.notices.map((item:unknown)=>{
    const n=item as Notice;
    if (!n||!text(n.id,100)||!Number.isFinite(n.time)||!text(n.incidentId,90)||!ids.has(n.incidentId)||!text(n.text,300)||typeof n.read!=='boolean'||!modes.includes(n.mode)) throw Error('Некорректное уведомление.');
    return {id:n.id,time:n.time,incidentId:n.incidentId,text:n.text,read:n.read,mode:n.mode};
  });
  return {cameras,incidents,notices};
}
