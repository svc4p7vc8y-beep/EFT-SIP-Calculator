import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject, migrateProject} from '../src/react/state/project-model.js';
import {parameterScope, setScopeSection, setScopeService} from '../src/react/state/parameter-scope.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {preparePartitions, partitionSections, editPartitions} from '../src/react/planner/partition-workspace.js';
import {partitionTargets,resolvePartitionPoint,partitionDrag,freePartitionEnds} from '../src/react/planner/partition-snapping.js';

test('individual choices, restore and select all use the same available switches',()=>{
  const project=createDefaultProject();
  const off=structuredClone(project.services);
  for(const id of ['sip','engineering','openings']){
    const scope=()=>parameterScope(project.services,1,project.settings.pausedSections);
    const {keys}=scope().switches[id];
    setScopeSection(project,id,false);
    setScopeService(project,keys[0],true);
    assert.equal(scope().sections[id].state,'partial');
    setScopeSection(project,id,false);
    setScopeSection(project,id,true);
    assert.equal(scope().sections[id].included,1);
    setScopeSection(project,id,true,{all:true});
    assert.equal(scope().sections[id].state,'on');
    setScopeSection(project,id,false);
    assert.equal(scope().sections[id].included,0);
    setScopeService(project,keys[1],true);
    assert.deepEqual(keys.filter(scope().enabled),[keys[1]]);
  }
  assert.equal(project.services.sipSecondFloor,off.sipSecondFloor);
  assert.equal(project.services.roof,off.roof);
});

const vertical={id:'b',x1:3.17,y1:.174,x2:3.17,y2:2};
const horizontal={id:'a',x1:.174,y1:2,x2:5.826,y2:2};
const box=(...walls)=>({walls,house:{w:6,h:4},wallThickness:.174});
test('partition drawing uses finite endpoints, wall faces and T nodes, with a magnet override',()=>{
  const targets=partitionTargets(box(vertical,horizontal));
  const resolve=p=>resolvePartitionPoint(p,targets,.25).point;
  assert.deepEqual(resolve({x:3.21,y:2.08}),{x:3.17,y:2});
  assert.deepEqual(resolve({x:3.21,y:.19}),{x:3.17,y:.174});
  assert.deepEqual(resolve({x:2,y:.19}),{x:2,y:.174});
  assert.deepEqual(resolve({x:3.21,y:3}),{x:3.21,y:3});
  const free=resolvePartitionPoint({x:3.21,y:2.08},targets,0);
  assert.deepEqual(free,{point:{x:3.21,y:2.08},snap:null});
  const tip=partitionTargets(box(vertical));
  assert.deepEqual(resolvePartitionPoint({x:3.2,y:1.955},tip,.1).point,{x:3.17,y:2});
  assert.deepEqual(resolvePartitionPoint({x:3.2,y:1.955},tip,.01).point,{x:3.2,y:1.955});
});

test('diagonal projection, true crossing and square approach land on a real segment',()=>{
  const diagonal={id:'d',x1:1,y1:1,x2:3,y2:3};
  const targets=partitionTargets(box(diagonal));
  assert.deepEqual(resolvePartitionPoint({x:1.52,y:1.48},targets,.1).point,{x:1.5,y:1.5});
  assert.deepEqual(resolvePartitionPoint({x:1.52,y:1.48},targets,.1,{x:1.5,y:.174}).point,{x:1.5,y:1.5});
  const both=partitionTargets(box(diagonal,horizontal));
  assert.deepEqual(resolvePartitionPoint({x:1.97,y:2.04},both,.1).point,{x:2,y:2});
  const obliqueEnd=resolvePartitionPoint({x:2.99,y:3.05},targets,.1,{x:2.9,y:.174});
  assert.deepEqual(obliqueEnd.point,{x:3,y:3});
});

test('visible pile centers and purlin nodes attract a drag, hidden references do not',()=>{
  const section=partitionSections(box(horizontal))[0];
  const from={x:1,y:2}, to={x:1.15,y:2.39};
  const refs={piles:[{x:1.8,y:2.416}],nodes:[{x:4,y:3.055}]};
  const targets=partitionTargets(box(horizontal),refs);
  const a=partitionDrag(section,from,to,targets,.13);
  assert.equal(a.mm,416);
  assert.equal(a.snap.label,'Свая');
  assert.equal(partitionDrag(section,from,{x:1,y:3},targets,.13).mm,1055);
  assert.equal(partitionDrag(section,from,to,partitionTargets(box(horizontal)),.13).mm,390);
  assert.equal(partitionDrag(section,from,to,targets,0).snap,null);
  assert.equal(partitionDrag(section,from,to,partitionTargets(box(horizontal),{base:[{...horizontal,y1:2.398,y2:2.398}]}),.13).mm,398);
});

test('a joint slides on a diagonal wall in either direction and keeps all rooms closed',()=>{
  const plan={...box({id:'d',x1:.174,y1:1,x2:5.826,y2:3},{...vertical,x1:3,x2:3}),
    rooms:[],openings:[],wallGaps:[],layoutMode:'walls',partitionThickness:.1};
  let count=0;
  rebuildWallRooms(plan,()=>String(++count));
  for (const shift of [500,-500]){
    const result=editPartitions(plan,['b#0'],{mm:shift}).plan;
    const [,leg]=result.walls;
    assert.equal(leg.x2,3-shift/1000);
    assert.ok(Math.abs(leg.y2-(1+(leg.x2-.174)*2/5.652))<=.0005);
    assert.deepEqual(result.walls[0],plan.walls[0]);
    assert.equal(result.rooms.length,3);
  }
});

test('an unfinished partition can be extended to its neighbor, closing the room without moving existing openings',()=>{
  const project=createDefaultProject();
  const before=preparePartitions(project.plan);
  const add=editPartitions(before,[],{add:{x1:1.13,y1:.174,x2:1.13,y2:2.1,partitionType:'frame',frameProfile:'50x100'}});
  const section=partitionSections(add.plan).find(s=>s.id===add.ids[0]);
  const targets=partitionTargets(add.plan);
  const handles=freePartitionEnds(section,targets);
  assert.deepEqual(handles.map(h=>h.index),[2]);
  const {point}=resolvePartitionPoint({x:1.15,y:4.16},targets,.25,{x:1.13,y:.174},{...handles[0],wallId:section.host.id});
  assert.deepEqual(point,{x:1.13,y:4.204});
  const joined=editPartitions(add.plan,add.ids,{endpoint:{index:2,point}});
  assert.equal(joined.plan.rooms.length,before.rooms.length+1);
  assert.deepEqual(joined.plan.openings,before.openings);
  assert.equal(add.plan.walls.at(-1).y2,2.1);
  assert.throws(()=>editPartitions(joined.plan,joined.ids,{endpoint:{index:2,point:{x:2,y:2}}}),/связан/);
  const restored=migrateProject(JSON.parse(JSON.stringify({...project,plan:joined.plan})));
  assert.equal(restored.plan.walls.at(-1).y2,4.204);
});
