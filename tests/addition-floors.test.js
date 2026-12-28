import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {releaseAdditionQuantities} from '../src/react/state/estimate-edits.js';
import {assignmentSources} from '../src/react/state/technical-assignment.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';
import {purchaseLayer} from '../src/react/calculations/purchasing-register.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {coldAdditions,changeAdditionFloor,additionDecks,sipFootprint,deckSkins} from '../src/react/calculations/addition-floors.js';
import {boundsOf} from '../src/react/planner/geometry.js';
import {attachedHouseContour,shiftPlanContents} from '../src/react/planner/attached-contour.js';
import {addColdRoom} from '../src/react/planner/wall-layout.js';

function extend(plan,path){
  const {points,shift,coldWallIndices,coldDividers}=attachedHouseContour(plan,path,{cold:true});
  shiftPlanContents(plan,shift);
  Object.assign(plan,{coldWallIndices,coldDividers});
  const {w,h}=boundsOf(points);
  Object.assign(plan.house,{points,w,h});
  addColdRoom(plan,()=> 'addition-'+coldDividers.length);
}
function fixture(){
  const p=createDefaultProject();
  extend(p.plan,[{x:8.66,y:3},{x:11.66,y:3},{x:11.66,y:7},{x:8.66,y:7}]);
  return p;
}
const set=(p,patch,index=0)=>changeAdditionFloor(p.plan,coldAdditions(p.plan)[index],patch);
const addition=c=>c.lines.filter(l=>l.source==='addition-floor');
const signature=rows=>rows.map(l=>[l.catalogId,l.unit,l.qty,l.price]).sort();
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' <> '+b);

test('Legacy addition defaults to SIP. Switching either field leaves the house, shared wall and foundation intact',()=>{
  const p=fixture();
  p.settings.roof.lathStep=.35; // Legacy C-21 pitch
  const snapshot=structuredClone(p.plan),before=calculateProject(p);
  assert.deepEqual(p.plan,snapshot);
  assert.equal(coldAdditions(p.plan)[0].area,12);
  near(before.totals.total,4058328.850336+1172 /* v527, уклон свеса */+54168 /* v525, недостающие хлысты */+45000+25000+(2.28*4500-2*8000));
  for(const floorMode of ['none','joists','sip'])for(const ceilingMode of ['none','sip']){
    set(p,{floorMode,ceilingMode});
    const c=calculateProject(p);
    assert.equal(c.metrics.floorArea,124.36);
    assert.equal(c.metrics.sipFloorArea??c.metrics.floorArea,floorMode==='sip'?124.36:112.36);
    assert.equal(c.metrics.ceilingArea,ceilingMode==='sip'?124.36:112.36);
    assert.deepEqual(c.foundation.points,before.foundation.points);
    assert.deepEqual(c.foundation.bindingLines,before.foundation.bindingLines);
    assert.deepEqual(c.lines.filter(l=>l.source==='cold-wall'),before.lines.filter(l=>l.source==='cold-wall'));
    assert.equal(c.lines.find(l=>l.id==='sip:panel-floor').qty,floorMode==='sip'?42:38);
    assert.equal(c.lines.find(l=>l.id==='sip:panel-ceiling').qty,ceilingMode==='sip'?44:39);
    assert.equal(addition(c).length>0,floorMode==='joists');
    assert.deepEqual(p.plan.rooms,snapshot.rooms);
  }
  assert.deepEqual(calculateProject(p).totals,before.totals);
});

test('Frame, stock, screws and labour match a separate 3×4 terrace, including six-metre deck boards',()=>{
  for(const [deckBoard,catalog,qty] of [['45x145','MAT-028',.58725],['28x145','MAT-TERRACE-BOARD-28-145',90]]){
    const p=fixture();
    set(p,{floorMode:'joists',ceilingMode:'none',deckBoard});
    p.services.terrace=true;
    p.settings.terrace.deckBoard=deckBoard;
    p.plan.platforms=[{id:'test',x:0,y:14,w:3,h:4,steps:0,include:true,joistSpacingMm:500,roof:{mode:'none'}}];
    const c=calculateProject(p),lines=addition(c);
    assert.deepEqual(signature(lines),signature(c.terrace.lines));
    for(const row of lines){
      assert.ok(row.price>0&&row.catalogId);
      assert.equal(purchaseLayer(row).id,'sip:addition-floor');
    }
    const sum=id=>lines.filter(l=>l.catalogId===id).reduce((s,l)=>s+l.qty,0);
    near(sum('MAT-023'),7*.045);
    near(sum(catalog),qty);
    assert.equal(sum('LAB-108'),12);
    assert.equal(sum('LAB-109'),12);
    p.services.terrace=false;
    p.settings.terrace.deckBoard='none';
    p.services.sipFloor=false;
    assert.deepEqual(addition(calculateProject(p)),lines);
    assert.equal(assignmentSources(p).floor.scope,'included');
    assert.match(assignmentSources(p).floor.value,/Лаги 50×150/);
    assert.match(assignmentSources(p).ceiling.value,/без СИП-потолка/);
    assert.match(JSON.stringify(buildEstimateParameters(p,c)),/Лаги 50×150/);
  }
});

test('SIP cutouts and 3D deck share the same outline, joists rest on binding with a real step',()=>{
  const p=fixture();
  for(const [deckBoard,step] of [['45x145',29],['28x145',46]]){
    set(p,{floorMode:'joists',ceilingMode:'none',deckBoard});
    const c=calculateProject(p),r=calculateProductionCutting(p,c),scene=productionScene(r,p);
    for(const surface of ['Э1-ПОЛ','Э1-ПТ']){
      near(r.parts.filter(t=>t.surfaceId===surface).reduce((s,t)=>s+t.area,0)/1e6,112.3635);
    }
    const members=r.members.filter(t=>t.id.startsWith('cold-1-floor-'));
    assert.equal(members.length,11);
    assert.equal(scene.beams.filter(m=>m.id.startsWith('cold-1-floor-')).length,11);
    assert.ok(members.every(m=>m.a[2]-75===-224&&m.b[2]-75===-224));
    const deck=scene.panels.filter(t=>t.id.startsWith('cold-1-deck-'));
    assert.equal(deck.length,21);
    assert.ok(deck.every(t=>t.placement.origin[2]+t.thickness/2===-step));
  }
  const original=calculateProject(p);
  p.plan.rooms.at(-1).ceilingMode='open';
  assert.deepEqual(calculateProject(p).sip.cutting,original.sip.cutting);
});

test('Options remain bound to each addition after another contour, renumbering and both file round trips',()=>{
  const p=fixture();
  set(p,{floorMode:'joists',ceilingMode:'none',joistSpacingMm:400,deckBoard:'28x145'});
  extend(p.plan,[{x:0,y:6},{x:-2,y:6},{x:-2,y:2},{x:0,y:2}]);
  set(p,{floorMode:'none'},1);
  for(const data of [p,createPlanTransfer(p)]){
    const p2=projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(data)));
    const zones=coldAdditions(p2.plan);
    assert.deepEqual(zones.map(z=>[z.area,z.floorMode,z.ceilingMode]),[[12,'joists','none'],[8,'none','sip']]);
    assert.equal(sipFootprint(p2.plan,'floor').area,112.36);
    assert.equal(sipFootprint(p2.plan,'ceiling').area,120.36);
    const decks=additionDecks(p2);
    assert.equal(decks.length,1);
    assert.equal(decks[0].thickness,28);
    assert.equal(decks[0].layout.joistSpacingMm,400);
  }
});

test('Standalone cold extension to existing building can have no SIP deck on either side',()=>{
  const p=createDefaultProject();
  p.plan.attachment={wallMode:'existing',sharedEdges:[]};
  p.plan.coldWallIndices=[0,1,2];
  set(p,{floorMode:'joists',ceilingMode:'none'});
  const c=calculateProject(p);
  assert.equal(c.metrics.sipFloorArea,0);
  assert.equal(c.metrics.ceilingArea,0);
  assert.ok(!c.lines.some(l=>['sip:panel-floor','sip:panel-ceiling'].includes(l.id)));
  assert.ok(addition(c).length);
  assert.equal(assignmentSources(p).ceiling.scope,'excluded');
  assert.equal(assignmentSources(p).floor.scope,'included');
});

test('Switching floor scope retains separate manual quantities, unit prices and exclusions',()=>{
  const p=fixture(),[zone]=coldAdditions(p.plan);
  const keep=[{lineId:'roof:timber',section:'roof',qty:4},{lineId:'sip:cold-2-deck',section:'sip',qty:8},
    {lineId:'sip:panel-ceiling',section:'sip',qty:12},{lineId:'sip:panel-walls',section:'sip',qty:30}];
  p.estimateOverrides=[...keep,{section:'sip',lineId:'sip:panel-floor',qty:90,price:4321},
    {section:'sip',lineId:'sip:cold-1-frame-work',qty:90,excluded:true}];
  releaseAdditionQuantities(p,zone,{floorMode:'joists'});
  assert.deepEqual(p.estimateOverrides,[...keep,{section:'sip',lineId:'sip:panel-floor',price:4321},
    {section:'sip',lineId:'sip:cold-1-frame-work',excluded:true}]);
});

test('Bare joists retain the terrace frame, but not a single deck or deck fastener charge',()=>{
  const p=fixture();
  set(p,{floorMode:'joists',ceilingMode:'none'});
  const before=calculateProject(p),frame=additionDecks(p)[0].layout.members;
  set(p,{deckBoard:'none'});
  const c=calculateProject(p),lines=addition(c),report=calculateProductionCutting(p,c);
  assert.deepEqual(additionDecks(p)[0].layout.members,frame);
  assert.deepEqual(lines.map(l=>l.catalogId).sort(),['LAB-108','MAT-023','MAT-023']);
  near(lines.reduce((sum,l)=>sum+l.qty*l.price,0),26316);
  near(before.totals.total-c.totals.total,45792.00018);
  assert.deepEqual(c.sip.cutting,before.sip.cutting);
  const scene=productionScene(report,p);
  assert.equal(scene.beams.filter(m=>m.id.startsWith('cold-1-floor-')).length,11);
  assert.ok(!scene.panels.some(m=>m.id.startsWith('cold-1-deck-')));
  assert.equal(report.members.filter(m=>m.surfaceId==='cold-1-floor').length,11);
  assert.match(assignmentSources(p).floor.value,/без настила/);
  assert.match(JSON.stringify(buildEstimateParameters(p,c)),/без настила/);
  const reopened=projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(p)));
  assert.deepEqual(addition(calculateProject(reopened)),lines);
  p.services.terrace=true;
  p.settings.terrace.deckBoard='none';
  p.plan.platforms=[{id:'bare',x:0,y:14,w:3,h:4,steps:0,include:true,joistSpacingMm:500,roof:{mode:'none'}}];
  assert.deepEqual(signature(calculateProject(p).terrace.lines),signature(lines));
  set(p,{floorMode:'none'});
  assert.equal(addition(calculateProject(p)).length,0);
});

test('Sloped exterior edge uses its polygon, not the bounding rectangle',()=>{
  const p=createDefaultProject();
  extend(p.plan,[{x:8.66,y:3},{x:11.66,y:4},{x:11.66,y:7},{x:8.66,y:7}]);
  set(p,{floorMode:'joists'});
  const [deck]=additionDecks(p);
  assert.equal(deck.area,10.5);
  assert.ok(deck.layout.members.some(m=>m.kind==='joist'));
  assert.ok(deckSkins(deck).every(t=>t.shape[0].every(([x,y])=>y>=3000+(x-8660)/3-.001)));
  assert.equal(addition(calculateProject(p)).find(l=>l.catalogId==='LAB-109').qty,10.5);
});
