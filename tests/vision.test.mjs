import { test } from "node:test";
import assert from "node:assert/strict";
import { PersonTracker,crowdAlert } from "../lib/person-tracker.ts";
import { zoneEntries } from "../lib/safety-zones.ts";
import { ConfirmationGate, decode, letterbox } from "../lib/vision-math.ts";
const target = {
  missing: true,
  x: 0.2,
  y: 0.1,
  w: 0.1,
  h: 0.15,
  confidence: 0.85,
};
test("Поля 16:9 удаляются при обратном отображении, NMS подавляет дубликаты", () => {
  assert.deepEqual(letterbox(1280, 720), { x: 0, y: 140, w: 640, h: 360 });
  const n = 3,
    raw = new Float32Array(18 * n);
  for (let i = 0; i < n; i++) {
    raw[i] = 320;
    raw[n + i] = 320;
    raw[2 * n + i] = 128;
    raw[3 * n + i] = 72;
    raw[(i === 2 ? 5 : 6) * n + i] = 0.9 - i * 0.05;
  }
  const boxes = decode(raw, n, 1280, 720, 0.5);
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].missing, true);
  assert.equal(boxes[1].missing, false);
  assert.equal(boxes[0].x, 0.4);
  assert.equal(boxes[0].y, 0.4);
});
test("Нужны три последовательных наблюдения одной области; повтор блокируется", () => {
  const gate = new ConfirmationGate();
  gate.step([target], 0, 5000);
  gate.step([], 200, 5000);
  for (const t of [400, 600])
    assert.equal(gate.step([target], t, 5000).length, 0);
  assert.equal(gate.step([target], 800, 5000).length, 1);
  assert.equal(gate.step([target], 1000, 5000).length, 0);
  assert.equal(gate.step([{ ...target, x: 0.7 }], 1200, 5000).length, 0);
  assert.equal(gate.step([{ ...target, x: 0.7 }], 1400, 5000).length, 0);
  assert.equal(gate.step([{ ...target, x: 0.7 }], 1600, 5000).length, 1);
  for (let t = 2000; t <= 10000; t += 500)
    assert.equal(gate.step([{ ...target, x: 0.7 }], t, 5000).length, 0);
});

test("Отсутствие жилета декодируется отдельно и не смешивается с каской", () => {
  const n=1, raw=new Float32Array(18*n);
  raw[0]=320;raw[1]=320;raw[2]=160;raw[3]=200;
  raw[6]=.9;raw[8]=.8;
  const boxes=decode(raw,n,640,640,.5,[1,2,3,4]);
  assert.deepEqual(boxes.map(b=>b.classId),[2,4]);
  const gate=new ConfirmationGate();
  for(const time of [0,100]) assert.equal(gate.step(boxes,time,5000).length,0);
  assert.deepEqual(gate.step(boxes,200,5000).map(b=>b.classId),[2,4]);
  assert.equal(gate.step(boxes,300,5000).length,0);
});

test("Граница зоны учитывает нижнюю точку настоящего person-box", () => {
  const person={x:.4,y:.3,w:.1,h:.5,confidence:.8,missing:false,classId:0};
  const zone={x:.3,y:.4,w:.4,h:.55};
  assert.equal(zoneEntries([person],zone).length,1);
  assert.equal(zoneEntries([{...person,x:.85}],zone).length,0);
  assert.equal(zoneEntries([{...person,classId:1}],zone).length,0);
});

test("Временные ID сохраняются между кадрами и сбрасываются на новом источнике",()=>{
 const tracker=new PersonTracker();const a={x:.2,y:.2,w:.2,h:.4,confidence:.9,missing:false,classId:0};
 const first=tracker.step([{...a},{...a,x:.65}]);assert.deepEqual(first.map(b=>b.trackId),[1,2]);
 const second=tracker.step([{...a,x:.22},{...a,x:.66}]);assert.deepEqual(second.map(b=>b.trackId),[1,2]);
 assert.equal(crowdAlert(second,1)[0].classId,101);
 assert.equal(crowdAlert(second,2).length,0);
 assert.equal(new PersonTracker().step([{...a}])[0].trackId,1);
});
