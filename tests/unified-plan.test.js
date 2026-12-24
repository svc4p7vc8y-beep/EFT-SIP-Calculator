import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {furnishingPlan,purposeOf,spaceFor,autoItem} from '../src/react/planner/furnishing.js';
import {stampSource,placeSample,insertSample} from '../src/react/planner/repeat-opening.js';
import {suggestWindowForOpening} from '../src/react/state/window-choice.js';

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
test('Обстановка остаётся в комнате, сохраняет ручные правки и не меняет смету',()=>{
 const p=createDefaultProject(),plan=p.plan;
 const total=calculateProject(p).totals;
 const rooms=plan.rooms.map(r=>[r,purposeOf(r)]);
 const {added}=furnishingPlan(plan,1,[],rooms);
 assert.ok(added.some(i=>i.kind==='bed'));
 assert.ok(added.some(i=>i.kind==='sofa'));
 assert.ok(!added.some(i=>i.roomId===rooms.find(([r])=>r.name==='Коридор')[0].id));
 for(const [i,item] of added.entries()){
  const r=plan.rooms.find(r=>r.id===item.roomId);
  assert.equal(spaceFor(plan,r,[],added.slice(0,i))(item),'');
 }
 added[0].autoPose=null;
 p.placement.items=added;
 assert.deepEqual(calculateProject(p).totals,total);
 p.settings.piles.bindingOnly=true;
 for(const result of [migrateProject(JSON.parse(JSON.stringify(p))),projectFromPlanFile(createDefaultProject(),createPlanTransfer(p))]){
  assert.equal(result.placement.items.length,added.length);
  assert.equal(result.settings.piles.bindingOnly,true);
  assert.equal(autoItem(result.placement.items[1]),true);
  const next=furnishingPlan(result.plan,1,result.placement.items,rooms,[],1);
  assert.equal(next.remove.has(added[0].id),false);
  assert.equal(next.remove.has(added[1].id),true);
 }
});
test('Повтор по образцу создаёт отдельные проёмы и не даёт наложить их друг на друга',()=>{
 const p=createDefaultProject(),plan=p.plan;
 const original=placeSample(plan,stampSource(),{x:2,y:0});
 plan.openings.push(original);
 const product=suggestWindowForOpening(p,original.id);
 assert.ok(product);
 const source=stampSource(original,product);
 const clone=placeSample(plan,source,{x:5,y:0});
 assert.notEqual(original.id,clone.id);
 assert.equal(original.width,clone.width);
 insertSample(p,plan,clone,source);
 assert.equal(p.windowProducts.filter(w=>w.openingId===clone.id).length,1);
 assert.throws(()=>placeSample(plan,source,{x:5,y:0}),/уже есть проём/);
 assert.throws(()=>placeSample(plan,source,{x:4,y:5}),/наружную/);
 const q=projectFromPlanFile(createDefaultProject(),createPlanTransfer(p));
 assert.ok(q.windowProducts.find(w=>w.openingId===clone.id));
});
