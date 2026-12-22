import test from 'node:test';
import {roofAt} from '../src/react/calculations/roof-project.js';
import {showcaseModel} from '../src/react/export/showcase/model.js';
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
const items=p=>calculateProject(p).lines.filter(l=>l.id.startsWith('foundation:inside-')&&/-(stone|xps|mesh)$/.test(l.id));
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

test('mesh labour follows net layers and delivery is independently priced per trip',()=>{
  const p=garage();
  p.services.delivery=false;
  p.sharedPriceCatalog={source:'server',revision:2};
  const get=project=>calculateProject(project).lines.filter(l=>['foundation:inside-mesh-work','foundation:inside-stone-delivery'].includes(l.id))
    .map(l=>[l.kind,l.catalogId,l.qty,l.price]);
  assert.deepEqual(get(p),[['labor','LAB-INSIDE-MESH',48.9,360],['material','MAT-091',1,7000]]);
  const before=JSON.stringify([p.priceMat,p.priceLab]);
  const settings=p.settings.insideSlab;
  Object.assign(settings,{meshLayers:2,meshWorkPrice:250,meshOverlapMm:200,meshCardsManual:22,stoneDeliveryPrice:4500,stoneTrips:2});
  const expected=[['labor','LAB-INSIDE-MESH',97.8,250],['material','MAT-091',2,4500]];
  assert.deepEqual(get(p),expected);
  assert.deepEqual(get(migrateProject(JSON.parse(JSON.stringify(p)))),expected);
  assert.deepEqual(get(projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(createPlanTransfer(p))))),expected);
  assert.equal(JSON.stringify([p.priceMat,p.priceLab]),before);
  Object.assign(settings,{meshWorkEnabled:false,stoneDeliveryEnabled:false});
  assert.deepEqual(get(p),[]);
  assert.equal(items(p).length,3);
  Object.assign(settings,{meshWorkEnabled:true,stoneDeliveryEnabled:true,meshEnabled:false,stoneThicknessMm:0});
  assert.deepEqual(get(p),[]);
  Object.assign(settings,{meshEnabled:true,stoneThicknessMm:100,enabled:false});
  assert.deepEqual(get(p),[]);
});
function fiveFaceProject(){
  const p=createDefaultProject();
  Object.assign(p.services,{externalFinish:true,roof:true,terrace:true});
  Object.assign(p.settings.external,{soffitEnabled:true,soffitType:'wood',soffitAlongRafters:false});
  Object.assign(p.settings.roof,{shape:'gable',ridgeAxis:'x',ridgeHeight:1.8,gableOverhang:.5,eaveOverhang:.5});
  const points=[[0,9.74],[18.25,9.74],[18.25,2.9],[13.5,2.9],[13.5,0],[8,0],[8,1.4],[0,1.4]].map(([x,y])=>({x,y}));
  const platforms=[[13.5,0,4.75,2.9],[0,0,8,1.4],[-.8,0,.8,9.74]].map(([x,y,w,h],i)=>({
    id:'test-'+i,x,y,w,h,kind:'terrace',roof:{mode:'shared',shape:'continuation',inheritMainRoof:true}}));
  Object.assign(p.plan,{house:{w:18.25,h:9.74,contourDefined:true,points},wallHeight:2.8,rooms:[],walls:[],openings:[],platforms});
  return p;
}
test('shared five-face roof: six inclined verge strips, eaves and three covered recesses, no duplicated area',()=>{
  const p=fiveFaceProject();
  const c=calculateProject(p),layout=c.exterior.auto.soffitLayout;
  assert.deepEqual([layout.overhang,layout.terraces,layout.projection,layout.area],[29.79,32.767,62.557,63.831]);
  assert.equal(c.lines.find(l=>l.id==='external:soffit-work').qty,layout.area);
  const scene=productionScene(calculateProductionCutting(p,c),p,{includeFinishes:true});
  const panels=scene.panels.filter(f=>f.layer==='soffit');
  assert.equal(panels.filter(f=>f.placement.normal[2]<.999).length,6);
  assert.ok(panels.every(f=>f.materialKey==='wood'&&f.estimateIds.includes('external:soffit-wood')));
  delete p.settings.external.soffitAlongRafters;
  const updated=calculateProject(p);
  const pitched=updated.exterior.auto.soffitLayout;
  assert.deepEqual([pitched.projection,pitched.area,pitched.trim,pitched.level.length],[62.557,67.066,122.525,0]);
  const report=calculateProductionCutting(p,updated);
  const parts=productionScene(report,p,{includeFinishes:true}).panels.filter(f=>f.layer==='soffit');
  assert.equal(parts.length,5);
  for(const face of report.assembly.roofModel.faces.filter(f=>f.group==='main')){
    const panel=parts.find(f=>f.id.startsWith('finish:'+face.id+':'));
    assert.deepEqual(panel.placement.normal,face.normal);
    assert.ok(panel.placement.origin[2]<face.origin[2]);
  }
  assert.equal(updated.lines.find(l=>l.id==='external:soffit-work').qty,67.066);
  p.settings.external.soffitTerraces=false;
  assert.equal(calculateProject(p).exterior.soffitArea,31.064);
  Object.assign(p.settings.external,{soffitAuto:false,soffitArea:11,soffitTrimLength:22});
  assert.equal(calculateProject(p).exterior.soffitArea,11);
});

test('gable trim stays below rafters and construction films are only in the working model',()=>{
  const p=fiveFaceProject();
  Object.assign(p.settings.external,{cladding:'bitumen',insulationEnabled:true,windEnabled:true,trimsEnabled:true});
  p.settings.roof.rafterSection='50x150';
  p.services.sipCeiling=false;
  p.plan.rooms=[{id:'room',x:1,y:3,w:5,h:5,ceilingMode:'open-rafter'}];
  const c=calculateProject(p),report=calculateProductionCutting(p,c);
  const {panels}=productionScene(report,p,{includeFinishes:true,includeGableSamples:true});
  for(const layer of ['roofMembrane','windBarrier','vaporBarrier','roofCover']){
    assert.ok(panels.some(f=>f.layer===layer),layer);
  }
  const trims=panels.filter(f=>f.id.includes(':rake:'));
  assert.ok(trims.some(f=>f.id.endsWith(':lip')));
  for(const trim of trims){
    const {origin,u,v}=trim.placement;
    const offsets=trim.shape[0].flatMap(([a,b])=>{
      const [x,y,z]=origin.map((n,i)=>n+a*u[i]+b*v[i]);
      return roofAt(report.assembly.roofModel,x,y).map(hit=>(z-hit.z)*hit.face.normal[2]);
    });
    assert.ok(offsets.length && Math.max(...offsets)<=-75,trim.id);
  }
  const {meshes}=showcaseModel(p,c);
  assert.ok(!meshes.some(m=>['vapor','wind'].includes(m[4])));
  const gables=meshes.filter(m=>m[5]==='gable');
  assert.ok(gables.length && gables.every(m=>m[1]&1));
  assert.ok(meshes.some(m=>!(m[1]&1)&&m[4]==='bitumen'));
});
