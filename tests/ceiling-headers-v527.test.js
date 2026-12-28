import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting,polygonAreaMm} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {frameLayerKeys,inStructuralFrame} from '../src/react/calculations/structural-frame-view.js';
import {windowSupportHeaders} from '../src/react/calculations/window-support-headers.js';

function fixture(){
 const p=createDefaultProject();
 p.plan.house={w:10.5,h:7,contourDefined:true};
 p.plan.rooms=[]; p.plan.platforms=[]; p.plan.piles=[]; p.plan.bindingLines=[4.215,6.285].map((x,i)=>({id:'line'+i,x1:x,x2:x,y1:2.358,y2:4.642,group:'house',include:true}));
 p.plan.wallHeight=2.85;p.plan.wallThickness=.174;
 p.plan.walls=[{id:'test-wall',x1:.174,y1:3.9,x2:4.35,y2:3.9,include:true,bearing:true,partitionType:'frame',frameProfile:'45x145',bearingProfile:'45x145'}];
 p.plan.walls.push({...p.plan.walls[0],id:'wall2',x1:6.2,x2:10.326});
 p.plan.pileRows=p.plan.bindingLines.map(m=>({...m,count:2}));
 p.plan.openings=['window','door'].map((type,i)=>({id:'test'+i,type,orientation:'h',outer:true,include:true,subtractFromSip:true,x:i?5.08:4.788,y:i?7:0,width:i ? .9 : 1,height:2.05,...(i?{}:{sillHeight:0})}));
 Object.assign(p.settings.roof,{shape:'gable',ridgeAxis:'x',ridgeHeight:1.8,eaveOverhang:.5,gableOverhang:.3,type:'cold',structureMode:'manual',rafterSystem:'layered'});
 Object.assign(p.settings.productionCutting,{ceilingDirection:'x',ceilingBearingAlignment:true,supportLayout:{ceiling:true}});
 p.settings.formulas.roofRidgeExtra=0;
 p.settings.sip.ceilingPanelWidth='1.25'; p.settings.sip.ceilingThickness='224'; p.settings.sip.connectorType='board-pack';
 return p;
}

test('gable pricing and 3D continue the same roof slope across a horizontal overhang',()=>{
 for(const eave of [0,.5,.75]){
  const p=fixture();
  p.settings.roof.eaveOverhang=eave;
  const c=calculateProject(p),r=calculateProductionCutting(p,c);
  const slope=Math.hypot(3.5,1.8)*(3.5+eave)/3.5;
  assert.equal(c.roof.geometry.slopeLength,Math.round(slope*1000)/1000);
  assert.equal(c.roof.geometry.totalSlopeArea,Math.round(slope*2*11.1*100)/100);
  assert.ok(Math.abs(c.roof.geometry.slopeLength*1000-r.assembly.rafters[0].length)<=1);
  assert.ok(Math.abs(r.assembly.roofDrawing.estimateDifference)<=1);
  if(eave===.5)assert.equal(c.roof.mainColdSlopeArea,99.86);
 }
});

test('single ceiling connector finds a window and a door in 3D, SIP pockets, purchasing and estimate once',()=>{
 const p=fixture(),before=structuredClone(p);
 const c=calculateProject(p),r=calculateProductionCutting(p,c);
 const scene=productionScene(r,p,{includeFinishes:true});
 const headers=r.assembly.supportLayout.headers;
 assert.equal(headers.length,2);
 assert.deepEqual(headers.map(h=>h.length),[1300,1200]);
 assert.equal(c.roof.windowHeaders.headers.length,6);
 assert.ok(c.roof.windowHeaders.headers.every(m=>m.z1===2125&&m.z2===2125));
 const pockets=r.surfaces.filter(s=>s.headerClearances);
 assert.equal(pockets.length,2);
 for(const wall of pockets){
   const width=wall.openings[0].width;
   assert.equal(wall.geometry.reduce((n,g)=>n+polygonAreaMm(g),0),wall.width*2850-width*2050-(width+300)*150);
 }
 const rows=c.lines.filter(l=>l.id.startsWith('production-support-window-support-header:'));
 assert.equal(rows.length,6);
 assert.ok(rows.every(t=>t.catalogId==='MAT-023'&&t.price>0));
 assert.ok(Math.abs(rows.reduce((s,l)=>s+l.qty,0)-.05625)<1e-9);
 const marks=headers.flatMap(h=>h.marks);
 const beams=scene.beams.filter(m=>marks.includes(m.id));
 assert.equal(beams.length,6);
 assert.ok(beams.every(m=>m.autoWindowHeader&&m.estimateIds.some(id=>rows.some(l=>l.id===id))));
 assert.equal(r.members.filter(m=>marks.includes(m.id)&&!m.excluded).length,6);
 const budget=c.commonStock.groups.find(g=>g.catalogId==='MAT-023');
 assert.equal(budget.bars.flatMap(b=>b.parts).filter(m=>marks.includes(m.id)).length,6);
 assert.ok(!r.timberStock.bars.some(b=>b.parts.some(m=>marks.includes(m.id))));
 assert.ok(marks.every(m=>r.timberStock.heldSupports.includes(m)));
 assert.equal(r.ceilingSupportChecks.filter(c=>c.draftHeaders?.every(Boolean)).length,1);
 assert.deepEqual(p,before);
 const next=calculateProject(migrateProject(JSON.parse(JSON.stringify(p))));
 assert.equal(c.totals.total,next.totals.total);
 assert.deepEqual(next.commonStock.supportLayout.headers,headers);
});

test('ceiling reinforcement follows geometry, preserves separate controls and rejects invalid or blocked supports',()=>{
 const p=fixture();
 const s=p.settings.productionCutting;
 s.windowSupportHeaders.underPurlins=false;
 assert.equal(calculateProject(p).roof.windowHeaders.headers.length,6);
 p.plan.openings[1].x=8;
 const windowOnly=calculateProject(p).roof.windowHeaders;
 assert.equal(windowOnly.headers.length,3);
 assert.ok(windowOnly.headers.every(m=>m.headerOpeningId==='test0'));
 s.supportLayout.ceilingHeaders=false;
 assert.equal(calculateProject(migrateProject(p)).roof.windowHeaders.headers.length,0);
 s.supportLayout.ceilingHeaders=true;
 p.plan.openings[0].height=2.75;
 assert.equal(calculateProject(p).roof.windowHeaders.headers.length,0);
 p.plan.openings[0].height=2.05;
 p.plan.bindingLines=[];
 assert.equal(calculateProject(p).roof.windowHeaders.headers.length,0);
 const v=fixture(),axis={type:'beam',ceilingConnector:true,id:'ceiling',x1:4667,x2:4667,y1:45,y2:6955};
 const axes=[axis,{...axis,type:'purlin',ceilingConnector:false,id:'ridge'}];
 const both=windowSupportHeaders(v,[],axes);
 assert.equal(both.headers.length,6);
 assert.ok(both.headers.filter(m=>m.headerOpeningId==='test0').every(m=>m.headerOwners.length===2));
 v.plan.openings.push({...v.plan.openings[0],x:5.55,width:.4,id:'conflict'});
 assert.equal(windowSupportHeaders(v,[],axes).headers.length,3);
});

test('quick structural view includes real framing and headers, never hides a connector with its SIP skin',()=>{
 const p=fixture(),c=calculateProject(p),r=calculateProductionCutting(p,c);
 const scene=productionScene(r,p,{includeFinishes:true});
 const visible=frameLayerKeys(scene);
 for(const key of ['walls','floor','ceiling','binding','rafters','mauerlat','supports'])assert.ok(visible.has(key),key);
 for(const key of ['windows','doors','laths','roofCover','facadeFinish','soffit','roofSurface','vaporBarrier'])assert.ok(!visible.has(key),key);
 assert.ok(scene.beams.filter(m=>m.autoWindowHeader).every(inStructuralFrame));
 assert.equal(scene.panels.filter(m=>m.layer==='walls'&&!m.timber&&inStructuralFrame(m)).length,0);
 assert.equal(inStructuralFrame({layer:'platforms',id:'platform:porch:deck',timber:true}),false);
});
