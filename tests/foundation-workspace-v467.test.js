import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {calculateFoundation,uncoveredSegments} from '../src/react/calculations/foundation-model.js';
import {fieldDraft,foundationProposal,diagnoseField} from '../src/react/planner/foundation-layout.js';
import {moveFoundationRow,moveFoundationPile} from '../src/react/planner/foundation-editing.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';

function example(){
 const p=createDefaultProject();
 Object.assign(p.plan,{house:{w:10,h:4},pileRows:[],piles:[],walls:[],platforms:[],bindingLines:[],partitions:[],rooms:[],excludedPiles:[]});
 Object.assign(p.settings.piles,{autoLayoutMode:'uniform',spacing:2.5,autoRowSpacing:2.5,autoSyncBinding:true});
 return p;
}
function apply(p,a){
 p.plan=a.plan;p.settings.piles=a.settings;return p;
}
const calc=p=>calculateFoundation(p.plan,p.settings.piles);
const current=s=>s.tabs[0].history.present;
const commit=(state,update)=>projectWorkspaceReducer(state,{type:'commit',update});

test('10 × 4 m by outside dims, 3 × 50, preview is reversible, reproducible and survives reload',()=>{
 const p=example(),copy=structuredClone(p),a=foundationProposal(p,fieldDraft(p));
 assert.deepEqual(p,copy);
 assert.equal(a.foundation.totalPiles,15);
 assert.equal(a.foundation.bindingLength,48.8);
 assert.deepEqual(a.checks,{loose:[],ends:[]});
 assert.deepEqual([a.grid.x,a.grid.y,a.grid.width,a.grid.height].map(x=>Math.round(x*1000)),[75,75,9850,3850]);
 const state=commit(createProjectWorkspace(p),next=>apply(next,a));
 assert.deepEqual(current(state).plan.house,p.plan.house);
 assert.equal(calc(current(state)).bindingLength,48.8);
 const undo=projectWorkspaceReducer(state,{type:'undo'});
 assert.equal(current(undo).plan.pileRows.length,0);
 const restored=current(projectWorkspaceReducer(undo,{type:'redo'}));
 for(const q of [migrateProject(JSON.parse(JSON.stringify(restored))),projectFromPlanFile(example(),createPlanTransfer(restored))]){
   assert.equal(calc(q).totalPiles,15);
   assert.equal(calc(q).bindingLength,48.8);
   assert.equal(q.settings.piles.fieldLayout,1);
 }
});

test('independent intervals, full cross-row movement keeps the transverse beams connected',()=>{
 const p=example(),a=foundationProposal(p,{...fieldDraft(p),fieldGridMode:'intervals',fieldColumns:5,fieldRows:3});
 assert.equal(a.foundation.totalPiles,24);
 const row=a.plan.pileRows.find(r=>r.id.startsWith('auto-grid-h-1-'));
 const state=commit(createProjectWorkspace(apply(p,a)),next=>{moveFoundationRow(next.plan,row.id,.4,.15);return next;});
 const f=calc(current(state));
 assert.equal(f.totalPiles,24);
 assert.equal(f.points.filter(q=>Math.abs(q.y-row.y1-.15)<.002).length,6);
 assert.deepEqual(diagnoseField(f),{loose:[],ends:[]});
 assert.equal(f.bindingLength,a.foundation.bindingLength);
});

test('manual lines survive, no duplicate length with reversed or partially overlapping runs',()=>{
 const p=example();
 const span={x1:.075,y1:.075,x2:9.925,y2:.075};
 const manual={...span,id:'m',auto:false,x1:5,x2:2};
 p.plan.bindingLines=[manual];
 assert.deepEqual(uncoveredSegments(span,[manual]).map(l=>[l.x1,l.x2]),[[.075,2],[5,9.925]]);
 const a=foundationProposal(p,fieldDraft(p));
 assert.equal(a.foundation.bindingLength,48.8);
 assert.deepEqual(a.plan.bindingLines[0],manual);
 assert.deepEqual(foundationProposal(p,{...fieldDraft(p),autoSyncBinding:false}).plan.bindingLines,[manual]);
});

test('adding and removing manual rows updates only linked binding, a free pile raises a diagnostic',()=>{
 const p=example();
 const a=foundationProposal(p,{...fieldDraft(p),autoLayoutMode:'contour'});
 const state=commit(createProjectWorkspace(apply(p,a)),next=>{
  next.plan.pileRows.push({id:'mine',x1:.075,y1:2,x2:9.925,y2:2,count:5});return next;
 });
 assert.equal(calc(current(state)).bindingLength,37.25);
 const after=commit(state,next=>{
   next.plan.pileRows=next.plan.pileRows.filter(r=>r.id!=='mine');
   moveFoundationPile(next.plan,{x:.075,y:.075},{x:.6,y:.8},next.settings.piles);return next;
 });
 const f=calc(current(after));
 assert.equal(f.bindingLength,27.4);
 assert.equal(diagnoseField(f).loose.length,1);
 assert.equal(diagnoseField(f).ends.length,1);
});

test('binding from standalone pile centres does not jump across a recess',()=>{
 const p=example();
 p.plan.house.points=[[0,0],[10,0],[10,4],[7,4],[7,2],[3,2],[3,4],[0,4]].map(([x,y])=>({x,y}));
 p.plan.piles=[1,2,8,9].map((x,i)=>({x,y:3,id:String(i)}));
 const a=foundationProposal(p,fieldDraft(p),'binding');
 assert.equal(a.foundation.bindingLength,2);
 assert.deepEqual(a.plan.piles,p.plan.piles);
});

test('two corner terraces share both sides with the house only after explicit application',()=>{
 const p=example();
 p.plan.house={w:6.1,h:12.8,points:[[0,0],[4.6,0],[4.6,1.7],[6.1,1.7],[6.1,11.1],[4.6,11.1],[4.6,12.8],[0,12.8]].map(([x,y])=>({x,y}))};
 p.plan.platforms=[{x:4.525,y:.075,w:1.575,h:1.625},{x:4.525,y:11.025,w:1.5,h:1.7}].map((r,i)=>({...r,id:String(i),kind:'terrace',foundation:{mode:'shared'},binding:{mode:'shared'}}));
 const before=calc(p),a=foundationProposal(p,fieldDraft(p));
 assert.equal(before.platformBindingLines.length,6);
 assert.equal(a.foundation.platformBindingLines.length,4);
 assert.equal(a.foundation.totalPiles,34);
 assert.equal(a.foundation.bindingLength,98.65);
 assert.equal(a.foundation.boardCount,50);
 assert.deepEqual(a.checks,{loose:[],ends:[]});
 assert.deepEqual(calc(p),before);
});

test('support editor adds, moves and restores an automatic support without changing the original drawing',async()=>{
 const {editSingleSupport,supportSnap}=await import('../src/react/planner/foundation-layout.js');
 const p=example(),a=foundationProposal(p,fieldDraft(p));
 const snap=supportSnap(a.foundation,{x:1.3,y:.1},.08);
 assert.equal(snap.y,.075);
 const b=editSingleSupport(a,null,snap);
 assert.equal(b.foundation.totalPiles,16);
 assert.throws(()=>editSingleSupport(b,null,snap),/уже есть/);
 const c=editSingleSupport(b,snap,null);
 assert.equal(c.foundation.totalPiles,15);
 const original=a.foundation.points[0];
 const d=editSingleSupport(c,original,{x:.5,y:.6});
 assert.equal(d.foundation.totalPiles,15);
 assert.equal(d.checks.loose.length,1);
 const e=editSingleSupport(d,{x:.5,y:.6},original);
 assert.equal(e.foundation.totalPiles,15);
 assert.deepEqual(e.plan.excludedPiles,[]);
 assert.deepEqual(e.plan.piles,[]);
 assert.deepEqual(a.checks,{loose:[],ends:[]});
 assert.equal(p.plan.pileRows.length,0);
});
