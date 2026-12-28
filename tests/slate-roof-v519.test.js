import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, createNewBlankProject, migrateProject } from '../src/react/state/project-model.js';
import { changeEstimateLine } from '../src/react/state/estimate-edits.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { calculateProductionCutting } from '../src/react/calculations/production-cutting.js';
import { productionScene } from '../src/react/calculations/production-scene.js';
import { roofLathRows, updateRoofLathing } from '../src/react/calculations/roof-lathing.js';
import { slateLayout, slateStock } from '../src/react/calculations/slate-roof.js';

const choose = (p, key) => updateRoofLathing(p.settings.roof,'covering',key);
const row = (c, id) => c.lines.find(l => l.id === 'roof:' + id);
const restore = p => migrateProject(JSON.parse(JSON.stringify(p)));

test('New roof pitches follow covering, manual pitch survives save and reopening an old project', () => {
  const p=createDefaultProject();
  assert.equal(createNewBlankProject(p).settings.roof.lathStep,.3);
  for(const [key,step] of [['profile',.3],['metal-tile',.35],['profile-st15',.2],['soft',.3],['slate',.75]]){
    choose(p,key);
    const c=calculateProject(p);
    assert.equal(c.roof.lathStep,step);
    assert.equal(p.settings.roof.lathStep,step);
    updateRoofLathing(p.settings.roof,'lathStep',.43);
    assert.equal(calculateProject(restore(p)).roof.lathStep,.43);
  }
  delete p.settings.roof.lathStepCovering;
  p.settings.roof.covering='profile-st15';
  assert.equal(calculateProject(restore(p)).roof.lathStep,.43);
  const legacy=restore(p);
  choose(legacy,'profile');
  assert.equal(calculateProject(legacy).roof.lathStep,.3);
});

test('Slate sheets, nails and washers use the same slopes as production and the 3D model', () => {
  const p=createDefaultProject();
  choose(p,'slate');
  const c=calculateProject(p),r=calculateProductionCutting(p,c);
  assert.equal(r.roofCover.slopes.flatMap(s=>s.sheets).length,90);
  assert.deepEqual(c.roof.slateTotals,{installed:90,reserve:9,purchased:99,nails:232,clips:0,nailPacks:5,washerPacks:24});
  for(const [key,qty,price] of [['cover',99,700],['slate-nails',5,195],['slate-washers',24,30],['cover-work',134.3,1350]]){
    assert.equal(row(c,key).qty,qty);
    assert.equal(row(c,key).price,price);
    assert.ok(row(c,key).catalogId);
  }
  assert.ok(!row(c,'roof-screws') && !row(c,'slate-clips'));
  assert.equal(Math.round(c.roof.mainLathRequiredLength*1000),r.assembly.laths.reduce((s,l)=>s+l.length,0));
  const covers=productionScene(r,p,{includeFinishes:true}).panels.filter(panel=>panel.layer==='roofCover');
  assert.deepEqual(covers.map(item=>item.materialKey), ['slate','slate']);
  changeEstimateLine(p,row(c,'cover-work'),{price:801});
  assert.equal(row(calculateProject(restore(p)),'cover-work').price,801);
  choose(p,'profile');
  assert.equal(row(calculateProject(p),'cover-work').price,700);
  assert.ok(!calculateProject(p).lines.some(l=>l.catalogId?.includes('SLATE')));
});

test('Single full sheet, next wave and next row thresholds, reversible eave rows', () => {
  const layout=(w,h)=>slateLayout([{id:'f',area:w*h/1e6,polygon:[[0,0],[w,0],[w,h],[0,h]]}],{covering:'slate'});
  assert.equal(layout(1130,1750).slopes[0].sheets.length,1);
  assert.equal(layout(1131,1750).slopes[0].sheets.length,2);
  const s=layout(2180,3250).slopes;
  assert.equal(s[0].sheets.length,4);
  assert.equal(slateStock(s,0,true).nails,14);
  assert.equal(slateStock(s,0,true).clips,4);
  assert.equal(layout(2181,3251).slopes[0].sheets.length,9);
  const a=roofLathRows(4220,750,100,'slate');
  assert.deepEqual(a.slice(0,7),[50,150,250,350,450,550,650]);
  assert.ok(a.slice(1).every((v,i)=>v-a[i]<=750 && v-a[i]>=100));
  assert.deepEqual(roofLathRows(4220,750,100,'slate',true),a.map(v=>4220-v).reverse());
});

test('Terraces share fastener packs, wind clips require a price, no slate remains when covering is off', () => {
  const p=createDefaultProject();
  choose(p,'slate');
  p.plan.platforms[0].roof.mode='cold';
  p.settings.roof.slateWindClips=true;
  const c=calculateProject(p);
  assert.equal(c.roof.slateTotals.installed,108);
  assert.equal(row(c,'slate-clips').qty,54);
  assert.equal(row(c,'slate-clips').pricePending,true);
  assert.equal(row(c,'slate-nails').qty,6);
  assert.ok(c.roof.slate.issues.some(message=>message.includes('12°')));
  updateRoofLathing(p.settings.roof,'lathStep',.85);
  assert.ok(calculateProject(p).roof.slate.issues.some(message=>message.includes('750')));
  p.settings.roof.includeCovering=false;
  assert.ok(!calculateProject(p).lines.some(l=>l.catalogId?.includes('SLATE')));
  Object.assign(p.settings.roof,{shape:'flat',flatCoverSystem:'bitumen',includeCovering:true});
  assert.ok(!calculateProject(p).lines.some(l=>l.catalogId?.includes('SLATE')));
});
