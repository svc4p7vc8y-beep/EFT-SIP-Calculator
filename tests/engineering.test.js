import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';

function engineeringProject() {
  const project = createDefaultProject();
  project.services.engineeringElectric = true;
  project.services.engineeringPlumbing = true;
  project.services.engineeringSewerage = true;
  project.services.engineeringVentilation = true;
  project.settings.engineering.electricAuto = false;
  project.settings.engineering.waterAuto = false;
  project.settings.engineering.sewerAuto = false;
  project.settings.engineering.ventilationAuto = false;
  return project;
}

test('heating assembly includes every warm-floor layer and scales screed thickness', () => {
  const project = engineeringProject();
  project.services.engineeringHeating = true;
  project.settings.engineering.heatingAuto = false;
  project.settings.engineering.heatingArea = 100;
  project.settings.engineering.screedThicknessMm = 70;
  project.settings.engineering.heatingBoilerType = 'electric';
  project.settings.engineering.heatingBoilerPowerKw = 12;
  const result = calculateProject(project);
  const lines = result.sections.find(section => section.key === 'engineering').lines;
  for (const id of ['ENG-MAT-HEAT-WATERPROOFING', 'ENG-MAT-HEAT-MESH', 'ENG-MAT-HEAT-PEX16', 'ENG-MAT-HEAT-TIES', 'ENG-MAT-HEAT-SCREED-BASE', 'ENG-LAB-HEAT-SCREED-BASE', 'ENG-MAT-HEAT-BOILER-E12']) {
    assert.ok(lines.some(line => line.catalogId === id), id);
  }
  assert.equal(lines.find(line => line.catalogId === 'ENG-MAT-HEAT-SCREED-EXTRA').qty, 200);
  assert.match(result.engineering.warnings.join(' '), /гидравлическим расчётом/);
});

test('heating boiler selection supports gas and electric power ranges', () => {
  const project = engineeringProject();
  project.services.engineeringHeating = true;
  project.settings.engineering.heatingAuto = false;
  project.settings.engineering.heatingBoilerType = 'gas';
  let lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  assert.ok(lines.some(line => line.catalogId === 'ENG-MAT-HEAT-BOILER-GAS'));
  project.settings.engineering.heatingBoilerType = 'electric';
  project.settings.engineering.heatingBoilerPowerKw = 15;
  lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  assert.ok(lines.some(line => line.catalogId === 'ENG-MAT-HEAT-BOILER-E15'));
});

test('warm floor always includes screed and can be calculated without a boiler', () => {
  const project = engineeringProject();
  project.services.engineeringHeating = true;
  project.settings.engineering.heatingAuto = false;
  project.settings.engineering.heatingArea = 80;
  project.settings.engineering.heatingStage = 'rough';
  project.settings.engineering.heatingBoilerType = 'none';
  const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  assert.ok(lines.some(line => line.catalogId === 'ENG-MAT-HEAT-SCREED-BASE'));
  assert.ok(lines.some(line => line.catalogId === 'ENG-LAB-HEAT-SCREED-BASE'));
  assert.ok(!lines.some(line => line.catalogId?.includes('HEAT-BOILER')));
  assert.ok(!lines.some(line => line.catalogId === 'ENG-LAB-HEAT-COMMISSION'));
});

test('prefinish electrical work prepares socket points without supplying mechanisms', () => {
  const project = engineeringProject();
  project.settings.engineering.electricStage = 'prefinish';
  const result = calculateProject(project);
  const lines = result.sections.find(section => section.key === 'engineering').lines;
  assert.ok(lines.some(line => line.catalogId === 'MAT-135'));
  assert.ok(lines.some(line => line.catalogId === 'ENG-LAB-ELEC-PANEL'));
  assert.ok(!lines.some(line => line.catalogId === 'MAT-138'));
  assert.ok(!lines.some(line => line.catalogId === 'MAT-129'));
  assert.ok(!lines.some(line => line.catalogId === 'MAT-140'));
  assert.match(result.engineering.mode, /detailed/);
});

test('complete electrical work adds sockets switches lights and installation', () => {
  const project = engineeringProject();
  project.settings.engineering.electricStage = 'complete';
  const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  for (const id of ['MAT-138', 'MAT-129', 'MAT-140', 'LAB-079', 'ENG-LAB-ELEC-LIGHT']) {
    assert.ok(lines.some(line => line.catalogId === id), id);
  }
});

test('each well or septic ring is split into material and labor totaling exactly 10500 rubles', () => {
  const project = engineeringProject();
  project.settings.engineering.waterStage = 'prefinish';
  project.settings.engineering.wellRings = 7;
  project.settings.engineering.sewerStage = 'prefinish';
  project.settings.engineering.sewerSystem = 'rings';
  project.settings.engineering.septicRings = 4;
  const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  const materials = lines.filter(line => line.catalogId === 'ENG-MAT-WELL-RING');
  const labors = lines.filter(line => line.catalogId === 'ENG-LAB-WELL-RING');
  assert.deepEqual(materials.map(line => line.price), [5000, 5000]);
  assert.deepEqual(labors.map(line => line.price), [5500, 5500]);
  assert.equal(materials.reduce((sum, line) => sum + line.qty * line.price, 0) + labors.reduce((sum, line) => sum + line.qty * line.price, 0), (7 + 4) * 10500);
});

test('well water supply includes pump automation winter inlet and filtration', () => {
  const project = engineeringProject();
  project.settings.engineering.waterStage = 'prefinish';
  const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  for (const id of ['ENG-MAT-WELL-PUMP', 'ENG-MAT-WELL-AUTOMATION', 'ENG-MAT-PND32', 'ENG-MAT-WATER-INSULATION', 'ENG-MAT-WATER-HEAT-CABLE', 'ENG-MAT-WATER-FILTER']) {
    assert.ok(lines.some(line => line.catalogId === id), id);
  }
  assert.ok(!lines.some(line => line.catalogId === 'ENG-MAT-WATER-TERMINAL'));
});

test('ventilation offers budget valves, room recuperators and a compact supply unit', () => {
  const expected = {
    natural: 'ENG-MAT-VENT-KIV',
    decentralized: 'ENG-MAT-VENT-RECUP',
    supply: 'ENG-MAT-VENT-SUPPLY-UNIT',
  };
  for (const [solution, catalogId] of Object.entries(expected)) {
    const project = engineeringProject();
    project.settings.engineering.ventilationStage = 'complete';
    project.settings.engineering.ventilationSolution = solution;
    const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
    assert.ok(lines.some(line => line.catalogId === catalogId), `${solution}: ${catalogId}`);
  }
});

test('rough ventilation keeps routes and SIP sleeves but omits terminal devices', () => {
  const project = engineeringProject();
  project.settings.engineering.ventilationStage = 'rough';
  const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  assert.ok(lines.some(line => line.catalogId === 'ENG-MAT-VENT-SLEEVE'));
  assert.ok(lines.some(line => line.catalogId === 'MAT-166'));
  assert.ok(!lines.some(line => ['ENG-MAT-VENT-KIV', 'ENG-MAT-VENT-RECUP', 'ENG-MAT-VENT-SUPPLY-UNIT', 'MAT-168'].includes(line.catalogId)));
});

test('manual subsystem quantities override plan links without disconnecting other systems', () => {
  const project = engineeringProject();
  project.settings.engineering.cableRoute = 42;
  project.settings.engineering.waterPipe = 31;
  project.settings.engineering.ventDuct = 18;
  const result = calculateProject(project);
  assert.equal(result.engineering.settings.cableRoute, 42);
  assert.equal(result.engineering.settings.waterPipe, 31);
  assert.equal(result.engineering.settings.ventDuct, 18);
  assert.equal(project.settings.links.engineeringFromPlan, true);
});

test('active legacy engineering projects keep the old formula until explicitly upgraded', () => {
  const old = createDefaultProject();
  delete old.settings.engineering.assemblyVersion;
  old.appVersion = 116;
  old.services.engineeringElectric = true;
  old.services.engineeringPlumbing = false;
  old.services.engineeringSewerage = false;
  old.services.engineeringVentilation = false;
  const migrated = migrateProject(old);
  assert.equal(migrated.settings.engineering.assemblyVersion, 0);
  const lines = calculateProject(migrated).sections.find(section => section.key === 'engineering').lines;
  assert.equal(lines.length, 3);
  assert.ok(lines.every(line => !String(line.catalogId).startsWith('ENG-')));
});

test('new engineering catalog rows are priced and survive project migration', () => {
  const project = migrateProject(createDefaultProject());
  const engineeringRows = [...project.priceMat, ...project.priceLab].filter(item => item.id.startsWith('ENG-'));
  assert.ok(engineeringRows.length >= 40);
  assert.ok(engineeringRows.every(item => item.price > 0));
  project.settings.engineering.ventilationSolution = 'decentralized';
  const reopened = migrateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(reopened.settings.engineering.ventilationSolution, 'decentralized');
  assert.equal(reopened.settings.engineering.waterPoints, project.settings.engineering.waterPoints);
  assert.equal(reopened.settings.engineering.supplyDevices, project.settings.engineering.supplyDevices);
});

test('the full engineering assembly contains no zero-price rows that can block printing', () => {
  const project = engineeringProject();
  const lines = calculateProject(project).sections.find(section => section.key === 'engineering').lines;
  assert.ok(lines.length > 50);
  assert.deepEqual(lines.filter(line => !(line.price > 0)).map(line => line.name), []);
});

function waterProject() {
  const p = createDefaultProject();
  p.services.engineeringPlumbing = true;
  Object.assign(p.settings.engineering, { waterStage: 'rough', waterSource: 'central' });
  p.plan.rooms = [{id:'k', name:'Кухня', x:0, y:0, w:8, h:10}];
  return p;
}

function waterQuantities(p) {
  const c = calculateProject(p);
  const rows = c.sections.find(section => section.key === 'engineering')?.lines || [];
  const qty = id => rows.filter(line => line.catalogId === id).reduce((sum, line) => sum + line.qty, 0);
  return [qty('LAB-089'), qty('MAT-159'), qty('ENG-MAT-WATER-FITTINGS')];
}

test('rough water uses room area even if the global link masked it with the original 100 m', () => {
  const p = waterProject();
  p.settings.links.engineeringFromPlan = false;
  assert.deepEqual(waterQuantities(p), [28, 30.8, 5]);
  const reopened = migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(waterQuantities(reopened), [28, 30.8, 5]);
  reopened.settings.formulas.waterPipeMetersPerM2 = 0.4;
  assert.deepEqual(waterQuantities(reopened), [32, 35.2, 5]);
  reopened.plan.rooms = [];
  assert.deepEqual(waterQuantities(reopened), [0, 0, 5]);
});

test('manual lengths including zero survive a reload and the reserve never adds a spurious tenth', () => {
  const p = waterProject();
  p.settings.links.engineeringFromPlan = false;
  const s = p.settings.engineering;
  s.waterPipe = 31;
  assert.deepEqual(waterQuantities(migrateProject(p)), [31, 34.1, 5]);
  Object.assign(s, {waterAuto:false, waterPipe:100});
  assert.deepEqual(waterQuantities(migrateProject(p)), [100, 110, 5]);
  s.waterPipe = 100.01;
  assert.deepEqual(waterQuantities(p), [100.01, 110.1, 5]);
  s.waterPipe = 0;
  assert.deepEqual(waterQuantities(migrateProject(p)), [0, 0, 5]);
});

test('editing water points and switching readiness does not reset pipe length', () => {
  const p = waterProject();
  assert.deepEqual(waterQuantities(p), [28, 30.8, 3]);
  Object.assign(p.settings.engineering, {waterPointsAuto:false, waterPoints:7});
  for (const waterStage of ['rough', 'prefinish', 'complete']) {
    p.settings.engineering.waterStage = waterStage;
    assert.deepEqual(waterQuantities(p), [28, 30.8, 7]);
  }
  Object.assign(p.settings.engineering, {waterAuto:false, waterPipe:12, waterPointsAuto:true});
  assert.deepEqual(waterQuantities(migrateProject(p)), [12, 13.2, 3]);
  p.services.engineeringPlumbing = false;
  assert.deepEqual(waterQuantities(p), [0, 0, 0]);
});

test('explicit route mode uses water networks with vertical rises once, excluding unused floors and other systems', () => {
  const p = waterProject();
  const route = {floor:1, fromId:'a', toId:'b', auto:true, points:[], diameterMm:20, material:'Полипропилен PP-R'};
  p.placement = {
    items:[{id:'a',floor:1,x:1,y:1,height:0}, {id:'b',floor:1,x:3,y:2,height:1}],
    networks:{plumbing:[{...route,id:'cold',medium:'cold'},{...route,id:'hot',medium:'hot'},{...route,id:'other',floor:2}],heating:[route]},
  };
  assert.deepEqual(waterQuantities(p), [28, 30.8, 3]);
  p.settings.engineering.waterFromRoutes = true;
  assert.deepEqual(waterQuantities(p), [8, 8.8, 3]);
  p.placement.items[1].height = 2;
  assert.deepEqual(waterQuantities(p), [10, 11, 3]);
  p.placement.items.pop();
  assert.deepEqual(waterQuantities(p), [0, 0, 3]);
  assert.match(calculateProject(p).engineering.warnings.join(' '), /Длина не определена/);
});
