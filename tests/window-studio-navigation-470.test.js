import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {facadeEnvelope} from '../src/react/calculations/facade-design.js';
import {elevationOpenings} from '../src/react/calculations/elevation-workbench.js';
import {studioOpening,studioDraft,studioPreview} from '../src/react/calculations/window-studio.js';

const envelope=p=>facadeEnvelope(calculateProductionCutting(p,calculateProject(p)),'Э1-С1');
test('wall navigation selects an existing window; only explicit insert or copy starts another draft',()=>{
 const project=createDefaultProject(),env=envelope(project);
 const draft=studioDraft(project,env,'window');
 draft.box.width=1280;
 const applied=studioPreview(project,env,draft);
 assert.deepEqual(applied.errors,[]);
 const p=applied.next,second=envelope(p),all=elevationOpenings(p,second.wall);
 const saved=studioOpening(all,{wallId:second.wall.id});
 assert.equal(saved.id,draft.box.id);
 const view=studioPreview(p,second,studioDraft(p,second,'window',saved.id));
 assert.equal(view.panes[0].width,1280);
 assert.equal(view.next.plan.openings.length,p.plan.openings.length);
 assert.equal(view.next.windowProducts.length,p.windowProducts.length);
 assert.equal(calculateProject(view.next).totals.total,calculateProject(p).totals.total);
 assert.equal(studioOpening(all,{mode:'window'}),undefined);
 assert.equal(studioOpening(all,{copy:saved.id}),undefined);
 assert.equal(studioOpening(all,{}, {id:'existing-facade'}),undefined);
 assert.equal(studioOpening(all,{id:saved.id},{id:'existing-facade'}),saved);
});

import {deleteStudioWindow,snapWindowHeight,setSectionSize,splitAxes} from '../src/react/calculations/window-studio.js';
import {sectionWidths} from '../src/react/state/window-products.js';
import {migrateProject} from '../src/react/state/project-model.js';
import {markStoreys,layerVisible} from '../src/react/calculations/scene-storeys.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
test('standalone panoramic window has no facade posts and survives re-opening',()=>{
 const p=createDefaultProject(),env=envelope(p),wide=studioDraft(p,env,'wide');
 const view=studioPreview(p,env,wide);
 assert.deepEqual(view.errors,[]);
 assert.equal(wide.box.sill,0);
 assert.equal(view.next.settings.productionCutting.roofSupports.length,p.settings.productionCutting.roofSupports.length);
 const restored=migrateProject(JSON.parse(JSON.stringify(view.next)));
 const edit=studioDraft(restored,envelope(restored),'window',wide.box.id);
 assert.equal(edit.box.width,wide.box.width);
 assert.equal(edit.box.height,wide.box.height);
 assert.equal(edit.config,undefined);
});
test('exact leaf dimensions compensate the neighbouring leaf, including horizontal division',()=>{
 for(const sectionAxis of ['vertical','horizontal']){
   const p={sectionAxis,widthMm:2100,heightMm:2100,sections:[{ratio:1},{ratio:1}]};
   p.sections=setSectionSize(p,0,891);
   assert.deepEqual(sectionWidths(p).map(Math.round),[891,1209]);
   p.sections=setSectionSize(p,1,1000);
   assert.deepEqual(sectionWidths(p).map(Math.round),[1100,1000]);
   assert.throws(()=>setSectionSize(p,1,2100));
 }
});
test('snap by sill or head, never to self or outside wall',()=>{
 const box={id:'a',height:1100},others=[{type:'window',id:'a',sill:727,height:1100},{type:'window',sill:700,height:1450}];
 assert.deepEqual(snapWindowHeight(box,727,others,2500,30),{sill:700,guide:700});
 assert.deepEqual(snapWindowHeight(box,1030,others,2500,30),{sill:1050,guide:2150});
 assert.deepEqual(snapWindowHeight(box,1030,others,2100,30),{sill:1000});
});
test('delete linked opening and product without modifying original or another storey',()=>{
 const p=createDefaultProject(),env=envelope(p),draft=studioDraft(p,env,'window');
 const saved=studioPreview(p,env,draft).next;
 const restored=migrateProject(JSON.parse(JSON.stringify(saved)));
 const result=deleteStudioWindow(restored,1,draft.box.id);
 assert.equal(result.plan.openings.length,p.plan.openings.length);
 assert.equal(result.windowProducts.length,p.windowProducts.length);
 assert.ok(restored.windowProducts.some(w=>w.openingId===draft.box.id));
 assert.equal(calculateProject(result).totals.total,calculateProject(p).totals.total);
});
test('flush flat facade closes two 75 mm corner pockets only after opt-in for legacy designs',()=>{
 const p=createDefaultProject(),env=envelope(p),draft=studioDraft(p,env,'facade'),c=draft.config;
 c.posts=splitAxes(75,env.wall.width-75,4);
 assert.equal(c.extendEdgePosts,true);
 function run(d){
  const result=studioPreview(p,env,d);assert.deepEqual(result.errors,[]);
  const price=calculateProject(result.next),report=calculateProductionCutting(result.next,price);
  const posts=result.layout.members.filter(m=>m.type==='post');
  return {cost:price.totals.total,blocked:report.issues.some(i=>i.target===env.wall.id&&i.code==='MIN_PANEL_WIDTH'),heights:posts.map(m=>m.b[1])};
 }
 const legacy=structuredClone(draft);delete legacy.config.extendEdgePosts;
 const before=run(legacy),after=run(draft);
 assert.equal(before.blocked,true);assert.equal(after.blocked,false);
 assert.deepEqual(after.heights,[2500,2425,2425,2425,2500]);
 assert.equal(Math.round(after.cost-before.cost),186);
 c.memberOverrides[c.postRefs[0]]={z2:2425};
 assert.equal(run(draft).heights[0],2425);
});
test('adjusting a single upper pane leaves the frame and other panes unchanged',()=>{
 const p=createDefaultProject(),env=envelope(p),draft=studioDraft(p,env,'facade');
 const a=studioPreview(p,env,draft),top=a.panes.find(w=>w.key.startsWith('upper-'));
 draft.config.windowOverrides[top.key]={heightMm:top.height-50,restrictToBay:true};
 const b=studioPreview(p,env,draft);
 assert.deepEqual(b.errors,[]);assert.deepEqual(a.layout.members,b.layout.members);
 for(const w of b.panes)assert.equal(w.height,a.panes.find(v=>v.key===w.key).height-(w.key===top.key?50:0));
 draft.config.windowOverrides[top.key].xMm=top.x-500;
 assert.ok(studioPreview(p,env,draft).errors.some(e=>e.includes('границы пролёта')));
});
test('storey mask combines with layer switches; casing and siding tones are presentation only',()=>{
 const p=createDefaultProject(),env=envelope(p),draft=studioDraft(p,env,'window');
 const q=studioPreview(p,env,draft).next;
 q.meta.floors=2;q.upperFloors=[structuredClone(q.plan)];q.upperFloors[0].openings.forEach(o=>o.id+='-2');
 q.services.externalFinish=true;
 Object.assign(q.settings.external,{cladding:'siding',assemblyVersion:1,trimsEnabled:true});
 const old=calculateProject(q).totals.total;
 Object.assign(q.settings.external,{sidingTone:'dark',openingTone:'light'});
 const project=migrateProject(JSON.parse(JSON.stringify(q))),calc=calculateProject(project);
 assert.equal(calc.totals.total,old);
 const scene=productionScene(calculateProductionCutting(project,calc),project,{includeFinishes:true});
 markStoreys(scene);
 assert.ok(scene.panels.some(i=>i.materialKey==='siding'&&i.visualColor==='#454e56'));
 assert.ok(scene.panels.some(i=>i.id.includes(':casing:')&&i.visualColor==='#ffffff'&&i.estimateIds.length));
 for(const key of ['walls','windows']){
   const items=scene.panels.filter(i=>i.layer===key);
   for(const level of [1,2])assert.ok(items.some(i=>i.storey==='storey'+level));
   assert.ok(items.every(i=>layerVisible(i,['storey1'])===(i.storey==='storey2')));
   assert.ok(items.every(i=>!layerVisible(i,[key])));
 }
});
