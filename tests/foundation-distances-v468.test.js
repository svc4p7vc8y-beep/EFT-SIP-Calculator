import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateFoundation} from '../src/react/calculations/foundation-model.js';
import {fieldDraft,foundationProposal,diagnoseField} from '../src/react/planner/foundation-layout.js';
import {foundationDistances,changeDistance,pointId} from '../src/react/planner/foundation-distances.js';

function example(){
 const p=createDefaultProject();
 Object.assign(p.plan,{house:{w:6.15,h:6.15},walls:[],rooms:[],platforms:[],piles:[],pileRows:[],bindingLines:[],excludedPiles:[]});
 const a=foundationProposal(p,{...fieldDraft(p),autoLayoutMode:'uniform',fieldGridMode:'intervals',fieldColumns:3,fieldRows:3});
 p.plan=a.plan;p.settings.piles=a.settings;
 return p;
}
const calc=p=>calculateFoundation(p.plan,p.settings.piles);
const dims=(p,s)=>foundationDistances(p.plan,calc(p),s);
const support={type:'derivedPile',id:'2.075:2.075'};
function change(p,s,side,mm){
 const m=dims(p,s).find(m=>m.side===side);
 assert.ok(m);
 const result=changeDistance(p.plan,p.settings.piles,s,m,mm);
 p.plan=result.plan;return result.selection;
}

test('single support: edit within the old merge tolerance, repeat, save/reload and restore',()=>{
 const p=example();
 assert.deepEqual(dims(p,support).map(m=>m.meters),[2,2,2,2]);
 let s=change(p,support,'left',2001);
 assert.equal(calc(p).totalPiles,16);
 assert.equal(Math.round(dims(p,s).find(m=>m.side==='left').meters*1000),2001);
 s=change(p,s,'left',2200);
 const q=migrateProject(JSON.parse(JSON.stringify(p))), f=calc(q);
 assert.equal(f.totalPiles,16);
 assert.deepEqual(diagnoseField(f),{loose:[],ends:[]});
 assert.equal(f.bindingLength,48.02);
 assert.equal(f.bindingLines.filter(l=>[1,2].some(i=>pointId({x:l['x'+i],y:l['y'+i]})==='2.275:2.075')).length,4);
 change(q,s,'left',2000);
 assert.equal(calc(q).bindingLength,48);
 assert.equal(calc(q).totalPiles,16);
});

test('editing a row moves every support and keeps the crossing runs joined',()=>{
 const p=example();
 const row=p.plan.pileRows.find(r=>r.id.startsWith('auto-grid-h-1-'));
 const s={type:'pileRow',id:row.id};
 assert.equal(dims(p,s).length,2);
 change(p,s,'negative',1800);
 assert.equal(calc(p).points.filter(q=>q.y===1.875).length,4);
 assert.deepEqual(diagnoseField(calc(p)),{loose:[],ends:[]});
 assert.deepEqual(dims(p,s).map(m=>Math.round(m.meters*1000)).sort(),[1800,2200]);
 assert.throws(()=>change(p,s,'negative',4000),/ограничивает/);
 assert.equal(calc(p).totalPiles,16);
});

test('manual binding and disabled sync are preserved; collisions do not mutate the source',()=>{
 const p=example(), original=structuredClone(p.plan);
 assert.throws(()=>change(p,support,'left',4000));
 assert.deepEqual(p.plan,original);
 p.settings.piles.autoSyncBinding=false;
 change(p,support,'left',2200);
 assert.deepEqual(calc(p).bindingLines,original.bindingLines);
 const q=example();
 const line=q.plan.bindingLines.find(l=>l.x1===2.075&&l.y1===2.075);
 line.auto=false;
 change(q,support,'left',2200);
 assert.deepEqual(calc(q).bindingLines.find(l=>l.id===line.id),line);
});

test('diagnostic remains when a support is outside all beams',()=>{
 const p=example();
 p.plan.piles.push({id:'free',x:.7,y:.7});
 assert.equal(diagnoseField(calc(p)).loose.length,1);
});
