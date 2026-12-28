import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,createNewBlankProject,migrateProject} from '../src/react/state/project-model.js';
import {captureTemplate,parseTemplate,templateDiff,applyParameterTemplate,templateFields} from '../src/react/state/parameter-templates.js';
import {readLibrary,saveTemplate,removeTemplate} from '../src/react/storage/parameter-library.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';

test('template round-trip, project isolation, selective changes and price preview',()=>{
  const source=createDefaultProject();
  source.settings.roof.covering='profile-st15';
  source.settings.roof.ridgeLength=129;
  source.settings.delivery.perKm=217;
  source.settings.external.wallFinishes={other:{color:'red'}};
  source.settings.engineering.externalSewerLength=65;
  source.meta.customer='private customer';
  const snapshot=captureTemplate(source,'СТ-15');
  assert.equal(Object.keys(snapshot.values).length,templateFields.length);
  assert.doesNotMatch(JSON.stringify(snapshot),/customer|perKm|ridgeLength|externalSewerLength|wallFinishes/);
  const target=createDefaultProject();
  target.meta.buildingType='Баня';
  target.settings.delivery.perKm=98;
  target.settings.roof.ridgeLength=6;
  target.settings.engineering.externalSewerLength=9;
  const before=structuredClone(target);
  const imported=parseTemplate(JSON.parse(JSON.stringify(snapshot)));
  const diff=templateDiff(target,imported);
  assert.deepEqual(diff.flatMap(g=>g.fields.map(f=>f.path)),['roof.covering']);
  assert.deepEqual(target,before);
  const preview=calculateProject(applyParameterTemplate(structuredClone(target),imported)).totals.total;
  applyParameterTemplate(target,imported);
  assert.equal(calculateProject(target).totals.total,preview);
  before.settings.roof.covering='profile-st15';
  before.settings.roof.lathStepCovering='profile-st15';
  before.settings.roof.lathStep=.2;
  assert.deepEqual(target,before);
  assert.deepEqual(templateDiff(target,imported),[]);
});

test('scoped edit keeps independent openings, panel overrides, old profiles and history',()=>{
  const project=createDefaultProject();
  project.services.openings=false;
  project.estimateOverrides=[{lineId:'sip:panel-floor',price:123}];
  const snapshot=captureTemplate(project);
  snapshot.values={'services.windows':true,'sip.floorThickness':'174','sip.ceilingThickness':'124'};
  const lines=[{id:'sip:panel-floor',catalogId:'old-panel'}];
  let state=createProjectWorkspace(project);
  const step=type=>{state=projectWorkspaceReducer(state,{type,tabId:state.activeId,update:p=>applyParameterTemplate(p,snapshot,lines)})};
  const get=()=>state.tabs[0].history.present;
  step('commit');
  assert.equal(get().services.doors,false);
  assert.equal(get().services.windows,true);
  assert.equal(get().estimateOverrides[0].catalogId,'old-panel');
  assert.equal(get().settings.roof.sipPanelThickness,'224');
  step('undo');assert.equal(get().settings.sip.floorThickness,'224');
  step('redo');
  const next=migrateProject(JSON.parse(JSON.stringify(get())));
  assert.equal(next.settings.sip.floorThickness,'174');
  assert.equal(next.settings.sip.ceilingThickness,'124');
  assert.equal(next.settings.roof.sipPanelThickness,'224');
  assert.deepEqual(next.settings.residentialStandards,project.settings.residentialStandards);
});

test('blank project uses requested dimensions and chosen settings only',()=>{
  const current=createDefaultProject();
  const t=captureTemplate(current);
  t.values={'sip.wallThickness':'224','sip.partitionFrameSection':'45x145','terrace.deckBoard':'none','services.engineeringElectric':true};
  const next=createNewBlankProject(current,{length:11,width:6,buildingType:'Хозяйственная постройка'});
  applyParameterTemplate(next,t);
  assert.equal(next.plan.house.w,11);
  assert.equal(next.plan.house.h,6);
  assert.equal(next.plan.wallThickness,.224);
  assert.equal(next.plan.partitionThickness,.145);
  assert.equal(next.plan.rooms.length,0);
  assert.equal(next.meta.buildingType,'Хозяйственная постройка');
  assert.equal(next.settings.terrace.deckBoard,'none');
  assert.equal(next.services.engineeringElectric,true);
  assert.equal(current.settings.terrace.deckBoard,'45x145');
});

test('strict import and per-user library prevent project data transfer and unintended overwrite',()=>{
  const p=createDefaultProject(),t=captureTemplate(p,'Каркас');
  for(const values of [{},{'services.roof':'false'},{'sip.wallThickness':'1'},{'delivery.perKm':100},{'piles.blocksPerSupport':0},JSON.parse('{"__proto__":{}}')])
    assert.throws(()=>applyParameterTemplate(p,{...t,values}));
  const map=new Map();
  const store={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const saved=saveTemplate('1',t,store);
  assert.equal(readLibrary('2',store).length,0);
  assert.deepEqual(readLibrary('1',store),[saved]);
  assert.throws(()=>saveTemplate('1',t,store));
  assert.throws(()=>saveTemplate('1',{...saved,updated:1},store));
  const copy=saveTemplate('2',parseTemplate(saved),store);
  assert.notEqual(copy.id,saved.id);
  removeTemplate('1',saved.id,store);
  assert.equal(readLibrary('1',store).length,0);
  assert.equal(readLibrary('2',store)[0].name,t.name);
});
