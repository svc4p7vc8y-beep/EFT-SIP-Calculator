import test from 'node:test';
import assert from 'node:assert/strict';
import {planKeyboardCommand} from '../src/react/planner/interactions.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {partitionTargets} from '../src/react/planner/partition-snapping.js';
import {straightEnd} from '../src/react/planner/partition-sketch.js';
import {partitionSections,editPartitions} from '../src/react/planner/partition-workspace.js';

const wall=(id,x1,y1,x2,y2)=>({id,x1,y1,x2,y2,include:true});
const door=(id,y)=>({id,x:3,y,width:.7,orientation:'v',outer:false,wallRef:'wall:a'});
function layout(walls,openings=[],wallGaps=[]){
  const plan={house:{w:6,h:6,contourDefined:true},layoutMode:'walls',partitionJunctions:'butt',
    walls,rooms:[],openings,wallGaps,wallThickness:.174,partitionThickness:.1};
  let i=0;
  rebuildWallRooms(plan,()=>String(i++));
  return plan;
}

test('removing the last wall joins rooms and removes only its door and break in the preview',()=>{
  const front={...door('outer',0),outer:true,orientation:'h',wallRef:'house:1'};
  const a={...wall('a',3,.174,3,5.826),bearing:true};
  const source=layout([a],[door('d',2),front],[door('gap',4)]);
  const saved=structuredClone(source);
  const {plan,removed,ids}=editPartitions(source,['a#0'],{remove:true});
  assert.equal(removed.bearing,true);
  assert.equal(removed.holes,2);
  assert.equal(removed.merged.length,1);
  assert.equal(plan.walls.length,0);
  assert.deepEqual(plan.openings,[front]);
  assert.deepEqual(plan.wallGaps,[]);
  assert.equal(plan.rooms.length,1);
  assert.deepEqual(ids,[]);
  assert.deepEqual(source,saved);
});

test('removing a section between T joints keeps face settings, doors and valid identities on both ends',()=>{
  const a={...wall('a',3,.174,3,5.826),faces:{left:{finish:'paint'}}};
  const source=layout([a,wall('b',.174,2,3,2),wall('c',3,4,5.826,4)],
    [door('first',1),door('middle',3),door('last',5)]);
  const {plan}=editPartitions(source,['a#1'],{remove:true});
  assert.equal(plan.walls.length,4);
  const ends=plan.walls.filter(w=>w.partitionRunId==='a');
  assert.deepEqual(ends.map(w=>[w.y1,w.y2]),[[.174,2],[4,5.826]]);
  assert.notEqual(ends[0].id,ends[1].id);
  assert.deepEqual(plan.openings.map(o=>o.id),['first','last']);
  ends.forEach((w,i)=>{
    assert.deepEqual(w.faces,a.faces);
    assert.equal(plan.openings[i].wallRef,'wall:'+w.id);
  });
  const result=editPartitions(source,['a#0','a#1'],{remove:true});
  assert.equal(result.plan.walls[0].id,'a');
  assert.deepEqual(result.plan.openings,[door('last',5)]);
  assert.ok(partitionSections(result.plan).some(s=>s.id==='a#0'));
  assert.throws(()=>editPartitions(source,[],{remove:true}),/Выберите/);
});

test('straight pen aligns near-vertical strokes, permits a diagonal and uses Shift for square corners',()=>{
  const plan=layout([wall('a',.174,3,5.826,3)]);
  const targets=partitionTargets(plan);
  const start={x:1.55,y:.174};
  assert.deepEqual(straightEnd(start,{x:1.71,y:2.99},targets,.22).point,{x:1.55,y:3});
  const raw={x:3.18,y:2.1};
  assert.deepEqual(straightEnd(start,raw,targets,.22).point,raw);
  assert.equal(straightEnd(start,raw,targets,.22,true).point.x,start.x);
  assert.deepEqual(straightEnd(start,{x:1.71,y:2.99},targets,0).point,{x:1.71,y:2.99});
});

test('plan history recognizes both keyboard layouts and allows native editing inside fields',()=>{
  for(const key of ['я','z','Я']){
    assert.equal(planKeyboardCommand({metaKey:true,key}),'undo');
    assert.equal(planKeyboardCommand({ctrlKey:true,key,shiftKey:true}),'redo');
  }
  for(const key of ['y','н','Н'])assert.equal(planKeyboardCommand({ctrlKey:true,key}),'redo');
  assert.equal(planKeyboardCommand({ctrlKey:true,code:'KeyY'},true),null);
  assert.equal(planKeyboardCommand({metaKey:true,code:'KeyY',altKey:true}),null);
});
