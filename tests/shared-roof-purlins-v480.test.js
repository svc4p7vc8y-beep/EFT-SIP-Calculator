import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject, migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {visualScope} from '../src/react/calculations/finish-scene.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {roofPlanLines, saveRoofLines} from '../src/react/planner/roof-lines.js';

function setup() {
  const p = createDefaultProject();
  p.plan.house = {w:8.8,h:13.3};
  p.plan.wallThickness = .174;
  Object.assign(p.settings.roof, {structureMode:'manual', rafterSystem:'layered', ridgeAxis:'y',ridgeHeight:2});
  p.plan.platforms = [{id:'end', x:0, y:13.3, w:8.8, h:2.5, kind:'terrace', roof:{mode:'shared',shape:'gable'}}];
  p.plan.rooms = [{id:'living',x:.174,y:8.9,w:8.452,h:4.226,ceilingMode:'flat'}];
  return p;
}

function checkLinks(p) {
  const c = calculateProject(p);
  const t = calculateProductionCutting(p,c);
  const layout = c.roof.layeredFrame;
  const supports = t.assembly.supports.filter(m=>m.autoLayout==='layered-frame');
  const scene = productionScene(t,p);
  const axes = roofPlanLines(p,c);
  assert.equal(supports.length,layout.items + layout.bridgeItems.length);
  assert.equal(new Set(supports.map(s=>s.id)).size,supports.length);
  for (const support of supports) {
    assert.ok(axes.some(line=>line.id===support.planLineId));
    assert.equal(t.members.filter(m=>m.id===support.mark && m.length===support.length).length,1);
    const beams=scene.beams.filter(m=>m.id===support.mark && m.layer==='supports');
    assert.equal(beams.length,1);
    const link=visualScope(beams[0],t);
    assert.equal(link.status,'included');
    assert.equal(link.rows.length,1);
    assert.equal(link.rows[0].id, support.scope ? 'roof:layered-bridge-'+support.scope : 'roof:layered-frame-'+support.role);
    assert.deepEqual(beams[0].a,support.a);
    assert.deepEqual(beams[0].b,support.b);
  }
  return {supports,axes,c,t};
}

test('shared gable roof keeps priced purlins in 3D and cutting when second light changes',()=>{
  const p=setup();
  const flat=checkLinks(p);
  assert.equal(flat.axes.length,2);
  assert.ok(flat.supports.some(m=>m.role==='sleeper'));
  assert.ok(!flat.supports.some(m=>m.scope==='second-light'));
  p.plan.rooms[0].ceilingMode='open-rafter';
  const open=checkLinks(migrateProject(JSON.parse(JSON.stringify(p))));
  const packages=open.supports.filter(m=>m.scope==='second-light');
  assert.equal(packages.length,2);
  assert.ok(packages.every(m=>m.profile==='145×150' && m.type==='beam'));
  assert.ok(!open.supports.some(m=>!m.scope && m.a[1]>8900 && m.a[1]<13126));
  assert.equal(open.c.lines.filter(m=>m.id==='roof:layered-bridge-second-light').length,1);
  assert.ok(open.t.surfaces.some(s=>s.requiredRoofSupportSeams?.length===2));
  p.plan.rooms[0].ceilingMode='flat';
  assert.deepEqual(checkLinks(p).supports,flat.supports);
});

test('moving and deleting saved axes controls both the normal and package segments',()=>{
  const p=setup();
  p.plan.rooms[0].ceilingMode='open-rafter';
  saveRoofLines(p,calculateProject(p),[{id:'manual',start:1,end:12,offset:3}]);
  const {supports}=checkLinks(p);
  assert.equal(supports.filter(m=>m.scope==='second-light').length,1);
  assert.ok(supports.every(m=>m.frameGroup==='manual' && m.a[0]===3000 && m.a[1]>=1000 && m.b[1]<=12000));
  p.settings.productionCutting.roofPlanLines.lines=[];
  const empty=checkLinks(p);
  assert.equal(empty.supports.length,0);
  assert.ok(!empty.c.lines.some(m=>m.id.startsWith('roof:layered-bridge-')));
});
