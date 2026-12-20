import { test } from 'node:test';
import assert from 'node:assert/strict';
import { albumSummary } from '../src/site/studio/album.js';
import { existsSync, readFileSync } from 'node:fs';
import { estimatePlans, sizedPlan } from '../src/site/studio/estimate-plans.js';
import { quoteInput, limits } from '../src/site/studio/model.js';
import { calculateHouseEstimate } from '../src/site/house-estimate.js';
import { layoutInquiry } from '../src/site/studio/inquiry.js';
import { createDefaultProject } from '../src/react/state/project-model.js';
import { createProjectFromClientBrief } from '../src/react/storage/client-brief.js';

const plans = estimatePlans();
const request = { name: 'Тест', phone: '+7 (900) 123-45-67', comment: 'Размеры для расчёта' };
test('all 121 gallery cards have plans, two images and unique identifiers', () => {
  assert.equal(plans.length, 121);
  for (const key of ['number', 'id', 'front', 'inside'])
    assert.equal(new Set(plans.map((p) => p[key])).size, 121, key);
  for (const p of plans)
    for (const name of [p.front, p.inside, p.project?.scheme].filter(Boolean))
      assert.ok(existsSync('public/site-assets/' + name), name);
  const diagrams = plans.filter((p) => p.diagram && !p.album);
  assert.equal(diagrams.length, 6);
  for (const p of diagrams)
    assert.equal(layoutInquiry(request, null, sizedPlan(p, p.w + 1, p.d), true), request);
});
test('all priced plans transfer to the calculator, including resized collections', () => {
  for (const base of plans.filter((p) => !p.diagram)) {
    const original = structuredClone(base);
    const larger = sizedPlan(base, base.w + 0.25, base.d);
    assert.deepEqual(original, base);
    assert.ok(larger.area > base.area);
    assert.throws(() => sizedPlan(base, 0, base.d));
    for (const p of [base, larger]) {
      const { values, extended, elements } = quoteInput(p);
      const quote = calculateHouseEstimate(values, extended, elements, limits);
      assert.ok(quote.complete && quote.kit > 0 && quote.assembled > quote.kit, p.title);
      const brief = JSON.parse(JSON.stringify(layoutInquiry(request, null, p, true)));
      const { plan } = createProjectFromClientBrief(createDefaultProject(), brief);
      assert.equal(plan.house.w, p.w);
      assert.equal(plan.openings.length, p.windows.length + p.doors.length, p.title);
      assert.equal(brief.siteLayout.projectId, p.id);
      assert.equal(plan.walls.length, elements.filter((e) => e.type === 'partition').length, p.title);
    }
  }
});
test('unknown window formats and changed catalog openings are rejected', () => {
  for (const p of [plans[0], plans.find((t) => t.number === 61)]) {
    const brief = layoutInquiry(request, null, p, true);
    brief.siteLayout.elements.find((el) => el.type === 'window').width = p.project ? 680 : 710;
    assert.throws(() => createProjectFromClientBrief(createDefaultProject(), brief));
  }
});

test('26 public album sketches include all levels and request individual pricing without a rectangular quote', () => {
  const album = plans.filter(p => p.album);
  assert.deepEqual(album.map(p=>p.number),Array.from({length:28},(_,i)=>91+i).filter(n=>n!==91 && n!==100));
  assert.equal(album.reduce((n,p)=>n+p.levelCount,0),34);
  assert.equal(album.filter(p=>p.levelCount===2 && !p.loft).length,7);
  for(const p of album){
    assert.match(p.title, /^[А-ЯЁ][а-яё]+$/u);
    assert.equal(plans.filter(plan => plan.title === p.title).length, 1);
    assert.ok(p.diagram);
    assert.throws(()=>sizedPlan(p,9,8));
    const summary=albumSummary(p,'12 × 9');
    assert.ok(summary.includes(p.title) && summary.includes('12 × 9') && summary.includes('№ '+p.number));
    const submission={...request,comment:summary};
    assert.equal(layoutInquiry(submission,null,p,true),submission);
    const prefix='public/site-assets/studio/album/'+p.number;
    assert.ok(existsSync(prefix+'-mini.webp'));
    for(let i=0;i<p.levelCount;i++){
      const file=prefix+(i?'b':'');
      assert.ok(existsSync(file+'.webp'));
      const geometry=JSON.parse(readFileSync(file+'.json','utf8'));
      assert.ok(geometry.main.length && geometry.edges.length && geometry.f.length);
    }
  }
});
