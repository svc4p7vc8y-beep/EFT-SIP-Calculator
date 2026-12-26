import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, createNewBlankProject, migrateProject } from '../src/react/state/project-model.js';

import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {generateAutoPileRows} from '../src/react/calculations/foundation-model.js';
import {foundationFootprint, needsBuildingFoundationDatum, syncFoundationDatum} from '../src/react/state/foundation-fit.js';
import {createProjectWorkspace, projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {drawHouseRectangle, projectDimensions} from '../src/react/state/house-dimensions.js';
import {resizeProjectHouse} from '../src/react/planner/geometry.js';
import {captureTemplate} from '../src/react/state/parameter-templates.js';

test('new project uses external dimensions for a closed editable perimeter and the first saved grid', () => {
  const current = createDefaultProject();
  current.priceMat[0].price = 12345;
  const originalRooms = current.plan.rooms.length;
  const created = createNewBlankProject(current, {
    projectName: '  Дом в Сосновке  ', customer: '  Иванов  ', address: '  Лесная улица  ',
    buildingType: 'Жилой дом', length: 12, width: 9,
  });
  assert.equal(created.meta.projectName, 'Дом в Сосновке');
  assert.equal(created.meta.customer, 'Иванов');
  assert.equal(created.meta.address, 'Лесная улица');
  assert.deepEqual([created.plan.house.w, created.plan.house.h], [12, 9]);
  assert.equal(created.plan.house.contourDefined, true);
  assert.deepEqual(created.plan.house.points, [{x:0,y:0},{x:12,y:0},{x:12,y:9},{x:0,y:9}]);
  assert.ok(created.plan.pileRows.length && created.plan.bindingLines.length);
  assert.equal(needsBuildingFoundationDatum(created), false);
  assert.equal(created.plan.showPiles, false);
  assert.equal(created.plan.showBinding, false);
  const estimate=calculateProject(created);
  assert.equal(estimate.metrics.floorArea,108);
  assert.equal(estimate.metrics.perimeter,42);
  const report=calculateProductionCutting(created,estimate);
  assert.ok(report.parts.length && !report.issues.some(i=>i.code==='CONTOUR'));
  assert.deepEqual(created.plan.rooms, []);
  assert.deepEqual(created.plan.openings, []);
  assert.equal(created.priceMat[0].price, 12345);
  assert.equal(current.plan.rooms.length, originalRooms);
  assert.equal(migrateProject(JSON.parse(JSON.stringify(created))).meta.projectName, 'Дом в Сосновке');
});

test('unknown dimensions leave a clean nominal drawing sheet', () => {
  const created = createNewBlankProject(createDefaultProject(), { projectName: 'Новый дом' });
  assert.equal(created.plan.house.contourDefined, false);
  assert.deepEqual([created.plan.house.w, created.plan.house.h], [10, 8]);
  assert.equal(needsBuildingFoundationDatum(created),false);
  assert.deepEqual(generateAutoPileRows(created.plan),[]);
  assert.equal(calculateProject(created).foundation.bindingLength,0);
  const prior=createNewBlankProject(created,{length:10,width:8});
  created.settings.piles=structuredClone(prior.settings.piles);
  syncFoundationDatum(prior,created);
  assert.deepEqual(created.plan.pileRows,[]);
  assert.deepEqual(created.plan.bindingLines,[]);
});

test('decimal dimensions survive reopening with axes inside the walls, including a nominal 10 × 8',()=>{
  const original=createNewBlankProject(createDefaultProject(),{length:'11,25',width:'8.5'});
  const next=migrateProject(JSON.parse(JSON.stringify(original)));
  const {outside,axes}=foundationFootprint(next);
  assert.deepEqual([outside.w,outside.h],[11.25,8.5]);
  assert.deepEqual([axes.x,axes.y,axes.x2,axes.y2],[.075,.075,11.175,8.425]);
  assert.equal(calculateProject(next).totals.total,calculateProject(original).totals.total);
  assert.equal(createNewBlankProject(original,{length:10,width:8}).plan.house.contourDefined,true);
  for(const pair of [['',6],[0,6],[2.99,6],[3,101],['8.333',7],['3м',5]])assert.ok(projectDimensions(...pair)?.error);
  assert.equal(projectDimensions('',null),null);
});

test('no pile grid when a new project template specifies a slab or excludes foundation',()=>{
  const source=createDefaultProject(),template=captureTemplate(source);
  for(const values of [{'piles.pileType':'slab'},{'services.foundation':false}]){
    const p=createNewBlankProject(source,{length:7,width:4,template:{...template,values}});
    assert.ok(p.plan.house.contourDefined);
    assert.deepEqual(p.plan.pileRows,[]);
    assert.deepEqual(p.plan.bindingLines,[]);
  }
});

test('explicit rectangle recovery and its grid undo together without changing existing shapes',()=>{
  const p=createNewBlankProject(createDefaultProject());
  p.plan.house={w:9,h:5,contourDefined:false};
  let state=createProjectWorkspace(p);
  const current=()=>state.tabs[0].history.present;
  const commit=update=>{state=projectWorkspaceReducer(state,{type:'commit',update})};
  commit(next=>{drawHouseRectangle(next.plan,next.plan.house);return next});
  assert.ok(current().plan.bindingLines.length>0);
  state=projectWorkspaceReducer(state,{type:'undo'});
  assert.equal(current().plan.house.contourDefined,false);
  assert.deepEqual(current().plan.pileRows,[]);
  state=projectWorkspaceReducer(state,{type:'redo'});
  assert.ok(current().plan.house.contourDefined && current().plan.pileRows.length>0);
  commit(next=>{resizeProjectHouse(next,10.5,6);return next});
  assert.deepEqual(current().plan.house.points[2],{x:10.5,y:6});
  assert.equal(current().plan.showBinding,false);
  assert.equal(foundationFootprint(current()).axes.x2,10.425);
  const plan=structuredClone(current().plan);
  assert.equal(drawHouseRectangle(plan,{w:8,h:8}),false);
  assert.deepEqual(plan,current().plan);
  for(const overlay of [{existingBuilding:{points:plan.house.points}},{attachment:{sharedEdges:[]}}]){
    const blank={...p.plan,...overlay};
    assert.equal(drawHouseRectangle(blank,{w:8,h:8}),false);
  }
});
