import test from 'node:test';import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {shapeArea} from '../src/calculations/opening-shape.js';
import {facadeFinishLayout,normalizeWallFinishes} from '../src/react/calculations/facade-finish-layout.js';
import {createWindowFromDesign,WINDOW_DESIGN_LIBRARY,windowGeometry} from '../src/react/state/window-products.js';
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const fixture=()=>{const p=createDefaultProject();p.plan.house={w:6,h:4};p.plan.rooms=[];p.plan.platforms=[];p.plan.wallHeight=2.5;p.services.roof=false;p.services.externalFinish=true;p.plan.openings=[{id:'w',outer:true,type:'window',orientation:'h',x:3,y:0,width:2,height:1.5,sillHeight:.8}];Object.assign(p.settings.external,{layoutMode:'walls',wallFinishes:{'Э1-С1':{material:'wood',regions:[{id:'a',name:'Левый участок',material:'metal-st15',polygon:rect(0,0,3000,2500)}]}}});return p;};
test('wall regions subtract real openings, override each other and drive estimate quantities without overlap',()=>{
 const p=fixture(),layout=facadeFinishLayout(p);assert.equal(layout.areas['metal-st15'],6);assert.equal(layout.areas.wood,6);assert.equal(layout.area,12);assert.ok(layout.unassignedArea>0);
 p.settings.external.wallFinishes['Э1-С1'].regions.push({id:'b',material:'none',polygon:rect(0,0,2000,2000)});const c=calculateProject(p);assert.equal(c.exterior.area,8);assert.equal(c.exterior.areas['metal-st15'],2);assert.equal(c.exterior.areas.wood,6);assert.equal(c.lines.find(l=>l.id==='external:metal-st15-work').qty,2);assert.equal(c.lines.find(l=>l.id==='external:metal-st15').qty,2.2);
});
test('3D uses the exact assigned region geometries used by the estimate',()=>{
 const p=fixture(),c=calculateProject(p),r=calculateProductionCutting(p,c),s=productionScene(r,p,{includeFinishes:true});
 for(const [key,material]of [['metal-st15','st15'],['wood','wood']]){const items=s.panels.filter(i=>i.layer==='facadeFinish'&&i.materialKey===material);assert.ok(items.length);const area=items.reduce((sum,i)=>sum+shapeArea([i.shape])/1e6,0);assert.ok(Math.abs(area-c.exterior.areas[key])<1e-8);}
});
test('wall assignments survive JSON reopen and height edits; global mode preserves old area and shares',()=>{
 const p=fixture(),before=JSON.stringify(p),a=calculateProject(p);assert.equal(JSON.stringify(p),before);const q=migrateProject(JSON.parse(before));assert.deepEqual(q.settings.external.wallFinishes,p.settings.external.wallFinishes);assert.equal(calculateProject(q).exterior.area,a.exterior.area);q.plan.wallHeight=3;assert.equal(calculateProject(q).exterior.area,15);q.settings.external.layoutMode='global';assert.equal(calculateProject(q).exterior.layout,null);
});
test('polygonal regions and invalid imported regions are bounded safely',()=>{
 const p=fixture();p.settings.external.wallFinishes['Э1-С1']={material:'none',regions:[{id:'triangle',material:'brick',polygon:[[0,0],[2000,0],[0,2000]]}]};assert.equal(facadeFinishLayout(p).areas.brick,2);assert.deepEqual(normalizeWallFinishes({'x':{material:'bad',regions:[{polygon:[[0,0],[NaN,1],[2,3]],material:'wood'}]}}),{x:{material:'none',regions:[]}});
});
test('reference installation is automatic for every configured window, uses area × count and is editable',()=>{
 const p=createDefaultProject(),product=createWindowFromDesign(WINDOW_DESIGN_LIBRARY.find(d=>d.id==='fixed-compact')||WINDOW_DESIGN_LIBRARY[0]);product.quantity=2;product.includeInEstimate=true;p.windowProducts=[product];const rows=()=>calculateProject(p).lines.filter(l=>l.id===`openings:window-installation-${product.id}`);assert.equal(rows().length,1);assert.equal(rows()[0].qty,Math.round(windowGeometry(product).areaM2*2*1e6)/1e6);assert.equal(rows()[0].price,3000);assert.match(rows()[0].name,/справочно/);p.settings.windowInstallationRateRubM2=3500;assert.equal(rows()[0].price,3500);
 product.extraLines=[{id:'installation',kind:'labor',name:'Монтаж окна',enabled:true,quantity:1,priceRub:9000,source:'Договор'}];assert.equal(rows().length,0);assert.equal(calculateProject(p).lines.filter(l=>l.id===`openings:window-${product.id}-installation`).length,1);
});
test('an excluded or removed linked window creates no phantom installation; duplicate links are charged once',()=>{
 const p=fixture(),a=createWindowFromDesign(WINDOW_DESIGN_LIBRARY[0],{openingId:'w'});p.windowProducts=[a,{...structuredClone(a),id:'duplicate'}];let c=calculateProject(p);assert.equal(c.lines.filter(l=>l.id.startsWith('openings:window-installation-')).length,1);p.plan.openings[0].includeInEstimate=false;assert.equal(calculateProject(p).lines.filter(l=>l.id.startsWith('openings:window-installation-')).length,0);p.plan.openings=[];assert.equal(calculateProject(p).lines.filter(l=>l.id.startsWith('openings:window-installation-')).length,0);
});
test('approved installation baseline is 3000 per m² and preserves manual estimate price overrides',()=>{
 const p=fixture(),c=calculateProject(p),row=c.lines.find(l=>l.id==='openings:work-0');assert.equal(row.qty,3);assert.equal(row.price,3000);assert.equal(row.qty*row.price,9000);const catalog=JSON.stringify(p.priceLab);p.estimateOverrides=[{lineId:'openings:work-0',price:4200}];assert.equal(calculateProject(p).lines.find(l=>l.id===row.id).price,4200);assert.equal(JSON.stringify(p.priceLab),catalog);
});

test('all assigned outer walls cover the full exterior perimeter, including butt corner faces',()=>{
 const p=fixture();const layout=facadeFinishLayout(p);p.settings.external.wallFinishes=Object.fromEntries(layout.walls.map(w=>[w.id,{material:'wood',regions:[]}]));assert.equal(facadeFinishLayout(p).area,47);const c=calculateProject(p),r=calculateProductionCutting(p,c),scene=productionScene(r,p,{includeFinishes:true});const area=scene.panels.filter(i=>i.layer==='facadeFinish').reduce((sum,i)=>sum+shapeArea([i.shape])/1e6,0);assert.ok(Math.abs(area-47)<1e-8);assert.equal(p.plan.house.w,6);assert.equal(p.plan.house.h,4);
});
