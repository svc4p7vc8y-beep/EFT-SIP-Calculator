import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {convertToWallLayout,rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {finishedRoom} from '../src/react/calculations/partition-layers.js';
import {wallClearances,movePartition,lineWithProfile} from '../src/react/planner/partition-editing.js';
import {preservePlanAttachments} from '../src/react/planner/geometry.js';

function fixture(){
  const p=createDefaultProject();
  let i=0;
  Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallHeight:2.5,wallThickness:.174,partitionThickness:.1,rooms:[],walls:[],openings:[],wallGaps:[],platforms:[],layoutMode:'walls'});
  const w={id:'w',x1:.174,x2:5.826,y1:2,y2:2,partitionType:'frame',frameProfile:'50x100',fill:[{id:'MAT-051',mm:100}],studStep:400};
  p.plan.walls=[w];p.plan.openings=[{id:'d',type:'door',orientation:'h',outer:false,x:2,y:2,width:.8,height:2.1,sill:0,wallRef:'wall:w'}];
  rebuildWallRooms(p.plan,()=>String(++i));
  return p;
}

test('saved 50x150 uses LAB-018, mixed profiles deduct the door only on its own wall',()=>{
  const p=fixture();
  const work=p=>calculateProject(p).lines.filter(x=>['LAB-018','LAB-020'].includes(x.catalogId)).map(x=>[x.catalogId,x.qty,x.price]);
  const w=p.plan.walls[0];
  w.frameProfile='50x150';
  assert.deepEqual(work(migrateProject(JSON.parse(JSON.stringify(p)))),[['LAB-018',12.45,2300]]);
  p.plan.walls.push({...w,id:'w2',frameProfile:'50x100',y1:3,y2:3});let j=10;
  rebuildWallRooms(p.plan,()=>String(++j));
  assert.deepEqual(work(p),[['LAB-020',14.13,2000],['LAB-018',12.45,2300]]);
});

test('6 m purchase covers provisional binding cuts without applying the node',()=>{
  const p=createDefaultProject(),before=JSON.stringify(p);
  const c=calculateProject(p),b=c.foundation.bindingBudget;
  assert.equal(b.axes,35);assert.equal(b.cut,45);assert.equal(c.foundation.boardCount,45);
  const row=c.lines.find(l=>l.id==='foundation:binding-board');
  assert.equal(row.qty,2.025);assert.equal(row.price*row.qty,53460);
  assert.equal(JSON.stringify(p),before);assert.ok(b.preliminary);
  const r=calculateProductionCutting(p,c);assert.ok(r.bindingReview.packages.some(x=>x.requiresReview));
});

test('return at reentrant corner closes rooms without changing open ceiling or duplicating faces',()=>{
  let i=0;const p=fixture();
  const points=[[0,0],[4,0],[4,1],[6,1],[6,4],[0,4]].map(([x,y])=>({x,y}));
  Object.assign(p.plan,{layoutMode:'rooms',house:{w:6,h:4,points},openings:[],walls:[],rooms:[
    {id:'a',x:.174,y:.174,w:3.652,h:3.652,ceilingMode:'open-rafter'},
    {id:'b',x:3.826,y:1.174,w:2,h:2.652}]});
  const old=calculateProject(p);
  convertToWallLayout(p.plan,()=>String(++i));
  assert.equal(p.plan.rooms.length,2);
  assert.equal(calculateProject(p).metrics.openCeilingArea,old.metrics.openCeilingArea);
});

test('clearances change oppositely and the door travels with its wall',()=>{
  const p=fixture(),before=structuredClone(p.plan);
  assert.deepEqual(wallClearances(p.plan,p.plan.walls[0]),[1776,1776]);
  movePartition(p.plan,'w',100);preservePlanAttachments(p.plan,before);
  rebuildWallRooms(p.plan,()=>assert.fail('unexpected new room'));
  assert.equal(p.plan.openings[0].y,2.1);assert.deepEqual(wallClearances(p.plan,p.plan.walls[0]),[1876,1676]);
  assert.equal(lineWithProfile(before.walls[0],{reference:'left',frameProfile:'50x100'}).y1,2.05);
});

test('one frame cavity, two net faces, sheet costs, batten cutting, 3D and import',()=>{
  const p=fixture(),w=p.plan.walls[0],base=calculateProject(p);
  const fill=c=>c.lines.filter(l=>l.catalogId==='MAT-051'&&l.source==='partition-layer');
  assert.equal(fill(base).length,1);
  assert.ok(fill(base)[0].qty>0&&fill(base)[0].qty<(5.652*2.5-.8*2.1)*.11);
  w.faces={left:{finish:'paint',film:'vapor',batten:'25x50',spacing:600},right:{finish:'tile',batten:'50x50',spacing:400}};
  p.services.internalFinish=true;
  const c=calculateProject(p),r=calculateProductionCutting(p,c);
  assert.deepEqual(fill(c),fill(base));assert.ok(c.internal.layers.boards.length>0);
  assert.ok(c.internal.layers.panels[0].faces.every(f=>f.rooms.length===1));
  assert.ok(c.internal.layers.boards.every(b=>r.fabricationMembers.some(m=>m.id===b.id)));
  for(const id of ['MAT-209','MAT-208','MAT-213','MAT-102','MAT-112','LAB-127'])
    assert.ok(c.lines.some(l=>l.catalogId===id&&l.price>0),id);
  const scene=productionScene(r,p,{includeFinishes:true});
  for(const key of ['partitionFill','partitionFilm','partitionRails','interiorFinish'])assert.ok(scene.panels.some(item=>item.layer===key),key);
  assert.ok(finishedRoom(p.plan,p.plan.rooms[0]).area<5.652*1.776);
  const restored=migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(restored.plan.walls[0].faces,w.faces);
  assert.deepEqual(calculateProject(restored).totals,c.totals);
  p.services.internalFinish=false;assert.deepEqual(calculateProject(p).totals,base.totals);
  w.partitionType='sip';w.sipThickness=124;assert.equal(fill(calculateProject(p)).length,0);
});
