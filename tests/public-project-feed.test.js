import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { publicProjects } from '../src/site/project-feed.js';
import { estimatePlans } from '../src/site/studio/estimate-plans.js';
import { houses } from '../src/site/data.js';
import { calculateHouseEstimate } from '../src/site/house-estimate.js';
import { quoteInput, limits } from '../src/site/studio/model.js';

test('public feed keeps the catalogue and selectable plans in sync, with real attachments', () => {
  const projects = publicProjects();
  const ids = projects.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(ids), new Set([...houses, ...estimatePlans()].map(p => p.id)));
  assert.ok(!ids.includes('home-91') && !ids.includes('home-100'));
  const mini = projects.find(p => p.id === 'lesnaya-mini');
  assert.equal(mini.area, 30);
  assert.equal(mini.bedrooms, 1);
  const plans = new Map(estimatePlans().map(p=>[p.id,p]));
  assert.equal(projects.find(p=>p.loft).floors, 1);
  assert.equal(projects.find(p=>p.id==='home-93').floors, 2);
  assert.match(mini.meta[0], /30 м²/);
  assert.equal(projects.filter(p => p.upperPlan).length, estimatePlans().filter(p => p.levelCount === 2).length);
  for (const p of projects) {
    assert.equal(p.path, '/projects/' + p.id + '.html');
    assert.ok(p.area > 0 && p.floors > 0);
    if (['family','compact'].includes(p.type)) assert.ok(Number.isInteger(p.bedrooms), p.id);
    const plan = plans.get(p.id);
    if (plan.project?.kitPrice) {
      assert.equal(p.kitPrice, plan.project.kitPrice);
      assert.equal(p.assembledPrice, plan.project.assembledPrice);
      assert.ok(!p.estimated);
    } else if (plan.diagram) {
      assert.equal(p.kitPrice, undefined);
      assert.equal(p.assembledPrice, undefined);
    } else {
      const { values, extended, elements } = quoteInput(plan);
      const quote = calculateHouseEstimate(values, extended, elements, limits);
      assert.ok(p.estimated);
      assert.equal(p.kitPrice, Math.round(quote.kit));
      assert.equal(p.assembledPrice, Math.round(quote.assembled));
    }
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(p.name && p.meta.length && typeof p.tag === 'string' && typeof p.desc === 'string', p.id);
    for (const asset of [p.image, p.plan, ...(p.upperPlan ? [p.upperPlan] : [])]) {
      assert.match(asset, /^(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpe?g)$/);
      const { size } = statSync('public/site-assets/' + asset);
      assert.ok(size > 0 && size <= 10 * 1024 * 1024, asset);
    }
  }
});
