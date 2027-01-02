import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {frameBoardById} from '../src/react/calculations/frame-board-selection.js';
import {chordPieces} from '../src/react/calculations/layered-frame.js';
import {applyStockRoute,longMemberPlans} from '../src/react/calculations/frame-stock-review.js';
import {setSupportLayout} from '../src/react/calculations/support-splices.js';
function house(axis='x',span=7,run=10.5){
 const p=createDefaultProject();
 p.plan={...p.plan, house:axis==='x'?{w:run,h:span}:{w:span,h:run},rooms:[],walls:[],openings:[],wallGaps:[],platforms:[]};
 Object.assign(p.settings.roof,{structureMode:'manual',rafterSystem:'layered',ridgeAxis:axis,ridgeHeight:1.8,gableOverhang:.3});
 p.settings.formulas.roofRidgeExtra=1;
 return p;
}
function inspect(p){
 const c=calculateProject(p),r=calculateProductionCutting(p,c);
 const scene=productionScene(r,p,{fullRoofFrame:true});
 return {c,r,scene,rows:r.members.filter(m=>m.id.startsWith('КР-КН')),supports:r.assembly.supports.filter(t=>t.autoLayout==='layered-frame')};
}

for(const axis of ['x','y'])test('two actual ridge rows and continuous bearing boards, axis '+axis,()=>{
 const p=house(axis);
 const {c,r,scene,rows,supports}=inspect(p);
 assert.equal(p.settings.formulas.roofRidgeExtra,1,'must not rewrite the saved project');
 assert.deepEqual(c.roof.ridgeAdjustment,{previous:12100,current:11100});
 const qty=id=>c.lines.find(l=>l.id==='roof:layered-'+id).qty;
 assert.equal(qty('ridge-boards'),.12);
 assert.equal(qty('ridge-work'),22.2);
 assert.equal(qty('frame-purlin'),.225,'four blanks and one spare');
 assert.equal(qty('frame-sleeper'),.45);
 assert.equal(rows.length,2);
 const along=axis==='x'?0:1;
 for(const m of rows){
   assert.equal(m.worldA[along],-300);
   assert.equal(m.worldB[along],10800);
   assert.equal(m.length,11100);
   assert.deepEqual(scene.beams.find(b=>b.id===m.id).a,m.worldA);
   assert.ok(frameBoardById(r,scene.beams,m.id));
 }
 assert.equal(rows[0].worldA[2]-rows[1].worldA[2],50);
 assert.notEqual(rows[0].name,rows[1].name);
 assert.ok(!r.assembly.issues.some(s=>s.includes('пересекают прогон')));
 for(const group of [1,2]){
   const line=role=>supports.filter(s=>s.role===role&&s.group===group);
   assert.equal(line('post').length,12);
   assert.equal(line('purlin').length,3);
   assert.equal(line('sleeper').length,2);
   for(const role of ['purlin','sleeper']){
     const run=line(role);
     assert.equal(run.at(-1).b[along]-run[0].a[along],role==='purlin'?11100:10500);
     for(const [i,t] of run.entries()){
       assert.ok(t.length<=6000);
       assert.ok(frameBoardById(r,scene.beams,t.id));
       if(!i)continue;
       assert.deepEqual(run[i-1].b,t.a);
       assert.ok(line('post').some(post=>post.a[along]===t.a[along]));
     }
   }
 }
});

test('manual extension, custom length, legacy member settings and overrides survive a round trip',()=>{
 const p=house();
 p.settings.roof.keepRidgeExtra=true;
 const {c,rows}=inspect(migrateProject(JSON.parse(JSON.stringify(p))));
 assert.equal(rows[0].length,12100);
 assert.equal(c.lines.find(l=>l.id==='roof:layered-ridge-boards').qty,.18);
 assert.equal(c.lines.find(l=>l.id==='roof:layered-ridge-work').qty,24.2);
 delete p.settings.roof.keepRidgeExtra;
 p.settings.formulas.roofRidgeExtra=.9;
 assert.equal(inspect(p).rows[0].length,12000);
 p.settings.formulas.roofRidgeExtra=1;
 p.settings.productionCutting.memberOverrides={
   [rows[0].key]:{processing:'ручная обработка'},
   'detail:КР-НФ1-sleeper-1:old':{nodeRef:'старый чертёж'}
 };
 const check=inspect(p);
 assert.equal(check.rows[0].length,12100);
 assert.equal(check.rows[0].processing,'ручная обработка');
 assert.equal(check.supports.filter(t=>t.group===1&&t.role==='sleeper').length,11);
 assert.equal(check.supports.filter(t=>t.group===2&&t.role==='sleeper').length,2);
});

test('single board, no support, and cut-off reuse including kerf',()=>{
 assert.deepEqual(chordPieces(0,6000,[1000,2000],6000),[[0,6000]]);
 assert.deepEqual(chordPieces(0,11200,[4500,6700],6000),[[0,4500],[4500,6700],[6700,11200]]);
 assert.deepEqual(chordPieces(0,11200,[4500],6000),[[0,11200]]);
 const stock=chordPieces(-300,10800,Array.from({length:12},(_,i)=>10500*i/11),6000,3);
 const lengths=stock.map(([a,b])=>Math.ceil(b-a)).sort((a,b)=>a-b);
 assert.equal(lengths.length,3);
 assert.ok(lengths[0]+3+lengths[1]<=6000);
});

test('a centre frame requires checking the ridge connection',()=>{
 const {r}=inspect(house('x',5));
 assert.ok(r.assembly.issues.some(s=>s.includes('пересекают прогон')));
});

test('the parapet masks edge rafters only outside the structural view',()=>{
 const p=house();
 Object.assign(p.settings.roof,{shape:'flat',type:'cold',flatSlopeMode:'tapered',flatSlopePercent:5,flatParapetMode:'closed'});
 const {r,scene}=inspect(p);
 const outside=productionScene(r,p);
 const revealed=scene.beams.filter(b=>!outside.beams.some(t=>t.id===b.id));
 assert.ok(revealed.some(b=>b.layer==='rafters'));
 assert.ok(revealed.some(b=>b.layer==='laths'));
 for(const b of revealed)assert.ok(frameBoardById(r,scene.beams,b.id));
});

for(const direction of ['x','y'])test('automatic ridge B, 15666 geometry, common stock and 3D on '+direction,()=>{
 const p=house(direction);
 const {c,r,scene,rows}=inspect(p);
 assert.equal(p.settings.productionCutting.supportLayout,undefined);
 const {parts,axes,ridgeStaggerMm}=r.assembly.supportLayout;
 assert.equal(ridgeStaggerMm,618);
 assert.deepEqual(axes.map(j=>[j.stop,j.length-j.stop]),[[5241,5859],[5859,5241]]);
 const beam=parts.find(t=>t.id==='ОП-КН-5'),along=direction==='x'?0:1;
 assert.equal(parts.length,5);
 for(const [i,j] of axes.entries()){
   assert.equal(j.stud,beam.id);
   assert.ok(beam.a[along]<j.axis[along]&&beam.b[along]>j.axis[along]);
   assert.equal(beam.a[1-along],j.axis[1-along]);
   assert.equal(j.axis[2],beam.a[2]+150-i*50);
   assert.equal(rows[i].length,11100);
   assert.ok(frameBoardById(r,scene.beams,j.id).status.includes('Конёк Б'));
 }
 const stock=c.commonStock.groups.find(g=>g.catalogId==='MAT-018');
 assert.equal(stock.missing,0);
 for(const part of parts){
   assert.equal(stock.bars.flatMap(b=>b.parts).filter(e=>e.id===part.id).length,1);
   assert.ok(frameBoardById(r,scene.beams,part.id));
   assert.ok(r.timberStock.heldSupports.includes(part.id));
   assert.ok(!r.timberStock.bars.some(b=>b.parts.some(e=>e.id===part.id)));
 }
 const boards=c.commonStock.groups.find(g=>g.catalogId==='MAT-027');
 assert.deepEqual(boards.proposed.filter(e=>e.id.startsWith('КР-КН')).map(e=>e.lengths),[[5241,5859],[5859,5241]]);
 const disabled=inspect(migrateProject(JSON.parse(JSON.stringify(setSupportLayout(p,{ridge:false})))));
 assert.equal(disabled.r.assembly.supportLayout,undefined);
 assert.deepEqual(disabled.r.assembly.piles,r.assembly.piles);
 assert.deepEqual(disabled.r.assembly.rafters,r.assembly.rafters);
 assert.equal(disabled.r.members.length+5,r.members.length);
});

test('ridge node confirmations survive reload and cannot authorize cuts without supports',()=>{
 let p=house();
 for(let i=0;i<2;i++){
   const {r}=inspect(p);
   const plan=longMemberPlans(r).find(m=>m.item.id.startsWith('КР-КН'));
   assert.equal(r.timberStock.heldSupports.length,5);
   const s=p.settings.productionCutting;
   s.memberOverrides=applyStockRoute(s,plan,'TEST-B',true);
   assert.ok(s.memberOverrides);
   p=migrateProject(JSON.parse(JSON.stringify(p)));
 }
 const approved=inspect(p);
 const lengths=r=>r.fabricationMembers.filter(m=>m.id.startsWith('КР-КН')).map(m=>m.length);
 assert.deepEqual(lengths(approved.r),[5241,5859,5859,5241]);
 assert.equal(approved.r.timberStock.heldSupports,undefined);
 assert.equal(approved.r.timberStock.bars.flatMap(b=>b.parts).filter(e=>e.id.startsWith('ОП-КН')).length,5);
 const off=inspect(setSupportLayout(p,{ridge:false}));
 assert.deepEqual(lengths(off.r),[11100,11100]);
 assert.equal(off.r.issues.filter(i=>i.code==='STOCK_JOINT'&&i.message.includes('КР-КН')).length,2);
});

test('do not introduce ridge supports for short rows or unsupported spans',()=>{
 for(const run of [5,13]){
   const {r}=inspect(house('x',7,run));
   assert.ok(!r.assembly.supports.some(s=>s.mark?.startsWith('ОП-КН')));
   if(run===13)assert.ok(r.assembly.supportLayout.warnings.some(w=>w.includes('Конёк Б')));
 }
});
