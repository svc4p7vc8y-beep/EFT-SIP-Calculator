import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {bindingRuns} from '../src/react/calculations/binding-rows.js';
import {bindingOverlaps} from '../src/react/calculations/binding-review.js';
import {showcaseModel} from '../src/react/export/showcase/model.js';
import {platformBindingLines} from '../src/react/calculations/foundation-model.js';
import {facadeEnvelope,createFacade,applyFacade} from '../src/react/calculations/facade-design.js';
import {facadeCladdingShape} from '../src/react/calculations/facade-area.js';
import {shapeArea} from '../src/calculations/opening-shape.js';

const run=p=>calculateProductionCutting(p,calculateProject(p));
test('Сваю завершает оголовок под пакетом. Клиенту передаётся только надземная часть',()=>{
  const p=createDefaultProject();
  p.settings.piles.pileExposureMm=420;
  for(const type of ['screw','reinforcedConcrete']){
    p.settings.piles.pileType=type;
    const c=calculateProject(p),r=calculateProductionCutting(p,c);
    const parts=pileView=>productionScene(r,p,{pileView}).panels.filter(m=>m.pileDisplay);
    const [shaft,cap]=parts('working'),client=parts('client');
    assert.equal(parts('document').length,0);
    const [preview,head]=parts('plan');
    assert.equal(preview.thickness+head.thickness,600);
    assert.deepEqual(head.placement,cap.placement);
    assert.equal(preview.length,shaft.length);
    assert.ok(shaft.length>preview.thickness+head.thickness);
    assert.equal(preview.flightDiameter,shaft.flightDiameter);
    assert.equal(client.length,2*r.assembly.piles.length);
    assert.equal(cap.placement.origin[2]+cap.thickness/2,-p.settings.sip.floorThickness-150);
    assert.equal(shaft.placement.origin[2]+shaft.thickness/2,cap.placement.origin[2]-cap.thickness/2);
    assert.equal(client[0].thickness+client[1].thickness,420);
    assert.equal(Boolean(shaft.flightDiameter),type==='screw');
    assert.equal(shaft.shape[0].length,type==='screw'?20:4);
    assert.equal(client[0].flightDiameter,undefined);
    const model=showcaseModel(p,c);
    assert.ok(model.meshes.some(m=>m[0]==='stone'&&m[4]===(type==='screw'?'steel':'concrete')&&m[2].length===shaft.shape[0].length*6));
  }
  p.services.foundation=false;
  assert.equal(productionScene(run(p),p,{pileView:'working'}).panels.some(m=>m.pileDisplay),false);
});
test('Обвязка соединяет оси в пакеты и заполняет угловые, Т- и Х-узлы без пересечений',()=>{
  const input=[[0,0,2000,0],[4000,0,2000,0],[0,0,0,2000],[2000,0,2000,2000],[3000,-1000,3000,1000]]
    .map(([x,y,u,v],i)=>({id:String(i),a:[x,y],b:[u,v],auto:true,profile:'50×150',layers:3}));
  const lines=bindingRuns(input);
  assert.deepEqual(bindingOverlaps(lines),[]);
  assert.equal(lines.length,5);
  assert.deepEqual(lines[0].fabricationRows[1].a,[-75,0]);
  assert.deepEqual(lines[0].fabricationRows[1].b,[4000,0]);
  assert.equal(lines[1].fabricationRows[0].a[1],75);
  assert.equal(lines[2].fabricationRows[0].a[1],75);
  assert.equal(lines[3].fabricationRows[0].b[1],-75);
  assert.equal(lines[4].fabricationRows[0].a[1],75);
  assert.deepEqual(input[0].a,[0,0]);
  const manual={...input[0],auto:false};
  assert.deepEqual(bindingRuns([manual]),[manual]);
});
test('Оси и закупка неизменны. Только подтверждённые стыки переживают сохранение как распил',()=>{
  const p=createDefaultProject(),c=calculateProject(p),r=calculateProductionCutting(p,c);
  const review=r.bindingReview,entry=review.packages[0];
  assert.equal(review.axis,Math.round(c.foundation.requiredBoardLength*1000));
  assert.equal(review.total,r.members.filter(m=>m.bindingId).reduce((s,m)=>s+m.length,0));
  const [a,b]=entry.options;
  assert.ok(a.stops.every(n=>!b.stops.includes(n)));
  assert.ok(entry.requiresReview);
  assert.equal(entry.options.length,3);
  assert.ok(entry.shared.length>0);
  assert.ok(!r.fabricationMembers.some(m=>m.assemblyMemberId===a.id));
  const override=p.settings.productionCutting.memberOverrides[a.key]={stockBreaksMm:a.stops.join(' ')};
  assert.equal(run(p).bindingReview.packages[0].confirmed.length,0);
  override.nodeRef='Узел 1';
  const restored=migrateProject(JSON.parse(JSON.stringify(p))),next=run(restored);
  assert.equal(next.fabricationMembers.filter(m=>m.assemblyMemberId===a.id).length,a.stops.length+1);
  assert.deepEqual(next.assembly.binding[0].fabricationRows[0].joints,a.stops);
  assert.equal(calculateProject(restored).foundation.boardCount,c.foundation.boardCount);
});
test('Общая сторона террас учитывается один раз только после выбора совмещения',()=>{
  const p=createDefaultProject(),plan=p.plan;
  plan.house={w:8,h:6,points:[],contourDefined:true};
  plan.bindingLines=[];
  plan.platforms=[0,4].map(x=>({x,y:6,w:4,h:2,id:'t'+x,kind:'terrace',binding:{mode:'shared'},foundation:{mode:'shared'}}));
  const saved=JSON.stringify(plan);
  const opts={...p.settings.piles,layoutReference:'floorEdges',alignSharedPlatforms:false};
  assert.equal(platformBindingLines(plan,opts).length,6);
  assert.equal(platformBindingLines(plan,{...opts,alignSharedPlatforms:true,unifySharedBinding:true}).length,5);
  assert.equal(JSON.stringify(plan),saved);
});
test('Отделка панорамы закрывает дерево стены и фронтона, сохраняя вырезы окон и раскрой СИП',()=>{
  const p=createDefaultProject();
  Object.assign(p.plan,{house:{w:8,h:6,points:[],contourDefined:true},wallHeight:2.5,rooms:[],walls:[],openings:[],platforms:[]});
  Object.assign(p.settings.roof,{shape:'gable',type:'cold',gableCount:2,ridgeAxis:'x',ridgeHeight:2});
  p.settings.productionCutting.roofSupports=[];
  p.services.externalFinish=true;
  Object.assign(p.settings.external,{cladding:'brick',gableFinish:'facade',layoutMode:'total'});
  const report=run(p),wall=report.surfaces.find(s=>s.exterior&&report.surfaces.some(g=>g.parentWallId===s.id));
  const env=facadeEnvelope(report,wall.id),project=applyFacade(p,createFacade(env),env);
  const c=calculateProject(project),r=calculateProductionCutting(project,c);
  const items=productionScene(r,project,{includeFinishes:true,includeGableSamples:true}).panels;
  const surfaces=r.surfaces.filter(s=>s.openings?.some(o=>o.facadeId));
  assert.equal(surfaces.length,2);
  assert.ok(c.metrics.exteriorCladdingArea>c.metrics.exteriorWallNetArea);
  for(const surface of surfaces){
    const skin=facadeCladdingShape(surface);
    assert.ok(shapeArea(skin)>shapeArea(surface.geometry));
    assert.ok(shapeArea(skin)<shapeArea(surface.grossShape));
    const pieces=items.filter(m=>m.layer==='facadeFinish'&&m.id.startsWith('finish:'+surface.id+':'));
    assert.ok(Math.abs(shapeArea(pieces.map(m=>m.shape))-shapeArea(skin))<1);
    assert.ok(items.some(m=>m.id.startsWith('sample:'+surface.id+':')));
  }
  project.services.externalFinish=false;
  assert.ok(!productionScene(run(project),project,{includeFinishes:true}).panels.some(m=>m.layer==='facadeFinish'));
});
