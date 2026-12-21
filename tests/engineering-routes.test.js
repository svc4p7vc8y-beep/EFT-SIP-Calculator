import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { createProjectWorkspace, projectWorkspaceReducer } from '../src/react/state/project-tabs.js';

function example() {
  const p = createDefaultProject();
  Object.assign(p.services, {engineeringElectric:true, engineeringSewerage:true, engineeringVentilation:true});
  Object.assign(p.settings.engineering, {electricStage:'rough',sewerStage:'rough',ventilationStage:'rough'});
  p.plan.rooms = [{id:'a',name:'Кухня',x:0,y:0,w:4,h:10},{id:'b',name:'Ванная',x:4,y:0,w:4,h:10}];
  p.settings.links.engineeringFromPlan = false;
  return p;
}

function read(p) {
  const c = calculateProject(p);
  const rows = c.sections.find(section => section.key === 'engineering')?.lines || [];
  const s = c.engineering.settings;
  return {s, sources:c.inputs.systems, warnings:c.engineering.warnings.join(' '),
    lengths:[s.cableRoute,s.sewerLength,s.ventDuct],
    qty:id => rows.filter(r => r.catalogId === id).reduce((a,r) => a+r.qty,0)};
}

test('disabled legacy link cannot substitute 120/20/25 or five outlets for actual plan quantities', () => {
  const p = example();
  const {s,lengths,qty} = read(p);
  assert.deepEqual(lengths,[96,10,6]);
  assert.deepEqual([s.electricPoints,s.sewerPoints,s.ventGrilles],[40,4,2]);
  assert.equal(qty('LAB-072'),96);
  assert.equal(qty('LAB-071'),96);
  assert.equal(qty('MAT-130'),105.6);
  assert.equal(qty('MAT-166'),6.6);
  p.plan.rooms[1].include=false;
  assert.deepEqual(read(p).lengths,[48,5,3]);
  p.plan.rooms=[];
  const empty=read(p);
  assert.deepEqual(empty.lengths,[0,0,0]);
  for(const id of ['MAT-125','MAT-126','MAT-127','MAT-166','MAT-175','MAT-158','ENG-MAT-SEWER50']) assert.equal(empty.qty(id),0);
});

function traced() {
  const p=example();
  const route={floor:1,auto:true,fromId:'a',toId:'b',points:[],medium:'waste'};
  const cable={floor:1,auto:false,points:[{x:1,y:1,z:0},{x:4,y:1,z:0},{x:4,y:1,z:2}]};
  Object.assign(p.placement,{
    items:[{id:'a',floor:1,x:1,y:1,height:0,kind:'drain',layer:'sewer'},
      {id:'b',floor:1,x:4,y:1,height:1,kind:'stack',layer:'sewer'},
      {id:'g',floor:1,x:1,y:3,kind:'extract-grille',layer:'ventilation'},
      {id:'s',floor:1,x:2,y:3,kind:'power',layer:'electric'}],
    networks:{ sewer:[{...route,id:'s1',diameterMm:50},{...route,id:'s2',diameterMm:110,floor:2}],
      ventilation:[{...route,id:'v',medium:'supply-air',widthMm:204,heightMm:60}]},
    electricalRouteMode:'manual',
    circuits:[{id:'A',cable:'3×4'}],
    electricalBillSettings:{cableReservePercent:20,endAllowanceM:0.5},
    routes:[{...cable,id:'r',circuitId:'A'},{...cable,id:'a2',auto:true},{...cable,id:'r2',floor:2}],
  });
  return p;
}

test('routes measure elevations, active floor and active electrical mode with no duplicate power or reserve', () => {
  const p=traced();
  const {qty,s,lengths}=read(p);
  assert.deepEqual(lengths,[5,3.162,4]);
  assert.equal(qty('MAT-127'),7);
  for(const id of ['MAT-125','MAT-126','MAT-166','MAT-158']) assert.equal(qty(id),0);
  assert.deepEqual([qty('ENG-MAT-SEWER50'),qty('MAT-167'),qty('LAB-103')],[3.5,4.4,4]);
  assert.deepEqual([s.electricPoints,s.powerPoints,s.electricCircuits,s.sewerPoints,s.ventGrilles],[1,1,1,1,1]);
  p.placement.items[1].height=3;
  assert.deepEqual(read(p).lengths,[5,4.243,6]);
  p.placement.networks.sewer[0].diameterMm=110;
  assert.equal(read(p).qty('MAT-158'),4.7);
  p.placement.items.splice(1,1);
  assert.match(read(p).warnings,/Не учтено трасс/);
});

test('manual fields, plan override, history and reload preserve independent modes', () => {
  const p=traced();
  Object.assign(p.settings.engineering,{electricFromRoutes:false,sewerPointsAuto:false,sewerPoints:7,ventilationAuto:false,ventDuct:0});
  assert.deepEqual(read(p).lengths,[96,3.162,0]);
  assert.equal(read(p).s.sewerPoints,7);
  const old=example();
  Object.assign(old.settings.engineering,{cableRoute:32,sewerLength:12,ventDuct:3});
  let state=createProjectWorkspace(old);
  const current=()=>state.tabs[0].history.present;
  const act=type=>{state=projectWorkspaceReducer(state,{type,tabId:state.activeId,update:q=>{
    Object.assign(q.settings.engineering,{sewerAuto:true,sewerPointsAuto:false,sewerPoints:8});return q;
  }});};
  assert.deepEqual(read(current()).lengths,[32,12,3]);
  act('commit');act('undo');
  assert.deepEqual(read(current()).lengths,[32,12,3]);
  act('redo');
  const reopened=read(migrateProject(JSON.parse(JSON.stringify(current()))));
  assert.deepEqual(reopened.lengths,[32,10,3]);
  assert.equal(reopened.s.sewerPoints,8);
});

test('outside sewer is never charged without a distance, old ambiguous ten metres require confirmation', () => {
  const p=example(), s=p.settings.engineering;
  s.sewerStage='prefinish';
  assert.equal(read(p).qty('LAB-085'),0);
  assert.match(read(p).warnings,/Укажите длину наружной трассы/);
  s.externalSewerLength=10;
  assert.equal(read(migrateProject(p)).qty('LAB-085'),0);
  s.externalSewerLength=12;
  assert.equal(read(migrateProject(p)).qty('LAB-085'),12);
  Object.assign(s,{externalSewerLength:10,externalSewerConfirmed:true});
  assert.equal(read(migrateProject(p)).qty('LAB-085'),10);
  s.sewerStage='rough';
  assert.equal(read(p).qty('LAB-085'),0);
});
