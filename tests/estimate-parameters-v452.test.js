import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { buildClientEstimate } from '../src/react/calculations/client-estimate.js';
import { buildEstimateParameters } from '../src/react/calculations/estimate-parameters.js';

const rows = (groups, key) => Object.fromEntries(groups.find(g => g.key === key)?.rows || []);

test('plan summary reads construction settings before compact grouping, without changing totals or project', () => {
  const project = createDefaultProject();
  project.settings.sip.floorThickness = '174';
  project.settings.sip.ceilingThickness = '124';
  project.settings.roof.covering = 'profile-st15';
  project.settings.terrace.deckBoard = '28x145';
  project.plan.platforms[1].deckEnabled = false;
  project.plan.platforms[0].joistsEnabled = false;
  const c = calculateProject(project);
  const original = JSON.stringify(project), before = buildClientEstimate(c).totals;
  const groups = buildEstimateParameters(project, c, {});
  assert.deepEqual(groups, buildEstimateParameters(project, c, {maximumCompact:true, superCompact:true}));
  assert.match(rows(groups,'sip')['Пол 1 этажа'], /174\sмм/);
  assert.match(rows(groups,'sip')['Потолок'], /124\sмм/);
  assert.match(rows(groups,'roof')['Покрытие'], /ST15/);
  const [terrace, porch] = project.plan.platforms.map(t => rows(groups, 'platform-' + t.id));
  assert.match(terrace['Настил'], /28×145/);
  assert.equal(terrace['Лаги'], 'Нет');
  assert.equal(porch['Настил'], 'Нет');
  assert.match(porch['Лаги'], /50×150/);
  assert.equal(JSON.stringify(project), original);
  assert.deepEqual(buildClientEstimate(c).totals, before);
  const reopened = migrateProject(JSON.parse(original));
  assert.deepEqual(buildEstimateParameters(reopened, calculateProject(reopened), {}), groups);
});

test('excluded layers and inactive services cannot advertise panel supply or covering', () => {
  const p = createDefaultProject();
  p.services.terrace = p.services.sipCeiling = false;
  const c = calculateProject(p);
  const groups = buildEstimateParameters(p, c, {excludedEstimateLayers:['sip:Пол|panel','roof:cover|material'],includeLabor:false});
  assert.equal(rows(groups, 'roof')['Покрытие'], 'Не включено');
  assert.match(rows(groups, 'sip')['Пол 1 этажа'], /Без панелей/);
  assert.ok(!rows(groups, 'sip')['Потолок']);
  assert.ok(!groups.some(g => g.target === 'extensions'));
  assert.equal(rows(groups,'excluded')['Монтаж'], 'Исключён');
  assert.deepEqual(buildEstimateParameters(p, {...c, sections:[]}), []);
});

test('area-priced windows count as individual openings and SIP roof ridge boards are not rafters', () => {
  const p = createDefaultProject();
  p.plan.openings.push({...p.plan.openings[0], id:'w1', type:'window', width:1.55, height:1.3});
  p.services.openings = p.services.windows = true;
  p.settings.roof.type = 'sip';
  p.settings.roof.sipPanelThickness = 174;
  p.settings.sip.partitionType = 'sip';
  const c = calculateProject(p);
  const groups = buildEstimateParameters(p, c);
  assert.match(rows(groups, 'openings')['Окна'], /^1\sшт/);
  assert.equal(rows(groups, 'roof')['Стропила'], undefined);
  assert.match(rows(groups, 'roof')['СИП скатов'], /174\sмм/);
  assert.match(rows(groups, 'partitions')['СИП'], /124\sмм/);
});
