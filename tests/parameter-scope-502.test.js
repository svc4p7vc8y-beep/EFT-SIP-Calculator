import test from 'node:test';
import assert from 'node:assert/strict';
import { parameterScope } from '../src/react/state/parameter-scope.js';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';
import { createProjectWorkspace, projectWorkspaceReducer } from '../src/react/state/project-tabs.js';

test('SIP tile counts only floors in the current calculation', () => {
  const services = Object.freeze({sipFloor:true, sipWalls:true, sipCeiling:true, sipSecondFloor:false});
  const first = parameterScope(services, 1);
  assert.equal(first.total, 17);
  assert.deepEqual(first.sections.sip, {state:'on', included:3, total:3, excluded:[]});
  const second = parameterScope(services, 2);
  assert.equal(second.total, 18);
  assert.equal(second.sections.sip.state, 'partial');
  assert.equal(second.sections.sip.included, 3);
  assert.equal(second.sections.sip.total, 4);
  assert.equal(parameterScope({sipSecondFloor:true}, 1).sections.sip.state, 'off');
});

test('legacy combined openings and individual switches drive the same tile', () => {
  const tile = services => parameterScope(services, 1).sections.openings;
  assert.equal(tile({openings:false}).state, 'off');
  assert.equal(tile({openings:true}).state, 'on');
  assert.equal(tile({windows:false, doors:false}).state, 'off');
  assert.deepEqual(tile({windows:false, doors:true}), {state:'partial', included:1, total:2, excluded:['Окна']});
});

test('each checklist switch changes the associated tile and included count', () => {
  const { groups } = parameterScope({}, 2);
  const items = groups.flatMap(([, entries]) => entries);
  const off = Object.fromEntries(items.map(([key]) => [key, false]));
  assert.equal(parameterScope(off, 2).included, 0);
  for (const [key, , id] of items) {
    const { included, sections } = parameterScope({...off, [key]:true}, 2);
    assert.equal(included, 1, key);
    assert.equal(sections[id].included, 1, key);
    assert.equal(sections[id].state, sections[id].total > 1 ? 'partial' : 'on', key);
  }
});

test('tile state survives undo, redo and project file round-trip', () => {
  const project = createDefaultProject();
  project.services.roof = true;
  let workspace = createProjectWorkspace(project);
  const current = () => workspace.tabs[0].history.present;
  const state = p => parameterScope(p.services, 1).sections.roof.state;
  workspace = projectWorkspaceReducer(workspace, {type:'commit', update:next => {
    next.services.roof = false;
    return next;
  }});
  assert.equal(state(current()), 'off');
  workspace = projectWorkspaceReducer(workspace, {type:'undo'});
  assert.equal(state(current()), 'on');
  workspace = projectWorkspaceReducer(workspace, {type:'redo'});
  assert.equal(state(current()), 'off');
  assert.equal(state(migrateProject(JSON.parse(JSON.stringify(current())))), 'off');
});
