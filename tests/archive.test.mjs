import test from 'node:test';
import assert from 'node:assert/strict';
import {importArchive} from '../lib/archive.ts';
import {seedStore} from '../lib/data.ts';

test('archive import validates structure and rejects unsafe evidence URLs',async()=>{
  const seed=seedStore();
  const payload={format:'safevision-archive',version:1,cameras:seed.cameras,incidents:seed.incidents,notices:seed.notices};
  const file=record=>new File([JSON.stringify(record)],'archive.json',{type:'application/json'});
  const restored=await importArchive(file(payload));
  assert.equal(restored.incidents.length,seed.incidents.length);
  assert.equal(restored.cameras.filter(c=>c.mode==='live').every(c=>!c.online),true);
  const unsafe=structuredClone(payload);unsafe.incidents[0].photo='javascript:alert(1)';
  await assert.rejects(importArchive(file(unsafe)),/Некорректная запись события/);
  const duplicate=structuredClone(payload);duplicate.cameras[1].id=duplicate.cameras[0].id;
  await assert.rejects(importArchive(file(duplicate)),/Повторяющиеся/);
});
