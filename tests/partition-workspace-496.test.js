import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {hasPartitionMaterials} from '../src/react/calculations/partition-material-quantities.js';
import {partitionSections,editPartitions,axisMatch,junctions,holeAt,snapPoint,preparePartitions} from '../src/react/planner/partition-workspace.js';

const across={id:'a',x1:.174,x2:5.826,y1:2,y2:2};
const upright={id:'b',x1:3,x2:3,y1:.174,y2:2};
function fixture(walls=[across,upright]){
  const p=createDefaultProject();
  let i=0;
  Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallHeight:2.5,wallThickness:.174,partitionThickness:.1,
    rooms:[],walls:structuredClone(walls),openings:[],wallGaps:[],platforms:[],layoutMode:'walls'});
  if(walls[0]?.id==='a')p.plan.openings=[{id:'d',type:'door',orientation:'h',outer:false,x:2,y:2,width:.8,height:2.1,sill:0,wallRef:'wall:a'}];
  rebuildWallRooms(p.plan,()=>String(++i));
  return p;
}

test('T junction splits only the selector. Preview keeps the source and local properties intact',()=>{
  const p=fixture();
  const original=structuredClone(p);
  const items=partitionSections(preparePartitions(p.plan));
  assert.deepEqual(items.map(s=>s.name),['ПГ-1а','ПГ-1б','ПГ-2']);
  assert.equal(items[0].spans.length,2);
  assert.equal(holeAt(items[0],{x:2,y:2}).id,'d');
  assert.equal(junctions([across,upright]).length,1);
  const {plan,ids}=editPartitions(p.plan,['a#0'],{bearing:true});
  assert.equal(plan.walls.length,3);
  assert.equal(plan.walls[0].bearingProfile,'50x150');
  assert.ok(!plan.walls[1].bearing);
  assert.equal(hasPartitionMaterials(plan,'frame'),false);
  assert.equal(plan.rooms.length,3);
  assert.deepEqual(p,original);
  const saved=migrateProject(JSON.parse(JSON.stringify({...p,plan})));
  assert.equal(saved.plan.walls[0].bearing,true);
  assert.deepEqual(partitionSections(saved.plan).map(s=>s.name),items.map(s=>s.name));
  const result=editPartitions(saved.plan,ids,{bearing:false});
  assert.equal(result.plan.walls[0].frameProfile,'50x100');
  assert.equal(editPartitions(plan,ids,{sip:174}).plan.walls[0].partitionType,'sip');
  assert.equal(hasPartitionMaterials(editPartitions(plan,ids,{sip:174}).plan,'frame'),true);
});

test('Moving a run to the purlin axis carries the door and connected endpoint',()=>{
  const {plan}=fixture();
  const axis={...across,y1:1.77,y2:1.77,name:'ПР-1'};
  const delta=axisMatch(partitionSections(plan)[0],[upright,axis]).delta;
  assert.equal(delta,-230);
  const result=editPartitions(plan,['a#0','a#1'],{mm:delta});
  assert.equal(result.plan.openings[0].y,1.77);
  assert.equal(result.plan.walls[1].y2,1.77);
  assert.equal(result.plan.rooms.length,plan.rooms.length);
  assert.throws(()=>editPartitions(plan,['b#0'],{mm:1000}),/проём/);
  assert.throws(()=>editPartitions(plan,['a#0','a#1'],{mm:3500}),/контур/);
});

test('Two parallel walls move together and cannot overlap',()=>{
  const {plan}=fixture([1.5,4.5].map((x,i)=>({...upright,id:String(i),x1:x,x2:x,y2:3.826})));
  const result=editPartitions(plan,['0#0','1#0'],{mm:-100});
  assert.deepEqual(result.plan.walls.map(w=>w.x1),[1.6,4.6]);
  assert.equal(result.ids.length,2);
  assert.throws(()=>editPartitions(plan,['0#0'],{mm:-3000}),/накладываются/);
  assert.deepEqual(snapPoint({x:1.52,y:2.03},plan,[across],.05),{x:1.5,y:2});
});

test('Drawing a wall preserves prior rooms and the profile through a project round-trip',()=>{
  const p=fixture([across]);
  const {plan}=editPartitions(p.plan,[],{add:{...upright,partitionType:'frame',frameProfile:'50x100'}});
  assert.equal(plan.rooms.length,3);
  const after={...p,plan};
  const restored=migrateProject(JSON.parse(JSON.stringify(after)));
  assert.equal(restored.plan.walls.at(-1).frameProfile,'50x100');
  assert.equal(calculateProject(after).totals.total,calculateProject(restored).totals.total);
});

test('A profile change updates clear faces but preserves the second-light cut-out on its original axes',()=>{
  const p=fixture([across]);
  const room=p.plan.rooms.find(r=>r.y<1);
  room.ceilingMode='open-rafter';
  room.ceilingBoundaryPoints=[{x:.174,y:.174},{x:5.826,y:.174},{x:5.826,y:2},{x:.174,y:2}];
  const initial=calculateProject(p).metrics.openCeilingArea;
  assert.ok(initial>10);
  const {plan}=editPartitions(p.plan,['a#0'],{sip:174});
  const changed=plan.rooms.find(r=>r.id===room.id);
  assert.ok(changed.h<room.h);
  assert.deepEqual(changed.ceilingBoundaryPoints,room.ceilingBoundaryPoints);
  const saved=migrateProject(JSON.parse(JSON.stringify({...p,plan})));
  assert.equal(calculateProject(saved).metrics.openCeilingArea,initial);
  const moved=editPartitions(plan,['a#0'],{mm:200}).plan;
  assert.notEqual(calculateProject({...p,plan:moved}).metrics.openCeilingArea,initial);
});
