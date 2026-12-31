import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {frameBoardById} from '../src/react/calculations/frame-board-selection.js';
import {boardCutIndex,locateBoardCut} from '../src/react/calculations/board-cut-navigation.js';

test('Cut maps and their 3D counterparts link by physical ID, not mark or dimensions',()=>{
 const project=createDefaultProject(),calc=calculateProject(project),report=calculateProductionCutting(project,calc);
 const before=JSON.stringify([report.members,report.timberStock,calc.totals]);
 const scene=productionScene(report,project),items=[...scene.panels,...scene.beams];
 const index=boardCutIndex(report);
 let count=0;
 for(const bar of report.timberStock.bars)for(const cut of bar.parts){
   const result=frameBoardById(report,items,cut.id);
   assert.equal(result?.partId,cut.id);
   assert.equal(locateBoardCut(index,result.partId).group.bar.id,bar.id);
   count++;
 }
 assert.ok(count>50);
 assert.equal(JSON.stringify([report.members,report.timberStock,calc.totals]),before);
});

test('Each binding ply maps to its own mesh even with identical marks in the same bar',()=>{
 const items=[0,1,2].map(row=>({layer:'binding',id:'ОБ-1',row,layers:3}));
 const members=items.map(({row})=>({bindingId:'ОБ-1',ply:row,id:'ОБ-1-'+(row+1),displayMark:'Д65',length:1800}));
 const report={members,timberStock:{bars:[{id:'Х-8',parts:members}],unplaced:[]}};
 for(let i=0;i<3;i++)assert.equal(frameBoardById(report,items,members[i].id).item.row,i);
 assert.equal(frameBoardById(report,items,'Д65'),null);
});

test('Spliced parts on different bars select only the correct segment, independent of packing order',()=>{
 const member={id:'Б',length:7200,displayMark:'Б1',profile:'50×150'};
 const pieces=[0,1].map(i=>({...member,id:'Б/Д'+(i+1),assemblyMemberId:'Б',length:3600,stockStartMm:i*3600,displayMark:'Б1·'+(i+1)}));
 const report={members:[member],fabricationMembers:pieces,timberStock:{bars:[{id:'Х-1',parts:[pieces[1]]},{id:'Х-2',parts:[pieces[0]]}],unplaced:[]}};
 const index=boardCutIndex(report);
 assert.equal(locateBoardCut(index,'Б').part.id,'Б/Д1');
 const selection=locateBoardCut(index,'Б/Д2');
 assert.equal(selection.related.length,2);
 assert.equal(selection.group.bar.id,'Х-1');
 const board=frameBoardById(report,[{id:'Б',layer:'supports'}],selection.part.id);
 assert.equal(board.mark,'Б1·2');
 assert.equal(board.clips[0].min,0);
 assert.equal(board.bar,'Х-1');
});

test('Unplaced and held pieces never navigate to a substitute stock number',()=>{
 const members=['short','long','held'].map(id=>({id}));
 const report={members,timberStock:{bars:[{id:'Х-1',parts:[members[0]]}],unplaced:['long'],heldSupports:['held']}};
 const index=boardCutIndex(report);
 assert.equal(locateBoardCut(index,'long').group.key,'unplaced');
 assert.equal(locateBoardCut(index,'held').group.key,'held');
 assert.equal(locateBoardCut(index,'held').group.bar,undefined);
 assert.equal(locateBoardCut(index,'removed-id').part,undefined);
 assert.equal(boardCutIndex({...report,scopeMembers:[members[0]]}).rows.has('held'),false);
});

test('Board-specific post clipping and separate beam ply lookup from stock',()=>{
 const members=[1,2,3].map(i=>({supportId:'post',id:'ОП-1-Д'+i,length:2700,displayMark:'С1'}));
 const box={id:'ОП-1',mark:'ОП-1',packageProfile:'50×150',packageCount:3};
 const plies=members.map((_,i)=>({...box,id:i?'ОП-1:ply:'+(i+1):box.id,packageIndex:i}));
 const report={members,timberStock:{bars:[]}};
 const board=frameBoardById(report,[box],members[2].id);
 assert.equal(board.ply,'3/3');
 assert.equal(board.clips[0].min,25);
 assert.equal(frameBoardById(report,plies,members[1].id).item.packageIndex,1);
});
