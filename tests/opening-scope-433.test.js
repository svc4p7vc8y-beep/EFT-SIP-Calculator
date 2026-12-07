import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {createWindowFromDesign} from '../src/react/state/window-products.js';

test('separate window/door scope excludes configured glazing, ordinary windows and accessories without changing openings',()=>{
 const p=createDefaultProject();p.plan.openings=[{id:'w',type:'window',outer:true,orientation:'h',x:2,y:0,width:1.5,height:1.3,sill:.8},{id:'d',type:'door',doorType:'entrance',outer:true,orientation:'h',x:4,y:0,width:.9,height:2.1}];
 const product=createWindowFromDesign({id:'design',label:'Витраж',widthMm:1500,heightMm:1300,sections:['fixed']});product.openingId='w';product.includeInEstimate=true;p.windowProducts=[product];
 const geometry=JSON.stringify(p.plan),prices=JSON.stringify(p.priceMat);
 for(const [windows,doors] of [[true,true],[false,true],[true,false],[false,false]]){
  p.services.windows=windows;p.services.doors=doors;
  const c=calculateProject(p),rows=c.lines.filter(l=>l.section==='openings');
  assert.equal(rows.some(l=>l.id.startsWith('openings:window-product-')),windows);
  assert.equal(rows.some(l=>/Дверь входная/.test(l.name)),doors);
  const scene=productionScene(calculateProductionCutting(p,c),p);
  assert.equal(scene.panels.some(l=>l.windowGlass),windows);
  assert.equal(scene.panels.some(l=>l.doorLeaf),doors);
 }
 assert.equal(JSON.stringify(p.plan),geometry);assert.equal(JSON.stringify(p.priceMat),prices);
 const old={...p,services:{openings:false}};const migrated=migrateProject(JSON.parse(JSON.stringify(old)));
 assert.equal(migrated.services.windows,false);assert.equal(migrated.services.doors,false);
 assert.equal(calculateProject(migrated).lines.filter(l=>l.section==='openings').length,0);
});
