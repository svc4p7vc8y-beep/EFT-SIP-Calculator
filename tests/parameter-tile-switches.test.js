import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, ensureProjectFloorCount, migrateProject } from '../src/react/state/project-model.js';
import { createProjectWorkspace, projectWorkspaceReducer } from '../src/react/state/project-tabs.js';
import { parameterScope, setScopeSection, setScopeService } from '../src/react/state/parameter-scope.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';

const scope = project => parameterScope(project.services, project.meta.floors, project.settings.pausedSections);

test('tile switches cover exactly the calculation checklist and leave other sections untouched', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  const names = ['foundation', 'sip', 'partitions', 'roof', 'extensions', 'openings', 'delivery', 'engineering', 'internal', 'external'];
  const controls = scope(project).switches;
  assert.deepEqual(Object.keys(controls).sort(), names.sort());
  for (const [id, {keys}] of Object.entries(controls)) {
    const next = structuredClone(project);
    for (const value of [false, true, false]) {
      setScopeSection(next, id, value);
      const expected = {...project.services};
      for (const key of keys) expected[key] = value;
      assert.deepEqual(next.services, expected, id);
      assert.equal(scope(next).sections[id].state, value ? 'on' : 'off', id);
    }
    assert.deepEqual(next.plan, project.plan);
    assert.deepEqual(next.settings, project.settings);
  }
});

test('partial choices survive simultaneous pauses, undo/redo and a saved project', () => {
  const project = createDefaultProject();
  setScopeService(project, 'windows', false);
  setScopeService(project, 'sipCeiling', false);
  setScopeService(project, 'engineeringHeating', true);
  setScopeService(project, 'engineeringElectric', true);
  let ws = createProjectWorkspace(project);
  const current = () => ws.tabs[0].history.present;
  for (const id of ['sip', 'engineering', 'openings']) {
    ws = projectWorkspaceReducer(ws, {type:'commit', update:p=>setScopeSection(p, id, false)});
    assert.equal(scope(current()).sections[id].state, 'off');
    ws = projectWorkspaceReducer(ws, {type:'undo'});
    assert.equal(scope(current()).sections[id].state, 'partial');
    ws = projectWorkspaceReducer(ws, {type:'redo'});
    assert.equal(scope(current()).sections[id].state, 'off');
  }
  assert.equal(current().services.sipSecondFloor, project.services.sipSecondFloor);
  const restored = migrateProject(JSON.parse(JSON.stringify(current())));
  for (const id of ['engineering', 'openings', 'sip']) setScopeSection(restored, id, true);
  assert.deepEqual(restored.services, project.services);
  assert.equal(restored.settings.pausedSections, undefined);
});

test('opening controls respect legacy gates and individual settings override a paused group', () => {
  const p = createDefaultProject();
  p.services.openings = false;
  setScopeService(p, 'windows', true);
  assert.equal(p.services.doors, false);
  setScopeSection(p, 'openings', false);
  assert.deepEqual(scope(p).switches.openings.resume, ['windows']);
  setScopeService(p, 'doors', true);
  assert.equal(p.settings.pausedSections, undefined);
  setScopeSection(p, 'openings', false);
  setScopeSection(p, 'openings', true);
  assert.equal(p.services.windows, false);
  assert.equal(p.services.doors, true);
});

test('only available services of the selected group can be restored', () => {
  const p = createDefaultProject();
  ensureProjectFloorCount(p, 2);
  setScopeSection(p, 'sip', false);
  assert.equal(p.services.sipSecondFloor, false);
  ensureProjectFloorCount(p, 1);
  p.settings.pausedSections = {sip:['sipFloor','sipSecondFloor','roof','windows','unknown']};
  const before = {...p.services};
  setScopeSection(p, 'sip', true);
  assert.deepEqual(p.services, {...before,sipFloor:true});
});

test('roof switch changes the actual estimate and restores the same priced lines', () => {
  const p = createDefaultProject();
  const before = calculateProject(p);
  assert.ok(before.sections.some(s=>s.key==='roof' && s.lines.length));
  setScopeSection(p, 'roof', false);
  const off = calculateProject(p);
  assert.ok(!off.sections.some(s=>s.key==='roof'));
  assert.ok(off.totals.total < before.totals.total);
  setScopeSection(p, 'roof', true);
  const after = calculateProject(p);
  assert.deepEqual(after.totals, before.totals);
  assert.deepEqual(after.lines, before.lines);
});
