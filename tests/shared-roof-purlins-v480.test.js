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

test('shared terrace on either gable has no floating frame and lands on the two exterior posts',()=>{
  for (const y of [13.3,-2.5]) {
    const p=setup();
    p.plan.platforms[0].y=y;
    p.plan.rooms[0].ceilingMode='open-rafter';
    const {supports,c,t}=checkLinks(p);
    const terrace=supports.filter(m=>m.scope==='terrace');
    assert.equal(terrace.length,2);
    assert.ok(supports.filter(m=>m.role==='sleeper').every(m=>m.a[1]>=0&&m.b[1]<=8900));
    assert.ok(supports.filter(m=>m.role==='post').every(m=>m.a[1]>=0&&(m.b[1]<=8900||m.b[1]===13300)));
    for (const beam of terrace) {
      assert.equal(beam.length,2500);
      const post=t.assembly.platforms[0].posts.find(m=>m.id===beam.platformPostId);
      assert.ok(post);
      const end=y<0?beam.a:beam.b;
      assert.ok(Math.hypot(post.b[0]-end[0],post.b[1]-end[1])<.01);
      assert.equal(post.b[2],end[2]-beam.heightMm/2);
      if (y>0) {
        const previous=supports.find(m=>m.scope==='second-light'&&m.planLineId===beam.planLineId);
        assert.equal(previous.length,4400);
        assert.deepEqual(previous.b,beam.a);
        const wallPost=supports.find(m=>m.role==='post'&&m.planLineId===beam.planLineId&&m.a[1]===13300);
        assert.equal(wallPost.b[2],beam.a[2]-beam.heightMm/2);
      }
    }
    assert.equal(c.lines.find(m=>m.id==='roof:layered-bridge-terrace-work').qty,5);
    assert.equal(c.lines.find(m=>m.id==='roof:layered-bridge-terrace').qty,5.25);
    p.services.terrace=false;
    assert.ok(!calculateProject(p).roof.layeredFrame.bridgeItems.some(m=>m.scope==='terrace'));
  }
});

test('manual column height and room-boundary option are preserved, mismatched bearings are reported',()=>{
  const p=setup();
  const post=calculateProject(p).roof.layeredFrame.bridgeItems[0].platformPostId;
  p.plan.platforms[0].roofSupportOverrides={[post]:{topZMm:3210}};
  p.plan.rooms[0].ceilingMode='open-rafter';
  p.settings.productionCutting.ceilingVoidBoundary='room';
  const c=calculateProject(p);
  assert.equal(c.roof.terraceRoofs[0].result.supportLayout.posts.find(m=>m.id===post).b[2],3210);
  assert.ok(c.roof.layeredFrame.issues.some(message=>message.includes('заданной высотой')));
  assert.equal(c.roof.layeredFrame.bridgeItems.find(m=>m.scope==='second-light').length,4226);
});

test('shared end on the X axis does not double count the overhang or add a sleeper beyond the wall',()=>{
  const p=setup();
  p.plan.house={w:13.3,h:8.8};
  p.settings.roof.ridgeAxis='x';
  Object.assign(p.plan.platforms[0],{x:13.3,y:0,w:2.5,h:8.8});
  const {supports}=checkLinks(p);
  assert.equal(supports.filter(m=>m.scope==='terrace').length,2);
  assert.ok(supports.filter(m=>!m.scope).every(m=>m.b[0]<=13300));
});
