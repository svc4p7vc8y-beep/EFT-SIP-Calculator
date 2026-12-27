import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {changeEstimateLine,removeEstimateLine} from '../src/react/state/estimate-edits.js';
import {buildClientEstimate} from '../src/react/calculations/client-estimate.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';
import {buildCommercialScope} from '../src/react/calculations/commercial-scope.js';

const id='ENG-MAT-BOREHOLE';
const rows=c=>c.sections.find(s=>s.key==='engineering')?.lines||[];
const item=c=>rows(c).find(l=>l.catalogId===id);
const roundTrip=p=>migrateProject(JSON.parse(JSON.stringify(p)));

test('Borehole quote is opt-in and replaces only the well at each stage, including legacy files',()=>{
  const p=createDefaultProject();
  const seed=JSON.parse(readFileSync(new URL('../server/beget-api/price-catalog.seed.json',import.meta.url)));
  const rate=p.priceMat.find(l=>l.id===id);
  assert.deepEqual(seed.priceMat.filter(l=>l.id===id),[rate]);
  assert.equal(rate.price,250000);
  p.priceMat=p.priceMat.filter(l=>l.id!==id);
  p.services.engineeringPlumbing=true;
  assert.equal(item(calculateProject(p)),undefined);
  for(const [assemblyVersion,waterStage] of [[0,'rough'],[1,'rough'],[1,'prefinish'],[1,'complete']]){
    Object.assign(p.settings.engineering,{assemblyVersion,waterStage,waterSource:'central'});
    const before=calculateProject(roundTrip(p));
    p.settings.engineering.waterSource='borehole';
    const q=roundTrip(p),c=calculateProject(q);
    assert.equal(q.settings.engineering.assemblyVersion,assemblyVersion);
    assert.deepEqual(rows(c).filter(l=>l.catalogId!==id),rows(before));
    assert.equal(Math.round(c.totals.total-before.totals.total),250000);
    for(const quote of [c,buildClientEstimate(c,{}),buildClientEstimate(c,{maximumCompact:true})])
      assert.deepEqual(rows(quote).filter(l=>l.catalogId===id).map(l=>[l.name,l.qty,l.price]),[['Скважина (справочно)',1,250000]]);
    assert.match(buildCommercialScope(q,c).find(g=>g.key==='engineering').summary,/скважина \(справочно\)/);
    assert.match(JSON.stringify(buildEstimateParameters(q,c)),/скважина \(справочно\)/);
    q.services.engineeringPlumbing=false;
    assert.equal(item(calculateProject(q)),undefined);
  }
});

test('Project price persists across source switches without changing shared rates or the separate septic tank',()=>{
  const p=createDefaultProject();
  p.sharedPriceCatalog={source:'server',revision:9};
  p.services.engineeringPlumbing=true;
  p.services.engineeringSewerage=true;
  Object.assign(p.settings.engineering,{waterSource:'borehole',waterStage:'complete',sewerSystem:'rings',sewerStage:'complete'});
  const c=calculateProject(p);
  assert.ok(rows(c).some(l=>l.id==='engineering:septic-rings'));
  assert.ok(!rows(c).some(l=>l.id.startsWith('engineering:well-')));
  changeEstimateLine(p,item(c),{price:275000});
  const q=roundTrip(p);
  q.settings.engineering.waterSource='well';
  const well=calculateProject(q);
  assert.ok(rows(well).some(l=>l.id==='engineering:well-rings'));
  assert.ok(!item(well));
  q.settings.engineering.waterSource='borehole';
  const priced=calculateProject(q);
  assert.equal(item(priced).price,275000);
  assert.equal(q.priceMat.find(l=>l.id===id).price,250000);
  removeEstimateLine(q,item(priced));
  const excluded=calculateProject(q);
  assert.equal(item(excluded),undefined);
  assert.doesNotMatch(buildCommercialScope(q,excluded).find(g=>g.key==='engineering').summary,/скважина/);
});
