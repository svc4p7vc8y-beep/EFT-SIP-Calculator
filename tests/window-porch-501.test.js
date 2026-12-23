import test from 'node:test';
import assert from 'node:assert/strict';
import {strFromU8,unzipSync} from 'fflate';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createProjectWorkspace,projectWorkspaceReducer} from '../src/react/state/project-tabs.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {resolvePlan3DSelection} from '../src/react/calculations/plan-3d-selection.js';
import {showcaseModel} from '../src/react/export/showcase/model.js';
import {clientProposal} from '../src/react/export/showcase/proposal.js';
import {windowForReplacement,libraryProduct,libraryItems,selectedWindowCost} from '../src/react/state/window-library.js';
import {replaceWindowForOpening} from '../src/react/state/window-opening-link.js';
import {buildClientEstimate,clientEstimateMeta,clientLineDescription} from '../src/react/calculations/client-estimate.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';
import {buildCommercialScope} from '../src/react/calculations/commercial-scope.js';
import {createClientEstimateWorkbook,createEstimateWorkbook} from '../src/react/export/xlsx.js';
import {estimatePdfTitle} from '../src/react/export/estimate-pdf-title.js';

function porch(stairSide='left',sideOverhang=.3) {
  const p=createDefaultProject();
  p.services.terrace=true;
  p.plan.platforms=[{id:'p',kind:'porch',x:2,y:p.plan.house.h,w:2,h:1.5,include:true,
    steps:3,tread:.3,stairSide,stairWidth:1.2,
    roof:{mode:'cold',shape:'shed',postSection:'150x100',sideOverhang,frontOverhang:.3,inheritMainRoof:false}}];
  return migrateProject(p);
}

test('porch beams carry both end rafters, with the same extension in cutting and estimate',()=>{
  for(const overhang of [.3,0]){
    const p=porch('left',overhang),c=calculateProject(p),r=calculateProductionCutting(p,c);
    const roof=c.roof.terraceRoofs[0].result;
    const {ties,posts}=r.assembly.platforms[0];
    assert.deepEqual(posts.map(t=>t.a[0]).sort(),[2000,4000]);
    const length=2+overhang*2;
    assert.equal(roof.wallPlateLength,length);
    assert.equal(roof.tieLength,length);
    assert.equal(ties.length,2);
    for(const t of ties)assert.deepEqual([t.a[0],t.b[0]].sort(),[2000-overhang*1000,4000+overhang*1000]);
    const legs=r.assembly.rafters.filter(t=>t.faceId?.startsWith('КП-'));
    assert.ok(legs.length>=4);
    for(const leg of legs)assert.equal(leg.bearingContacts.length,2);
    const boards=c.lines.filter(l=>/^roof:platform-p-(wall-plate|outer-tie)/.test(l.id));
    assert.equal(boards.length,2);
    for(const b of boards)assert.ok(Math.abs(b.qty-length*.015)<1e-8);
  }
});

test('step surfaces follow stringers on each side and keep the same footprint and client UVs',()=>{
  for(const [side,u] of Object.entries({left:[-1,0,0],right:[1,0,0],top:[0,-1,0],bottom:[0,1,0]})){
    const p=porch(side),c=calculateProject(p),r=calculateProductionCutting(p,c);
    const steps=productionScene(r,p).panels.filter(t=>t.id.startsWith('platform:p:step:'));
    assert.equal(steps.length,3);
    for(const step of steps){
      const {origin,u:axis,v}=step.placement;
      assert.deepEqual(axis,u);
      assert.equal(step.materialKey,'deck');
      assert.deepEqual(step.shape[0].map(([a,b])=>[0,1].map(i=>origin[i]+a*axis[i]+b*v[i])),step.ring);
    }
    const mapped=showcaseModel(p,c).meshes.filter(m=>m[4]==='deck'&&Array.isArray(m[5]));
    assert.equal(mapped.length,3);
    for(const m of mapped)assert.deepEqual(m[5].slice(3,6),u);
  }
});

function windows(){
  const p=porch();
  const o={id:'win',type:'window',width:1.2,height:1.3,sillHeight:.85,x:1.2,y:p.plan.house.h-.087,orientation:'h',outer:true,includeInEstimate:true};
  p.plan.openings.push(o,{...o,x:5.7,id:'win:b'});
  return p;
}
function choose(p,design){
  const opening=p.plan.openings.find(o=>o.id==='win:b');
  const current=windowForReplacement(p,opening);
  return replaceWindowForOpening(p,libraryProduct(p,libraryItems.find(t=>t.id===design),current));
}
const cost=p=>selectedWindowCost(calculateProject(p),'win:b');

test('legacy selection is read-only, replacing preserves the opening, one binding, price and history',()=>{
  const p=windows(),o=p.plan.openings.find(o=>o.id==='win:b');
  const before=JSON.stringify(p);
  assert.equal(windowForReplacement(p,o).openingId,o.id);
  assert.equal(cost(p).installation,4680);
  assert.equal(JSON.stringify(p),before);
  let ws=createProjectWorkspace(p);
  const current=()=>ws.tabs[0].history.present;
  const act=type=>{ws=projectWorkspaceReducer(ws,{type,update:q=>choose(q,'fixed-small')});};
  act('commit');
  const first=cost(current());
  assert.equal(first.total,first.unit+4680);
  assert.notEqual(first.unit,cost(p).unit);
  act('undo');
  assert.equal(current().windowProducts.length,0);
  act('redo');
  const q=migrateProject(JSON.parse(JSON.stringify(current())));
  assert.deepEqual(cost(q),first);
  const id=q.windowProducts[0].id;
  q.windowProducts[0].quantity=2;
  choose(q,'two-opening');
  assert.equal(q.windowProducts.length,1);
  assert.equal(q.windowProducts[0].id,id);
  assert.equal(cost(q).total,2*(cost(q).unit+4680));
  const r=calculateProductionCutting(q,calculateProject(q));
  const hit=productionScene(r,q).panels.find(x=>x.id.startsWith('window:win:b:'));
  const selected=resolvePlan3DSelection(r,q,hit.id);
  for(const k of ['id','width','height','sillHeight','x','y'])assert.equal(selected.opening[k],o[k]);
  q.windowProducts[0].price={mode:'manual',amountRub:25555,source:'Проект',history:[]};
  assert.equal(cost(q).unit,25555);
  choose(q,'fixed-small');
  assert.equal(q.windowProducts[0].price.amountRub,25555);
  assert.equal(q.windowProducts[0].geometryPriceReview,true);
  assert.equal(cost(q).total,null);
  q.services.windows=false;
  assert.equal(cost(q).included,false);
});

test('internal purchasing instructions are hidden without dropping real services or spare parts',()=>{
  for(const name of ['Крепёж основания фасада (уточнить длину по узлу)','Дифавтомат 16 А (уточнить проектом)','Старт-сэндвич Ø115/200 · согласовать серию','Ворота (уточнить у поставщика)']){
    const row=clientLineDescription({name,qty:1,price:180});
    assert.doesNotMatch(row.name,/уточнить|согласовать/);
    assert.match(row.name,/ориентировочно|предварительно/);
    assert.equal(row.price*row.qty,180);
  }
  for(const name of ['Проверка герметичности трубопровода','Запасной комплект фильтров вентустановки','Монтаж парной по согласованному объёму']){
    assert.equal(clientLineDescription({name}).name,name);
  }
});

const privateText=/закуп|проверк|проверить|уточнить|Источник цены|SIP_[A-Z]|OPENING_FRAME|ЧастныйАдрес|ЧастноеИмя|СлужебноеПримечание|ЗакрытыйПрайс/iu;
test('customer formats omit procurement notes, staff tasks, private files and prices without losing charged lines',async()=>{
  const p=windows();
  p.meta.customer='ЧастноеИмя';p.meta.address='ЧастныйАдрес';
  p.estimateFiles=[{id:'f',name:'СлужебноеПримечание.pdf'}];
  p.priceMat.push({id:'secret',name:'ЗакрытыйПрайс',price:456});
  const c=calculateProject(p);
  c.sections[0].lines[0].source='СлужебноеПримечание';
  c.sections[0].lines[0].name+=' · предварительно, уточнить стыки (2)';
  const manager=buildEstimateParameters(p,c,{}, {internal:true});
  assert.match(JSON.stringify(manager),/Закупка обвязки/);
  const before=JSON.stringify(c.sections);
  for (const opts of [{compactAccessories:false},{maximumCompact:true},{superCompact:true},{excludedEstimateLayers:['roof|test']}]){
    const client=buildClientEstimate(c,opts);
    const scope=buildCommercialScope(p,c,opts,client);
    assert.ok(Math.abs(client.totals.total-c.totals.total)<.001);
    const rows=[...client.sections.flatMap(s=>s.lines),...client.compactLines];
    assert.doesNotMatch(JSON.stringify([scope,rows.map(l=>[l.name,l.estimateGroup]),buildEstimateParameters(p,c,opts)]),privateText);
  }
  const {sections,specs}=clientProposal(p,c,{prices:false});
  assert.doesNotMatch(JSON.stringify([sections,specs]),privateText);
  assert.doesNotMatch(estimatePdfTitle(clientEstimateMeta(p)),privateText);
  const unzip=async blob=>unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const files=await unzip(createClientEstimateWorkbook(p,c));
  assert.deepEqual(Object.keys(files).filter(k=>/sheet\d+\.xml$/.test(k)),['xl/worksheets/sheet1.xml']);
  const xml=strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.doesNotMatch(xml,privateText);
  assert.match(xml,/ИТОГО ПО СМЕТЕ/);
  assert.match(xml,/справочно/);
  assert.equal(before,JSON.stringify(c.sections));
  const staff=await unzip(createEstimateWorkbook(p,c));
  assert.match(strFromU8(staff['xl/worksheets/sheet2.xml']),/ЗакрытыйПрайс/);
  p.settings.print.includeCustomer=true;
  assert.match(estimatePdfTitle(clientEstimateMeta(p)),/ЧастноеИмя/);
  const personal=await unzip(createClientEstimateWorkbook(p,c));
  assert.match(strFromU8(personal['xl/worksheets/sheet1.xml']),/ЧастныйАдрес/);
});
