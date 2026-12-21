import { test } from 'node:test';
import assert from 'node:assert/strict';
import { houses } from '../src/site/data.js';
import { library, startPlan } from '../src/site/studio/library.js';
import {
  initialise,
  validate,
  resizeHouse,
  divide,
  segments,
  merge,
  mount,
  shift,
  magnet,
} from '../src/site/studio/edit.js';
import { limits, quoteInput } from '../src/site/studio/model.js';
import { calculateHouseEstimate } from '../src/site/house-estimate.js';

test('every catalog drawing has a connected furnished adaptation and every template gives both quotes', () => {
  assert.deepEqual(
    library
      .filter((t) => t.project)
      .map((t) => t.project.id)
      .sort(),
    houses
      .filter((h) => h.planImage)
      .map((h) => h.id)
      .sort(),
  );
  for (const t of library) {
    const p = validate(initialise(startPlan(t)));
    assert.equal(p.connected, p.rooms.length, t.title);
    assert.equal(p.decks.length, t.project?.id === 'lesnaya-mini' ? 0 : 2, t.title);
    for (const r of p.rooms.filter((r) => ['master', 'guest', 'bed', 'child'].includes(r.type))) {
      assert.ok(
        r.fixtures.some((f) => f.kind === 'bed'),
        t.title,
      );
    }
    const input = quoteInput(p);
    p.decks = [];
    p.measures.push({ a: { x: 0, y: 0 }, b: { x: 4, y: 3 } });
    assert.deepEqual(quoteInput(p), input);
    const quote = calculateHouseEstimate(input.values, input.extended, input.elements, limits);
    assert.ok(quote.complete && quote.kit > 0 && quote.assembled > quote.kit, t.title);
    resizeHouse(p, p.w + 0.25, p.d);
    validate(p);
  }
});

test('a new partition can be moved and removed without changing the perimeter', () => {
  const plan = initialise(startPlan(library[0]));
  const initial = quoteInput(plan);
  divide(plan, 1, 'x', 2);
  validate(plan);
  const wall = segments(plan).find((s) => s.room === 1 && s.other === 4);
  shift(plan, wall, 2.1);
  assert.equal(plan.rooms[0].w, 2.1);
  merge(
    plan,
    segments(plan).find((s) => s.room === 1 && s.other === 4),
  );
  validate(plan);
  assert.equal(plan.rooms.length, 3);
  assert.deepEqual(quoteInput(plan).values, initial.values);
});

test('window mounting and magnetic ruler use the current drawing', () => {
  const plan = initialise(startPlan(library[25]));
  const count = plan.windows.length;
  mount(plan, 'windows', -1, { x: 0, y: 2 });
  validate(plan);
  assert.equal(plan.windows.length, count + 1);
  assert.deepEqual(magnet(plan, { x: 0.01, y: 2.015 }, 0.1).point, { x: 0, y: 2 });
  assert.throws(() => mount(plan, 'windows', -1, { x: 2, y: 2 }));
});
