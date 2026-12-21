import test from 'node:test';
import { Script } from 'node:vm';
import { panelMaterialKey } from '../src/react/screens/surface-key.js';
import { surfaceSizes } from '../src/react/screens/surface-patterns.js';
import { MATERIAL_LABELS } from '../src/react/calculations/finish-scene.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDefaultProject, createUpperFloorPlan } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { adjustedEstimateCalculation } from '../src/react/calculations/price-adjustments.js';
import { buildClientEstimate } from '../src/react/calculations/client-estimate.js';
import { clientProposal, clientHtml } from '../src/react/export/showcase/proposal.js';

const source = name => readFileSync(new URL('../src/react/export/showcase/'+name, import.meta.url), 'utf8');

test('Предварительная стена сохраняет материал в презентации и цвет предупреждения в редакторе', () => {
  const item={preview:true,layer:'walls',surfaceId:'w'};
  const surfaces=new Map([['w',{family:'osb-pps'}]]);
  assert.equal(panelMaterialKey(item,surfaces),null);
  assert.equal(panelMaterialKey(item,surfaces,{presentation:true}),'osb');
  surfaces.get('w').family='csp-pps';
  assert.equal(panelMaterialKey(item,surfaces,{presentation:true}),'csp');
});

test('Возврат к тому же ракурсу презентации даёт тот же кадр и не меняет модель', () => {
  const script=source('viewer.js').split("const data=JSON.parse")[0];
  const {makeRenderer,surfaceUV}=new Script(script+'\n;({makeRenderer,surfaceUV})').runInNewContext({});
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){this.image=image}};
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:320,height:200})};
  const model={meshes:[['stone',0,[0,0,0,500,0,0,500,0,500],[0,1,2]]]};
  const before=structuredClone(model);
  const draw=makeRenderer(canvas,model);
  draw(.4,.2,1,0,null,'project',false,false);
  const still=ctx.image.data.slice();
  assert.ok(still.includes(255));
  draw(.8,.3,1,0,null,'project',false,false);
  assert.notDeepEqual(ctx.image.data,still);
  draw(.4,.2,1,0,null,'project',false,false);
  assert.deepEqual(ctx.image.data,still);
  assert.deepEqual(model,before);
  assert.deepEqual([...surfaceUV({finish:'osb',nx:0,ny:1,nz:0,panel:{uv:[50,0,42,1,0,0,0,0,1]}},170,0,182)],[120,-140]);
});

test('HTML для клиента сохраняет геометрию, ручные настройки сметы и исходный проект', () => {
  const project = createDefaultProject();
  const totals = [];
  for (const includeLabor of [true, false]) {
    project.settings.print.includeLabor = includeLabor;
    const calculation = calculateProject(project);
    const before = JSON.stringify(project);
    const estimate = buildClientEstimate(adjustedEstimateCalculation(project, calculation), project.settings.print);
    const data = clientProposal(project, calculation);
    assert.equal(JSON.stringify(project), before);
    assert.equal(data.total, estimate.totals.total);
    assert.equal(data.labor, includeLabor);
    assert.ok(Math.abs(data.sections.reduce((sum,s) => sum+s.cost,0)-data.total) < .001);
    totals.push(data.total);
    assert.equal(data.floors[0].rooms.length, project.plan.rooms.length);
    assert.equal(data.area, calculation.metrics.totalFloorArea);
    assert.ok(data.model.meshes.length > 0);
    for (const [,flags,points,indices] of data.model.meshes) {
      assert.ok(flags >= 0 && flags <= 3);
      assert.equal(points.length % 3, 0);
      assert.equal(indices.length % 3, 0);
      assert.ok(points.every(Number.isFinite));
      assert.ok(indices.every(i => Number.isInteger(i) && i >= 0 && i < points.length/3));
    }
  }
  assert.ok(totals[0] > totals[1]);
});

test('В презентации без стоимости нет цен, контактных данных и исполняемых полей проекта', () => {
  const project = createDefaultProject();
  for (const key of ['customer','address','author','phone','email','projectDescription','projectName'])
    project.meta[key] = 'PRIVATE_MARKER';
  const name = '</script><script>alert("room")</script> & $&';
  project.plan.rooms[0].name = name;
  const data = clientProposal(project, calculateProject(project), {prices:false,localPrices:true});
  const html = clientHtml(data, source('template.html'), source('viewer.js'));
  assert.doesNotMatch(html, /PRIVATE_MARKER|<script>alert|<script[^>]+src=|\/\*VIEWER\*\/|\/\*DATA\*\//);
  const json = html.split('id="snapshot">')[1].split('</script>')[0];
  assert.doesNotMatch(json, /"(?:total|cost|price|localPrices|priceMat|catalogId|estimateOverrides)"|₽|руб\./);
  assert.equal(JSON.parse(json).floors[0].rooms[0].name, name);
  assert.ok(data.sections.every(s => s.items.every(item => item.length === 3)));
});

test('Окружение и материал фасада встраиваются в автономный HTML только как WebP', () => {
  const asData = name => 'data:image/webp;base64,' + readFileSync(
    new URL('../src/react/export/showcase/'+name, import.meta.url)
  ).toString('base64');
  const photo = asData('clearing.webp');
  const timber = asData('cedar.webp');
  const template = source('template.html');
  const day = asData('day.webp');
  const atlas = asData('../../screens/surface-atlas.webp');
  const patterns = source('../../screens/surface-patterns.js');
  const html = clientHtml({}, template, source('gpu.js')+'\n'+source('viewer.js'), photo, timber, day, atlas, patterns);
  assert.ok(html.includes('data-src="'+atlas+'"'));
  assert.doesNotThrow(() => new Script(html.split('<script>')[1].split('</script>')[0]));
  assert.ok(html.includes('data-src="'+day+'"'));
  assert.ok(html.includes('data-src="'+photo+'"'));
  assert.ok(html.includes('data-src="'+timber+'"'));
  assert.equal((html.match(/data:image\/webp;base64,/g)||[]).length, 4);
  const unsafe = clientHtml({}, template, '', 'https://example.org/photo.webp', '" onload="alert(1)');
  assert.doesNotMatch(unsafe, /example\.org|onload=|\/\*(?:CEDAR|CLEARING|DAY|ATLAS|PATTERNS)\*\//);
});

test('Все материалы визуальной сметы имеют текстуру и размер повторения', () => {
  for (const key of Object.keys(MATERIAL_LABELS)) {
    assert.ok(surfaceSizes[key]?.every(n => Number.isFinite(n) && n > 0), key);
  }
  const project = createDefaultProject();
  project.services.externalFinish = true;
  project.services.internalFinish = true;
  project.settings.external.cladding = 'metal-st15';
  const before = JSON.stringify(project);
  const calculation = calculateProject(project);
  const model = clientProposal(project,calculation,{prices:false}).model;
  const keys = new Set(model.meshes.map(mesh => mesh[4]).filter(Boolean));
  for (const key of ['st15','osb','timber','deck','c21']) assert.ok(keys.has(key), key);
  for (const key of keys) assert.ok(Object.hasOwn(surfaceSizes,key), key);
  assert.equal(JSON.stringify(project), before);
});

test('Фасад по проекту учитывает отключённую отделку, материал и исключения из сметы', () => {
  const project = createDefaultProject();
  const snapshot = () => clientProposal(project, calculateProject(project), {prices:false}).model;
  const bare = snapshot();
  assert.deepEqual(bare.facade, []);
  const boards = bare.meshes.filter(m => m[4] === 'osb');
  assert.ok(boards.length);
  for (const board of boards) {
    const axes = board[5];
    assert.equal(axes.length, 9);
    assert.ok(axes.every(Number.isFinite));
    const u = axes.slice(3,6), v = axes.slice(6);
    assert.ok(Math.abs(Math.hypot(...u) - 1) < 1e-6);
    assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-6);
    assert.ok(Math.abs(u.reduce((sum, value, i) => sum + value * v[i], 0)) < 1e-6);
  }
  project.services.externalFinish = true;
  project.settings.external.cladding = 'brick';
  project.settings.print.maximumCompact = true;
  const withFinish = snapshot();
  assert.deepEqual(withFinish.facade, ['Фасадные панели под кирпич']);
  assert.ok(withFinish.meshes.some(m => m[4] === 'brick'));
  project.settings.print.excludedEstimateLayers = ['external|material'];
  const excluded = snapshot();
  assert.deepEqual(excluded.facade, []);
  assert.ok(!excluded.meshes.some(m => m[4] === 'brick'));
  project.settings.print.excludedEstimateLayers = [];
  project.settings.external.cladding = 'combined';
  const mixed = snapshot();
  assert.equal(mixed.facade.length, 2);
  assert.ok(mixed.approximate);
});

test('Презентация различает этажи и отклоняет незавершённый контур', () => {
  const project = createDefaultProject();
  project.meta.floors = 2;
  project.upperFloors = [createUpperFloorPlan(project.plan)];
  project.upperFloors[0].house.contourDefined = true;
  project.services.sipSecondFloor = true;
  const data = clientProposal(project, calculateProject(project), {prices:false});
  assert.deepEqual(data.floors.map(f => f.floor), [1,2]);
  project.plan.house.contourDefined = false;
  assert.throws(() => clientProposal(project, null), /контур/);
});
