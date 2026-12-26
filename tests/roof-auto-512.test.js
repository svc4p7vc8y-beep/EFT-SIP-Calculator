import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {longMemberPlans,applyStockRoute} from '../src/react/calculations/frame-stock-review.js';
import {tailCandidate} from '../src/react/calculations/rafter-extensions.js';
import {stockJointPieces} from '../src/react/calculations/member-stock-joints.js';
import {attachFrameAxes} from '../src/react/calculations/frame-axes.js';
function fixture(){
 const p=createDefaultProject();Object.assign(p.plan,{house:{w:14,h:11},rooms:[],platforms:[],walls:[],openings:[]});Object.assign(p.settings.roof,{shape:'gable',ridgeAxis:'x',ridgeHeight:1.8,eaveOverhang:.5,gableOverhang:.3});Object.assign(p.settings.productionCutting,{kerfMm:3,endAllowanceMm:5});
 return p;
}
function run(p){
 const c=calculateProject(p),r=calculateProductionCutting(p,c),s=productionScene(r,p);
 return {c,r,s};
}
test('50 oversize rafters require an approved detail and keep the original eave and ridge',()=>{
 const p=fixture(),before=run(p),settings=p.settings.productionCutting;
 const review=before.r.rafterExtensions;
 assert.equal(review.checks.length,50);
 assert.ok(review.checks.every(t=>Math.ceil(t.L)===6314&&Math.ceil(t.core)===5709&&Math.round(t.eave)===605));
 assert.equal(before.r.timberStock.unplaced.filter(id=>id.startsWith('КР-СТ')).length,50);
 const node={reference:review.reference,ref:'test only',lap:650,end:100,board:'MAT-026',fastener:'MAT-080',grams:20,qty:5,side:'left'};
 settings.rafterExtensions=node;
 assert.deepEqual(run(p).c.lines,before.c.lines);
 node.approved=true;
 const after=run(p);
 assert.equal(after.r.rafterExtensions.pairs.length,50);
 assert.equal(after.s.beams.filter(b=>b.id.endsWith('-КБ')).length,50);
 assert.equal(after.r.fabricationMembers.filter(b=>b.id.endsWith('-КБ')).length,50);
 assert.ok(!after.r.timberStock.unplaced.some(id=>id.startsWith('КР-СТ')));
 assert.equal(after.c.lines.find(l=>l.id==='roof:tail-fasteners').qty,5);
 assert.equal(after.c.lines.find(l=>l.id==='roof:rafter-tails').qty,.225);
 assert.deepEqual(before.r.assembly.rafters,after.r.assembly.rafters);
 assert.deepEqual(before.r.assembly.roofTimbers,after.r.assembly.roofTimbers);
 assert.deepEqual(before.r.roofCover,after.r.roofCover);
 assert.deepEqual(migrateProject(JSON.parse(JSON.stringify(p))).settings.productionCutting.rafterExtensions,node);
 p.settings.roof.eaveOverhang=.55;
 const stale=run(p);
 assert.ok(!stale.r.rafterExtensions.applied&&stale.r.rafterExtensions.error);
 assert.ok(!stale.c.lines.some(l=>l.id==='roof:rafter-tails'));
});
test('full boards, missing support and an oversized main run are not shortened',()=>{
 const p=fixture(),{r}=run(p),a=r.assembly.rafters[0],m=r.members.find(x=>x.id===a.id);
 assert.equal(tailCandidate(a,{...m,cutLength:6000},null,r.settings),null);
 assert.ok(tailCandidate(a,m,null,r.settings).reason);
 assert.ok(run(createDefaultProject()).r.rafterExtensions.checks.every(o=>o.reason));
});
test('ceiling auto compares both axes and retains manual direction',()=>{
 const p=fixture();p.plan.house={w:4,h:7};
 const config=p.settings.productionCutting;
 config.ceilingDirection='auto';
 const {r,s}=run(p),surf=r.surfaces.find(t=>t.id==='Э1-ПТ');
 assert.equal(surf.directionReview.xMm,6910);assert.equal(surf.directionReview.yMm,3910);
 assert.equal(surf.automaticDirection,'y');
 assert.ok(r.parts.filter(t=>t.surfaceId===surf.id).every(t=>Math.min(t.width,t.height)>=250));
 assert.ok(s.panels.length&&r.parts.filter(t=>t.surfaceId===surf.id).length>0);
 config.ceilingDirection='x';
 assert.ok(run(p).r.ceilingSupportChecks.some(c=>c.lengthMm===6910));
});
test('gable candidates are actual stud ends and stale break coordinates are rejected',()=>{
 const p=fixture(),{r}=run(p),plan=longMemberPlans(r).find(t=>t.item.material==='Обвязка фронтона'&&t.route);
 assert.ok(plan.route.axes.every(a=>a.axis.length===3&&a.axis.every(Number.isFinite)));
 const saved=applyStockRoute(r.settings,plan,'TEST',true);
 const axis=plan.route.axes[0],stud=r.members.find(t=>t.id===axis.stud);
 stud.b[1]-=100;
 attachFrameAxes(r.assembly,r.surfaces,r.members,r.settings,p);
 assert.ok(!plan.item.frameAxes.some(a=>a.stud===stud.id));
 assert.ok(saved);
 const altered={...plan.item,frameAxes:[]};
 const cut=stockJointPieces([altered],{...r.settings,memberOverrides:saved});
 assert.ok(cut.issues.length);assert.deepEqual(cut.pieces,[altered]);
});
test('rim requires a support directly below, including elevation',()=>{
 const p=fixture();
 const b={id:'B',profile:'50×150',layers:3,a:[0,0],b:[7000,0]};
 const z=-Number(p.settings.sip.floorThickness)+75;
 const m={kind:'rim',profile:'50×150',estimateProfile:'50×150',length:7000,geometricLength:7000,cutLength:7000,a:[0,0,z],b:[7000,0,z]};
 const axes=()=>{attachFrameAxes({binding:[b],piles:[[0,0],[3500,0],[7000,0]]},[],[m],{stockLengthMm:6000},p);return m.frameAxes};
 assert.deepEqual(axes().map(a=>a.d),[3500]);
 m.a[2]+=29;m.b[2]+=29;assert.deepEqual(axes(),[]);
});
