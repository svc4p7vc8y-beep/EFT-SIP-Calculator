import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePlan3DSelection} from '../src/react/calculations/plan-3d-selection.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';
import {shapeArea} from '../src/calculations/opening-shape.js';
import {migrateProject} from '../src/react/state/project-model.js';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
function cabin(){
 const p=createDefaultProject();
Object.assign(p.plan,{house:{w:6,h:3},rooms:[],walls:[],piles:[],pileRows:[],bindingLines:[],partitions:[],platforms:[],wallHeight:2.5,openings:[{id:'door',outer:true,type:'door',orientation:'h',x:3,y:0,width:.9,height:2.1,sillHeight:0}]});
p.services.externalFinish=true;p.services.terrace=false;p.settings.external.cladding='metal';Object.assign(p.settings.roof,{ridgeHeight:1.2,covering:'profile',eaveOverhang:0,gableOverhang:0});

 p.settings.formulas.roofRidgeExtra=0;
 return p;
}
function draw(p){
 const c=calculateProject(p),r=calculateProductionCutting(p,c),s=productionScene(r,p,{includeFinishes:true});
 return {c,r,items:s.panels};
}
const qty=(c,id)=>c.lines.find(l=>l.id===id)?.qty||0;
test('eave assembly has two selectable faces per run, billed only once',()=>{
 const p=cabin(),{c,r,items}=draw(p);
 const trims=items.filter(i=>i.layer==='roofEdgeTrim');
 assert.equal(trims.length,4);
 assert.equal(new Set(trims.map(i=>i.detailKey)).size,2);
 for(const item of trims){
  const detail=resolvePlan3DSelection(r,p,item.id);
  assert.equal(detail.name,'Карнизная планка');
  assert.equal(detail.length,6000);
  assert.ok(detail.description && detail.purchase);
 }
 for(const i of items.filter(i=>i.layer==='ridgeCap'||i.visualName==='Наружный угол фасада')){
  const detail=resolvePlan3DSelection(r,p,i.id);
  assert.ok(detail.name===i.visualName&&detail.length>0&&detail.purchase);
 }
 assert.equal(qty(c,'roof:eave-trim-work'),12);
 assert.equal(qty(c,'roof:eave-trim'),13.2);
 assert.equal(c.lines.filter(l=>l.id.startsWith('roof:eave-trim')).reduce((n,l)=>n+l.price*l.qty,0),14364);
 const summary=buildEstimateParameters(p,c).flatMap(g=>g.rows);
 assert.match(summary.find(([k])=>k==='Карнизная планка')[1],/12,00.*13,20/);
 assert.ok(summary.some(([k])=>k==='Углы фасада'));
});
test('saved eave exclusions survive import and suppress both visualization and estimate',()=>{
 const p=cabin();p.appVersion=455;p.settings.roof.includeEaveTrim=false;
 const q=migrateProject(JSON.parse(JSON.stringify(p)));
 assert.equal(q.settings.roof.includeEaveTrim,false);
 const {c,items}=draw(q);
 assert.equal(qty(c,'roof:eave-trim'),0);
 assert.ok(!items.some(i=>i.layer==='roofEdgeTrim'));
 assert.equal(createDefaultProject().settings.roof.includeEaveTrim,true);
});
test('gable cladding uses the net cutting surfaces once and has an explicit off switch',()=>{
 const p=cabin(),{c,r}=draw(p);
 const ends=r.surfaces.filter(s=>s.id.startsWith('ФР-'));
 const area=ends.reduce((n,end)=>n+shapeArea(end.geometry)/1e6,0);
 assert.ok(area>0);
 assert.equal(c.exterior.gableArea,area);
 assert.equal(c.exterior.area,c.exterior.wallArea+area);
 p.settings.external.gableFinishMode='none';
 const off=draw(p);
 assert.equal(off.c.exterior.gableArea,0);
 assert.equal(qty(c,'roof:cover'),qty(off.c,'roof:cover'));
 assert.ok(!off.items.some(i=>i.id.startsWith('finish:ФР-')));
 assert.ok(Math.abs(qty(c,'external:metal-work')-qty(off.c,'external:metal-work')-area)<.002);
 p.settings.external.gableFinishMode='roof';
 const roof=draw(p);
 assert.equal(roof.c.exterior.gableArea,0);
 assert.ok(qty(roof.c,'roof:cover')>qty(c,'roof:cover'));
 assert.equal(qty(roof.c,'external:metal'),qty(off.c,'external:metal'));
});
test('per-wall gable allowance follows assigned ends and exclusions',()=>{
 const p=cabin();
 Object.assign(p.settings.external,{layoutMode:'walls',wallFinishes:{'Э1-С2':{material:'metal-st15',regions:[]}}});
 const {c}=draw(p);
 assert.equal(c.exterior.gables.length,1);
 assert.equal(c.exterior.areas['metal-st15'],c.exterior.area);
 p.settings.productionCutting.excludedGables=[c.exterior.gables[0].id];
 assert.equal(calculateProject(p).exterior.gableArea,0);
});

test('automatic trim uses actual folded runs once and preserves manual lengths',()=>{
 const p=cabin();
 p.settings.roof.type='sip';
 p.settings.external.insulationEnabled=false;
 const {c,items}=draw(p);
 const lengths=suffix=>[...new Map(items.filter(i=>i.length && i.estimateIds?.some(id=>id.endsWith(suffix)))
  .map(i=>[i.detailKey||i.id,i.length])).values()];
 const corners=lengths('-corners');
 assert.equal(corners.length,4);
 assert.ok(corners.every(value=>Math.round(value)===3223));
 assert.equal(qty(c,'external:METAL-corners'),16);
 assert.equal(c.exterior.trim.outerCornerLength,corners.reduce((a,b)=>a+b)/1000);
 assert.equal(c.exterior.trim.finishLength,lengths('-finishLength').reduce((a,b)=>a+b)/1000);
 Object.assign(p.settings.external,{trimAuto:false,outerCornerLength:7,finishLength:15});
 const manual=calculateProject(p).exterior.trim;
 assert.equal(manual.outerCornerLength,7);
 assert.equal(manual.finishLength,15);
});
