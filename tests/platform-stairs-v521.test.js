import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {newPlatformStair, platformStairs, stairFootprint, stairIntersects, updatePlatformStair} from '../src/calculations/platform-stairs.js';
import {addStairRailing} from '../src/react/planner/railing-editing.js';
import {railingFloorZ} from '../src/react/calculations/platform-railings.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {mountingPlanStairs} from '../src/react/calculations/mounting-opening-plan.js';
import {projectFromPlanFile,createPlanTransfer} from '../src/react/storage/plan-transfer.js';
import {projectBackupData} from '../src/react/storage/folder-backup.js';
import {changeEstimateLine} from '../src/react/state/estimate-edits.js';

const extra = {id:'second',steps:4,stairWidth:1.05,tread:.31,riser:.15,stairSide:'left'};
const labor = p=>calculateProject(p).lines.find(l=>l.id==='terrace:steps-work');
const rate = (p,id)=>p.priceLab.find(l=>l.id===id);

test('Stair labor uses actual plan area without riser, slope, waste or premature rounding',()=>{
  const p=createDefaultProject(), [t,porch]=p.plan.platforms;
  const line=labor(p);
  assert.deepEqual([line.catalogId,line.unit,line.price,line.qty],['LAB-044','м²',4500,2.28]);
  porch.include=false;
  Object.assign(t,{steps:3,stairWidth:1.2,tread:.3,riser:.22});
  assert.equal(labor(p).qty*4500,4860);
  t.riser=.13;
  t.stairWidth=1.235;
  assert.equal(labor(p).qty,1.1115);
  t.stairWidth=12;
  assert.equal(labor(p).qty,7.794);
  t.steps=0;
  assert.equal(labor(p),undefined);
});

test('Terrace and porch take independent flights outside the house and save them in both file formats',()=>{
  const p=createDefaultProject();
  for(const t of p.plan.platforms) {
    const first=stairFootprint(platformStairs(t)[0]);
    const next=newPlatformStair(t,p.plan.house);
    assert.ok(next);
    t.additionalStairs=[{id:'other',...next}];
    const [old,added]=platformStairs(t).map(stairFootprint);
    assert.deepEqual(old,first);
    assert.equal(stairIntersects(old,added),false);
    assert.equal(stairIntersects({...p.plan.house,x:0,y:0},added),false);
  }
  for (const file of [projectBackupData(p),createPlanTransfer(p)]) {
    const opened=projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(file)));
    const mounts=mountingPlanStairs(opened.plan);
    assert.equal(mounts.length,4);
    assert.equal(new Set(mounts.map(s=>s.id)).size,4);
    assert.equal(labor(opened).qty,4.56);
  }
});

test('Geometry, materials, timber cutting and 3D share every flight once, including one without a primary',()=>{
  const p=createDefaultProject(),t=p.plan.platforms[0];
  t.additionalStairs=[{...extra}];
  const calc=calculateProject(p),r=calculateProductionCutting(p,calc);
  assert.equal(calc.lines.find(l=>l.id==='terrace:steps').qty,10);
  assert.equal(labor(p).qty,3.582);
  const platform=r.assembly.platforms[0];
  assert.equal(platform.stringers.length,5);
  assert.equal(platform.steps.length,7);
  assert.equal(new Set(platform.steps.map(s=>s.id)).size,7);
  assert.equal(r.members.filter(s=>s.id?.includes('stair:second:stringer')).length,2);
  assert.equal(productionScene(r,p,{}).panels.filter(s=>s.id.includes('stair:second:step')).length,4);
  assert.deepEqual(mountingPlanStairs(p.plan).map(s=>s.steps),[3,4,3]);
  updatePlatformStair(t,'main',{steps:0});
  assert.equal(labor(p).qty,2.142);
  updatePlatformStair(t,'second',{steps:0});
  assert.equal(labor(p).qty,.84);
  assert.equal(t.additionalStairs.length,0);
});

test('Moving or deleting stairs affects only their own railings',()=>{
  const p=createDefaultProject(),t=p.plan.platforms[0];
  t.additionalStairs=[{...extra}];
  addStairRailing(p.plan,t.id,0);
  addStairRailing(p.plan,t.id,1,'second');
  const first=structuredClone(t.railings[0]);
  const second=t.railings[1];
  updatePlatformStair(t,'second',{stairOffset:.2,steps:5});
  assert.deepEqual(t.railings[0],first);
  assert.notDeepEqual(t.railings[1].a,second.a);
  assert.equal(railingFloorZ(t,t.railings[1].b),-750);
  updatePlatformStair(t,'second',{steps:0});
  assert.deepEqual(t.railings,[first]);
});

test('Upgrade bundled slate and stair labor once. Never convert a saved piece price to an area price',()=>{
  const p=createDefaultProject();
  p.appVersion=241;
  Object.assign(rate(p,'LAB-044'),{price:8000,unit:'шт'});
  rate(p,'LAB-ROOF-SLATE').price=700;
  const updated=migrateProject(p);
  assert.equal(rate(updated,'LAB-ROOF-SLATE').price,1350);
  assert.equal(labor(updated).qty,2.28);
  assert.equal(labor(updated).price,4500);
  assert.equal(labor(updated).unit,'м²');
  const pinned=migrateProject({...p,localPriceCatalog:{name:'Архив'}});
  assert.equal(labor(pinned).qty,2);
  assert.equal(labor(pinned).price,8000);
  changeEstimateLine(p,labor(p),{price:7550});
  rate(p,'LAB-ROOF-SLATE').price=870;
  const manual=migrateProject(p);
  assert.equal(rate(manual,'LAB-ROOF-SLATE').price,870);
  assert.equal(labor(manual).unit,'шт');
  assert.equal(labor(manual).qty,2);
  assert.equal(labor(manual).price,7550);
  changeEstimateLine(updated,labor(updated),{price:4875});
  assert.equal(labor(migrateProject(updated)).price,4875);
  assert.equal(labor(migrateProject(updated)).qty,2.28);
});
