import test from 'node:test';
import { Script } from 'node:vm';
import { panelMaterialKey } from '../src/react/screens/surface-key.js';
import { surfaceSizes } from '../src/react/screens/surface-patterns.js';
import { calculateProductionCutting } from '../src/react/calculations/production-cutting.js';
import { productionScene } from '../src/react/calculations/production-scene.js';
import { finishScene, MATERIAL_LABELS } from '../src/react/calculations/finish-scene.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDefaultProject, createUpperFloorPlan } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { adjustedEstimateCalculation } from '../src/react/calculations/price-adjustments.js';
import { buildClientEstimate } from '../src/react/calculations/client-estimate.js';
import { clientProposal, clientHtml, clientModelUpdate } from '../src/react/export/showcase/proposal.js';

const source = name => readFileSync(new URL('../src/react/export/showcase/'+name, import.meta.url), 'utf8');

test('Торец панели имеет развёртку по толщине и не перекрывает доску',()=>{
  const script=source('viewer.js').split('function makeRenderer(')[0];
  const {surfaceUV,panelEdge}=new Script(script+'\n;({surfaceUV,panelEdge})').runInNewContext({});
  assert.equal(panelEdge('osb',12,0,3,12),true);
  assert.equal(panelEdge('csp',12,0,3,12),true);
  assert.equal(panelEdge('osb',12,0,3,6),false);
  assert.equal(panelEdge('timber',12,0,3,12),false);
  const end={nx:1,ny:0,nz:0,finish:'osb',edge:true,panel:{uv:[0,0,0,1,0,0,0,1,0]}};
  assert.notDeepEqual(surfaceUV(end,100,10,0),surfaceUV(end,100,10,224));
  const stud={...end,finish:'timber',grain:[1,0,0]};
  assert.notDeepEqual(surfaceUV(stud,100,10,0),surfaceUV(stud,100,10,224));
});

test('Холодный фронтон закрывает ОСБ из сметы, примерка не заменяет комплектацию',()=>{
  const p=createDefaultProject();
  p.services.externalFinish=false;
  const c=calculateProject(p),report=calculateProductionCutting(p,c);
  const scene=productionScene(report,p,{includeFinishes:true});
  const cladding=scene.panels.filter(item=>item.layer==='gables'&&item.materialKey==='osb');
  assert.equal(cladding.length,2);
  assert.ok(cladding.every(item=>item.thickness===12&&item.estimateIds.includes('roof:roof-osb')));
  assert.ok(!scene.panels.some(item=>item.sampleOnly));
  const {meshes,facade}=clientProposal(p,c,{prices:false}).model;
  assert.deepEqual(facade,[]);
  assert.equal(meshes.filter(m=>m[1]===7&&m[5]==='gable').length,2);
  assert.equal(meshes.filter(m=>m[0]==='wood'&&m[4]==='osb'&&m[1]===3).length,2);
  const reduced={...report,visualEstimate:{...report.visualEstimate,lines:report.visualEstimate.lines.filter(row=>row.id!=='roof:roof-osb')}};
  assert.ok(!productionScene(reduced,p,{includeFinishes:true}).panels.some(item=>item.id.startsWith('finish:sheathing:')));
});

test('Вырез под окно совпадает для зашивки и примерки. Внутренние и SIP-фронтоны не получают лишнюю ОСБ',()=>{
  const geometry=[[[[0,0],[3000,0],[1500,2000],[0,0]],[[1200,400],[1500,900],[1800,400],[1200,400]]]];
  const surfaces=['cold','sip','inner'].map(id=>({id,frameOnly:id!=='sip',geometry,width:3000,height:2000,thickness:174}));
  const placements=new Map(surfaces.map(s=>[s.id,{layer:'gables',origin:[0,0,0],u:[1,0,0],v:[0,0,1],normal:[0,1,0]}]));
  const links=surfaces.map(gable=>({gable,wall:{exterior:gable.id!=='inner'}}));
  const beams=[{roofMemberKind:'hanging-riegel',profile:'25×150',a:[500,87,1100],b:[2500,87,1100]}];
  const p=createDefaultProject();
  const report={surfaces,settings:{showPlatforms:false},assembly:{},visualEstimate:{lines:[{id:'roof:roof-osb',qty:5}]}};
  const items=finishScene(report,p,placements,{links,beams,includeGableSamples:true});
  const skins=items.filter(item=>item.materialKey==='osb'||item.sampleOnly);
  assert.equal(skins.length,3);
  assert.ok(skins.every(item=>item.shape===geometry[0]&&!item.id.includes('inner')));
  const board=skins.find(item=>!item.sampleOnly);
  assert.ok(board.id.includes('cold')&&board.placement.origin[1]+6>99.5);
});

test('Шапка автономной презентации содержит встроенный логотип и публичные контакты ЭФТ',()=>{
  const logo='data:image/webp;base64,'+readFileSync(new URL('../public/site-assets/eft-logo.webp',import.meta.url)).toString('base64');
  const html=clientHtml({},source('template.html'),'',{logo});
  assert.ok(html.includes('src="'+logo+'"'));
  assert.ok(html.includes('href="tel:+74957459911"')&&html.includes('href="tel:+79015232311"'));
  assert.match(html,/Наро-Фоминск, площадь Свободы, 10/);
});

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
    for (const [material,flags,points,indices,key,zone] of data.model.meshes) {
      if(flags===7)assert.deepEqual([material,key,zone],['wall','','gable']);
      else assert.ok(flags >= 0 && flags <= 3);
      assert.equal(points.length % 3, 0);
      assert.equal(indices.length % 3, 0);
      assert.ok(points.every(Number.isFinite));
      assert.ok(indices.every(i => Number.isInteger(i) && i >= 0 && i < points.length/3));
    }
  }
  assert.ok(totals[0] > totals[1]);
});

test('Обновление по ссылке передаёт только текущую модель и проверяет номер проекта',()=>{
  const project=createDefaultProject();
  project.meta.projectNum=' 001 ';
  project.meta.customer='PRIVATE_MARKER';
  const link={number:'001',id:'selected',prices:true,revision:'a'.repeat(64),token:'PRIVATE_MARKER'};
  const c=calculateProject(project);
  const update=clientModelUpdate(project,c,link);
  assert.deepEqual(update,{number:'001',id:'selected',revision:link.revision,model:clientProposal(project,c,{prices:false}).model});
  assert.doesNotMatch(JSON.stringify(update),/PRIVATE_MARKER|"total"|"sections"|"floors"/);
  assert.throws(()=>clientModelUpdate(project,c,{...link,number:'002'}),/номер/);
  assert.throws(()=>clientModelUpdate(project,c,{...link,revision:null}),/список/);
  project.plan.house.contourDefined=false;
  assert.throws(()=>clientModelUpdate(project,c,link),/контур/);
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
  const landscapes = ['village','forest','lake'].map(place =>
    ['spring','summer','autumn','winter'].map(season => asData('landscapes/'+place+'-'+season+'.webp'))
  );
  const timber = asData('cedar.webp');
  const template = source('template.html');
  const atlas = asData('../../screens/surface-atlas.webp');
  const patterns = source('../../screens/surface-patterns.js');
  const html = clientHtml({}, template, source('gpu.js')+'\n'+source('viewer.js'), {landscapes, cedar:timber, atlas, patterns});
  assert.ok(html.includes('data-src="'+atlas+'"'));
  assert.doesNotThrow(() => new Script(html.split('<script>')[1].split('</script>')[0]));
  assert.deepEqual(JSON.parse(html.split('id="landscapes">')[1].split('</script>')[0]),landscapes);
  assert.equal(new Set(landscapes.flat()).size,12);
  assert.ok(html.includes('data-src="'+timber+'"'));
  assert.equal((html.match(/data:image\/webp;base64,/g)||[]).length, 14);
  const unsafe = clientHtml({}, template, '', {landscapes:[['https://example.org/photo.webp']], cedar:'" onload="alert(1)'});
  assert.doesNotMatch(unsafe, /example\.org|onload=|\/\*(?:CEDAR|LANDSCAPES|ATLAS|PATTERNS)\*\//);
});

test('Время суток меняет свет и не изменяет исходные пиксели пейзажа',()=>{
  const script=source('viewer.js').split('function makeRenderer(')[0];
  const illuminate=new Script(script+'\n;illuminate').runInNewContext({});
  const sourceTexture={width:80,height:45,pixels:new Uint8ClampedArray(80*45*4).fill(150)};
  const original=sourceTexture.pixels.slice();
  for(let place=0;place<3;place++)for(let season=0;season<4;season++){
    const shots=[0,1,2,3].map(hour=>illuminate(sourceTexture,place,season,hour));
    assert.equal(new Set(shots.map(frame=>frame.pixels[0])).size,4);
    assert.equal(new Set(shots.map(frame=>frame.light.sun[0])).size,4);
    assert.deepEqual(shots[1].pixels,original);
    assert.ok(shots[3].light.glow>shots[2].light.glow);
    assert.deepEqual(sourceTexture.pixels,original);
  }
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
