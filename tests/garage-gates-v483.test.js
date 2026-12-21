import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {newGate,kitId,gateCatalogId} from '../src/react/data/garage-gates.js';
import {gatePriceKey,gateQuote} from '../src/react/calculations/garage-gates.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {applySharedPriceCatalog} from '../src/react/cloud/price-catalog.js';

const house=()=>{
  const p=createDefaultProject();
  p.plan.house={w:9,h:6};
  p.plan.rooms=[];p.plan.walls=[];p.plan.wallHeight=2.8;
  p.plan.openings=[2.5,6.5].map((x,i)=>({id:'gate'+i,type:'door',doorType:'garage',outer:true,
    orientation:'h',x,y:6,...newGate(),garageDoorType:i?'roller-shutter':'sectional-warm',garageDrive:'electric'}));
  return p;
};

const gates=p=>calculateProject(p).lines.filter(l=>l.section==='openings');
const at=(g,w,h)=>Object.assign(g,{width:w/1000,height:h/1000,garageBase:[w,h]});
test('standard RSD02, fixed kit and integrated roller motor are not counted twice',()=>{
  const p=house(),[a,b]=p.plan.openings;
  assert.deepEqual([a.width,a.height],[2.5,2.2]);
  assert.equal(gateQuote(p,a).panel,105923);
  at(a,4000,2500);
  at(b,3000,2500);
  const items=gates(p);
  assert.deepEqual(items.map(l=>[l.catalogId,l.qty,l.price]),[
    ['MAT-GATE-RSD02',1,197833],[kitId,1,33147],['LAB-110',1,8000],
    ['MAT-GATE-ROLL-AUTO',1,98127],['LAB-110',1,8000]]);
  assert.ok(items.every(l=>[...p.priceLab,...p.priceMat].some(i=>i.id===l.catalogId&&i.unit===l.unit)));
  assert.equal(gateQuote(p,a).price+8000,238980);
  b.garageDrive=a.garageDrive='manual';
  assert.equal(gateQuote(p,b).price,95600);
  assert.equal(gateQuote(p,a).price+8000,205833);
  assert.ok(!gates(p).some(l=>l.catalogId===kitId));
  b.garageDrive='electric';
  assert.equal(gateQuote(p,at(b,4000,2500)).price,167000);
  b.garageDrive='manual';
  assert.ok(gateQuote(p,b).warning);
});
test('edits scale the nearest supplier sample by net area, drive and labour stay fixed',()=>{
  const p=house(),[a,b]=p.plan.openings;
  at(a,3000,2500);at(b,3000,2500);
  a.width=b.width=3.3;
  const reopened=migrateProject(JSON.parse(JSON.stringify(p)));
  const items=gates(reopened);
  assert.deepEqual(items.map(i=>i.price),[Math.round(136488*1.1),33147,8000,Math.round(105559*3300*2500/(3200*2600)),8000]);
  assert.deepEqual(reopened.plan.openings[0].garageBase,[3000,2500]);
  p.services.doors=false;
  assert.equal(gates(p).length,0);
});
test('area-only legacy projects retain prices until drive selection; quoted totals include the drive',()=>{
  const p=house(),[a,b]=p.plan.openings;
  for(const g of [a,b]){at(g,4000,2500);delete g.garageBase;delete g.garageDrive;}
  const old=migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(gates(old).map(l=>l.price*l.qty),[232000,8000,221300,8000]);
  a.garageDrive='electric';
  a.garagePrices={[gatePriceKey(a)]:211111};
  assert.deepEqual(gates(p).map(l=>l.price*l.qty),[211111,8000,221300,8000]);
  assert.equal(gateQuote(p,{...a,garageDrive:'manual'}).price,197833);
  assert.equal(gateQuote(p,{...a,width:3}).manual,false);
  b.includeInEstimate=false;
  assert.equal(gates(p).length,2);
});
test('old shared catalog gets missing samples and keeps explicit server prices',()=>{
  const p=house(),[g]=p.plan.openings;
  const catalog={priceMat:p.priceMat.filter(r=>!r.id.startsWith('MAT-GATE-')),priceLab:p.priceLab};
  const before=structuredClone(catalog);
  const merged=applySharedPriceCatalog(p,catalog,1);
  assert.deepEqual(catalog,before);
  assert.equal(gateQuote(merged,g).motor,33147);
  const row=merged.priceMat.find(r=>r.id===gateCatalogId(g));
  catalog.priceMat.push({...row,price:200000});
  const edited=applySharedPriceCatalog(p,catalog,2);
  assert.equal(gateQuote(edited,at(g,4000,2500)).panel,200000);
  assert.equal(edited.priceMat.filter(r=>r.id===row.id).length,1);
});
test('3D provides separate panels, seals and tracks versus a rolling curtain and box',()=>{
  const p=house();
  const c=calculateProject(p),t=calculateProductionCutting(p,c);
  const gates3D=productionScene(t,p).panels.filter(m=>m.garageDoor);
  assert.equal(gates3D.filter(m=>m.materialKey==='sectional'&&m.thickness===40).length,4);
  assert.equal(gates3D.filter(m=>m.materialKey==='roller').length,1);
  assert.equal(gates3D.filter(m=>m.id.includes(':track-')).length,2);
  assert.ok(gates3D.some(m=>m.id==='door:gate1:roll-box'));
  assert.ok(gates3D.some(m=>m.id==='door:gate1:bottom-bar'));
  assert.ok(gates3D.every(m=>m.referenceOnly));
});
