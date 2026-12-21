import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { publicProjects } from '../src/site/project-feed.js';
import { estimatePlans } from '../src/site/studio/estimate-plans.js';
import { houses } from '../src/site/data.js';

test('public feed keeps the catalogue and selectable plans in sync, with real attachments', () => {
  const projects = publicProjects();
  const ids = projects.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(ids), new Set([...houses, ...estimatePlans()].map(p => p.id)));
  assert.ok(!ids.includes('home-91') && !ids.includes('home-100'));
  const mini = projects.find(p => p.id === 'lesnaya-mini');
  assert.equal(mini.area, 30);
  assert.equal(mini.bedrooms, 1);
  assert.match(mini.meta[0], /30 м²/);
  assert.equal(projects.filter(p => p.upperPlan).length, estimatePlans().filter(p => p.levelCount === 2).length);
  for (const p of projects) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(p.name && p.meta.length && typeof p.tag === 'string' && typeof p.desc === 'string', p.id);
    for (const asset of [p.image, p.plan, ...(p.upperPlan ? [p.upperPlan] : [])]) {
      assert.match(asset, /^(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpe?g)$/);
      const { size } = statSync('public/site-assets/' + asset);
      assert.ok(size > 0 && size <= 10 * 1024 * 1024, asset);
    }
  }
});
