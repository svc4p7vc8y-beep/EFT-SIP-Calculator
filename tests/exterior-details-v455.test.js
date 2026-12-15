import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
function cabin(){
 const p=createDefaultProject();
Object.assign(p.plan,{house:{w:6,h:3},rooms:[],walls:[],piles:[],pileRows:[],bindingLines:[],partitions:[],platforms:[],wallHeight:2.5,openings:[{id:'door',outer:true,type:'door',orientation:'h',x:1.5,y:0,width:.9,height:2.1,sillHeight:0}]});
p.services.externalFinish=true;p.services.terrace=false;p.settings.external.cladding='metal';Object.assign(p.settings.roof,{ridgeHeight:1.2,covering:'profile',eaveOverhang:0,gableOverhang:0});

 return p;
}
const draw=(r,p)=>productionScene(r,p,{includeFinishes:true}).panels;
const gables=items=>items.filter(i=>i.layer==='facadeFinish'&&i.id.startsWith('finish:ФР-'));
for(const roof of ['cold','sip'])for(const axis of ['x','y']){
 test('3×6 cabin finishes, '+roof+' / '+axis+' ridge',()=>{
  const p=cabin();
  if(axis==='y')p.plan.house={w:3,h:6};
  Object.assign(p.settings.roof,{type:roof,ridgeAxis:axis});
  const c=calculateProject(p),r=calculateProductionCutting(p,c);
  const before=JSON.stringify([p,c.lines,r.surfaces]);
  const items=draw(r,p),caps=items.filter(i=>i.layer==='ridgeCap');
  assert.equal(gables(items).length,2);
  for(const g of gables(items)){
   const src=r.surfaces.find(s=>s.id===g.id.split(':')[1]);
   assert.equal(g.materialKey,'c21');
   assert.deepEqual(g.shape,src.geometry[0]);
  }
  assert.equal(caps.length,2);
  assert.deepEqual(caps[0].placement.origin,caps[1].placement.origin);
  for(const cap of caps){
   assert.equal(cap.shape[0][1][0],6000);
   assert.ok(cap.placement.v[2]<0);
   assert.deepEqual(cap.estimateIds,['roof:ridge']);
  }
  const corners=items.filter(i=>i.visualName==='Наружный угол фасада');
  assert.equal(corners.length,8);
  const joined=new Map();
  for(const corner of corners){
   const {origin,u}=corner.placement;
   const tip=origin.slice(0,2).map((v,i)=>Math.round(v+u[i]*corner.shape[0][1][0])).join(',');
   joined.set(tip,(joined.get(tip)||0)+1);
  }
  assert.deepEqual([...joined.values()],[2,2,2,2]);
  assert.equal(items.filter(i=>i.id.endsWith(':return')).length,4);
  for(const item of items.filter(i=>i.visualFinish)){
   assert.ok([...Object.values(item.placement).flat().filter(v=>typeof v==='number'),...item.shape.flat(2)].every(Number.isFinite));
   assert.ok(item.estimateIds.some(id=>c.lines.some(l=>l.id===id)));
  }
  assert.equal(JSON.stringify([p,c.lines,r.surfaces]),before);
  assert.ok(!productionScene(r,p).panels.some(i=>i.visualFinish));
 });
}
test('only assigned gable inherits the finish and keeps the original cutout',()=>{
 const p=cabin();
 Object.assign(p.settings.external,{layoutMode:'walls',wallFinishes:{'Э1-С2':{material:'metal-st15',regions:[]}}});
 const r=calculateProductionCutting(p,calculateProject(p));
 const src=r.surfaces.find(s=>s.id==='ФР-2');
 const opening=[[1100,150],[1100,450],[1500,450],[1500,150],[1100,150]];
 src.geometry[0].push(opening);
 const items=draw(r,p),g=gables(items);
 assert.equal(g.length,1);
 assert.equal(g[0].materialKey,'st15');
 assert.deepEqual(g[0].shape[1],opening);
 assert.equal(items.filter(i=>i.id.endsWith(':gable')).length,2);
});
test('disabled or excluded trim and ridge are not drawn',()=>{
 const p=cabin();
 p.settings.external.trimsEnabled=false;
 const r=calculateProductionCutting(p,calculateProject(p));
 r.visualEstimate.lines.find(l=>l.id==='roof:ridge').excluded=true;
 const items=draw(r,p);
 assert.equal(gables(items).length,2);
 assert.ok(!items.some(i=>['ridgeCap','facadeTrim'].includes(i.layer)));
 p.services.externalFinish=false;
 const bare=draw(calculateProductionCutting(p,calculateProject(p)),p);
 assert.equal(gables(bare).length,0);
 assert.ok(!bare.some(i=>i.layer==='facadeTrim'));
});
