import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {buildCommercialScope} from '../src/react/calculations/commercial-scope.js';
import {paintAllTimberRooms} from '../src/react/calculations/internal-model.js';
import {timberTreatmentVolume} from '../src/react/calculations/timber-treatment.js';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {createWindowFromReference,WINDOW_REFERENCE} from '../src/react/state/window-products.js';
import {changeEstimateLine} from '../src/react/state/estimate-edits.js';

const copy=p=>migrateProject(JSON.parse(JSON.stringify(p)));
const row=(c,key)=>c.lines.find(l=>l.id==='engineering:'+key);
const summary=(p,c,options)=>buildCommercialScope(p,c,options).find(g=>g.key==='engineering')?.summary||'';

test('The heating scope reflects billed materials, boiler-only mode never charges floor thermostats',()=>{
  const p=createDefaultProject();
  p.services.engineeringHeating=true;
  const s=p.settings.engineering;
  Object.assign(s,{assemblyVersion:1,heatingStage:'complete',heatingAuto:false,heatingArea:65.21,
    heatingRoomThermostats:6,heatingBoilerType:'electric',screedThicknessMm:70,underfloorHeating:false});
  const boiler=calculateProject(p);
  assert.ok(row(boiler,'heating-boiler'));
  assert.doesNotMatch(summary(p,boiler),/стяжк|тёпл/);
  assert.ok(!row(boiler,'heating-thermostats'));
  s.underfloorHeating=true;
  const floor=calculateProject(p);
  assert.equal(row(floor,'heating-thermostats').qty,6);
  assert.equal(row(floor,'heating-screed-extra').qty,130.42);
  assert.equal(row(floor,'heating-floor-work').qty,65.21);
  assert.ok(row(floor,'heating-manifold').qty>0);
  assert.match(summary(p,floor),/водяной тёплый пол.*стяжка 70/);
  assert.match(summary(p,floor,{includeLabor:false}),/материалы для стяжки 70/);
  s.heatingArea=0;
  const empty=calculateProject(p);
  assert.ok(row(empty,'heating-boiler')&&!row(empty,'heating-thermostats'));
  assert.ok(empty.engineering.warnings.some(t=>t.includes('площадь укладки')));
});

test('Optional borehole entry, water equipment and fixtures are billed once and respect stage and local overrides',()=>{
  const p=createDefaultProject();
  p.services.engineeringPlumbing=true;
  const s=p.settings.engineering;
  Object.assign(s,{assemblyVersion:1,waterSource:'borehole',waterStage:'complete',boreholeEntry:true,wellRoute:10,
    wellPump:true,wellAutomation:true,frostProtection:true,mainFilter:true,storageHeater:true,sanitaryFixtures:true,mixerCount:2});
  const c=calculateProject(p);
  for(const key of ['well-pump','well-automation','main-filter','water-heater','washbasin','toilet'])
    assert.equal(row(c,key).qty,1,key);
  assert.equal(row(c,'well-pump').price,18750);
  assert.equal(row(c,'well-trench').qty,10);
  assert.equal(row(c,'well-pnd').qty,11);
  assert.equal(row(c,'mixers').qty,2);
  assert.ok(!row(c,'well-rings'));
  assert.match(summary(p,c),/скважина .*ввод .*насос.*бойлер 80 л.*фильтр/);
  changeEstimateLine(p,row(c,'well-pump'),{price:19990});
  assert.equal(row(calculateProject(copy(p)),'well-pump').price,19990);
  assert.equal(p.priceMat.find(l=>l.id==='ENG-MAT-BOREHOLE-PUMP').price,18750);
  s.waterStage='rough';
  const rough=calculateProject(p);
  assert.ok(row(rough,'borehole')&&!row(rough,'well-pump')&&!row(rough,'mixers')&&!row(rough,'water-heater'));
  s.waterStage='complete';
  s.boreholeEntry=false;
  assert.ok(!row(calculateProject(p),'well-trench'));
});

test('45 sockets include the five dedicated outlets and five corresponding breakers',()=>{
  const p=createDefaultProject();
  p.services.engineeringElectric=true;
  Object.assign(p.settings.engineering,{assemblyVersion:1,electricPointsAuto:false,electricStage:'complete',electricPanel:true,
    socketPoints:40,powerPoints:5,electricCircuits:8,dedicatedPowerLines:true});
  const c=calculateProject(copy(p));
  assert.equal(row(c,'electric-sockets').qty+row(c,'electric-power-sockets').qty,45);
  assert.equal(row(c,'electric-power-breakers').qty,5);
  assert.equal(row(c,'electric-breakers').qty,3);
});

test('Batch painting skips disabled rooms, non-timber walls and existing extra coats',()=>{
  const p=createDefaultProject();
  p.settings.internal.roomFinishes={};
  const rooms=[{}, {enabled:false}, {wallsFinish:'tile'}, {timberPaintCoats:2}].map((settings,id)=>
    ({id:'r'+id,floor:1,settings:{wallsFinish:'timber',...settings}}));
  paintAllTimberRooms(p,rooms);
  assert.deepEqual(Object.keys(p.settings.internal.roomFinishes),['1:r0']);
  assert.equal(p.settings.internal.roomFinishes['1:r0'].timberPaintCoats,1);
});

test('Treatment counts cubic and linear timber once, catalog seeds agree and treatment can be switched off',()=>{
  const p=createDefaultProject();
  const seed=JSON.parse(readFileSync(new URL('../server/beget-api/price-catalog.seed.json',import.meta.url)));
  for(const [table,id] of [['priceMat','ENG-MAT-BOREHOLE-PUMP'],['priceLab','ENG-LAB-TIMBER-TREATMENT']])
    assert.deepEqual(seed[table].filter(l=>l.id===id),[p[table].find(l=>l.id===id)]);
  const line=(catalogId,qty,unit,kind='material')=>({catalogId,qty,unit,kind});
  assert.equal(timberTreatmentVolume([{lines:[line('MAT-006',10,'м'),line('MAT-023',2,'м³'),line('MAT-023',1,'м³','labor')]}]),2.065);
  const treatment=c=>c.lines.find(l=>l.catalogId==='ENG-LAB-TIMBER-TREATMENT');
  assert.ok(!treatment(calculateProject(p)));
  p.settings.sip.timberTreatment=true;
  const c=calculateProject(copy(p));
  assert.equal(treatment(c).price,2500);
  assert.equal(treatment(c).qty,timberTreatmentVolume(c.sections));
});

test('Plan-driven rectangular glass doors follow their opening, including undo and redo, without touching other products',()=>{
  const p=createDefaultProject();
  p.plan.openings=[{id:'o',outer:true,type:'window',x:2,y:0,width:1,height:2.05,angle:0}];
  const door=createWindowFromReference(WINDOW_REFERENCE.items.find(i=>i.shape==='rectangle')||WINDOW_REFERENCE.items[1]);
  Object.assign(door,{kind:'door',shape:'rectangle',openingId:'o',widthMm:900,heightMm:1600,
    installationGaps:{leftMm:10,rightMm:10,topMm:10,bottomMm:10},roughOpening:{source:'Размер проёма на плане'}});
  p.windowProducts=[door];
  const manual=structuredClone(p);
  manual.windowProducts[0].roughOpening=null;
  assert.equal(copy(manual).windowProducts[0].widthMm,900);
  let state=createProjectWorkspace(p);
  const size=()=>state.tabs[0].history.present.windowProducts.map(i=>[i.widthMm,i.heightMm]);
  assert.deepEqual(size(),[[980,2030]]);
  const q=state.tabs[0].history.present;
  assert.equal(q.plan.openings[0].width,1);
  assert.match(buildCommercialScope(q,calculateProject(q)).find(g=>g.key==='openings').summary,/окна: 0 · двери: 1/);
  state=projectWorkspaceReducer(state,{type:'commit',update:n=>{n.plan.openings[0].width=1.2;return n;}});
  assert.deepEqual(size(),[[1180,2030]]);
  state=projectWorkspaceReducer(state,{type:'undo'});
  assert.deepEqual(size(),[[980,2030]]);
  state=projectWorkspaceReducer(state,{type:'redo'});
  assert.deepEqual(size(),[[1180,2030]]);
});
