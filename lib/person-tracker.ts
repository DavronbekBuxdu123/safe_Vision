import type { Box } from "./vision-math";
function overlap(a:Box,b:Box){const w=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));const h=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));return w*h/(a.w*a.h+b.w*b.h-w*h||1)}
/** Temporary, frame-local association. IDs reset for every source; no biometrics. */
export class PersonTracker {
  private next = 1;
  private tracks: { id: number; box: Box; misses: number }[] = [];
  step(boxes: Box[]): Box[] {
    const people = boxes.filter(b => b.classId === 0);
    const available = [...this.tracks];
    const updated: typeof this.tracks = [];
    for (const box of people) {
      let best = -1, score = 0;
      for (let i=0;i<available.length;i++) {
        const other=available[i].box;
        const cx=box.x+box.w/2,cy=box.y+box.h/2;
        const ox=other.x+other.w/2,oy=other.y+other.h/2;
        const distance=Math.hypot(cx-ox,cy-oy);
        const matchScore=overlap(box,other)*2+Math.max(0,.15-distance);
        if ((overlap(box,other)>.15 || distance<.08) && matchScore>score){best=i;score=matchScore}
      }
      const matched=best>=0?available.splice(best,1)[0]:undefined;
      box.trackId=matched?.id ?? this.next++;
      updated.push({id:box.trackId,box,misses:0});
    }
    this.tracks=[...updated,...available.map(t=>({...t,misses:t.misses+1})).filter(t=>t.misses<2)];
    return people;
  }
}
export function crowdAlert(people:Box[],limit:number):Box[] {
  if(people.length<=limit) return [];
  return [{x:0,y:0,w:1,h:1,confidence:Math.min(...people.map(p=>p.confidence)),missing:true,classId:101}];
}
