import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {confirmWindowPrice} from '../src/react/state/window-price-confirmation.js';
import {WINDOW_REFERENCE_ITEMS,createWindowFromReference,resizeWindowProduct,windowPrice} from '../src/react/state/window-products.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';

test('manual window price confirmation preserves geometry and facade template; real edits require confirmation again',()=>{
 const p=createDefaultProject(),w=createWindowFromReference(WINDOW_REFERENCE_ITEMS[0],{openingId:'win',geometryPriceReview:true,price:{mode:'manual',amountRub:12345,source:'Согласовано поставщиком'}});p.windowProducts=[w];p.plan.openings=[{id:'win',type:'window',x:1,y:0,width:1,height:1,facadeId:'f',facadeWindowKey:'upper-1'}];p.plan.facades=[{id:'f',windowOverrides:{}}];
 const geometry=structuredClone(p.plan.openings);confirmWindowPrice(p,w.id,'2026-12-03T12:00:00Z');assert.equal(w.geometryPriceReview,false);assert.equal(windowPrice(w).unitRub,12345);assert.deepEqual(p.plan.openings,geometry);assert.equal(p.plan.facades[0].windowOverrides['upper-1'].productTemplate.geometryPriceReview,false);assert.equal(migrateProject(JSON.parse(JSON.stringify(p))).windowProducts[0].price.confirmedAt,'2026-12-03T12:00:00Z');
 assert.equal(resizeWindowProduct(w,{widthMm:w.widthMm+1e-9}).geometryPriceReview,false);assert.equal(resizeWindowProduct(w,{widthMm:w.widthMm+50}).geometryPriceReview,true);
 const invalid=structuredClone(p);invalid.windowProducts[0].price.source='';invalid.windowProducts[0].geometryPriceReview=true;assert.throws(()=>confirmWindowPrice(invalid,w.id),/сумму|источник/);assert.equal(invalid.windowProducts[0].geometryPriceReview,true);
});
test('server release catalog contains every built-in position without overwriting prior seed prices',()=>{
 const seed=JSON.parse(readFileSync(new URL('../server/beget-api/price-catalog.seed.json',import.meta.url)));const p=createDefaultProject();for(const key of ['priceMat','priceLab'])for(const item of p[key])assert.ok(seed[key].some(row=>row.id===item.id),item.id);
 for(const thickness of [124,174,224])assert.ok(seed.priceMat.find(r=>r.id===`MAT-SIP-2800-${thickness}`)?.price>0);
});
test('2800mm SIP stock is priced from the selected catalog position in the estimate',()=>{
 const p=createDefaultProject();p.settings.formulas.panelLength=2.8;p.settings.formulas.panelArea=3.5;p.priceMat.find(r=>r.id==='MAT-SIP-2800-174').price=12345;
 const c=calculateProject(p),lines=c.lines.filter(l=>l.catalogId==='MAT-SIP-2800-174');assert.ok(lines.length);assert.ok(lines.every(l=>l.price===12345));assert.ok(!c.lines.some(l=>/СИП-панель PPS 2500/.test(l.name)));
});
