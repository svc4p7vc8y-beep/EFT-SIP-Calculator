import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {meshTakeoff} from '../src/react/calculations/inside-slab.js';

function garage(){
  const p=createDefaultProject();
  Object.assign(p.services,{foundation:true,sipFloor:false});
  Object.assign(p.plan,{house:{w:9,h:6,contourDefined:true},wallThickness:.174,rooms:[],walls:[],platforms:[],openings:[],bindingLines:[]});
  Object.assign(p.settings.insideSlab,{enabled:true,stoneThicknessMm:100,xpsEnabled:true});
  return p;
}
const items=p=>calculateProject(p).lines.filter(l=>l.id.startsWith('foundation:inside-')&&/stone|xps|mesh/.test(l.id));
test('garage slab purchases use exclusive delivery units, two supplier thicknesses and whole cards',()=>{
  const p=garage();
  assert.deepEqual(items(p).map(l=>[l.qty,l.price,l.unit]),[[5.624,2520,'м3'],[48.99,1255.07,'м2'],[9,1290,'шт']]);
  Object.assign(p.settings.insideSlab,{stonePacking:'bag',xpsThicknessMm:50,meshOverlapMm:200,meshLayers:2});
  const restored=projectFromPlanFile(p,JSON.parse(JSON.stringify(createPlanTransfer(p))));
  assert.deepEqual(items(restored).map(l=>[l.qty,l.price]),[[282,350],[48.99,617.39],[20,1290]]);
  restored.settings.insideSlab.meshCardsManual=21;
  assert.equal(items(restored).at(-1).qty,21);
  Object.assign(restored.settings.insideSlab,{meshEnabled:false,xpsEnabled:false,stoneThicknessMm:0});
  assert.equal(items(restored).length,0);
});
test('existing enabled slab stays opt-in, edited rate survives migration and mesh can be undone',()=>{
  const p=garage();
  delete p.settings.insideSlab.meshEnabled;
  p.priceMat.find(r=>r.id==='MAT-FOUNDATION-STONE').price=3333;
  const old=migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(items(old).map(l=>l.price),[3333,1255.07]);
  let state=createProjectWorkspace(old);
  for(const [type,count] of [['commit',3],['undo',2],['redo',3]]){
    state=projectWorkspaceReducer(state,{tabId:'initial',type,update:n=>{n.settings.insideSlab.meshEnabled=true;return n;}});
    assert.equal(items(state.tabs[0].history.present).length,count);
  }
  assert.equal(meshTakeoff([[[[0,0],[6,0],[6,2],[3,2],[3,4],[0,4],[0,0]]]],{meshEnabled:true,meshOverlapMm:0,meshLayers:1}).meshCards,3);
});

test('shared five-face roof: six inclined verge strips, eaves and three covered recesses, no duplicated area',()=>{
  const p=createDefaultProject();
  Object.assign(p.services,{externalFinish:true,roof:true,terrace:true});
  Object.assign(p.settings.external,{soffitEnabled:true,soffitType:'wood'});
  Object.assign(p.settings.roof,{shape:'gable',ridgeAxis:'x',ridgeHeight:1.8,gableOverhang:.5,eaveOverhang:.5});
  const points=[[0,9.74],[18.25,9.74],[18.25,2.9],[13.5,2.9],[13.5,0],[8,0],[8,1.4],[0,1.4]].map(([x,y])=>({x,y}));
  const platforms=[[13.5,0,4.75,2.9],[0,0,8,1.4],[-.8,0,.8,9.74]].map(([x,y,w,h],i)=>({
    id:'test-'+i,x,y,w,h,kind:'terrace',roof:{mode:'shared',shape:'continuation',inheritMainRoof:true}}));
  Object.assign(p.plan,{house:{w:18.25,h:9.74,contourDefined:true,points},wallHeight:2.8,rooms:[],walls:[],openings:[],platforms});
  const c=calculateProject(p),layout=c.exterior.auto.soffitLayout;
  assert.deepEqual([layout.overhang,layout.terraces,layout.projection,layout.area],[29.79,32.767,62.557,63.831]);
  assert.equal(c.lines.find(l=>l.id==='external:soffit-work').qty,layout.area);
  const scene=productionScene(calculateProductionCutting(p,c),p,{includeFinishes:true});
  const panels=scene.panels.filter(f=>f.layer==='soffit');
  assert.equal(panels.filter(f=>f.placement.normal[2]<.999).length,6);
  assert.ok(panels.every(f=>f.materialKey==='wood'&&f.estimateIds.includes('external:soffit-wood')));
  p.settings.external.soffitTerraces=false;
  assert.equal(calculateProject(p).exterior.soffitArea,31.064);
  Object.assign(p.settings.external,{soffitAuto:false,soffitArea:11,soffitTrimLength:22});
  assert.equal(calculateProject(p).exterior.soffitArea,11);
});
