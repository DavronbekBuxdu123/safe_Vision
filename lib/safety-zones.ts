import type { Box } from "./vision-math";
export type ZoneRect = { x: number; y: number; w: number; h: number };
export function zoneEntries(boxes: Box[], zone: ZoneRect): Box[] {
  return boxes.filter(b => b.classId === 0 && b.x + b.w / 2 >= zone.x && b.x + b.w / 2 <= zone.x + zone.w && b.y + b.h >= zone.y && b.y + b.h <= zone.y + zone.h)
    .map(b => ({...b, classId: 100, missing: true}));
}
export function drawZone(ctx: CanvasRenderingContext2D, zone: ZoneRect, active: boolean) {
  const {width:w,height:h}=ctx.canvas;
  ctx.fillStyle=active?"#ef44442a":"#2589ff22";
  ctx.strokeStyle=active?"#fb5868":"#53afff";
  ctx.lineWidth=Math.max(2,w/400);
  ctx.setLineDash([Math.max(6,w/100),Math.max(4,w/160)]);
  ctx.fillRect(zone.x*w,zone.y*h,zone.w*w,zone.h*h);
  ctx.strokeRect(zone.x*w,zone.y*h,zone.w*w,zone.h*h);
  ctx.setLineDash([]);
  const size=Math.max(12,Math.round(w/72));
  ctx.font=`600 ${size}px system-ui`;
  ctx.fillStyle=active?"#cf253a":"#0066d8";
  ctx.fillRect(zone.x*w,Math.max(0,zone.y*h-size-8),Math.min(w-zone.x*w,size*13),size+8);
  ctx.fillStyle="white";
  ctx.fillText("Ограниченная зона",zone.x*w+4,Math.max(size,zone.y*h-6));
}
