import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';

test('Без свай — изменяется состав, остаются опоры и расчёт обвязки',()=>{
 for(const type of ['screw','reinforcedConcrete']){
  const p=createDefaultProject();
  p.settings.piles.pileType=type;
  const prev=calculateProject(p);
  const keep=c=>c.lines.filter(l=>l.id.startsWith('foundation:binding'));
  p.settings.piles.bindingOnly=true;
  const now=calculateProject(p);
  assert.equal(now.foundation.bindingOnly,true);
  assert.deepEqual(now.foundation.points,prev.foundation.points);
  assert.deepEqual(now.foundation.bindingLines,prev.foundation.bindingLines);
  assert.ok(keep(prev).length>=3);
  assert.deepEqual(now.lines.filter(l=>l.section==='foundation'),keep(prev));
  if(type==='screw')assert.equal(Math.round(prev.totals.total-now.totals.total),192000);
  p.settings.piles.bindingOnly=false;
  assert.deepEqual(calculateProject(p).totals,prev.totals);
  delete p.settings.piles.bindingOnly;
  assert.equal(migrateProject(p).settings.piles.bindingOnly,false);
 }
});
test('Без свай не исключает бетонные блоки и плиту',()=>{
 for(const type of ['concreteBlock','slab']){
  const p=createDefaultProject();
  p.settings.piles.pileType=type;
  const prev=calculateProject(p);
  p.settings.piles.bindingOnly=true;
  assert.deepEqual(calculateProject(p).totals,prev.totals);
 }
});
