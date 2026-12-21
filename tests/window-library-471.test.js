import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {facadeEnvelope} from '../src/react/calculations/facade-design.js';
import {studioDraft,studioPreview} from '../src/react/calculations/window-studio.js';

import {libraryItems,fittedLibraryItems,libraryProduct,libraryCost,libraryProblem} from '../src/react/state/window-library.js';
import {glazingName,glazingKind,createWindowFromReference,WINDOW_REFERENCE} from '../src/react/state/window-products.js';
const p=createDefaultProject(),env=facadeEnvelope(calculateProductionCutting(p,calculateProject(p)),'Э1-С1'),draft=studioDraft(p,env,'window');
Object.assign(draft.box,{width:1000,height:2000,sill:0});
draft.product=createWindowFromReference(WINDOW_REFERENCE.items[6],{openingId:draft.box.id});
const r=studioPreview(p,env,draft),current=r.panes[0].product;
const choose=(id,item=current)=>libraryProduct(r.next,libraryItems.find(i=>i.id===id),item);

test('library provides distinct doors, mixed blocks, panoramas and the full supplier list',()=>{
 assert.equal(new Set(libraryItems.map(i=>i.id)).size,libraryItems.length);
 assert.deepEqual(libraryItems.filter(i=>i.design&&i.group==='door').map(i=>i.id),['glass-left','glass-right','glass-double']);
 assert.equal(fittedLibraryItems.length,libraryItems.length-1);
 assert.equal(fittedLibraryItems.filter(c=>c.id.startsWith('fixed-')).length,1);
 assert.equal(choose('glass-left').sections[0].openingMode,'door_left');
 assert.deepEqual(choose('glass-double').sections.map(s=>s.openingMode),['door_left','door_right']);
 assert.equal(glazingKind(choose('door-block-right')),'block');
 assert.equal(glazingKind(choose('panorama')),'window');
 assert.ok(libraryItems.filter(i=>i.item).length>=36);
 for(const card of libraryItems){
   const product=libraryProduct(r.next,card,current);
   assert.equal(product.openingId,current.openingId);
   assert.equal(product.id,current.id);
   assert.equal(product.widthMm,1000);
   assert.equal(product.heightMm,2000);
   assert.doesNotThrow(()=>libraryCost(r.next,product));
 }
});

test('a 1000 by 2000 floor window can become a door, with a matching quote and one installation after reload',()=>{
 const previous=libraryCost(r.next,current);
 assert.equal(previous.price.unitRub,15406.60);
 const door=choose('glass-right');
 assert.equal(door.sections[0].openingMode,'door_right');
 assert.equal(door.mark,current.mark);
 assert.match(glazingName(door),/Стеклянная дверь ПВХ/);
 assert.equal(libraryProblem(door,{sillHeight:0},current),'');
 assert.match(libraryProblem(door,{sillHeight:.8},current),/пола/);
 const preview=studioPreview(p,env,{...draft,product:door});
 assert.deepEqual(preview.errors,[]);
 const project=migrateProject(JSON.parse(JSON.stringify(preview.next)));
 const saved=project.windowProducts.find(w=>w.openingId===current.openingId);
 const cost=libraryCost(project,saved);
 assert.equal(cost.price.sample.kind,'door');
 assert.equal(cost.price.sample.priceRubExact,22161.5);
 assert.equal(cost.price.unitRub,24623.89);
 assert.equal(cost.total,30623.89);
 assert.equal(project.plan.openings.length,r.next.plan.openings.length);
 const lines=calculateProject(project).lines.filter(l=>l.section==='openings');
 assert.equal(lines.filter(l=>l.id.includes('window-product-')).length,1);
 assert.equal(lines.find(l=>l.name.startsWith('Стеклянная дверь ПВХ')).price,cost.price.unitRub);
 assert.deepEqual(lines.filter(l=>l.catalogId==='LAB-140').map(l=>l.qty*l.price),[6000]);
 assert.equal(glazingKind(current),'window');
});

test('manual project price needs confirmation and custom installation stays intact',()=>{
 const product={...current,mark:'Д-18',price:{mode:'manual',amountRub:21000},
 extraLines:[{id:'installation',enabled:true,name:'Монтаж',priceRub:4000,quantity:1,source:'Проект'}]};
 const door=choose('glass-left',product);
 assert.equal(door.mark,product.mark);
 assert.deepEqual(door.price,product.price);
 assert.equal(door.geometryPriceReview,true);
 assert.equal(libraryCost(r.next,door).labor,4000);
 assert.equal(libraryCost(r.next,door).price.unitRub,null);
});
