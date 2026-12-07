import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {visualScope,openingVisualLinks,roofTexture} from '../src/react/calculations/finish-scene.js';
import {panelMaterialKey} from '../src/react/screens/material-textures.js';
const build=p=>{const c=calculateProject(p),r=calculateProductionCutting(p,c);return {c,r,s:productionScene(r,p,{includeFinishes:true})};};
const fixture=()=>{const p=createDefaultProject();p.services.externalFinish=true;p.services.internalFinish=true;p.settings.external.cladding='metal-st15';return p;};
test('finish visualization uses final estimate, preserves source and creates no new stock',()=>{
 const p=fixture(),{c,r}=build(p),before=JSON.stringify({p,r,c}),s=productionScene(r,p,{includeFinishes:true}),finishes=s.panels.filter(x=>x.visualFinish);
 assert.ok(finishes.some(x=>x.materialKey==='st15'));assert.ok(finishes.some(x=>x.layer==='floorFinish'));assert.ok(finishes.some(x=>x.layer==='interiorFinish'));
 for(const f of finishes){assert.equal(visualScope(f,r).status,'included');assert.ok(f.shape.flat().every(pt=>pt.every(Number.isFinite)));}
 assert.equal(JSON.stringify({p,r,c}),before);assert.deepEqual(calculateProject(p).lines,c.lines);
});
test('finish layers disappear when their estimate sections are disabled',()=>{
 const p=fixture();p.services.externalFinish=false;p.services.internalFinish=false;const {s}=build(p);
 assert.ok(!s.panels.some(x=>['facadeFinish','windBarrier','facadeInsulation','floorFinish','interiorFinish','ceilingFinish'].includes(x.layer)));
});
test('facade finish preserves window and door holes',()=>{
 const {r,s}=build(fixture());for(const f of s.panels.filter(x=>x.layer==='facadeFinish')){
  const surface=r.surfaces.find(w=>f.id.startsWith(`finish:${w.id}:`));assert.ok(surface);
  assert.deepEqual(clipping.difference([f.shape],surface.geometry),[]);
 }
});
test('roof covering keys and films follow selected material, retaining sloped placement',()=>{
 for(const [setting,key]of [['profile-st15','st15'],['profile','c21'],['metal-tile','metalTile'],['soft','shingle']]){
  const p=fixture();p.settings.roof.covering=setting;const {s}=build(p),cover=s.panels.filter(x=>x.layer==='roofCover');assert.ok(cover.length);assert.ok(cover.every(x=>x.materialKey===key));assert.ok(cover.some(x=>Math.abs(x.placement.normal[2])<1));assert.ok(s.panels.some(x=>x.layer==='roofMembrane'));assert.equal(roofTexture(setting),key);
 }
});
test('sectional and roller gates have different mechanisms and keep the original opening and price',()=>{
 const p=fixture();p.plan.openings=[{id:'gate',type:'door',outer:true,doorType:'garage',garageDoorType:'sectional-warm',orientation:'h',x:3,y:0,width:3,height:2.3}];
 const a=build(p),panels=a.s.panels.filter(x=>x.garageDoor);assert.ok(panels.some(x=>x.materialKey==='sectional'));assert.ok(panels.some(x=>x.id.includes('track-')));assert.ok(!panels.some(x=>x.id.includes('roll-box')));
 p.plan.openings[0].garageDoorType='roller-shutter';const b=build(p),roller=b.s.panels.filter(x=>x.garageDoor);assert.ok(roller.some(x=>x.materialKey==='roller'));assert.ok(roller.some(x=>x.id.includes('roll-box')));assert.ok(!roller.some(x=>x.id.includes('track-')));
 assert.equal(p.plan.openings[0].width,3);assert.deepEqual(calculateProject(p).lines,b.c.lines);
});
test('excluded opening is explicitly uncharged; links keep original filtered indexes',()=>{
 const p=fixture();p.plan.openings=[{id:'excluded',type:'window',includeInEstimate:false},{id:'kept',type:'window'}];
 const links=openingVisualLinks(p);assert.deepEqual(links[0].estimateIds,[]);assert.deepEqual(links[1].estimateIds,['openings:opening-0']);assert.equal(visualScope({estimateIds:[]},{visualEstimate:{lines:[]}}).status,'unlinked');
});
test('CSP panels do not get OSB texture',()=>{
 const surfaces=new Map([['a',{family:'csp-pps'}],['b',{family:'pps'}]]);assert.equal(panelMaterialKey({surfaceId:'a',layer:'walls'},surfaces),'csp');assert.equal(panelMaterialKey({surfaceId:'b',layer:'walls'},surfaces),'osb');assert.equal(panelMaterialKey({layer:'foundation',timber:true},surfaces),null);assert.equal(panelMaterialKey({layer:'doors',doorLeaf:true,id:'door:d:lock-1'},surfaces),null);
});
test('second-light holes are retained in floor and ceiling finishes',()=>{
 const p=fixture();p.plan.rooms[0].ceilingMode='open';const {s,r}=build(p);
 for(const item of s.panels.filter(x=>['floorFinish','ceilingFinish'].includes(x.layer))){const surf=r.surfaces.find(sf=>item.id.startsWith(`finish:${sf.id}:`));assert.ok(surf);assert.deepEqual(clipping.difference([item.shape],surf.geometry),[]);}
});

test('manufacturing and drawing adapters do not acquire finish skins unless explicitly requested',()=>{
 const p=fixture(),c=calculateProject(p),r=calculateProductionCutting(p,c);assert.ok(!productionScene(r,p).panels.some(item=>item.visualFinish));assert.ok(productionScene(r,p,{includeFinishes:true}).panels.some(item=>item.visualFinish));
});
