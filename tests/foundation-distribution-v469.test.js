import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {calculateFoundation} from '../src/react/calculations/foundation-model.js';
import {fieldDraft,foundationProposal} from '../src/react/planner/foundation-layout.js';
import {distributePiles,distributeRows,distributionRows} from '../src/react/planner/foundation-distribution.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';

function example(){
 const p=createDefaultProject();
 Object.assign(p.plan,{house:{w:10,h:4},pileRows:[],piles:[],walls:[],platforms:[],bindingLines:[],partitions:[],rooms:[],excludedPiles:[]});
 Object.assign(p.settings.piles,{autoLayoutMode:'uniform',spacing:2.5,autoRowSpacing:2.5,autoSyncBinding:true});
 const a=foundationProposal(p,fieldDraft(p));
 p.plan=a.plan;p.settings.piles=a.settings;
 return p;
}
const calc=p=>calculateFoundation(p.plan,p.settings.piles);
const across=(p,n)=>distributeRows(p,'auto-top','auto-bottom',n);
const coords=f=>f.points.map(p=>[p.x,p.y]).sort();
const top=p=>distributionRows(p.plan).find(g=>g.key==='auto-top');
const line=(p,n)=>distributePiles(p,top(p).a,top(p).b,n);
const present=s=>s.tabs[0].history.present;

test('two fixed rows: distribute n intermediate rows with connected intersections, to mm precision',()=>{
 const p=example(),before=structuredClone(p),a=across(p,2);
 assert.deepEqual(p,before);
 assert.equal(calc(p).totalPiles,15);
 assert.equal(calc(p).bindingLength,48.8);
 assert.equal(calc(p).boardCount,25);
 assert.equal(a.previous,1);
 assert.equal(a.foundation.totalPiles,20);
 assert.equal(a.foundation.bindingLength,58.65);
 assert.equal(a.foundation.boardCount,30);
 assert.equal(a.foundation.boardVolume,1.35);
 assert.deepEqual(a.checks,{loose:[],ends:[]});
 for(const y of [.075,1.358,2.642,3.925])assert.equal(a.foundation.points.filter(pt=>pt.y===y).length,5);
 assert.deepEqual(coords(distributeRows(p,'auto-bottom','auto-top',2).foundation),coords(a.foundation));
 const again=across({...p,plan:a.plan},2);
 assert.deepEqual(coords(again.foundation),coords(a.foundation));
 assert.equal(again.foundation.bindingLength,58.65);
 const zero=across({...p,plan:again.plan},0);
 assert.equal(zero.foundation.totalPiles,10);
 assert.equal(zero.foundation.bindingLength,38.95);
 assert.equal(across({...p,plan:zero.plan},2).foundation.totalPiles,20);
 const bare=distributeRows({...p,plan:zero.plan},'auto-left','auto-right',0);
 assert.equal(bare.foundation.totalPiles,4);
 const horizontal=across({...p,plan:bare.plan},2);
 const rebuilt=distributeRows({...p,plan:horizontal.plan},'auto-left','auto-right',3);
 assert.equal(rebuilt.foundation.totalPiles,20);
 assert.deepEqual(rebuilt.checks,{loose:[],ends:[]});
});

test('subrange of vertical axes keeps outer rows and manual binding, invalid boundaries rejected',()=>{
 const p=example();
 p.settings.piles.autoSyncBinding=false;
 const a=distributeRows(p,'auto-grid-v-1-1','auto-grid-v-3-1',2);
 assert.equal(a.foundation.totalPiles,18);
 assert.deepEqual(a.plan.bindingLines,p.plan.bindingLines);
 assert.equal(a.previous,1);
 for(const x of [.075,2.537,4.179,5.821,7.463,9.925])assert.equal(a.foundation.points.filter(pt=>pt.x===x).length,3);
 assert.throws(()=>distributeRows(p,'auto-left','auto-top',2),/параллельных/);
 assert.throws(()=>distributeRows(p,'auto-left','auto-left',1),/разных/);
 for(const n of [-1,1.5,61,NaN])assert.throws(()=>across(p,n),/целое/);
 assert.throws(()=>across(p,50),/100 мм/);
});

test('piles on one run, displaced beams, undo, redo and both reload paths',()=>{
 const p=example(),a=line(p,4);
 assert.equal(a.previous,3);
 assert.equal(a.foundation.totalPiles,16);
 assert.equal(a.foundation.bindingLength,49.16);
 assert.equal(a.checks.ends.length,0);
 assert.deepEqual(a.targets.map(pt=>pt.x),[2.045,4.015,5.985,7.955]);
 assert.deepEqual(coords(distributePiles(p,top(p).b,top(p).a,4).foundation),coords(a.foundation));
 const state=projectWorkspaceReducer(createProjectWorkspace(p),{type:'commit',update:next=>({...next,plan:a.plan})});
 const undo=projectWorkspaceReducer(state,{type:'undo'});
 assert.equal(calc(present(undo)).totalPiles,15);
 const restored=present(projectWorkspaceReducer(undo,{type:'redo'}));
 for(const q of [restored,migrateProject(JSON.parse(JSON.stringify(restored))),projectFromPlanFile(example(),createPlanTransfer(restored))]){
   assert.deepEqual(coords(calc(q)),coords(a.foundation));
   assert.equal(calc(q).bindingLength,49.16);
   assert.deepEqual(q.plan.house,p.plan.house);
 }
 const reset=line(restored,0);
 assert.equal(reset.foundation.totalPiles,12);
 assert.equal(reset.checks.ends.length,3);
 assert.equal(line({...p,plan:reset.plan},4).checks.ends.length,0);
 assert.deepEqual(coords(line(restored,3).foundation),coords(calc(p)));
});

test('diagonal and manual rows retain unrelated points and lines',()=>{
 const p=example();
 const a={x:1,y:1,id:'a'},b={x:4,y:3,id:'b'},c={x:6,y:2,id:'c'};
 Object.assign(p.plan,{pileRows:[],bindingLines:[],piles:[a,b,c]});
 const d=distributePiles(p,a,b,1);
 assert.deepEqual(d.targets,[{x:2.5,y:2}]);
 assert.equal(d.foundation.totalPiles,4);
 assert.deepEqual(d.plan.piles.find(pt=>pt.id==='c'),c);
 assert.throws(()=>distributePiles(p,a,a,2),/разные/);
 p.plan.piles=[];
 p.plan.pileRows=[.5,1.8,3,3.5].map((y,i)=>({id:'run'+i,x1:1,x2:7,y1:y,y2:y,count:4,group:'house',auto:false}));
 const r=distributeRows(p,'run0','run2',3);
 assert.equal(r.previous,1);
 assert.deepEqual(r.targets.map(t=>t.y1),[1.125,1.75,2.375]);
 assert.equal(r.foundation.totalPiles,24);
 assert.ok(r.plan.pileRows.some(row=>row.id==='run3'));
});
