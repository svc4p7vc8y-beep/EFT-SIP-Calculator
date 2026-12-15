import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { calculateDeliveryVolume } from '../src/react/calculations/delivery-volume.js';
import { buildEstimateParameters } from '../src/react/calculations/estimate-parameters.js';
import { scopeDescription } from '../src/react/calculations/commercial-scope.js';

function fixture() {
  const p = createDefaultProject();
  p.settings.piles.pileType = 'concreteBlock';
  Object.assign(p.plan, { house: {w:6,h:3,contourDefined:true}, rooms:[], walls:[], platforms:[], pileRows:[], bindingLines:[],
    piles:[[0,0],[6,0],[6,3],[0,3]].map(([x,y],i) => ({id:String(i),x,y})) });
  return p;
}
const block = c => c.lines.find(l => l.id.startsWith('foundation:concrete-blocks'));

test('the block package and supply-only option are mutually exclusive with identical geometry', () => {
  const p = fixture(), installed = calculateProject(p);
  assert.equal(block(installed).price, 1500);
  assert.equal(block(installed).qty, 4);
  p.settings.piles.blockInstallation = false;
  const supply = calculateProject(p);
  assert.equal(block(supply).price, 324);
  assert.equal(block(supply).qty, 4);
  assert.equal(block(supply).catalogId, 'MAT-FOUNDATION-BLOCK-ONLY');
  assert.match(block(supply).name, /200×200×400 мм · без монтажа/);
  assert.deepEqual(supply.foundation, installed.foundation);
  const rest = c => c.lines.filter(l => l.section === 'foundation' && l !== block(c));
  assert.deepEqual(rest(supply),rest(installed));
  const volume = calculateDeliveryVolume(p, supply).categories.flatMap(g => g.rows).find(r => r.id === block(supply).id);
  assert.equal(volume.volume, 0.064);
  const lines = supply.lines.filter(l => l.section === 'foundation');
  assert.match(scopeDescription('foundation', p, supply, lines.length, lines).details, /без монтажа/);
  assert.match(JSON.stringify(buildEstimateParameters(p,supply)), /200×200×400.*без монтажа/);
  const seed = JSON.parse(readFileSync(new URL('../server/beget-api/price-catalog.seed.json',import.meta.url)));
  assert.equal(seed.priceMat.find(row=>row.id===block(supply).catalogId).price,324);
});

test('old projects keep custom block sizes and prices while missing dimensions receive defaults', () => {
  const p = fixture();
  delete p.settings.piles.blockInstallation;
  p.settings.piles.blockDimensions = {lengthMm:500,widthMm:'',heightMm:null};
  p.priceMat = p.priceMat.filter(r=>r.id!=='MAT-FOUNDATION-BLOCK-ONLY');
  p.estimateOverrides = [{lineId:'foundation:concrete-blocks',price:1600}];
  const old = migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(old.settings.piles.blockDimensions,{widthMm:200,heightMm:200,lengthMm:500});
  assert.equal(block(calculateProject(old)).price,1600);
  old.settings.piles.blockInstallation = false;
  old.priceMat.find(r=>r.id==='MAT-FOUNDATION-BLOCK-ONLY').price = 410;
  const saved = migrateProject(JSON.parse(JSON.stringify(old)));
  assert.equal(block(calculateProject(saved)).price,410);
  saved.settings.piles.pileType = 'screw';
  assert.equal(block(calculateProject(saved)),undefined);
});
