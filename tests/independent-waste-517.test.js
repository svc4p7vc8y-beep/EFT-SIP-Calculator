import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {buildClientEstimate} from '../src/react/calculations/client-estimate.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';
import {buildCommercialScope} from '../src/react/calculations/commercial-scope.js';

const rows=c=>c.sections.find(s=>s.key==='delivery')?.lines||[];
test('independent waste count, price and cabin in both delivery modes and client views',()=>{
  const p=createDefaultProject();
  Object.assign(p.settings.delivery,{totalPrice:80000,wastePrice:8500,wasteCount:3});
  for(const allIn of [false,true])for(const cabinMode of ['on','off'])for(const wasteEnabled of [true,false]){
    Object.assign(p.settings.delivery,{allIn,cabinMode,wasteEnabled});
    const restored=migrateProject(JSON.parse(JSON.stringify(p)));
    const c=calculateProject(restored);
    for(const quote of [c,buildClientEstimate(c,{}),buildClientEstimate(c,{maximumCompact:true})]){
      const lines=rows(quote);
      assert.deepEqual(lines.filter(l=>l.id==='delivery:waste').map(l=>[l.qty,l.price,l.catalogId]),
        wasteEnabled?[[3,8500,'MAT-DELIVERY-WASTE']]:[]);
      assert.equal(lines.some(l=>l.id==='delivery:cabin'),cabinMode==='on');
      if(allIn)assert.equal(lines.reduce((s,l)=>s+l.qty*l.price,0),80000+(wasteEnabled?25500:0)+(cabinMode==='on'?70000:0));
    }
    const group=buildEstimateParameters(restored,c).find(g=>g.key==='delivery');
    assert.equal(group.rows.some(([k,v])=>k==='Вывоз мусора'&&v.startsWith('3')),wasteEnabled);
    assert.equal(buildCommercialScope(restored,c).find(g=>g.key==='delivery').details.includes('Вывоз мусора'),wasteEnabled);
  }
  p.settings.delivery.wasteEnabled=true;
  p.services.delivery=false;
  assert.deepEqual(rows(calculateProject(p)),[]);
  assert.equal(p.priceMat.find(l=>l.id==='MAT-DELIVERY-WASTE').price,9000);
});
