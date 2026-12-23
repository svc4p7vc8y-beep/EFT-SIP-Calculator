import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {inspectFrame} from '../src/react/calculations/frame-inspection.js';
import {installPortal,removePortal,portalCandidates} from '../src/react/calculations/opening-portal.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
function fixture(){
  const p=createDefaultProject();
  const points=[[0,10],[18,10],[18,3],[13,3],[13,0],[8,0],[8,1.5],[0,1.5]].map(([x,y])=>({x,y}));
  Object.assign(p.plan,{house:{w:18,h:10,contourDefined:true,points},wallHeight:2.8,wallThickness:.174,
    rooms:[],walls:[],openings:[],platforms:[],facades:[],pileRows:[],piles:[{id:'one',x:8.875,y:5.75},{id:'two',x:11,y:5.75},{id:'three',x:13.6,y:5.75}],
    bindingLines:[{id:'beam',x1:8.875,y1:5.75,x2:13.6,y2:5.75,group:'house',include:true}],
    wallGaps:[{id:'gap',orientation:'h',outer:false,x:10.307,y:5.98,width:2}]});
  Object.assign(p.settings.roof,{shape:'gable',type:'cold',gableType:'cold',ridgeAxis:'x',ridgeHeight:1.8,gableCount:2});
  p.settings.productionCutting.roofSupports=[];
  return p;
}
const run=p=>calculateProductionCutting(p,calculateProject(p));

test('B is opt-in. The same twelve pieces are drawn and cut, using whole stock in the estimate',()=>{
  const p=fixture(),baseline=calculateProject(p),r=run(p),gap=structuredClone(p.plan.wallGaps);
  assert.equal(r.members.some(m=>m.portal),false);
  const c=portalCandidates(p,r.assembly)[0];
  assert.throws(()=>installPortal(p,r.assembly,c,11000),/за проёмом/);
  installPortal(p,r.assembly,c,12000);
  assert.throws(()=>installPortal(p,r.assembly,c,12000),/уже/);
  const next=calculateProject(p),report=run(p),scene=productionScene(report,p,{pileView:'plan'});
  assert.equal(next.foundation.totalPiles,baseline.foundation.totalPiles+1);
  assert.deepEqual(p.plan.wallGaps,gap);
  const rows=next.lines.filter(l=>l.id.startsWith('roof:portal-b-'));
  assert.deepEqual(rows.map(l=>[l.catalogId,l.qty]),[['MAT-023',.18],['MAT-024',.18]]);
  assert.ok(rows.every(l=>l.kind==='material'&&l.price===p.priceMat.find(row=>row.id===l.catalogId).price));
  const parts=report.members.filter(m=>m.portal),geometry=scene.beams.filter(m=>m.portal);
  assert.equal(parts.length,12);
  assert.equal(geometry.length,12);
  const inspection=inspectFrame(report,scene);
  const ridges=inspection.filter(r=>r.isRidge);
  assert.ok(ridges.length>=2);
  for(const entry of ridges){
    assert.ok(entry.ids.includes('УБ-Л-2')&&entry.ids.includes('УБ-П-2'));
    assert.ok(entry.details.some(text=>text.includes('X 12000')));
    assert.ok(!entry.details.some(text=>text.includes('верх выше нижней грани')));
  }
  assert.equal(report.timberStock.bars.filter(b=>b.material.includes('усиления прохода')).length,7);
  for(const b of geometry){
    assert.equal(parts.find(m=>m.id===b.id).length,Math.ceil(Math.hypot(...b.a.map((v,i)=>v-b.b[i]))));
    if(b.type==='beam')assert.equal(b.length,3275);
    if(b.type==='post'&&b.a[2]===0)assert.ok(b.a[0]+75<c.start||b.a[0]-75>c.finish);
    assert.ok(rows.some(row=>b.estimateIds.includes(row.id)));
  }
  assert.ok(scene.panels.some(t=>t.pileDisplay&&t.placement.origin[0]===12000));
  const saved=projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(createPlanTransfer(p))));
  assert.equal(run(saved).members.filter(m=>m.portal).length,12);
  const copy=migrateProject(JSON.parse(JSON.stringify(p)));
  assert.equal(calculateProject(copy).foundation.totalPiles,next.foundation.totalPiles);
  const {plan,upperFloors,settings,services,nodes,construction}=copy;
  assert.equal(run(copy).assembly.portalError,undefined);
  assert.equal(calculateProductionCutting({plan,upperFloors,settings,services,nodes,construction},next).members.filter(m=>m.portal).length,12);
  removePortal(p);
  assert.equal(calculateProject(p).totals.total,baseline.totals.total);
});
test('Reuse a pile at the target, keep it on removal, invalidate mismatched geometry',()=>{
  const p=fixture(),before=run(p).assembly;
  installPortal(p,before,portalCandidates(p,before)[0],13600);
  assert.equal(p.plan.piles.length,3);
  assert.equal(run(p).members.filter(m=>m.portal).length,12);
  p.plan.wallGaps[0].x+=.1;
  const r=run(p);
  assert.ok(r.assembly.portalError);
  assert.equal(r.members.some(m=>m.portal),false);
  assert.ok(!calculateProject(p).lines.some(l=>l.id.includes('portal-b')));
  removePortal(p);
  assert.equal(p.plan.piles.length,3);
});
test('A moved pile cannot silently leave the frame hanging or be removed with the portal',()=>{
  const p=fixture(),before=run(p).assembly;
  installPortal(p,before,portalCandidates(p,before)[0],12000);
  p.plan.piles.at(-1).y+=.4;
  assert.match(run(p).assembly.portalError,/сваи/);
  removePortal(p);
  assert.equal(p.plan.piles.length,4);
});
