import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceSync,applySharedPriceCatalog} from '../src/react/cloud/price-catalog.js';
const baseline={priceMat:[{id:'a',price:5},{id:'b',price:7}],priceLab:[]};
const current={priceMat:[{id:'b',price:'7',name:'updated'},{id:'a',price:8}],priceLab:[]};
const state={status:'ready',revision:8,confirmation:{revision:6},confirmedPayload:baseline,payload:current};
test('price sync uses confirmed IDs, ignores order and labels, handles absent snapshots',()=>{
 assert.deepEqual(priceSync(state).changes.map(d=>d.row.id),['a']);
 assert.deepEqual(priceSync({...state,confirmation:{revision:8}}).changes,[]);
 assert.equal(priceSync({...state,confirmedPayload:null}).changes,null);
 assert.equal(priceSync({...state,status:'cached'}).online,false);
});
test('local price differences survive reconnect and are separate from shared changes',()=>{
 const local={...baseline,localPriceCatalog:{name:'Local'},estimateOverrides:[{id:'a',price:0}]};
 const review=priceSync({...state,status:'cached'},local);
 assert.equal(review.local.length,1);assert.equal(review.overrides.length,1);
 assert.equal(applySharedPriceCatalog(local,current,8),local);
 assert.equal(current.priceMat[1].price,8);
 const project={estimateOverrides:[{lineId:'item',price:0}],customEstimateLines:[{id:'x',priceOverride:29}],request:{items:[{id:'y',priceOverride:17}]}};
 assert.deepEqual(priceSync(null,project).overrides.map(r=>[r.id,r.price]),[['item',0],['line-x',29],['request-y',17]]);
});
