import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';
import {windowPrice,openingLeafCount,supplierAreaEstimate} from '../src/react/state/window-products.js';
import {libraryItems,libraryProduct} from '../src/react/state/window-library.js';

function setup(){
 const project=createDefaultProject();
 const opening={id:'door-pane',type:'window',x:4.08,y:0,angle:0,outer:true,width:1,height:2,sillHeight:0};
 project.plan.openings.push(opening);
 const product=id=>libraryProduct(project,libraryItems.find(card=>card.id===id),
   {...libraryItems[0].base,id:'guarded',openingId:opening.id});
 return {project,product};
}

test('the 1000 × 2000 door estimate discloses a one-leaf quote and preserves an explicit price on reopen',()=>{
 const {project,product}=setup();
 const door=product('glass-double');
 assert.equal(openingLeafCount(door),2);
 assert.equal(openingLeafCount(product('door-block-left')),1);
 assert.equal(openingLeafCount(product('two-fixed')),0);
 const estimate=windowPrice(door,[],project.priceMat);
 assert.equal(estimate.unitRub,24623.89);
 assert.match(estimate.warning,/в проекте — 2, в образце — 1/);
 assert.equal(estimate.sample.kind,'door');
 assert.equal(windowPrice(product('glass-right'),[],project.priceMat).warning,'');
 assert.ok(windowPrice(product('two-opening'),[],project.priceMat).warning);
 project.windowProducts=[door];
 const priced=p=>calculateProject(p).lines.find(l=>l.id==='openings:window-product-guarded');
 assert.match(priced(project).name,/другое число створок/);
 assert.match(priced(project).source,/в проекте — 2/);
 door.price={mode:'manual',source:'Тестовый расчёт',amountRub:31500,history:[]};
 const saved=migrateProject(JSON.parse(JSON.stringify(project)));
 assert.equal(priced(saved).price,31500);
 assert.doesNotMatch(priced(saved).name,/ориентир/);
});

test('same leaf count wins over a closer size or profile, without crossing product types',()=>{
 const {product}=setup();
 const two=product('glass-double');
 const original=libraryItems.find(card=>card.id==='239422-7');
 const pair={base:{...two,profile:{...two.profile,brand:'Example'}},
   item:{...original.item,number:101,areaM2Exact:4,priceRubExact:62000}};
 const other={...pair,item:{...pair.item,kind:'window',number:102,areaM2Exact:2}};
 const found=supplierAreaEstimate(two,[original,other,pair]);
 assert.equal(found.sample.number,101);
 assert.equal(found.unitRub,31000);
 assert.equal(found.warning,'');
});

test('project summary sends each service to the corresponding inspector',()=>{
 const project=createDefaultProject();
 Object.assign(project.services,{internalFinish:true,externalFinish:true,engineeringElectric:true,delivery:true});
 const result=calculateProject(project);
 const facts=buildEstimateParameters(project,result);
 for(const key of ['internal','external','engineering','delivery'])assert.equal(facts.find(f=>f.key===key)?.target,key);
});
