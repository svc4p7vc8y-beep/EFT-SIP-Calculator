import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDefaultProject, migrateProject} from '../src/react/state/project-model.js';
import {createPlanTransfer, projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {buildClientEstimate,unpricedClientLines} from '../src/react/calculations/client-estimate.js';
import {estimateLayerId} from '../src/react/calculations/estimate-layer-scope.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {upgradePartitionDoors} from '../src/react/state/partition-door-upgrade.js';

function oldPlan(){
  const p=createDefaultProject();
  p.appVersion=239;
  Object.assign(p.services,{doors:false,internalFinish:false,partitions:true});
  Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallHeight:2.5,wallThickness:.174,
    partitionThickness:.1,rooms:[],layoutMode:'walls',wallGaps:[],platforms:[],
    walls:[{id:'w',x1:.174,x2:5.826,y1:2,y2:2,partitionType:'frame',frameProfile:'50x100'}],
    openings:[{id:'d',type:'door',outer:false,x:2,y:2,orientation:'h',wallRef:'wall:w',
      width:.8,height:2.05,subtractFromSip:false,includeInEstimate:false}]});
  let i=0;rebuildWallRooms(p.plan,()=>String(++i));
  return p;
}
test('legacy door cuts are structural even without supply, on both floors and through plan transfer',()=>{
  const old=oldPlan();
  old.meta.floors=2;old.upperFloors=[structuredClone(old.plan)];
  const p=migrateProject(old);
  assert.equal(old.plan.openings[0].subtractFromSip,false);
  const c=calculateProject(p),r=calculateProductionCutting(p,c);
  assert.ok(!c.lines.some(l=>l.id==='internal:doors'));
  for(const floor of [1,2]){
    const wall=r.surfaces.find(s=>s.id==='Э'+floor+'-ПГ1');
    const o=wall.openings[0];
    assert.equal(o.width,800);
    const boards=r.members.filter(m=>m.surfaceId===wall.id);
    assert.equal(boards.filter(m=>m.material.includes('Перемычка проёма')&&m.length===800).length,1);
    const bottom=boards.filter(m=>m.material==='Нижняя обвязка перегородки');
    assert.equal(bottom.reduce((sum,m)=>sum+m.length,0),wall.width-800);
    assert.equal(boards.filter(m=>m.material==='Стойка перегородки'&&[o.x-25,o.x+825].includes(m.a[0])).length,2);
  }
  const transfer={...createPlanTransfer(old),appVersion:239};
  assert.ok(projectFromPlanFile(createDefaultProject(),transfer).upperFloors[0].openings[0].subtractFromSip);
  p.plan.openings[0].subtractFromSip=false;
  assert.equal(migrateProject(JSON.parse(JSON.stringify(p))).plan.openings[0].subtractFromSip,false);
  assert.equal(projectFromPlanFile(p,createPlanTransfer(p)).plan.openings[0].subtractFromSip,false);
});
test('do not move unrelated legacy doors, cut exterior openings or change window settings',()=>{
  const p=oldPlan();
  const d=p.plan.openings[0];
  d.id='home-104-f1-a17';
  p.plan.openings.push({...d,id:'entry',outer:true},{...d,id:'win',type:'window'});
  upgradePartitionDoors(p.plan,238);
  assert.deepEqual(p.plan.openings.map(o=>o.subtractFromSip),[true,false,false]);
  assert.equal(d.x,2);
});

const rows=c=>c.sections.find(s=>s.key==='delivery')?.lines||[];
const priced=p=>Object.fromEntries(rows(calculateProject(p)).map(l=>[l.id,l.qty*l.price]));
const cabin=p=>priced(p)['delivery:cabin'];
test('auto cabin requires actual installation, respects edits, project switches and client exclusions',()=>{
  const p=createDefaultProject(),c=calculateProject(p);
  assert.equal(cabin(p),45000);
  assert.equal(priced(p)['delivery:cabinTrip'],25000);
  assert.equal(priced(p)['delivery:waste'],undefined);
  const sip=c.sections.find(s=>s.key==='sip');
  const excluded=sip.lines.filter(l=>l.id.startsWith('sip:install-')).map(l=>estimateLayerId(sip,l));
  for(const scope of [{includeLabor:false},{excludedEstimateLayers:excluded}]){
    assert.ok(!rows(buildClientEstimate(c,scope)).some(l=>l.autoCabin));
    const copy=structuredClone(p);Object.assign(copy.settings.print,scope);assert.equal(cabin(copy),undefined);
  }
  p.estimateOverrides=sip.lines.filter(l=>l.id.startsWith('sip:install-')).map(l=>({lineId:l.id,section:'sip',excluded:true}));
  assert.equal(cabin(p),undefined);
  p.settings.delivery.cabinMode='on';assert.equal(cabin(p),45000);
  p.settings.delivery.cabinMode='off';p.estimateOverrides=[];assert.equal(cabin(p),undefined);
  p.services.delivery=false;assert.deepEqual(priced(p),{});
});
test('overall delivery replaces transport only, waste and cabin keep project rates',()=>{
  const p=createDefaultProject();
  p.sharedPriceCatalog={source:'server',revision:25};
  Object.assign(p.settings.delivery,{wasteEnabled:true,wasteCount:3,cabinPrice:50000,cabinTripPrice:21000});
  const before=priced(p);
  assert.equal(before['delivery:waste'],27000);assert.equal(before['delivery:cabin'],50000);
  assert.equal(before['delivery:cabinTrip'],21000);
  p.settings.delivery.allIn=true;
  assert.ok(unpricedClientLines(calculateProject(p)).some(l=>l.id==='delivery:total'));
  p.settings.delivery.totalPrice=80000;
  const restored=migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(priced(restored),{'delivery:total':80000,'delivery:cabin':50000,'delivery:cabinTrip':21000,'delivery:waste':27000});
  const noWork=structuredClone(restored);
  noWork.settings.print.includeLabor=false;
  assert.deepEqual(priced(noWork),{'delivery:total':80000,'delivery:waste':27000});
  noWork.settings.delivery.cabinMode='on';
  assert.deepEqual(priced(noWork),priced(restored));
  restored.settings.delivery.cabinMode='off';
  assert.deepEqual(priced(restored),{'delivery:total':80000,'delivery:waste':27000});
  restored.settings.delivery.wasteEnabled=false;
  assert.deepEqual(priced(restored),{'delivery:total':80000});
  assert.equal(rows(buildClientEstimate(calculateProject(restored),{maximumCompact:true})).length,1);
  restored.settings.delivery.cabinMode='auto';
  restored.settings.delivery.wasteEnabled=true;
  restored.settings.delivery.allIn=false;
  assert.deepEqual(priced(restored),before);
  const seed=JSON.parse(readFileSync(new URL('../server/beget-api/price-catalog.seed.json',import.meta.url)));
  for(const list of [seed.priceMat,restored.priceMat]){
    for(const [id,cost] of Object.entries({CABIN:45000,'CABIN-TRIP':25000,WASTE:9000,TOTAL:0})){
      const found=list.filter(m=>m.id==='MAT-DELIVERY-'+id);assert.equal(found.length,1);assert.equal(found[0].price,cost);
    }
  }
});
