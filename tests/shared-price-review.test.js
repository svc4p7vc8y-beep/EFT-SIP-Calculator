import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCatalogPrice, sharedPriceDifferences, isPriceConfirmed } from '../src/react/cloud/price-catalog.js';
import { createDefaultPriceLists } from '../src/react/state/project-model.js';
import { liningCatalogVariants } from '../src/react/data/shared-price-variants.js';

test('new shared prices accept Russian decimal notation and reject invalid numbers', () => {
  for (const [value, expected] of [['1 250,75',1250.75],['0',0],['0.12',0.12],[' 10,5 ',10.5],['1 000 000',1000000]]) assert.equal(parseCatalogPrice(value),expected);
  for (const value of ['', ' ', '-3', '2,5,0', '1e3', '12.349','1000000001','1 2']) assert.equal(parseCatalogPrice(value),null);
});

test('confirmation applies only to the same online revision', () => {
  const saved = {revision:42,status:'ready',confirmation:{revision:42, by:'Reviewer'}};
  assert.ok(isPriceConfirmed(saved));
  for (const diff of [{status:'cached'},{status:'error'},{revision:43},{confirmation:null}]) assert.equal(isPriceConfirmed({...saved,...diff}),false);
});

test('shared comparison treats standard lining variants as baseline and preserves prices', () => {
  const baseline = createDefaultPriceLists();
  baseline.priceMat.push(...liningCatalogVariants());
  const current = structuredClone(baseline);
  assert.deepEqual(sharedPriceDifferences(current,baseline),[]);
  current.priceMat.at(-1).price += 1;
  current.priceLab.shift();
  current.priceLab.push({id:'LAB-NEW',price:1200});
  const snapshot = structuredClone(current);
  assert.deepEqual(sharedPriceDifferences(current,baseline).map(d=>d.type),['changed','added','missing']);
  assert.deepEqual(current,snapshot);
  assert.deepEqual(sharedPriceDifferences(null,baseline),[]);
});
