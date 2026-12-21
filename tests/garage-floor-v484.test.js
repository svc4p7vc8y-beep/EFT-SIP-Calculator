import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {gateQuote,gatePriceKey} from '../src/react/calculations/garage-gates.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';

function garage(){
  const p=createDefaultProject();
  p.services.foundation=true;
  p.services.sipFloor=false;
  p.plan.house={w:9,h:6,contourDefined:true};
  p.plan.wallThickness=.174;
  p.plan.rooms=[];p.plan.walls=[];p.plan.platforms=[];
  p.plan.bindingLines=[{id:'a',x1:.075,y1:.075,x2:8.925,y2:.075,include:true}];
  p.plan.openings=[{id:'gate',type:'door',doorType:'garage',garageDoorType:'sectional-warm',width:3,height:2.25,outer:true,x:0,y:3,orientation:'v',garageBase:[3000,2250]}];
  return p;
}
test('legacy garage retains its rate until resize, with undo, redo and explicit rate lock',()=>{
  const p=garage();
  let state=createProjectWorkspace(p);
  const gate=()=>state.tabs[0].history.present.plan.openings[0];
  const apply=(type,patch={})=>{state=projectWorkspaceReducer(state,{tabId:'initial',type,update:n=>{Object.assign(n.plan.openings[0],patch);return n;}});};
  assert.equal(gateQuote(p,gate()),null);
  apply('commit',{width:3.85});
  assert.equal(gateQuote(p,gate()).price,154251);
  apply('undo');assert.equal(gateQuote(p,gate()),null);
  apply('redo');assert.equal(gateQuote(p,gate()).w,4000);
  apply('commit',{garageDrive:null});apply('commit',{width:3.1});
  assert.equal(gateQuote(p,gate()),null);
});
test('nearest size follows width, height, model and drive, own price overrides a single size',()=>{
  const p=garage(),g=p.plan.openings[0];
  Object.assign(g,{width:3.95,height:2.51,garageDrive:'electric'});
  const q=gateQuote(p,g);
  assert.deepEqual([q.w,q.h,q.price],[4000,2500,Math.round(197833*3950*2510/1e7)+33147]);
  g.garageDoorType='roller-shutter';
  assert.equal(gateQuote(p,g).price,Math.round(167000*3950*2510/1e7));
  g.garageDrive='manual';
  assert.equal(gateQuote(p,g).w,3400);
  assert.ok(gateQuote(p,g).warning);
  g.garagePrices={[gatePriceKey(g)]:145000};
  assert.equal(gateQuote(p,g).price,145000);
  g.width=2.61;g.height=2.215;
  assert.equal(gateQuote(p,g).price,Math.round(77200*2610*2215/(2600*2200)));
});
test('binding meets the walls with floor off, pile tops follow it, SIP floor can be restored',()=>{
  const p=garage();
  for(const on of [false,true]){
    p.services.sipFloor=on;
    const c=calculateProject(p),s=productionScene(calculateProductionCutting(p,c),p);
    const top=on?-Number(p.settings.sip.floorThickness):0;
    assert.equal(s.beams.find(b=>b.layer==='binding').a[2]+75,top);
    assert.equal(s.foundation[0].axis[2],top-150);
  }
});
test('inside concrete uses clear floor area, purchase reserve only on materials, no double SIP floor',()=>{
  const p=garage();
  assert.ok(!calculateProject(p).lines.some(l=>l.id.startsWith('foundation:inside-')));
  Object.assign(p.settings.insideSlab,{enabled:true,thicknessMm:80,meshEnabled:false});
  const restored=projectFromPlanFile(p,JSON.parse(JSON.stringify(createPlanTransfer(p))));
  const c=calculateProject(restored),inside=c.foundation.insideSlab;
  assert.deepEqual([inside.areaM2,inside.concreteOrderM3],[48.9011,4.108]);
  const lines=c.lines.filter(l=>l.id.startsWith('foundation:inside-'));
  assert.deepEqual(lines.map(l=>[l.kind,l.qty,l.price]),[['material',4.108,8600],['labor',3.912,11000]]);
  assert.match(JSON.stringify(buildEstimateParameters(restored,c)),/Внутренняя стяжка/);
  const s=productionScene(calculateProductionCutting(restored,c),restored);
  const floor=s.panels.find(l=>l.id==='inside-slab-0');
  assert.equal(floor.placement.origin[2],-40);
  assert.equal(floor.materialKey,'concrete');
  p.services.sipFloor=true;
  assert.equal(calculateProject(p).foundation.insideSlab.active,false);
  p.services.sipFloor=false;p.services.foundation=false;
  assert.equal(calculateProject(p).foundation.insideSlab.active,false);
  delete p.settings.insideSlab;
  assert.equal(migrateProject(p).settings.insideSlab.enabled,false);
});
test('interior binding strips and missing room never turn into full-house concrete',()=>{
  const p=garage();
  Object.assign(p.settings.insideSlab,{enabled:true,stoneThicknessMm:100});
  p.plan.bindingLines.push({id:'b',x1:4,y1:.075,x2:4,y2:5.925,include:true});
  const c=calculateProject(p);
  assert.equal(c.foundation.insideSlab.areaM2,48.0533);
  assert.equal(c.lines.find(l=>l.id==='foundation:inside-stone').price,2520);
  p.settings.insideSlab.roomId='removed';
  assert.equal(calculateProject(p).foundation.insideSlab.active,false);
});
