import test from 'node:test';
import assert from 'node:assert/strict';
import {frameBoardSelection as select,sameFrameBoard} from '../src/react/calculations/frame-board-selection.js';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {inStructuralFrame} from '../src/react/calculations/structural-frame-view.js';

test('Frame inspection follows exact stock instances rather than shared drawing marks',()=>{
  const members=['1','2'].map(n=>({id:'КР-СТ'+n,material:'Стропило',profile:'50×150',displayMark:'СТ1',length:4498,cutLength:4537}));
  const report={members,timberStock:{bars:members.map((m,i)=>({id:'Х-'+(i+1),parts:[{id:m.id,displayMark:m.displayMark,length:m.cutLength}]}))}};
  const board=select(report,{layer:'rafters',id:'КР-СТ2'},[0,0,0]);
  assert.equal(board.name,'Стропило');
  assert.equal(board.mark,'СТ1');
  assert.equal(board.bar,'Х-2');
  assert.equal(board.length,4498);
  assert.equal(board.cutLength,4537);
});

test('Same binding line, three independent boards. Cuts on hold do not get fictitious stock numbers',()=>{
  const item={layer:'binding',id:'ОБ-1',layers:3,row:1};
  const members=[0,1,2].map(ply=>({id:'ОБ-1-'+(ply+1),ply,bindingId:item.id,displayMark:'Д65',profile:'50×150',length:10500}));
  const board=select({members,timberStock:{unplaced:members.map(m=>m.id)}},item,[0,0,0]);
  assert.equal(board.sourceId,'ОБ-1-2');
  assert.equal(board.ply,'2/3');
  assert.equal(board.bar,undefined);
  assert.match(board.status,/Не размещена/);
  assert.equal(sameFrameBoard(item,{...item,row:2}),false);
  assert.equal(sameFrameBoard({id:'ПГ',layer:'partitions',thickness:20},{id:'ПГ',layer:'partitions',thickness:125}),true);
  assert.match(select({members,timberStock:{heldSupports:['ОБ-1-2']}},item,[0,0,0]).status,/согласования/);
});

test('Manual beam plies, built-up post and a single priced package keep distinct cut identities',()=>{
  const item={layer:'supports',mark:'ОП-4',id:'ОП-4',packageCount:3,packageProfile:'50×150'};
  const members=[1,2,3].map(i=>({id:item.id+'-Д'+i,length:2110,displayMark:'Д'+i,profile:'50×150'}));
  assert.equal(select({members},{...item,id:'ОП-4:ply:3',packageIndex:2},[0,0,0]).mark,'Д3');
  for(const [i,x] of [-75,0,75].entries()){
    const post=select({members},item,[x,0,0]);
    assert.equal(post.mark,'Д'+(i+1));
    assert.equal(post.clips.length,1);
  }
  const pack=select({members:[{...members[0],id:item.id,profile:'150×150'}]},item,[55,0,0]);
  assert.equal(pack.packageOnly,true);
  assert.equal(pack.profile,'50×150');
});

test('Approved board splits use the actual hit location, individual marks, blanks and stock bars',()=>{
  const m={id:'Д1',profile:'50×150',length:7000,a:[7000,45],b:[0,45],displayMark:'Д1'};
  const pieces=[4000,3000].map((length,i)=>({...m,id:'Д1/Д'+(i+1),assemblyMemberId:m.id,length,cutLength:length+4,stockStartMm:i*4000,displayMark:'Д1·'+(i+1)}));
  const report={members:[m],fabricationMembers:pieces,timberStock:{bars:pieces.map((piece,i)=>({id:'Х-'+(i+1),parts:[{id:piece.id,displayMark:piece.displayMark,length:piece.cutLength}]}))}};
  const panel={id:m.id,placement:{},layer:'ceiling'};
  const one=select(report,panel,[6500,45,100]),two=select(report,panel,[2900,45,-100]);
  assert.equal(one.bar,'Х-1');
  assert.equal(two.bar,'Х-2');
  assert.equal(two.mark,'Д1·2');
  assert.equal(two.cutLength,3004);
  assert.equal(one.clips[0].max,two.clips[0].min);
  assert.equal(select(report,{id:m.id,layer:'binding'},[0,510,0]).length,3000);
});

test('Frame picking is read-only and shows cutting data for all default model timber',()=>{
  const p=createDefaultProject(),report=calculateProductionCutting(p,calculateProject(p)),scene=productionScene(report,p,{pileView:'plan'});
  const before=JSON.stringify([report.members,report.timberStock]);
  const all=[...scene.panels,...scene.beams].filter(inStructuralFrame).filter(b=>!b.pileDisplay&&!b.referenceOnly);
  assert.ok(all.length>20);
  for(const item of all){
    const info=select(report,item,[0,0,0]);
    assert.ok(info.mark&&info.name&&info.length>0&&info.profile,item.id);
    assert.ok(info.bar||info.status,item.id);
  }
  assert.equal(JSON.stringify([report.members,report.timberStock]),before);
});
