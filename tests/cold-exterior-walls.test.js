import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {assignmentSources} from '../src/react/state/technical-assignment.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {purchaseRows} from '../src/react/calculations/drawing-workbench.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {houseContourPoints,boundsOf,partitionRuns,retainedWalls} from '../src/react/planner/geometry.js';
import {attachedHouseContour,shiftPlanContents,snapAdditionPoint} from '../src/react/planner/attached-contour.js';
import {addColdRoom,rebuildWallRooms} from '../src/react/planner/wall-layout.js';

const path=[{x:8.66,y:3},{x:11.66,y:3},{x:11.66,y:7},{x:8.66,y:7}];
function extend(plan,outline=path){
  const {error,points,shift,coldWallIndices,coldDividers}=attachedHouseContour(plan,outline,{cold:true});
  assert.equal(error,undefined);
  shiftPlanContents(plan,shift);
  const {w,h}=boundsOf(points);
  Object.assign(plan.house,{points,w,h});
  Object.assign(plan,{coldWallIndices,coldDividers});
  addColdRoom(plan,()=>'extension');
  let id=0;
  rebuildWallRooms(plan,()=>String(++id));
}
const wallLine=c=>c.lines.find(l=>l.id==='sip:panel-walls');
const cold=c=>c.lines.filter(l=>l.source==='cold-wall');

test('Старый план без выбранных стен сохраняет смету, каркас можно снять',()=>{
  const p=createDefaultProject();
  p.settings.roof.lathStep=.35; // Legacy C-21 pitch
  const before=calculateProject(p);
  assert.equal(Math.round(before.totals.total*100),371966885+279950 /* v527, уклон свеса */+4668720 /* v525, копейки */+(45000+25000+(2.28*4500-2*8000))*100);
  assert.equal(cold(before).length,0);
  p.plan.coldWallIndices=[1];
  const mixed=calculateProject(p);
  assert.ok(wallLine(mixed).qty<wallLine(before).qty);
  assert.equal(mixed.sip.cold.area,29.5995);
  assert.deepEqual(mixed.metrics.floorPlans[0].metrics.coldOpeningIds,['door-main']);
  assert.ok(mixed.metrics.floorPlans[0].metrics.sipWallNetArea>0);
  p.plan.coldWallIndices=[];
  assert.deepEqual(calculateProject(p).totals,before.totals);
});

test('Пристройка 3×4 м сохраняет общую стену, дверь и состав перегородок',()=>{
  const p=createDefaultProject(),before=calculateProject(p);
  const original=structuredClone(p.plan.openings);
  extend(p.plan);
  const c=calculateProject(p);
  assert.equal(c.metrics.partitionLength,before.metrics.partitionLength);
  assert.deepEqual(p.plan.openings,original);
  assert.equal(c.metrics.floorPlans[0].metrics.sipWallNetArea,before.metrics.firstFloorExteriorWallNetArea);
  assert.equal(p.plan.rooms.at(-1).name,'Холодная пристройка');
  assert.deepEqual(c.sip.cold,{area:24.19,sheetCount:9,boardCount:14,blocked:[]});
  assert.deepEqual(cold(c).map(l=>[l.catalogId,l.qty,l.price]),[
    ['MAT-023',.63,26400],['MAT-111',9,1100],['LAB-018',24.19,2300],['LAB-065',24.19,250]
  ]);
  const report=calculateProductionCutting(p,c),scene=productionScene(report,p);
  const surfaces=report.surfaces.filter(s=>s.coldFrame);
  assert.equal(surfaces.length,3);
  assert.ok(surfaces.every(s=>s.thickness===162&&s.frameOnly&&!s.blocked));
  assert.equal(report.surfaces.find(s=>s.retained).openings[0].id,'door-main');
  assert.ok(!report.parts.some(part=>surfaces.some(s=>s.id===part.surfaceId)));
  assert.ok(!report.issues.some(i=>i.code==='MIN_PANEL_WIDTH'));
  assert.equal(scene.panels.filter(s=>s.coldSheathing).length,9);
  assert.equal(purchaseRows(report).find(row=>row.id==='cold-osb').qty,9);
  assert.equal(cold(c).reduce((sum,l)=>sum+l.qty*l.price,0),88216.5);
  const boards=report.members.filter(m=>m.coldFrame);
  assert.ok(boards.length>0&&boards.every(b=>b.profile==='50×150'&&b.role==='frame'));
  assert.ok(boards.some(b=>scene.panels.some(s=>s.id===b.id&&s.thickness===150)));
  for(const file of [createPlanTransfer(p),JSON.parse(JSON.stringify(p))]){
    const loaded=projectFromPlanFile(createDefaultProject(),file);
    assert.deepEqual(retainedWalls(loaded.plan),retainedWalls(p.plan));
    assert.deepEqual(calculateProject(loaded).sip.cold,c.sip.cold);
  }
});

test('Все наружные стены каркасные, без дублирования СИП, отключение и режим без свай',()=>{
  const p=createDefaultProject();
  p.settings.piles.bindingOnly=true;
  p.plan.coldWallIndices=[0,1,2,3];
  const c=calculateProject(p);
  assert.equal(wallLine(c),undefined);
  assert.ok(!c.sip.joinery.rows.some(r=>r.key==='walls'));
  assert.ok(!c.lines.some(l=>l.source==='sip-walls'));
  assert.match(assignmentSources(p).walls.value,/ОСБ-3/);
  assert.doesNotMatch(assignmentSources(p).walls.value,/SIP/);
  assert.ok(c.foundation.bindingOnly&&c.lines.some(l=>l.id.startsWith('foundation:binding')));
  p.services.sipWalls=false;
  assert.equal(cold(calculateProject(p)).length,0);
  assert.deepEqual(migrateProject({...p,plan:{...p.plan,coldWallIndices:[-1,0,0,null,99]}}).plan.coldWallIndices,[0]);
});

test('Пристройка на всю сторону, перенос начала координат и привязка с сенсорного экрана',()=>{
  const p=createDefaultProject(),plan=p.plan;
  plan.layoutMode='walls';plan.rooms=[];plan.openings=[];plan.walls=[];
  const start=snapAdditionPoint(plan,{x:.03,y:3},{x:.174,y:3},.3);
  assert.deepEqual(start,{x:0,y:3});
  assert.ok(attachedHouseContour(createDefaultProject().plan,[{x:8.66,y:4.4},...path.slice(1)],{cold:true}).error);
  extend(plan,[{x:0,y:0},{x:-2,y:0},{x:-2,y:12.975},{x:0,y:12.975}]);
  assert.equal(plan.coldWallIndices.length,3);
  assert.equal(houseContourPoints(plan).length,6);
  assert.equal(partitionRuns(plan).length,0);
  assert.equal(plan.rooms.length,2);
  assert.equal(retainedWalls(plan)[0].a.x,2);
  assert.ok(calculateProject(p).sip.cold.area>0);
});
