import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {preparePartitions,partitionSections,editPartitions} from '../src/react/planner/partition-workspace.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {partitionTargets} from '../src/react/planner/partition-snapping.js';
import {sketchWalls} from '../src/react/planner/partition-sketch.js';
import {changePartitionBoards,projectBoardFamily} from '../src/react/planner/partition-boards.js';

const base=()=>({house:{w:6,h:4,contourDefined:true},layoutMode:'walls',partitionJunctions:'butt',
  walls:[],rooms:[],openings:[],wallGaps:[],wallThickness:.174,partitionThickness:.1});
const line=(id,x1,y1,x2,y2)=>({id,x1,y1,x2,y2,include:true});
const rect=(id,x,y,w,h)=>({id,name:id,x,y,w,h,include:true});

test('legacy room preview closes small wall-face gaps without rewriting the source or moving doors',()=>{
  const plan={...base(),layoutMode:'rooms',rooms:[rect('a',.174,.2,2.826,3.6),rect('b',3,.2,2.826,3.6)],
    openings:[{id:'door',x:3,y:2,width:.8,orientation:'v',outer:false}]};
  const source=structuredClone(plan);
  const converted=preparePartitions(plan);
  assert.deepEqual(plan,source);
  assert.deepEqual(converted.roomLayoutBackup.closedGapsMm,[26,26]);
  assert.deepEqual(converted.roomLayoutBackup.rooms,plan.rooms);
  assert.equal(converted.rooms.length,2);
  const result=editPartitions(converted,[partitionSections(converted)[0].id],{mm:100});
  assert.equal(result.plan.openings[0].x,2.9);
  assert.deepEqual(result.plan.rooms.map(r=>r.id).sort(),['a','b']);
});

test('butt-cut rounding cannot split the T joint of a 145 mm wall',()=>{
  const plan={...base(),partitionThickness:.145,walls:[line('a',3,.174,3,3.826),line('b',3,2,5.826,2)]};
  let i=0;
  rebuildWallRooms(plan,()=>String(i++));
  assert.equal(plan.rooms.length,3);
  assert.equal(plan.wallLayoutIssue,undefined);
});

test('a short explicit wall merged into a legacy room axis retains its face and id',()=>{
  const plan={...base(),layoutMode:'rooms',rooms:[rect('a',.174,.174,2.826,3.652),rect('b',3,.174,2.826,3.652)],
    walls:[{...line('local',3,.174,3,1),faces:{left:{finish:'paint'}}}]};
  const preview=preparePartitions(plan);
  const original=preview.walls.find(w=>w.id==='local');
  assert.equal(original.faces.left.finish,'paint');
  assert.equal(original.y2,1);
  plan.walls[0].y1=1;plan.walls[0].y2=.174;
  const reversed=preparePartitions(plan).walls.find(w=>w.id==='local');
  assert.equal(reversed.y1,1);
  assert.equal(reversed.y2,.174);
  assert.equal(reversed.faces.left.finish,'paint');
  assert.equal(preview.rooms.length,2);
});

test('one freehand stroke yields straight editable walls, one corner and connected rooms',()=>{
  const plan=base();
  const path=[[2,.19],[2.015,.64],[2,1.3],[2.01,2],[3,2.01],[4,2],[5.83,2.01]].map(([x,y])=>({x,y}));
  const lines=sketchWalls(path,partitionTargets(plan),.12,.01);
  assert.equal(lines.length,2);
  assert.equal(lines[0].x1,lines[0].x2);
  assert.equal(lines[1].y1,lines[1].y2);
  assert.equal(lines[0].y1,.174);assert.equal(lines[1].x2,5.826);
  const result=editPartitions(plan,[],{sketch:lines});
  assert.equal(result.plan.rooms.length,2);
  const shifted=editPartitions(result.plan,[result.ids[0]],{mm:150});
  assert.equal(shifted.plan.walls[0].x1,1.85);
  assert.equal(shifted.plan.walls[1].x1,1.85);
  assert.equal(shifted.plan.rooms.length,2);
  assert.equal(plan.walls.length,0);
  assert.throws(()=>sketchWalls([path[0]],partitionTargets(plan),.1,.01));
});

test('an unfinished sketch is editable in the preview and resolves once connected',()=>{
  const plan=base();
  const start=editPartitions(plan,[],{sketch:[line('temp',1,1,1,2)],allowUnconnected:true});
  assert.ok(start.plan.wallLayoutIssue);
  const end=editPartitions(start.plan,[],{add:line('next',1,1,.174,1),allowUnconnected:true});
  assert.equal(end.plan.wallLayoutIssue,undefined);
  assert.equal(end.plan.rooms.length,1);
});

test('project-wide board swap keeps profiles by nominal size on both floors and leaves SIP alone',()=>{
  const d=createDefaultProject();
  const p={...base(),walls:[
    {...line('a',3,.174,3,3.826),partitionType:'frame',frameProfile:'50x100',bearing:false},
    {...line('b',.174,2,3,2),partitionType:'frame',bearing:true,bearingProfile:'50x150'},
    {...line('c',3,2,5.826,2),partitionType:'sip',sipThickness:174,frameProfile:'50x150'}]};
  d.plan={...d.plan,...p};
  d.meta.floors=2;
  d.upperFloors=[structuredClone(d.plan)];
  const sip=structuredClone(p.walls[2]);
  changePartitionBoards(d,'planed');
  assert.equal(projectBoardFamily(d),'planed');
  assert.equal(d.plan.partitionThickness,.095);
  assert.equal(d.plan.walls[0].frameProfile,'45x95');
  assert.equal(d.upperFloors[0].walls[1].bearingProfile,'45x145');
  assert.deepEqual(d.plan.walls[2],sip);
  const saved=migrateProject(JSON.parse(JSON.stringify(d)));
  assert.equal(projectBoardFamily(saved),'planed');
  const role=editPartitions(saved.plan,['a#0'],{bearing:true});
  assert.equal(role.plan.walls[0].bearingProfile,'45x145');
  const regular=editPartitions(role.plan,role.ids,{bearing:false});
  assert.equal(regular.plan.walls[0].frameProfile,'45x95');
  changePartitionBoards(saved,'cut');
  assert.equal(saved.plan.walls[0].frameProfile,'50x100');
  assert.equal(saved.plan.walls[1].bearingProfile,'50x150');
});
