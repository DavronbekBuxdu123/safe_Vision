import * as ort from 'onnxruntime-web/wasm';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {decode} from '../lib/vision-math.ts';
import {zoneEntries} from '../lib/safety-zones.ts';
ort.env.wasm.numThreads=1;
const session=await ort.InferenceSession.create(await readFile('public/models/ppe.onnx'),{executionProviders:['wasm']});
for(const file of process.argv.slice(2)){
 const raw=execFileSync('ffmpeg',['-v','error','-i',file,'-vf','scale=640:640:force_original_aspect_ratio=decrease,pad=640:640:(ow-iw)/2:(oh-ih)/2:color=0x727272','-pix_fmt','rgb24','-f','rawvideo','-frames:v','1','pipe:1'],{maxBuffer:2e6});
 const plane=640*640,rgb=new Float32Array(plane*3);for(let i=0;i<plane;i++){rgb[i]=raw[i*3]/255;rgb[plane+i]=raw[i*3+1]/255;rgb[2*plane+i]=raw[i*3+2]/255}
 const input=new ort.Tensor('float32',rgb,[1,3,640,640]);const out=(await session.run({images:input})).output0;
 const boxes=decode(out.data,8400,640,640,.25,[0,1,2,3,4,8,9,10,11,12]);const by={};for(const b of boxes)(by[b.classId]??=[]).push(Math.round(b.confidence*100));console.log(file,JSON.stringify(by)); if(file.endsWith('/vest.webp')) assert.ok((by[4]||[]).some(score=>score>=50),'Модель не обнаружила отсутствие жилета'); if(file.endsWith('/people.webp')) assert.equal((by[0]||[]).length,3,'Модель должна распознать три человека'); if(file.endsWith('/zone.webp')){const count=zoneEntries(boxes,{x:.3,y:.4,w:.4,h:.55}).length;console.log('Геометрическая зона:',count);assert.ok(count>0,'Люди не вошли в выбранную область');} out.dispose();input.dispose();
}
await session.release();
