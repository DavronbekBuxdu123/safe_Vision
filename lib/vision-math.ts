export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  missing: boolean;
  classId?: number;
  trackId?: number;
};
export const SIZE = 640;
export function letterbox(width: number, height: number) {
  const scale = SIZE / Math.max(width, height);
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  return { w, h, x: Math.floor((SIZE - w) / 2), y: Math.floor((SIZE - h) / 2) };
}
export function overlap(a: Box, b: Box) {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / (a.w * a.h + b.w * b.h - w * h || 1);
}
const clip = (v: number) => Math.min(1, Math.max(0, v));
export function decode(
  data: Float32Array,
  anchors: number,
  width: number,
  height: number,
  threshold: number,
  classes: readonly number[] = [1, 2],
): Box[] {
  const p = letterbox(width, height);
  const candidates: Box[] = [];
  for (let i = 0; i < anchors; i++) {
    const cx = data[i], cy = data[anchors + i],
      w = data[2 * anchors + i], h = data[3 * anchors + i];
    const x = clip((cx - w / 2 - p.x) / p.w),
      y = clip((cy - h / 2 - p.y) / p.h);
    const right = clip((cx + w / 2 - p.x) / p.w),
      bottom = clip((cy + h / 2 - p.y) / p.h);
    if (right <= x || bottom <= y) continue;
    for (const label of classes) {
      const confidence = data[(label + 4) * anchors + i];
      if (confidence < threshold) continue;
      candidates.push({ x, y, w: right - x, h: bottom - y,
        confidence, missing: label === 2 || label === 4 || label === 12,
        classId: label });
    }
  }
  candidates.sort((a, b) => b.confidence - a.confidence);
  const kept: Box[] = [];
  for (const box of candidates) {
    if (
      !kept.some(
        (other) => other.classId === box.classId && overlap(box, other) > 0.45,
      )
    )
      kept.push(box);
    if (kept.length >= 100) break;
  }
  return kept;
}
// Association is spatial and ephemeral. No identity data is produced.
export class ConfirmationGate {
  private prior: { box: Box; count: number; reported: boolean }[] = [];
  private emitted: { box: Box; at: number }[] = [];
  step(boxes: Box[], now: number, cooldown: number): Box[] {
    this.emitted = this.emitted.filter((e) => now - e.at < cooldown);
    const previous = [...this.prior];
    this.prior = boxes
      .filter((b) => b.missing)
      .map((box) => {
        let best = -1,
          score = 0.24;
        previous.forEach((p, i) => {
          const v = overlap(p.box, box);
          if ((p.box.classId ?? 2) === (box.classId ?? 2) && v > score) {
            best = i;
            score = v;
          }
        });
        const match = best < 0 ? undefined : previous.splice(best, 1)[0];
        return {
          box,
          count: (match?.count ?? 0) + 1,
          reported: match?.reported ?? false,
        };
      });
    const confirmed: Box[] = [];
    for (const t of this.prior) {
      if (t.count < 3 || t.reported) continue;
      t.reported = true;
      if (this.emitted.some((e) => (e.box.classId ?? 2) === (t.box.classId ?? 2) && overlap(e.box, t.box) >= 0.2)) continue;
      this.emitted.push({ box: t.box, at: now });
      confirmed.push(t.box);
    }
    return confirmed;
  }
}
