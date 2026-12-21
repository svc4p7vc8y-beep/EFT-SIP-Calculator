import { test } from 'node:test';
import assert from 'node:assert/strict';
import { library, startPlan } from '../src/site/studio/library.js';
import { layoutInquiry } from '../src/site/studio/inquiry.js';
import { initialise, resizeHouse, segments } from '../src/site/studio/edit.js';
import { createDefaultProject } from '../src/react/state/project-model.js';
import { createProjectFromClientBrief } from '../src/react/storage/client-brief.js';
import { quoteInput } from '../src/site/studio/model.js';
import { existsSync } from 'node:fs';
import { houses } from '../src/site/data.js';
import { interior } from '../src/site/project-views.js';

const sample = { name: 'Тест', phone: '+7 (900) 123-45-67', project: 'План', comment: 'Проверка' };
const layouts = library.filter((t) => t.project);
test('each public card has separate images and a floor plan or illustrative diagram', () => {
  assert.equal(houses.length, 29);
  for (const h of houses) {
    assert.notEqual(interior(h), h.image);
    assert.doesNotMatch(h.image, /^eft-.*-house\.webp$/, h.id);
    if (!h.scheme && !h.usePlanImage) {
      assert.notEqual(interior(h), h.planImage, h.id);
      assert.equal(h.planImage, 'eft-' + h.id + '-layout.webp');
    }
    for (const source of [h.image, interior(h), h.planImage, h.scheme].filter(Boolean))
      assert.ok(existsSync('public/site-assets/' + source), source);
  }
});
test('all 22 terrace studio plans have standard windows, patio openings and transfer intact', () => {
  const terraceLayouts = layouts.filter((t) => t.project.id !== 'lesnaya-mini');
  assert.equal(terraceLayouts.length, 22);
  for (const t of terraceLayouts) {
    const p = initialise(startPlan(t));
    assert(p.windows.every((w) => w.w === 1.2 && w.height === 1200));
    const deck = p.decks.find((d) => d.kind === 'terrace');
    const faces = (o) => {
      const v = ['left', 'right'].includes(deck.side);
      const start = v ? deck.y : deck.x;
      const fixed = { top: 0, left: 0, right: p.w, bottom: p.d }[deck.side];
      return (
        o.edge.vertical === v &&
        Math.abs(o.edge.fixed - fixed) < 0.001 &&
        o.start >= start - 0.001 &&
        o.start + o.w <= start + (v ? deck.h : deck.w) + 0.001
      );
    };
    assert(
      p.doors.some((d) => d.patio && faces(d)),
      p.title,
    );
    assert(p.windows.some(faces), p.title);
    const brief = JSON.parse(JSON.stringify(layoutInquiry(sample, t.project, null, true)));
    const result = createProjectFromClientBrief(createDefaultProject(), brief);
    const q = quoteInput(p);
    assert.deepEqual(brief.siteLayout.elements, q.elements);
    assert.equal(result.plan.openings.length, p.doors.length + p.windows.length);
    assert.ok(result.plan.pileRows.length && result.plan.bindingLines.length);
    assert.equal(result.plan.walls.length, q.elements.filter((e) => e.type === 'partition').length);
    const length = segments(p)
      .filter((w) => !w.outer)
      .reduce((a, w) => a + w.b - w.a, 0);
    assert(
      Math.abs(result.plan.walls.reduce((sum, w) => sum + Math.hypot(w.x1 - w.x2, w.y1 - w.y2), 0) - length) <
        0.005,
    );
    assert.equal(result.meta.customer, sample.name);
    if (p.court) assert.equal(result.plan.house.points.length, 8);
  }
});
test('Lesnaya Mini transfers without terrace or porch', () => {
  const t = layouts.find((item) => item.project.id === 'lesnaya-mini');
  const p = initialise(startPlan(t));
  assert.equal(p.decks.length, 0);
  const result = createProjectFromClientBrief(createDefaultProject(), layoutInquiry(sample, t.project, p, true));
  assert.equal(result.plan.house.w, p.w);
  assert.equal(result.plan.openings.length, p.doors.length + p.windows.length);
});
test('intake respects client edits, requires consent, ignores prices and rejects a malformed draft', () => {
  const plan = initialise(startPlan(layouts[0]));
  resizeHouse(plan, 12.4, plan.d);
  assert.throws(() => layoutInquiry(sample, null, plan, false));
  const b = layoutInquiry(sample, null, plan, true);
  b.siteLayout.settings = { formula: 'unexpected' };
  const draft = createProjectFromClientBrief(createDefaultProject(), b);
  assert.equal(draft.plan.house.w, 12.4);
  assert.equal(draft.settings.formula, undefined);
  b.siteLayout.elements[0].start = [-10, 0];
  assert.throws(() => createProjectFromClientBrief(createDefaultProject(), b));
  assert.equal(layoutInquiry(sample, null, null, false), sample);
});
