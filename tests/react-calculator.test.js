import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { calculateAdjustedPrice } from '../src/react/calculations/price-adjustments.js';
import { buildCommercialScope } from '../src/react/calculations/commercial-scope.js';
import { buildClientEstimate } from '../src/react/calculations/client-estimate.js';
import { bindingLinesFromPileRows, calculateFoundation, generateAutoPileRows } from '../src/react/calculations/foundation-model.js';
import { createBlankPlan, createDefaultProject, createProjectWithCurrentPrices, ensureProjectFloorCount, migrateProject } from '../src/react/state/project-model.js';
import { verifyPricePasscode } from '../src/react/security/price-access.js';
import { fitFloorOpening, moveConnectedWall, resizeProjectHouse } from '../src/react/planner/geometry.js';
import { releasePlanLinkedQuantityOverrides } from '../src/react/state/estimate-edits.js';
import { resolveRoofAxes } from '../src/calculations/roof-orientation.js';
import { calculationFlowRows } from '../src/react/calculations/calculation-links.js';
import { calculateFramePartitionAssembly } from '../src/react/calculations/sip-joinery.js';
import { SIP_GUIDE_ENTRIES } from '../src/react/data/sip-guide.js';
import { roofControlVisibility } from '../src/react/calculations/roof-control-visibility.js';
import { calculateConstructionNodes } from '../src/react/calculations/construction-nodes.js';
import { formatMoney } from '../src/react/utils/format.js';

test('roof controls only expose parameters that affect the selected construction', () => {
  const gable = roofControlVisibility({ shape: 'gable', type: 'cold' });
  assert.equal(gable.showRafterSystem, true);
  assert.equal(gable.showMauerlat, true);
  assert.equal(gable.showVergeTrim, true);

  const hip = roofControlVisibility({ shape: 'hip', type: 'cold' });
  assert.equal(hip.showGableOverhang, false);
  assert.equal(hip.showVergeTrim, false);

  const flat = roofControlVisibility({ shape: 'flat', type: 'cold' });
  assert.equal(flat.showRafterSystem, false);
  assert.equal(flat.showMauerlat, true);
  assert.equal(flat.showMainAccessories, false);
  assert.equal(flat.showRafterDimensions, true);

  const sip = roofControlVisibility({ shape: 'gable', type: 'sip' });
  assert.equal(sip.showRafterStructure, false);
  assert.equal(sip.showRafterSystem, false);
  assert.equal(sip.showRafterDimensions, false);
  assert.equal(sip.showRafterSupport, false);
  assert.equal(sip.showSipFrame, true);
  assert.equal(roofControlVisibility({ shape: 'gable', type: 'sip', includeCovering: false }).showMainAccessories, false);
});

test('new blank plan starts without a contour, piles or binding', () => {
  const plan = createBlankPlan();
  assert.equal(plan.house.contourDefined, false);
  assert.deepEqual(plan.rooms, []);
  assert.deepEqual(plan.pileRows, []);
  assert.deepEqual(plan.bindingLines, []);
});

test('empty upper-floor foundation data stays empty after normalization', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  assert.deepEqual(project.upperFloors[0].pileRows, []);
  assert.deepEqual(project.upperFloors[0].bindingLines, []);

  ensureProjectFloorCount(project, 2);

  assert.deepEqual(project.upperFloors[0].pileRows, []);
  assert.deepEqual(project.upperFloors[0].bindingLines, []);
  const restored = migrateProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(restored.upperFloors[0].pileRows, []);
  assert.deepEqual(restored.upperFloors[0].bindingLines, []);
});

test('removing the second floor leaves a safe empty staircase opening for the plan canvas', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  project.upperFloors[0].floorOpening = { x: 2, y: 1, width: 1.2, length: 2.5 };
  ensureProjectFloorCount(project, 1);

  assert.equal(project.upperFloors.length, 0);
  assert.deepEqual(fitFloorOpening(null, project.plan.house), {
    x: 0,
    y: 0,
    width: 0,
    length: 0,
    direction: 'right',
  });
});

test('house resize keeps rooms, roof, pile rows and binding on the same scaled axes', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  project.upperFloors[0].rooms.push({
    id: 'upper-room', name: 'Комната 2 этаж', include: true,
    points: [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 3 }, { x: 1, y: 3 }],
  });
  project.upperFloors[0].walls.push({ id: 'upper-wall', x1: 4, y1: 1, x2: 4, y2: 6 });
  project.upperFloors[0].openings.push({
    id: 'upper-window', type: 'window', width: 1.2, height: 1.4,
    x: 4, y: 2, orientation: 'v', outer: false,
  });
  project.upperFloors[0].floorOpening = { x: 2, y: 1, width: 1, length: 2 };
  project.settings.links.roofRidgeFromPlan = false;
  project.settings.roof.ridgeLength = project.plan.house.w;
  const roomPoint = { ...project.plan.rooms[0].points[1] };
  const pileEnd = project.plan.pileRows[0].x2;
  const bindingEnd = project.plan.bindingLines[0].x2;
  const upperHouse = { ...project.upperFloors[0].house };
  const beforeResize = calculateProject(project);

  resizeProjectHouse(project, project.plan.house.w * 1.2, project.plan.house.h * 1.5);
  const afterResize = calculateProject(project);

  assert.equal(project.plan.rooms[0].points[1].x, Math.round(roomPoint.x * 1.2 * 1000) / 1000);
  assert.equal(project.plan.rooms[0].points[1].y, Math.round(roomPoint.y * 1.5 * 1000) / 1000);
  assert.equal(project.plan.pileRows[0].x2, Math.round(pileEnd * 1.2 * 1000) / 1000);
  assert.equal(project.plan.bindingLines[0].x2, Math.round(bindingEnd * 1.2 * 1000) / 1000);
  assert.equal(project.settings.roof.ridgeLength, project.plan.house.w);
  assert.equal(project.upperFloors[0].house.w, Math.round(upperHouse.w * 1.2 * 1000) / 1000);
  assert.equal(project.upperFloors[0].house.h, Math.round(upperHouse.h * 1.5 * 1000) / 1000);
  assert.deepEqual(project.upperFloors[0].floorOpening, {
    x: 2.4, y: 1.5, width: 1.2, length: 3,
  });
  assert.deepEqual(project.upperFloors[0].walls[0], {
    id: 'upper-wall', x1: 4.8, y1: 1.5, x2: 4.8, y2: 9,
  });
  assert.equal(project.upperFloors[0].openings[0].x, 4.8);
  assert.equal(project.upperFloors[0].openings[0].y, 3);
  assert.ok(
    Math.abs(
      afterResize.metrics.floorPlans[0].metrics.floorArea -
        beforeResize.metrics.floorPlans[0].metrics.floorArea * 1.8,
    ) < 0.02,
  );
  assert.ok(
    Math.abs(
      afterResize.metrics.floorPlans[1].metrics.floorArea -
        beforeResize.metrics.floorPlans[1].metrics.floorArea * 1.8,
    ) < 0.02,
  );
  assert.equal(afterResize.metrics.secondFloorOpeningArea, 3.6);
});

test('moving a partition keeps adjoining partitions connected', () => {
  const plan = {
    walls: [
      { id: 'moving', x1: 2, y1: 1, x2: 2, y2: 5 },
      { id: 'top', x1: 0, y1: 1, x2: 2, y2: 1 },
      { id: 'bottom', x1: 2, y1: 5, x2: 6, y2: 5 },
    ],
  };
  moveConnectedWall(plan, 'moving', 1.25, 4);
  assert.deepEqual(plan.walls[0], { id: 'moving', x1: 3.25, y1: 1, x2: 3.25, y2: 5 });
  assert.equal(plan.walls[1].x2, 3.25);
  assert.equal(plan.walls[2].x1, 3.25);
  assert.equal(plan.walls[1].y2, 1);
  assert.equal(plan.walls[2].y1, 5);
});

test('price editor accepts only the configured passcode', () => {
  assert.equal(verifyPricePasscode('1455'), true);
  assert.equal(verifyPricePasscode(' 1455 '), true);
  assert.equal(verifyPricePasscode('1454'), false);
  assert.equal(verifyPricePasscode(''), false);
});

test('a new project inherits current protected prices without sharing array references', () => {
  const current = createDefaultProject();
  current.priceMat[0].price = 12345;
  current.priceLab[0].price = 54321;
  const next = createProjectWithCurrentPrices(current);
  assert.equal(next.priceMat[0].price, 12345);
  assert.equal(next.priceLab[0].price, 54321);
  next.priceMat[0].price = 1;
  assert.equal(current.priceMat[0].price, 12345);
});

test('floor changes release linked quantities but preserve project prices', () => {
  const project = createDefaultProject();
  project.estimateOverrides = [
    {
      lineId: 'sip:panel-walls',
      section: 'sip',
      catalogId: 'MAT-010',
      qty: 1,
      price: 7777,
    },
    {
      lineId: 'foundation:pile',
      section: 'foundation',
      qty: 4,
      price: 8888,
    },
    {
      lineId: 'roof:covering',
      section: 'roof',
      qty: 12,
      price: 9999,
    },
  ];

  releasePlanLinkedQuantityOverrides(project);

  assert.deepEqual(project.estimateOverrides[0], {
    lineId: 'sip:panel-walls',
    section: 'sip',
    catalogId: 'MAT-010',
    price: 7777,
  });
  assert.equal(project.estimateOverrides[1].qty, undefined);
  assert.equal(project.estimateOverrides[1].price, 8888);
  assert.equal(project.estimateOverrides[2].qty, undefined);
  assert.equal(project.estimateOverrides[2].price, 9999);
});

test('React project produces a priced estimate from one shared model', () => {
  const project = createDefaultProject();
  const result = calculateProject(project);
  assert.ok(result.sections.some((section) => section.key === 'foundation'));
  assert.ok(result.sections.some((section) => section.key === 'sip'));
  assert.ok(result.sections.some((section) => section.key === 'roof'));
  assert.ok(result.totals.materials > 0);
  assert.ok(result.totals.labor > 0);
  assert.equal(result.totals.total, result.totals.materials + result.totals.labor);
});

test('hidden group discounts and markups change only the separate adjusted price', () => {
  const project = createDefaultProject();
  const calculation = calculateProject(project);
  const originalPrices = calculation.lines.map((line) => line.price);
  const foundation = calculation.sections.find((section) => section.key === 'foundation');
  const roof = calculation.sections.find((section) => section.key === 'roof');
  const foundationMaterials = foundation.lines.filter((line) => line.kind !== 'labor').reduce((sum, line) => sum + line.qty * line.price, 0);
  const roofLabor = roof.lines.filter((line) => line.kind === 'labor').reduce((sum, line) => sum + line.qty * line.price, 0);

  project.settings.priceAdjustments.foundation.materials = -10;
  project.settings.priceAdjustments.roof.labor = 50;
  const adjusted = calculateAdjustedPrice(project, calculation);

  assert.equal(adjusted.baseTotal, calculation.totals.total);
  assert.ok(Math.abs(adjusted.delta - (foundationMaterials * -0.1 + roofLabor * 0.5)) < 1e-8);
  assert.equal(adjusted.total, calculation.totals.total + adjusted.delta);
  assert.deepEqual(calculation.lines.map((line) => line.price), originalPrices);
  assert.equal(calculateProject(project).totals.total, calculation.totals.total);
});

test('older projects receive zero hidden price adjustments', () => {
  const oldProject = createDefaultProject();
  delete oldProject.settings.priceAdjustments;
  const migrated = migrateProject(oldProject);
  const calculation = calculateProject(migrated);
  assert.equal(calculateAdjustedPrice(migrated, calculation).total, calculation.totals.total);
});

test('second floor has its own plan and a separately priced interstory SIP floor', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  project.upperFloors[0].rooms = [];
  project.upperFloors[0].floorOpening = { width: 1, length: 2 };
  project.settings.sip.secondFloorThickness = '174';
  project.settings.sip.secondFloorPanelFamily = 'mineral-wool';
  const result = calculateProject(project);
  const cutting = result.sip.cutting.find((row) => row.key === 'secondFloor');
  const panel = result.lines.find((line) => line.id === 'sip:panel-secondFloor');
  assert.equal(result.metrics.floorCount, 2);
  assert.equal(result.metrics.secondFloorArea, result.metrics.floorPlans[1].metrics.floorArea - 2);
  assert.ok(cutting.panels > 0);
  assert.equal(panel.catalogId, 'MAT-194');
  assert.equal(panel.price, 10283);
});

test('one staircase opening is shared by both floor plans and deducted only from the interstory SIP floor', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  const upper = project.upperFloors[0];
  upper.rooms = [];
  upper.floorOpening = { x: 3.2, y: 1.7, width: 1.2, length: 2.5 };

  const result = calculateProject(project);
  const openingArea = 3;
  const upperGrossArea = result.metrics.floorPlans[1].metrics.floorArea;
  const firstGrossArea = result.metrics.floorPlans[0].metrics.floorArea;
  const cutting = result.sip.cutting.find((row) => row.key === 'secondFloor');

  assert.equal(result.metrics.secondFloorOpeningX, 3.2);
  assert.equal(result.metrics.secondFloorOpeningY, 1.7);
  assert.equal(result.metrics.secondFloorOpeningArea, openingArea);
  assert.equal(result.metrics.secondFloorArea, upperGrossArea - openingArea);
  assert.equal(result.metrics.firstFloorUsableArea, firstGrossArea - openingArea);
  assert.equal(
    result.metrics.totalUsableFloorArea,
    firstGrossArea + upperGrossArea - openingArea * 2,
  );
  assert.equal(cutting.area, upperGrossArea - openingArea);
  assert.equal(result.sip.cutting.find((row) => row.key === 'floor').area, firstGrossArea);
});

test('legacy staircase opening without coordinates is centered during migration', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  project.upperFloors[0].floorOpening = { width: 1.2, length: 2.4 };

  const migrated = migrateProject(project);
  const opening = migrated.upperFloors[0].floorOpening;

  assert.equal(opening.x, (migrated.upperFloors[0].house.w - 1.2) / 2);
  assert.equal(opening.y, (migrated.upperFloors[0].house.h - 2.4) / 2);
});

test('second-floor perimeter, partitions, windows and doors reach their calculators and disappear with the floor', () => {
  const project = createDefaultProject();
  project.settings.sip.partitionType = 'sip';
  const oneFloor = calculateProject(project);
  ensureProjectFloorCount(project, 2);
  const upper = project.upperFloors[0];
  upper.walls.push({ id: 'upper-wall', x1: 4, y1: 0.174, x2: 4, y2: 6 });
  upper.openings.push(
    {
      id: 'upper-window',
      type: 'window',
      width: 1.2,
      height: 1.4,
      x: 2,
      y: 0,
      orientation: 'h',
      outer: true,
      includeInEstimate: true,
      subtractFromSip: true,
    },
    {
      id: 'upper-door',
      type: 'door',
      doorType: 'interior',
      width: 0.8,
      height: 2,
      x: 4,
      y: 3,
      orientation: 'v',
      outer: false,
      includeInEstimate: true,
      subtractFromSip: true,
    },
  );
  const twoFloors = calculateProject(project);
  const upperWalls = twoFloors.sip.cutting.find((row) => row.key === 'wallsSecondFloor');
  const upperPartitions = twoFloors.sip.cutting.find((row) => row.key === 'partitionsSecondFloor');
  assert.ok(upperWalls.area > 0);
  assert.ok(upperPartitions.area > 0);
  assert.ok(twoFloors.lines.some((line) => line.id === 'sip:panel-wallsSecondFloor'));
  assert.ok(twoFloors.lines.some((line) => line.id === 'sip:panel-partitionsSecondFloor'));
  assert.ok(twoFloors.sections.find((section) => section.key === 'openings').lines.length >= 6);
  assert.ok(twoFloors.totals.total > oneFloor.totals.total);

  ensureProjectFloorCount(project, 1);
  const removed = calculateProject(project);
  assert.equal(removed.metrics.floorCount, 1);
  assert.equal(removed.lines.some((line) => line.id === 'sip:panel-secondFloor'), false);
  assert.equal(removed.lines.some((line) => line.id === 'sip:panel-wallsSecondFloor'), false);
  assert.equal(removed.lines.some((line) => line.id === 'sip:panel-partitionsSecondFloor'), false);
  assert.equal(removed.totals.total, oneFloor.totals.total);
});

test('frame partitions on the second floor reach materials, labor, finishing and commercial scope', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  project.services.internalFinish = true;
  project.plan.openings = [];
  const upper = project.upperFloors[0];
  upper.wallHeight = 3;
  upper.walls.push({ id: 'upper-frame-wall', x1: 4, y1: 0.174, x2: 4, y2: 6 });
  upper.openings.push({
    id: 'upper-frame-door',
    type: 'door',
    doorType: 'interior',
    width: 0.8,
    height: 2,
    x: 4,
    y: 3,
    orientation: 'v',
    outer: false,
    includeInEstimate: true,
    subtractFromSip: true,
  });

  const result = calculateProject(project);
  const upperMetrics = result.metrics.floorPlans[1].metrics;
  const frameMaterial = result.lines.find(
    (line) => line.source === 'partition-detail', // Stock grouped across both floors.
  );
  const frameLabor = result.lines.find(
    (line) => line.id === 'sip:partition-work-secondFloor',
  );
  const scope = buildCommercialScope(project, result);
  const sipScope = scope.find((section) => section.key === 'sip');
  const internalScope = scope.find((section) => section.key === 'internal');

  assert.equal(
    result.metrics.secondFloorPartitionNetArea,
    Math.round((upperMetrics.partitionGrossArea - 1.6) * 100) / 100,
  );
  assert.equal(upperMetrics.interiorOpeningsArea, 1.6);
  assert.ok(frameMaterial?.qty > 0);
  assert.equal(frameLabor?.qty, result.metrics.secondFloorPartitionNetArea);
  assert.ok(
    result.inputs.internal.wallArea >=
      result.metrics.secondFloorPartitionNetArea * 2,
  );
  assert.match(sipScope.summary, /перегородки 2 этажа/);
  assert.match(internalScope.details, /межкомнатные двери с монтажом: 1 шт/);
  assert.equal(scope.find((section) => section.key === 'openings'), undefined);
});

test('legacy second-light value from parameters migrates for rooms on every floor', () => {
  const project = createDefaultProject();
  ensureProjectFloorCount(project, 2);
  project.upperFloors[0].rooms.push({
    id: 'upper-open-room',
    name: 'Гостиная 2 этаж',
    x: 0.174,
    y: 0.174,
    w: 3,
    h: 4,
    include: true,
    ceilingMode: 'open',
  });

  const migrated = migrateProject(project);
  const result = calculateProject(migrated);

  assert.equal(migrated.upperFloors[0].rooms.at(-1).ceilingMode, 'open-rafter');
  assert.ok(result.metrics.openCeilingArea > 0);
});

test('reinforced second-floor layout adds cutting and joints without doubling panel purchases', () => {
  const standard = createDefaultProject();
  ensureProjectFloorCount(standard, 2);
  standard.settings.sip.secondFloorPanelWidth = '1.25';
  const standardResult = calculateProject(standard);
  const reinforced = structuredClone(standard);
  reinforced.settings.sip.secondFloorPanelWidth = '0.625';
  const reinforcedResult = calculateProject(reinforced);
  const standardCut = standardResult.sip.cutting.find((row) => row.key === 'secondFloor');
  const reinforcedCut = reinforcedResult.sip.cutting.find((row) => row.key === 'secondFloor');
  const standardJoinery = standardResult.sip.joinery.rows.find((row) => row.key === 'secondFloor');
  const reinforcedJoinery = reinforcedResult.sip.joinery.rows.find((row) => row.key === 'secondFloor');
  assert.equal(reinforcedCut.panels, standardCut.panels);
  assert.ok(reinforcedCut.cutMeters > standardCut.cutMeters);
  assert.ok(reinforcedJoinery.jointLength > standardJoinery.jointLength);
});

test('ceiling panel selection changes catalog price and ignores an override from another catalog item', () => {
  const project = createDefaultProject();
  project.estimateOverrides = [{
    lineId: 'sip:panel-ceiling',
    section: 'sip',
    catalogId: 'MAT-012',
    price: 1,
  }];
  assert.equal(calculateProject(project).lines.find((line) => line.id === 'sip:panel-ceiling').price, 1);
  project.settings.sip.ceilingPanelFamily = 'mineral-wool';
  project.settings.sip.ceilingThickness = '174';
  const ceiling = calculateProject(project).lines.find((line) => line.id === 'sip:panel-ceiling');
  assert.equal(ceiling.catalogId, 'MAT-194');
  assert.equal(ceiling.price, 10283);
});

test('print plan and roof layers default independently and survive migration', () => {
  const project = createDefaultProject();
  assert.deepEqual(project.settings.print, {
    includePlan: true, separatePlanSheets: true, includeRoof: false, separatePileSheet: false, separateRoofSheet: true, showContour: true, showRooms: true,
    showOpenings: true, showPlatforms: true, showPiles: true, showBinding: true, showDimensions: true,
    compactAccessories: true, maximumCompact: false, superCompact: false, includeLabor: true, includeAccessories: true
  });
  project.settings.print.showPiles = false;
  project.settings.print.showDimensions = false;
  project.settings.print.separatePlanSheets = false;
  const restored = migrateProject(project);
  assert.equal(restored.settings.print.separatePlanSheets, false);
  assert.equal(restored.settings.print.showPiles, false);
  assert.equal(restored.settings.print.showBinding, true);
  assert.equal(restored.settings.print.showDimensions, false);
  assert.equal(restored.settings.print.showRooms, true);
});

test('plan and roof visibility layers have independent saved defaults', () => {
  const project = createDefaultProject();
  assert.equal(project.plan.showPiles, true);
  assert.equal(project.plan.showBinding, true);
  assert.equal(project.plan.showPlan, true);
  assert.equal(project.plan.showRoof, false);
  project.plan.showPlan = false;
  project.plan.showRoof = true;
  const restored = migrateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(restored.plan.showPlan, false);
  assert.equal(restored.plan.showRoof, true);
  assert.equal(restored.plan.showPiles, true);
  assert.equal(restored.plan.showBinding, true);
});

test('625 mm SIP layout increases floor and ceiling joints and cutting without doubling panels', () => {
  const standardProject = createDefaultProject();
  const standard = calculateProject(standardProject);
  const reinforcedProject = createDefaultProject();
  reinforcedProject.settings.sip.floorPanelWidth = '0.625';
  reinforcedProject.settings.sip.ceilingPanelWidth = '0.625';
  const reinforced = calculateProject(reinforcedProject);

  for (const key of ['floor', 'ceiling']) {
    const baseCut = standard.sip.cutting.find((row) => row.key === key);
    const reinforcedCut = reinforced.sip.cutting.find((row) => row.key === key);
    const baseJoint = standard.sip.joinery.rows.find((row) => row.key === key);
    const reinforcedJoint = reinforced.sip.joinery.rows.find((row) => row.key === key);
    assert.equal(reinforcedCut.panels, baseCut.panels);
    assert.ok(reinforcedCut.cutMeters > baseCut.cutMeters);
    assert.ok(reinforcedJoint.jointLength > baseJoint.jointLength);
    assert.equal(reinforced.lines.find((line) => line.id === `sip:cut-${key}`).qty, reinforcedCut.cutMeters);
    assert.equal(reinforced.lines.find((line) => line.id === `sip:${key}-connector`).qty, reinforcedJoint.jointPurchaseLength);
  }
});

test('commercial proposal lists only priced sections and explains their scope', () => {
  const project = createDefaultProject();
  project.services.engineeringElectric = true;
  project.services.internalFinish = false;
  const calculation = calculateProject(project);
  const scope = buildCommercialScope(project, calculation);
  const foundation = scope.find((item) => item.key === 'foundation');
  const engineering = scope.find((item) => item.key === 'engineering');

  assert.match(foundation.summary, new RegExp(`^${calculation.foundation.totalPiles} сва`));
  assert.deepEqual(foundation.coverage, ['Материалы', 'Работы']);
  assert.match(foundation.total, /₽/);
  assert.match(engineering.summary, /электрика/);
  assert.equal(scope.some((item) => item.key === 'internal'), false);
});

test('foundation description names the supports actually included in the estimate', () => {
  for (const [pileType, name, excluded] of [
    ['concreteBlock', /бетонных блок/, /монтаж свай|винтовые сваи|оголовки/],
    ['reinforcedConcrete', /железобетонн/, /монтаж винтовых свай/],
  ]) {
    const project = createDefaultProject();
    project.settings.piles.pileType = pileType;
    const calculation = calculateProject(project);
    const scope = buildCommercialScope(project, calculation).find(item => item.key === 'foundation');
    assert.match(scope.summary, name);
    assert.doesNotMatch(`${scope.summary} ${scope.details}`, excluded);
    const lines = calculation.sections.find(section => section.key === 'foundation').lines;
    assert.equal(scope.total, formatMoney(lines.reduce((sum, line) => sum + line.qty * line.price, 0)));
  }
});

test('client estimate keeps SIP panels and timber visible but groups consumables', () => {
  const calculation = calculateProject(createDefaultProject());
  const client = buildClientEstimate(calculation, {
    includeLabor: true,
    includeAccessories: true,
    compactAccessories: true,
  });
  const floor = client.sections
    .find((section) => section.key === 'sip')
    .lines.filter((line) => line.estimateGroup === 'Пол');
  assert.ok(floor.some((line) => line.id === 'sip:panel-floor'));
  assert.ok(floor.some((line) => line.id === 'sip:floor-connector'));
  assert.ok(floor.some((line) => line.id === 'sip:floor-edge-board'));
  const kit = floor.find((line) => line.name === 'Комплект для сборки пола');
  assert.ok(kit);
  assert.ok(kit.includedLineIds.includes('sip:foam-floor'));
  assert.equal(Math.round(client.totals.total * 100), Math.round(calculation.totals.total * 100));
});

test('client estimate can exclude labor or accessories without changing manager calculation', () => {
  const calculation = calculateProject(createDefaultProject());
  const noLabor = buildClientEstimate(calculation, { includeLabor: false });
  const noAccessories = buildClientEstimate(calculation, { includeAccessories: false });
  assert.ok(noLabor.totals.labor > 0);
  assert.ok(noLabor.sections.flatMap(section => section.lines).filter(line => line.kind === 'labor').every(line => /раскрой/i.test(line.name)));
  assert.ok(noLabor.totals.total < calculation.totals.total);
  assert.ok(noAccessories.sections.every((section) =>
    section.lines.every((line) => !line.id.startsWith('client-kit:')),
  ));
  assert.ok(noAccessories.totals.materials < calculation.totals.materials);
  assert.equal(calculateProject(createDefaultProject()).totals.total, calculation.totals.total);
});

test('maximum compact client estimate groups roof lumber, fasteners, trims and labor without changing total', () => {
  const project = createDefaultProject();
  Object.assign(project.settings.roof, { includeEaveTrim: true, includeVergeTrim: true, includeRidgeSeal: true });
  const calculation = calculateProject(project);
  const client = buildClientEstimate(calculation, {
    includeLabor: true,
    includeAccessories: true,
    compactAccessories: true,
    maximumCompact: true,
  });
  const roof = client.sections.find((section) => section.key === 'roof').lines;
  const sourceRoof = calculation.sections.find((section) => section.key === 'roof').lines;
  const lumber = roof.filter((line) => line.kind === 'material' && /доск|брус|стропил|обреш[её]тк/iu.test(line.name));
  const fasteners = roof.find((line) => line.name === 'Крепёж для сборки крыши');
  const trim = roof.find((line) => line.name === 'Доборные элементы кровли');
  const labor = roof.find((line) => line.name === 'Сборка крыши');

  assert.ok(lumber.length >= 2);
  assert.ok(lumber.every(line => line.unit === 'м³'));
  assert.ok(lumber.some(line => line.includedLineIds.includes('roof:rafters')));
  assert.ok(lumber.some(line => line.includedLineIds.includes('roof:lath')));
  assert.ok(!lumber.some(line => line.includedLineIds.includes('roof:rafters') && line.includedLineIds.includes('roof:lath')));
  assert.ok(fasteners.includedLineIds.includes('roof:roof-screws'));
  assert.ok(trim.includedLineIds.includes('roof:ridge'));
  assert.ok(trim.includedLineIds.includes('roof:eave-trim'));
  assert.ok(labor.includedLineIds.includes('roof:rafters-work'));
  assert.ok(labor.includedLineIds.includes('roof:ridge-work'));
  const foundation = client.sections.find((section) => section.key === 'foundation').lines;
  assert.ok(foundation.some((line) => line.id === 'foundation:piles' && line.catalogId === 'MAT-PILE-KIT-108-2500'));
  assert.ok(foundation.some((line) => line.id === 'foundation:axes'));
  assert.ok(roof.length < sourceRoof.length);
  assert.equal(Math.round(client.totals.total * 100), Math.round(calculation.totals.total * 100));
});

test('commercial proposal follows project estimate edits instead of promising removed sections', () => {
  const project = createDefaultProject();
  project.services.openings = false;
  project.services.delivery = false;
  const scope = buildCommercialScope(project, calculateProject(project));

  assert.equal(scope.some((item) => item.key === 'openings'), false);
  assert.equal(scope.some((item) => item.key === 'delivery'), false);
});

test('warm roof planes stay in roof while SIP gables also appear in panel cutting', () => {
  const project = createDefaultProject();
  project.settings.roof.type = 'sip';
  project.plan.platforms[0].roof.mode = 'warm';
  const result = calculateProject(project);
  assert.ok(result.roof.warmArea > 0);
  assert.deepEqual(result.sip.cutting.map((row) => row.key), ['floor', 'walls', 'ceiling', 'gables']);
  assert.ok(result.roof.sipCutting.area > 0);
  assert.ok(result.roof.sipCutting.panels > 0);
  assert.equal(result.lines.filter((line) => line.id === 'roof:sip-panel').length, 1);
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-frame' && line.qty > 0));
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-cut' && line.qty > 0));
});

test('warm SIP roof switches between ordinary and reinforced frame layouts', () => {
  const project = createDefaultProject();
  project.settings.roof.type = 'sip';
  project.settings.roof.sipFrameMode = 'standard';
  const standard = calculateProject(project);
  project.settings.roof.sipFrameMode = 'reinforced';
  const reinforced = calculateProject(project);

  assert.equal(standard.roof.sipFrameStep, 1.25);
  assert.equal(reinforced.roof.sipFrameStep, 0.625);
  assert.ok(reinforced.roof.mainSipFramePurchaseLength > standard.roof.mainSipFramePurchaseLength);
  assert.ok(reinforced.lines.find((line) => line.id === 'roof:sip-cut').qty > standard.lines.find((line) => line.id === 'roof:sip-cut').qty);
  assert.match(standard.lines.find((line) => line.id === 'roof:sip-frame').name, /Обычный.*1250/);
  assert.match(reinforced.lines.find((line) => line.id === 'roof:sip-frame').name, /Усиленный.*625/);
});

test('disabled roof covering removes covering, lath and related work but keeps SIP cutting', () => {
  const project = createDefaultProject();
  project.settings.roof.type = 'sip';
  project.settings.roof.includeCovering = false;
  project.settings.roof.showCounterLath = true;
  const result = calculateProject(project);
  const removed = ['cover', 'cover-work', 'lath', 'lath-work', 'general-fasteners', 'membrane', 'roof-screws', 'ridge', 'ridge-work', 'eave-trim', 'verge-trim'];

  removed.forEach((key) => assert.equal(result.lines.some((line) => line.id === `roof:${key}`), false, key));
  assert.equal(result.roof.mainLathBoardCount, 0);
  assert.equal(calculateConstructionNodes(project, result).construction.counterLath.length, 0);
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-panel'));
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-frame'));
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-cut'));
});

test('cold roof defaults to 50x150 rafters and includes cold gables', () => {
  const project = createDefaultProject();
  const result = calculateProject(project);
  const rafters = result.lines.find((line) => line.id === 'roof:rafters');
  assert.match(rafters.name, /50×150/);
  assert.equal(rafters.catalogId, 'MAT-023');
  assert.ok(result.roof.gableArea > 0);
  assert.equal(result.roof.coldGableArea, 23.34); // Actual gable width after butt corners.
  assert.ok(result.lines.some((line) => line.id === 'roof:gable-frame-work' && line.catalogId === 'LAB-027'));
  const coverWork = result.lines.find((line) => line.id === 'roof:cover-work');
  assert.equal(coverWork.catalogId, 'LAB-031');
  assert.ok(coverWork.qty > 0);
});

test('gable roof uses a full-perimeter SIP mauerlat and adds the ridge board to matching rafter material', () => {
  const project = createDefaultProject();
  Object.assign(project.settings.roof, { includeEaveTrim: true, includeVergeTrim: true, includeRidgeSeal: true });
  const result = calculateProject(project);
  const houseLength = project.plan.house.w;
  const perimeter = 2 * (project.plan.house.w + project.plan.house.h) - 0.6;
  const extendedPerimeter = perimeter + 4 * (project.settings.roof.gableOverhang + .075);
  const mauerlat = result.lines.find((line) => line.id === 'roof:mauerlat-timber');
  const mauerlatWork = result.lines.find((line) => line.id === 'roof:mauerlat-work');
  const screws = result.lines.find((line) => line.id === 'roof:mauerlat-screws');
  const rafters = result.lines.find((line) => line.id === 'roof:rafters');
  assert.equal(mauerlat.catalogId, 'MAT-018');
  assert.equal(mauerlat.qty, Math.round(result.roof.mauerlatBoardCount * 6 * 0.1 * 0.15 * 1000) / 1000);
  assert.match(mauerlat.name, /шт × 6 м/);
  assert.equal(mauerlatWork.catalogId, 'LAB-033');
  assert.equal(mauerlatWork.qty, Math.round(extendedPerimeter * 100) / 100);
  assert.equal(result.roof.mauerlatLength, Math.round(extendedPerimeter * 1000) / 1000);
  assert.equal(result.roof.mauerlatBoardCount, Math.ceil(extendedPerimeter * result.inputs.formulas.mauerlatReserve / 6));
  assert.equal(result.lines.some((line) => line.id === 'roof:mauerlat-anchors'), false);
  assert.equal(screws.catalogId, 'MAT-201');
  assert.equal(screws.unit, 'шт');
  assert.equal(screws.qty, result.roof.mauerlatScrewCount);
  assert.equal(result.roof.mauerlatScrewCount, result.roof.mauerlatFastenerPoints * result.inputs.formulas.mauerlatScrewRows);
  assert.match(screws.name, new RegExp(`${result.roof.mauerlatScrewCount} шт`));
  assert.equal(rafters.catalogId, 'MAT-023');
  assert.equal(rafters.qty, result.roof.rafterBoardCount * 45 / 1000);
  assert.equal(result.roof.rafterStructure.step, 0.6);
  assert.equal(result.roof.rafterStructure.pairCount, Math.ceil(project.plan.house.w / 0.65) + 3);
  assert.match(rafters.name, /включая коньковый прогон/);
  assert.equal(result.lines.some((line) => line.id === 'roof:ridge-beam'), false);
  assert.equal(result.lines.some((line) => line.id === 'roof:ridge-beam-work'), false);
  assert.ok(result.lines.some((line) => line.id === 'roof:eave-trim' && line.catalogId === 'MAT-038'));
  assert.ok(result.lines.some((line) => line.id === 'roof:eave-trim-work' && line.catalogId === 'LAB-028'));
  assert.ok(result.lines.some((line) => line.id === 'roof:verge-trim' && line.catalogId === 'MAT-040'));
  assert.ok(result.lines.some((line) => line.id === 'roof:verge-trim-work' && line.catalogId === 'LAB-039'));
  assert.ok(result.lines.some((line) => line.id === 'roof:ridge-work' && line.catalogId === 'LAB-029'));
});

test('mauerlat can use only bearing walls, anchors or be disabled', () => {
  const project = createDefaultProject();
  project.settings.roof.mauerlatLayout = 'supports';
  project.settings.roof.mauerlatFastener = 'anchors';
  const supports = calculateProject(project);
  const expectedLength = project.plan.house.w * 2 - 0.3;
  const expectedAnchors = 2 * (Math.ceil((project.plan.house.w - 0.15) / supports.inputs.formulas.mauerlatAnchorSpacing) + 1);
  assert.equal(supports.roof.mauerlatLength, expectedLength + 4 * (project.settings.roof.gableOverhang + .075));
  assert.equal(supports.roof.mauerlatAnchors, expectedAnchors);
  assert.equal(supports.lines.find((line) => line.id === 'roof:mauerlat-anchors').qty, expectedAnchors);
  assert.equal(supports.lines.some((line) => line.id === 'roof:mauerlat-screws'), false);

  project.settings.roof.mauerlatLayout = 'none';
  const disabled = calculateProject(project);
  assert.equal(disabled.roof.mauerlatLength, 0);
  assert.equal(disabled.lines.some((line) => line.id.startsWith('roof:mauerlat-')), false);
});

test('main roof overhangs increase covering, rafters, ridge, trims and gutter length', () => {
  const project = createDefaultProject();
  project.settings.roof.eaveOverhang = 0;
  project.settings.roof.gableOverhang = 0;
  project.settings.roof.includeGutter = true;
  const withoutOverhangs = calculateProject(project);
  project.settings.roof.eaveOverhang = 0.5;
  project.settings.roof.gableOverhang = 0.3;
  const withOverhangs = calculateProject(project);
  assert.ok(withOverhangs.roof.geometry.totalSlopeArea > withoutOverhangs.roof.geometry.totalSlopeArea);
  assert.ok(withOverhangs.roof.rafterLegLength > withoutOverhangs.roof.rafterLegLength);
  assert.equal(withOverhangs.roof.ridgeBeamLength, withoutOverhangs.roof.ridgeBeamLength + 0.6);
  assert.equal(withOverhangs.roof.mainEaveLength, withoutOverhangs.roof.mainEaveLength + 1.2);
  assert.ok(withOverhangs.roof.mainVergeLength > withoutOverhangs.roof.mainVergeLength);
  assert.equal(withOverhangs.roof.gutterLength, withOverhangs.roof.mainEaveLength);
});

test('roof direction rotates the ridge and swaps the calculation axes', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'gable';
  project.settings.roof.ridgeAxis = 'x';
  const alongLength = calculateProject(project);
  const lengthAxes = resolveRoofAxes(project.plan, project.settings.roof);

  project.settings.roof.ridgeAxis = 'y';
  const alongWidth = calculateProject(project);
  const widthAxes = resolveRoofAxes(project.plan, project.settings.roof);

  assert.equal(lengthAxes.ridgeBaseLength, project.plan.house.w);
  assert.equal(lengthAxes.span, project.plan.house.h);
  assert.equal(widthAxes.ridgeBaseLength, project.plan.house.h);
  assert.equal(widthAxes.span, project.plan.house.w);
  assert.equal(alongLength.inputs.roof.ridgeLength, project.plan.house.w + alongLength.inputs.formulas.roofRidgeExtra);
  assert.equal(alongWidth.inputs.roof.ridgeLength, project.plan.house.h + alongWidth.inputs.formulas.roofRidgeExtra);
  assert.equal(alongLength.roof.rafterStructure.frameLength, project.plan.house.w);
  assert.equal(alongWidth.roof.rafterStructure.frameLength, project.plan.house.h);
  assert.notEqual(alongLength.roof.geometry.totalSlopeArea, alongWidth.roof.geometry.totalSlopeArea);
  assert.notEqual(alongLength.roof.gableArea, alongWidth.roof.gableArea);
});

test('manual ridge length is preserved when the roof direction changes', () => {
  const project = createDefaultProject();
  project.settings.links.roofRidgeFromPlan = false;
  project.settings.roof.ridgeLength = 7.25;
  project.settings.roof.ridgeAxis = 'y';
  const calculation = calculateProject(project);

  assert.equal(calculation.inputs.roof.ridgeLength, 7.25);
  assert.equal(calculation.inputs.roof.span, project.plan.house.w);
  assert.equal(calculation.inputs.roof.ridgeBaseLength, project.plan.house.h);
});

test('main roof switches to one flat plane without ridge and gables', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'flat';
  const result = calculateProject(project);
  assert.equal(result.roof.mainRoofShape, 'flat');
  assert.equal(result.roof.geometry.totalSlopeArea, Math.round((project.plan.house.h + project.settings.roof.eaveOverhang * 2) * (result.inputs.roof.ridgeLength + project.settings.roof.gableOverhang * 2) * 100) / 100);
  assert.equal(result.roof.gableArea, 0);
  assert.equal(result.lines.some((line) => line.id === 'roof:ridge'), false);
  assert.equal(result.lines.some((line) => line.id === 'roof:gable-frame'), false);
  assert.ok(result.lines.some((line) => line.id === 'roof:cover-work' && line.catalogId === 'LAB-031'));
});

test('flat roof slope made above the deck changes slope area without adding gables', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'flat';
  project.settings.roof.flatSlopeMode = 'tapered';
  project.settings.roof.flatSlopePercent = 5;
  project.settings.roof.flatSlopeDirection = 'back';
  const result = calculateProject(project);

  assert.ok(Math.abs(result.roof.flatRise - project.plan.house.h * 0.05) < 0.001);
  assert.ok(result.roof.geometry.slopeCoefficient > 1);
  assert.equal(result.roof.gableArea, 0);
  assert.equal(result.lines.some((line) => line.id === 'roof:gable-frame'), false);
});

test('structurally inclined flat roof cuts the two sides and high wall from exterior SIP', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'flat';
  project.settings.roof.flatSlopeMode = 'structural';
  project.settings.roof.flatSlopePercent = 5;
  project.settings.roof.flatSlopeDirection = 'right';
  project.settings.roof.gableType = 'cold';
  project.settings.roof.gableCount = 2;
  const result = calculateProject(project);

  const expectedRise = project.plan.house.w * 0.05;
  const expectedSideArea = project.plan.house.w * expectedRise;
  const expectedHighWallArea = (project.plan.house.h-2*Number(project.settings.sip.wallThickness)/1000) * expectedRise;
  assert.equal(result.roof.ridgeAxis, 'y');
  assert.ok(Math.abs(result.roof.flatRise - expectedRise) < 0.001);
  assert.ok(Math.abs(result.roof.flatSideWallArea - expectedSideArea) < 0.01);
  assert.ok(Math.abs(result.roof.flatHighWallArea - expectedHighWallArea) < 0.01);
  assert.equal(result.roof.gableArea, 0);
  assert.equal(result.lines.some((line) => line.id === 'roof:gable-frame'), false);
  assert.ok(result.metrics.firstFloorExteriorWallNetArea > 0);
});

test('structural flat roof can still exclude all three-sided infill manually', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'flat';
  project.settings.roof.flatSlopeMode = 'structural';
  project.settings.roof.flatSlopePercent = 5;
  project.settings.roof.gableType = 'none';
  const result = calculateProject(project);

  assert.equal(result.roof.gableArea, 0);
  assert.equal(result.roof.flatSideWallArea, 0);
  assert.equal(result.roof.flatHighWallArea, 0);
  assert.equal(result.lines.some((line) => line.source === 'gables'), false);
});

test('main roof can count one exposed gable instead of two', () => {
  const project = createDefaultProject();
  project.settings.roof.gableCount = 1;
  const result = calculateProject(project);
  assert.equal(result.roof.gableArea, 11.67); // One actual trimmed gable.
});

test('warm gables use wall SIP panels instead of a cold timber frame', () => {
  const project = createDefaultProject();
  project.settings.roof.type = 'sip';
  project.settings.roof.gableType = 'auto';
  project.settings.sip.wallThickness = '174';
  const result = calculateProject(project);
  assert.equal(result.roof.warmGableArea, 23.34);
  assert.ok(result.lines.some((line) => line.id === 'roof:gable-sip-panel' && line.name.includes('174')));
  assert.equal(result.lines.some((line) => line.id === 'roof:gable-frame'), false);
  const gableCutting = result.sip.cutting.find((row) => row.key === 'gables');
  assert.equal(gableCutting.label, 'Фронтоны SIP');
  assert.equal(gableCutting.area, result.roof.warmGableArea);
  assert.equal(gableCutting.panels, result.roof.gableSipCutting.panels);
  assert.ok(gableCutting.cutMeters > 0);
});

test('cold framed gables stay out of SIP cutting', () => {
  const project = createDefaultProject();
  project.settings.roof.gableType = 'cold';
  const result = calculateProject(project);
  assert.ok(result.roof.coldGableArea > 0);
  assert.equal(result.sip.cutting.some((row) => row.key === 'gables'), false);
  assert.ok(result.lines.some((line) => line.id === 'roof:gable-frame'));
});

test('warm terrace gables add SIP cutting, adhesive and structural fasteners', () => {
  const project = createDefaultProject();
  project.settings.roof.gableType = 'none';
  const terrace = project.plan.platforms[0];
  terrace.roof.mode = 'warm';
  terrace.roof.shape = 'gable';
  terrace.roof.gableType = 'sip';
  terrace.roof.gableCount = 1;
  const result = calculateProject(project);
  const source = 'platform-terrace-main-roof';
  const gableCutting = result.sip.cutting.find((row) => row.key === 'gables');
  assert.equal(gableCutting.area, result.roof.warmGableArea);
  assert.ok(result.roof.extensionLines.some((line) => line.source === source && line.id.endsWith('gable-sip-foam')));
  assert.ok(result.roof.extensionLines.some((line) => line.source === source && line.id.endsWith('gable-sip-fasteners')));
});

test('terrace roof adds its slopes, posts and optional gable to the roof estimate', () => {
  const project = createDefaultProject();
  Object.assign(project.settings.roof, { includeEaveTrim: true, includeVergeTrim: true, includeRidgeSeal: true });
  const terrace = project.plan.platforms[0];
  terrace.roof.mode = 'cold';
  terrace.roof.shape = 'gable';
  terrace.roof.gableType = 'cold';
  terrace.roof.gableCount = 1;
  project.settings.sip.wallThickness = '124';
  const result = calculateProject(project);
  assert.ok(result.roof.terraceRoofs[0].result.netArea > 0);
  assert.ok(result.roof.terraceRoofs[0].result.gableArea > 0);
  assert.ok(result.roof.terracePostCount > 0);
  const posts = result.roof.extensionLines.find((line) => line.source === 'platform-terrace-main-roof' && line.name.includes('Опорные столбы'));
  assert.equal(posts.catalogId, 'MAT-017');
  assert.match(posts.name, /100×100/);
  assert.ok(result.roof.extensionLines.some((line) => line.source === 'platform-terrace-main-roof' && line.name.includes('Профлист')));
  assert.ok(result.roof.extensionLines.some((line) => line.source === 'platform-terrace-main-roof' && line.name.includes('Монтаж профлиста') && line.catalogId === 'LAB-031'));
  const terraceRafters = result.roof.extensionLines.find((line) => line.source === 'platform-terrace-main-roof' && line.kind === 'material' && line.id.endsWith('-rafters'));
  assert.equal(terraceRafters.catalogId, 'MAT-023');
  assert.match(terraceRafters.name, /коньковый прогон/);
  assert.equal(result.roof.extensionLines.some((line) => line.id.includes('ridge-beam')), false);
  assert.ok(result.roof.extensionLines.some((line) => line.source === 'platform-terrace-main-roof' && line.id.endsWith('framing-nails') && /шт/.test(line.name)));
  assert.ok(result.roof.extensionLines.some((line) => line.source === 'platform-terrace-main-roof' && line.id.endsWith('lath-fasteners') && /шт/.test(line.name)));
  assert.ok(result.roof.extensionLines.some((line) => line.source === 'platform-terrace-main-roof' && line.name.includes('карнизная') && line.catalogId === 'MAT-038'));
  assert.ok(result.roof.extensionLines.some((line) => line.source === 'platform-terrace-main-roof' && line.name.includes('торцевая') && line.catalogId === 'MAT-040'));
});

test('50x200 rafters use the same 50x200 board for the ridge', () => {
  const project = createDefaultProject();
  project.settings.roof.structureMode = 'manual';
  project.settings.roof.rafterSection = '50x200';
  const result = calculateProject(project);
  const rafters = result.lines.find((line) => line.id === 'roof:rafters');
  assert.equal(rafters.catalogId, 'MAT-024');
  assert.equal(rafters.qty, Math.round(result.roof.rafterBoardCount * 6 * 0.05 * 0.2 * 1000) / 1000);
  assert.match(rafters.name, /50×200.*коньковый прогон/);
  assert.equal(result.lines.some((line) => line.name.includes('Коньковый прогон · брус 100×150')), false);
});

test('manual rafter step changes pair count and six-meter board purchase', () => {
  const project = createDefaultProject();
  project.settings.roof.structureMode = 'manual';
  project.settings.roof.rafterSystem = 'layered';
  project.settings.roof.rafterStep = 0.8;
  const result = calculateProject(project);
  assert.equal(result.roof.rafterStructure.system, 'layered');
  assert.equal(result.roof.rafterStructure.step, 0.8);
  assert.equal(result.roof.rafterStructure.pairCount, Math.ceil(project.plan.house.w / 0.85) + 3);
  assert.equal(result.roof.rafterPurchaseLength, result.roof.rafterBoardCount * 6);
});

test('rafter pairs use the house length, clear spacing and 50 mm board width', () => {
  const project = createDefaultProject();
  project.plan.house.w = 8;
  project.settings.roof.structureMode = 'manual';
  project.settings.roof.rafterStep = 0.6;
  const result = calculateProject(project);
  assert.equal(result.roof.rafterStructure.frameLength, 8);
  assert.equal(result.roof.rafterStructure.module, 0.65);
  assert.equal(result.roof.rafterStructure.pairCount, 16);
  assert.equal(result.roof.rafterStructure.legCount, 32);
});

test('manual roof supports trusses and lath quantity follows its selected step', () => {
  const project = createDefaultProject();
  project.settings.roof.structureMode = 'manual';
  project.settings.roof.rafterSystem = 'truss';
  project.settings.roof.lathStep = 0.4;
  const widerStep = calculateProject(project);
  project.settings.roof.lathStep = 0.2;
  const tighterStep = calculateProject(project);
  assert.equal(tighterStep.roof.rafterStructure.system, 'truss');
  assert.equal(tighterStep.roof.lathStep, 0.2);
  assert.ok(tighterStep.roof.mainLathBoardCount > widerStep.roof.mainLathBoardCount);
  assert.match(tighterStep.lines.find((line) => line.id === 'roof:lath').name, /шаг 200 мм/);
  assert.match(tighterStep.lines.find((line) => line.id === 'roof:rafters-work').name, /ферм/);
});

test('optional gutter adds a fully priced material and labor set', () => {
  const project = createDefaultProject();
  project.settings.roof.includeGutter = true;
  const result = calculateProject(project);
  const gutterIds = ['gutter', 'gutter-connectors', 'gutter-end-caps', 'gutter-brackets', 'gutter-outlets', 'downpipes', 'gutter-elbows', 'downpipe-clamps', 'gutter-work', 'downpipe-work'];
  gutterIds.forEach((key) => {
    const line = result.lines.find((item) => item.id === `roof:${key}`);
    assert.ok(line, `missing ${key}`);
    assert.ok(line.catalogId, `unpriced ${key}`);
    assert.ok(line.price > 0, `zero price ${key}`);
  });
  assert.equal(result.roof.gutterLength, result.roof.mainEaveLength);
  assert.ok(result.roof.gutterOutlets >= 2);
  assert.ok(result.roof.downpipeLength > 0);
});

test('two-storey gutter downpipes use the total facade height of both floors', () => {
  const project = createDefaultProject();
  project.settings.roof.includeGutter = true;
  ensureProjectFloorCount(project, 2);
  project.plan.wallHeight = 2.5;
  project.upperFloors[0].wallHeight = 3;

  const result = calculateProject(project);

  assert.equal(result.roof.gutterOutlets, 2);
  assert.equal(result.roof.downpipeLength, 11);
  assert.equal(result.roof.downpipeClamps, 10);
  assert.equal(result.lines.find((line) => line.id === 'roof:downpipes').qty, 11);
  assert.equal(result.lines.find((line) => line.id === 'roof:downpipe-work').qty, 11);
});

test('optional roof trims can be removed while ridge remains included', () => {
  const project = createDefaultProject();
  project.settings.roof.includeEaveTrim = false;
  project.settings.roof.includeVergeTrim = false;
  project.settings.roof.includeRidgeSeal = false;
  const result = calculateProject(project);
  assert.equal(result.lines.some((line) => line.id === 'roof:eave-trim'), false);
  assert.equal(result.lines.some((line) => line.id === 'roof:verge-trim'), false);
  assert.equal(result.lines.some((line) => line.id === 'roof:ridge-seal'), false);
  assert.ok(result.lines.some((line) => line.id === 'roof:ridge'));
  assert.ok(result.lines.some((line) => line.id === 'roof:ridge-work'));
});

test('terrace and porch roof materials are listed separately in the roof estimate', () => {
  const project = createDefaultProject();
  const terrace = project.plan.platforms.find((platform) => platform.kind === 'terrace');
  const porch = project.plan.platforms.find((platform) => platform.kind === 'porch');
  terrace.roof.mode = 'cold';
  porch.roof.mode = 'warm';
  const result = calculateProject(project);
  const materialLines = result.roof.extensionLines.filter((line) => line.kind === 'material');
  assert.ok(materialLines.some((line) => line.source === 'platform-terrace-main-roof' && /террасы/.test(line.name)));
  assert.ok(materialLines.some((line) => line.source === 'platform-porch-main-roof' && /крыльца/.test(line.name)));
  assert.ok(materialLines.every((line) => result.sections.find((section) => section.key === 'roof').lines.includes(line)));
});

test('SIP joinery switches between thermobeam, board pack and solid beam', () => {
  const project = createDefaultProject();
  project.settings.sip.connectorType = 'thermal';
  [['MAT-186', 'MAT-015'], ['MAT-187', 'MAT-013'], ['MAT-188', 'MAT-014']].forEach(([packageId, thermalId]) => {
    const packagePrice = project.priceMat.find((item) => item.id === packageId).price;
    const thermalPrice = project.priceMat.find((item) => item.id === thermalId).price;
    assert.equal(packagePrice, thermalPrice / 2);
  });
  const thermal = calculateProject(project);
  assert.ok(thermal.lines.some((line) => line.source === 'sip-walls-joints' && line.name.includes('Термобрус 95×145')));
  assert.ok(thermal.lines.some((line) => line.source === 'sip-walls-edges' && line.name.includes('145×45')));
  assert.ok(thermal.lines.some((line) => line.id === 'sip:fasteners-walls' && line.qty > 0));
  assert.ok(thermal.lines.some((line) => line.id === 'sip:seal-floor' && line.qty > 0));
  assert.ok(thermal.lines.some((line) => line.id === 'sip:seam-screws-walls' && line.qty > 0));
  for (const row of thermal.sip.joinery.rows) {
    assert.equal(row.jointPurchaseLength % 6, 0);
    assert.equal(row.endBoardPurchaseLength % 6, 0);
    assert.ok(row.jointPurchaseLength >= row.jointLength);
    assert.ok(row.endBoardPurchaseLength >= row.endBoardLength);
    assert.equal(
      thermal.lines.find((line) => line.id === `sip:${row.key}-connector`).qty,
      row.jointPurchaseLength,
    );
  }
  project.settings.sip.connectorType = 'board-pack';
  const boardPack = calculateProject(project);
  const packageLine = boardPack.lines.find((line) => line.source === 'sip-walls-joints');
  assert.ok(packageLine.name.includes('95×145'));
  assert.equal(packageLine.price, project.priceMat.find((item) => item.id === 'MAT-187').price);
  project.settings.sip.connectorType = 'solid';
  const solid = calculateProject(project);
  const solidWall = solid.lines.find((line) => line.source === 'sip-walls-joints');
  assert.ok(solidWall.name.includes('100×150'));
  assert.equal(solidWall.unit, 'м.п.');
  assert.equal(solidWall.price, 396);
  const baseWallJoints = solid.sip.joinery.rows.find((row) => row.key === 'walls').jointLength;
  project.plan.wallHeight = 3;
  const tallWallJoints = calculateProject(project).sip.joinery.rows.find((row) => row.key === 'walls').jointLength;
  assert.ok(tallWallJoints > baseWallJoints, 'horizontal wall seams are added above one panel height');
});

test('SIP estimate is grouped by floor, walls, ceiling and partitions', () => {
  const project = createDefaultProject();
  const result = calculateProject(project);
  const sipLines = result.sections.find((section) => section.key === 'sip').lines;
  assert.deepEqual([...new Set(sipLines.map((line) => line.estimateGroup))], ['Пол', 'Потолок', 'Наружные стены 1 этажа', 'Перегородки 1 этажа', 'Каркас и усиление перегородок', 'Обрамление проёмов', 'Пиломатериалы по раскрою']);
  assert.ok(sipLines.some((line) => line.estimateGroup === 'Пол' && line.name.includes('Пеноклей')));
  assert.ok(sipLines.some((line) => line.estimateGroup === 'Наружные стены 1 этажа' && line.source === 'sip-walls-joints'));
});

test('SIP adhesive uses the 650 ml catalog item at 550 rubles', () => {
  const project = createDefaultProject();
  const item = project.priceMat.find((line) => line.id === 'MAT-009');
  assert.equal(item.name, 'Пеноклей для СИП-панелей 650 мл');
  assert.equal(item.price, 550);
  const result = calculateProject(project);
  const adhesives = result.lines.filter((line) => line.catalogId === 'MAT-009');
  assert.ok(adhesives.length >= 3);
  assert.ok(adhesives.every((line) => line.price === 550 && line.name.includes('Пеноклей')));
});

test('roof fasteners are calculated from rafter nodes and lath crossings', () => {
  const project = createDefaultProject();
  project.plan.platforms[0].roof.mode = 'cold';
  const result = calculateProject(project);
  const general = result.lines.filter((line) => line.id === 'roof:general-fasteners');
  assert.equal(general.length, 1);
  assert.equal(general[0].catalogId, 'MAT-068');
  assert.equal(result.roof.lathNailCount, result.roof.lathCrossingCount * result.inputs.formulas.roofLathNailsPerCrossing);
  assert.equal(general[0].qty, Math.round(result.roof.lathNailCount * result.inputs.formulas.roofLathNailKgEach * 1000) / 1000);
  const framing = result.lines.find((line) => line.id === 'roof:framing-nails');
  assert.equal(framing.catalogId, 'MAT-068');
  assert.equal(framing.qty, Math.round(result.roof.framingNailCount * result.inputs.formulas.roofFramingNailKgEach * 1000) / 1000);
  assert.equal(result.roof.framingNailCount, result.roof.rafterStructure.pairCount * 18);
  assert.ok(result.lines.some((line) => line.id === 'roof:roof-screws' && line.catalogId === 'MAT-082'));
});

test('reinforced rafter supports add one angle at every support node', () => {
  const project = createDefaultProject();
  project.settings.roof.rafterSupportConnection = 'angles';
  const result = calculateProject(project);
  const brackets = result.lines.find((line) => line.id === 'roof:rafter-support-brackets');
  assert.equal(brackets.catalogId, 'MAT-086');
  assert.equal(brackets.qty, result.roof.rafterSupportNodeCount);
  assert.equal(result.roof.rafterSupportBracketCount, result.roof.rafterSupportNodeCount);
});

test('all three SIP frame families use matching profiles and linear-meter prices', () => {
  const project = createDefaultProject();
  const expected = [
    ['MAT-015', 'Термобрус 95×95 мм', 1174], ['MAT-013', 'Термобрус 95×145 мм', 1682], ['MAT-014', 'Термобрус 95×195 мм', 2242],
    ['MAT-186', 'Пакет клеёных досок 95×95 мм для СИП 124 мм', 587], ['MAT-187', 'Пакет клеёных досок 95×145 мм для СИП 174 мм', 841], ['MAT-188', 'Пакет клеёных досок 95×195 мм для СИП 224 мм', 1121],
    ['MAT-190', 'Брус соединительный ест. влажности 100×100 мм', 264], ['MAT-191', 'Брус соединительный ест. влажности 100×150 мм', 396], ['MAT-192', 'Брус соединительный ест. влажности 100×200 мм', 528]
  ];
  expected.forEach(([id, name, price]) => {
    const item = project.priceMat.find((row) => row.id === id);
    assert.equal(item.name, name);
    assert.equal(item.unit, 'м.п.');
    assert.equal(item.price, price);
  });
});

test('SIP floor and ceiling cover an empty house without drawn rooms', () => {
  const project = createDefaultProject();
  project.plan.house = { w: 10, h: 8 };
  project.plan.rooms = [];
  const result = calculateProject(project);
  assert.equal(result.sip.cutting.find((row) => row.key === 'floor').area, 80);
  assert.equal(result.sip.cutting.find((row) => row.key === 'ceiling').area, 80);
});

test('garage gates from the plan reach the openings estimate as their own item', () => {
  const project = createDefaultProject();
  project.plan.openings.push({ id: 'garage-1', type: 'door', doorType: 'garage', width: 2.5, height: 2.2, x: 4, y: 0, orientation: 'h', outer: true });
  const result = calculateProject(project);
  const gate = result.lines.find((line) => line.id === 'openings:opening-1');
  const work = result.lines.find((line) => line.id === 'openings:work-1');
  assert.equal(gate.catalogId, 'MAT-242');
  assert.equal(gate.qty, 5.5);
  assert.equal(work.catalogId, 'LAB-110');
  assert.match(gate.name, /секционные/i);
  assert.equal(result.lines.some((line) => line.id === 'openings:fastener-1'), false);
});

test('every window uses its actual area instead of the 1200x1200 catalog item', () => {
  const project = createDefaultProject();
  project.plan.openings.push({ id: 'window-custom', type: 'window', windowType: 'standard', width: 2.4, height: 2.5, x: 2, y: 0, orientation: 'h', outer: true });
  const result = calculateProject(project);
  const product = result.lines.find((line) => line.id === 'openings:opening-1');
  const work = result.lines.find((line) => line.id === 'openings:work-1');
  assert.equal(product.catalogId, 'MAT-240');
  assert.equal(product.qty, 6);
  assert.match(product.name, /2400×2500 мм · 6 м²/);
  assert.equal(work.catalogId, 'LAB-140');
  assert.equal(work.qty, 6);
});

test('the 1200x1200 window remains 14000 and user-approved installation is 4320', () => {
  const project = createDefaultProject();
  project.plan.openings.push({ id: 'window-base', type: 'window', width: 1.2, height: 1.2, outer: true });
  const result = calculateProject(project);
  const product = result.lines.find((line) => line.id === 'openings:opening-1');
  const work = result.lines.find((line) => line.id === 'openings:work-1');
  assert.equal(Math.round(product.qty * product.price), 14000);
  assert.equal(Math.round(work.qty * work.price), 4320);
});

test('panoramic windows, roller shutters, warm gates and thermal-break doors have separate pricing', () => {
  const panoramicProject = createDefaultProject();
  panoramicProject.plan.openings.push({ id: 'panorama', type: 'window', windowType: 'panoramic', width: 3, height: 2.5, outer: true });
  assert.equal(calculateProject(panoramicProject).lines.find((line) => line.id === 'openings:opening-1').catalogId, 'MAT-241');

  const gateProject = createDefaultProject();
  gateProject.plan.openings.push({ id: 'warm-gate', type: 'door', doorType: 'garage', garageDoorType: 'sectional-warm', width: 4, height: 2.5, outer: true });
  const warm = calculateProject(gateProject).lines.filter((line) => line.section === 'openings' && /opening-1|work-1/.test(line.id));
  assert.equal(Math.round(warm.reduce((sum, line) => sum + line.qty * line.price, 0)), 240000);
  gateProject.plan.openings[1].garageDoorType = 'roller-shutter';
  assert.equal(calculateProject(gateProject).lines.find((line) => line.id === 'openings:opening-1').catalogId, 'MAT-243');

  const doorProject = createDefaultProject();
  doorProject.plan.openings[0].entranceDoorType = 'thermal-break';
  const doorLines = calculateProject(doorProject).lines.filter((line) => line.section === 'openings' && /opening-0|work-0|fastener-0/.test(line.id));
  assert.deepEqual(doorLines.map((line) => line.catalogId), ['MAT-244', 'LAB-141', 'MAT-070']);
  assert.equal(Math.round(doorLines.reduce((sum, line) => sum + line.qty * line.price, 0)), 53450);
});

test('second light moves room area from SIP ceiling to insulated rafters', () => {
  const project = createDefaultProject();
  const room = project.plan.rooms[0];
  room.ceilingMode = 'open-rafter';
  const roomArea = (room.w || 0) * (room.h || 0);
  const result = calculateProject(project);
  assert.ok(result.metrics.openCeilingArea > 0);
  assert.equal(result.metrics.ceilingArea, Math.round((result.metrics.floorArea - result.metrics.ceilingConstructionOpeningArea) * 100) / 100);
  assert.ok(result.metrics.ceilingExteriorStripArea > 0);
  const legacy = structuredClone(project);
  legacy.settings.productionCutting.ceilingVoidBoundary = 'room';
  const legacyResult = calculateProject(legacy);
  assert.equal(legacyResult.metrics.ceilingArea, legacyResult.metrics.floorArea - legacyResult.metrics.openCeilingArea);
  assert.equal(result.roof.insulatedRafterArea, legacyResult.roof.insulatedRafterArea);
  assert.ok(result.roof.insulatedRafterArea > result.metrics.openCeilingArea);
  assert.ok(result.lines.some((line) => line.id === 'roof:open-rafter-insulation' && line.catalogId));
  assert.ok(result.lines.some((line) => line.id === 'roof:open-rafter-vapor-work' && line.catalogId));
  const insulationWork = result.lines.find((line) => line.id === 'roof:open-rafter-insulation-work');
  assert.equal(insulationWork.qty, result.roof.insulatedRafterArea);
  assert.equal(insulationWork.price, project.priceLab.find((item) => item.id === insulationWork.catalogId).price * 4);
  assert.deepEqual(result.lines.filter((line) => line.source === 'open-rafter' && (!line.catalogId || line.price <= 0)), []);
  assert.ok(result.metrics.openCeilingArea >= roomArea - 0.1);
});

test('shared terrace foundation removes coincident piles and can be disabled', () => {
  const project = createDefaultProject();
  const shared = calculateFoundation(project.plan, project.settings.piles);
  assert.ok(shared.sharedPiles > 0);
  project.plan.platforms.forEach((platform) => { platform.foundation.mode = 'none'; platform.binding.mode = 'none'; });
  const houseOnly = calculateFoundation(project.plan, project.settings.piles);
  assert.ok(houseOnly.totalPiles < shared.totalPiles);
  assert.equal(houseOnly.platformPiles, 0);
  assert.equal(houseOnly.platformBindingLength, 0);
});

test('shared terrace omits the full pile row attached to the house', () => {
  const project = createDefaultProject();
  project.plan.house = { w: 8, h: 6 };
  project.plan.rooms = [];
  project.plan.piles = [];
  project.plan.pileRows = [{ id: 'bottom', x1: 0, y1: 6, x2: 8, y2: 6, count: 5, group: 'house' }];
  project.plan.platforms = [{ id: 'terrace', kind: 'terrace', x: 2, y: 6, w: 4, h: 2, include: true, foundation: { mode: 'shared' }, binding: { mode: 'none' }, roof: { mode: 'none' } }];
  const result = calculateFoundation(project.plan, { ...project.settings.piles, spacing: 2 });
  assert.equal(result.points.some((point) => point.source === 'platform' && Math.abs(point.y - 6) < .01), false);
  assert.ok(result.points.some((point) => point.source === 'platform' && Math.abs(point.y - 8) < .01));
});

test('a derived pile can be excluded from the current plan', () => {
  const project = createDefaultProject();
  const initial = calculateFoundation(project.plan, project.settings.piles);
  const removed = initial.points[0];
  project.plan.excludedPiles = [{ x: removed.x, y: removed.y }];
  const result = calculateFoundation(project.plan, project.settings.piles);
  assert.equal(result.totalPiles, initial.totalPiles - 1);
  assert.equal(result.points.some((point) => Math.hypot(point.x - removed.x, point.y - removed.y) < .05), false);
});

test('drawn binding lines drive board volume rounded to six-meter stock', () => {
  const project = createDefaultProject();
  project.plan.platforms.forEach((platform) => { platform.binding.mode = 'none'; });
  project.plan.bindingLines = [
    { id: 'b1', x1: 0, y1: 0, x2: 6.1, y2: 0, include: true },
    { id: 'b2', x1: 0, y1: 2, x2: 4, y2: 2, include: true },
    { id: 'ignored', x1: 0, y1: 3, x2: 20, y2: 3, include: false }
  ];
  const result = calculateFoundation(project.plan, project.settings.piles);

  assert.equal(result.bindingLength, 10.1);
  assert.equal(result.bindingLayers, 3);
  assert.equal(result.requiredBoardLength, 30.3);
  assert.equal(result.boardCount, 6);
  assert.equal(result.purchaseBoardLength, 36);
  assert.equal(result.boardWasteLength, 5.7);
  assert.equal(result.boardVolume, 0.27);
});

test('old projects receive editable binding lines from their pile rows', () => {
  const project = createDefaultProject();
  delete project.plan.bindingLines;
  const restored = migrateProject(project);
  assert.deepEqual(restored.plan.bindingLines, bindingLinesFromPileRows(restored.plan.pileRows));
});

test('migration preserves plan, services and price list independently', () => {
  const project = createDefaultProject();
  project.plan.house.w = 12.4;
  project.services.roof = false;
  project.priceMat[0].price = 12345;
  const restored = migrateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(restored.plan.house.w, 12.4);
  assert.equal(restored.services.roof, false);
  assert.equal(restored.priceMat[0].price, 12345);
});

test('known empty starter rates are repaired from the current catalog', () => {
  const project = createDefaultProject();
  const roofWork = project.priceLab.find((item) => item.id === 'LAB-038');
  const expected = roofWork.price;
  roofWork.price = 0;
  const restored = migrateProject(project);
  assert.equal(restored.priceLab.find((item) => item.id === 'LAB-038').price, expected);
});

test('new catalog rows are added to an older saved project', () => {
  const project = createDefaultProject();
  project.priceLab = project.priceLab.filter((item) => !['LAB-108', 'LAB-110'].includes(item.id));
  project.priceMat = project.priceMat.filter((item) => !['MAT-187', 'MAT-189'].includes(item.id));
  const restored = migrateProject(project);
  assert.equal(restored.priceLab.find((item) => item.id === 'LAB-108').price, 1500);
  assert.equal(restored.priceLab.find((item) => item.id === 'LAB-110').price, 8000);
  assert.equal(restored.priceMat.find((item) => item.id === 'MAT-187').price, 841);
  assert.equal(restored.priceMat.find((item) => item.id === 'MAT-189').price, 45000);
  assert.equal(restored.priceMat.find((item) => item.id === 'MAT-190').price, 264);
  assert.equal(restored.priceMat.find((item) => item.id === 'MAT-191').price, 396);
  assert.equal(restored.priceMat.find((item) => item.id === 'MAT-192').price, 528);
});

test('version 60 adhesive is upgraded to the new 650 ml name and price', () => {
  const project = createDefaultProject();
  project.appVersion = 60;
  const adhesive = project.priceMat.find((item) => item.id === 'MAT-009');
  adhesive.name = 'Пена монтажная 800мл';
  adhesive.price = 450;
  const restored = migrateProject(project);
  const upgraded = restored.priceMat.find((item) => item.id === 'MAT-009');
  assert.equal(upgraded.name, 'Пеноклей для СИП-панелей 650 мл');
  assert.equal(upgraded.price, 550);
});

test('version 50 catalog is upgraded to the new frame names and prices once', () => {
  const project = createDefaultProject();
  project.appVersion = 50;
  const thermal = project.priceMat.find((item) => item.id === 'MAT-013');
  thermal.name = 'Термобрус 145х90мм';
  thermal.price = 1;
  const restored = migrateProject(project);
  const upgraded = restored.priceMat.find((item) => item.id === 'MAT-013');
  assert.equal(upgraded.name, 'Термобрус 95×145 мм');
  assert.equal(upgraded.price, 1682);
});

test('version 64 projects receive the uploaded default price list once', () => {
  const project = createDefaultProject();
  project.appVersion = 64;
  project.priceMat.find((item) => item.id === 'MAT-001').price = 2300;
  project.priceLab.find((item) => item.id === 'LAB-041').price = 3500;
  const upgraded = migrateProject(project);
  assert.equal(upgraded.priceMat.find((item) => item.id === 'MAT-001').price, 4000);
  assert.equal(upgraded.priceLab.find((item) => item.id === 'LAB-041').price, 6500);
  upgraded.priceMat.find((item) => item.id === 'MAT-001').price = 4100;
  assert.equal(migrateProject(upgraded).priceMat.find((item) => item.id === 'MAT-001').price, 4100);
});

test('plan geometry drives roof, engineering, finishing and delivery inputs', () => {
  const project = createDefaultProject();
  const before = calculateProject(project);
  // Resize the actual plan, not one room into an already occupied neighbouring room.
  resizeProjectHouse(project, project.plan.house.w + 2, project.plan.house.h);
  const after = calculateProject(project);
  assert.equal(after.inputs.roof.ridgeLength, before.inputs.roof.ridgeLength + 2);
  assert.ok(after.inputs.engineering.cableRoute > before.inputs.engineering.cableRoute);
  assert.ok(after.inputs.internal.ceilingArea > before.inputs.internal.ceilingArea);
  assert.ok(after.inputs.delivery.cargoVolume > before.inputs.delivery.cargoVolume);
});

test('automatic links can be disabled and formulas are editable project data', () => {
  const project = createDefaultProject();
  project.settings.links.roofRidgeFromPlan = false;
  project.settings.roof.ridgeLength = 7.25;
  project.settings.formulas.pileLagScrews = 6;
  const calculation = calculateProject(project);
  assert.equal(calculation.inputs.roof.ridgeLength, 7.25);
  const lagScrews = calculation.lines.find((line) => line.id === 'foundation:binding-lag-screws');
  assert.equal(lagScrews.qty, calculation.foundation.totalPiles * 6);
  assert.equal(lagScrews.catalogId, 'MAT-069');
  assert.equal(calculation.lines.some((line) => /Уголок металлический/.test(line.name)), false);
});

test('project estimate overrides do not change the price list and can be reset', () => {
  const project = createDefaultProject();
  const base = calculateProject(project);
  const pileLine = base.lines.find((line) => line.id === 'foundation:piles');
  const catalogPrice = project.priceMat.find((item) => item.id === pileLine.catalogId).price;
  project.estimateOverrides = [{ lineId: pileLine.id, section: 'foundation', price: catalogPrice + 123 }];
  const overridden = calculateProject(project).lines.find((line) => line.id === pileLine.id);
  assert.equal(overridden.price, catalogPrice + 123);
  assert.equal(overridden.projectOverride, true);
  assert.equal(project.priceMat.find((item) => item.id === pileLine.catalogId).price, catalogPrice);
  project.estimateOverrides = [];
  assert.equal(calculateProject(project).lines.find((line) => line.id === pileLine.id).price, catalogPrice);
});

test('price-list changes reach non-overridden estimate lines while custom project rows join the estimate', () => {
  const project = createDefaultProject();
  const base = calculateProject(project).lines.find((line) => line.id === 'foundation:piles');
  project.priceMat.find((item) => item.id === base.catalogId).price += 500;
  project.customEstimateLines = [{ id: 'custom-foundation-test', section: 'foundation', name: 'Проектная позиция', kind: 'material', unit: 'шт', qty: 3, price: 120, source: 'project-custom', custom: true }];
  const calculation = calculateProject(project);
  assert.equal(calculation.lines.find((line) => line.id === base.id).price, base.price + 500);
  assert.ok(calculation.sections.find((section) => section.key === 'foundation').lines.some((line) => line.id === 'custom-foundation-test'));
  assert.ok(calculation.totals.materials >= 360);
});

test('every default estimate line resolves to a catalog item with a positive price', () => {
  const calculation = calculateProject(createDefaultProject());
  assert.deepEqual(calculation.lines.filter((line) => !line.catalogId), []);
  const unpriced = calculation.lines.filter((line) => line.price <= 0);
  assert.deepEqual(unpriced, []);
});

test('automatic pile rows cover the house perimeter and internal walls at the configured spacing', () => {
  const project = createDefaultProject();
  project.settings.piles.spacing = 2;
  const rows = generateAutoPileRows(project.plan, project.settings.piles.spacing);
  assert.ok(rows.length > 4);
  assert.ok(rows.every((row) => row.auto && row.count >= 2));
  assert.ok(rows.every((row) => Math.hypot(row.x2 - row.x1, row.y2 - row.y1) / (row.count - 1) <= 2.001));
  assert.deepEqual(rows.slice(0, 4).map((row) => row.id), ['auto-top-1', 'auto-right-1', 'auto-bottom-1', 'auto-left-1']);
});

test('node pile layout creates exact shared supports at wall intersections', () => {
  const project = createDefaultProject();
  project.plan.platforms = [];
  project.plan.rooms = [];
  project.plan.walls = [
    { id: 'wall-h', x1: 0, y1: 3, x2: 8, y2: 3 },
    { id: 'wall-v', x1: 4, y1: 0, x2: 4, y2: 6 },
  ];
  const rows = generateAutoPileRows(project.plan, 2.5, { mode: 'nodes', includeInteriorWalls: true });
  project.plan.pileRows = rows;
  project.plan.bindingLines = bindingLinesFromPileRows(rows);
  const foundation = calculateFoundation(project.plan, project.settings.piles);
  assert.equal(foundation.points.filter((point) => Math.abs(point.x - 4) < 0.001 && Math.abs(point.y - 3) < 0.001).length, 1);
  assert.ok(rows.some((row) => Math.hypot(row.x2 - 4, row.y2 - 3) < 0.001));
  assert.ok(rows.some((row) => Math.hypot(row.x1 - 4, row.y1 - 3) < 0.001));
});

test('uniform and contour foundation modes stay inside the house and binding follows rows', () => {
  const project = createDefaultProject();
  project.plan.platforms = [];
  const contourRows = generateAutoPileRows(project.plan, 2, { mode: 'contour' });
  const uniformRows = generateAutoPileRows(project.plan, 2, { mode: 'uniform', rowSpacing: 2 });
  assert.ok(uniformRows.length > contourRows.length);
  assert.ok(uniformRows.every((row) => [row.x1, row.x2].every((x) => x >= 0 && x <= project.plan.house.w) && [row.y1, row.y2].every((y) => y >= 0 && y <= project.plan.house.h)));
  const bindings = bindingLinesFromPileRows(uniformRows);
  assert.equal(bindings.length, uniformRows.length);
  assert.deepEqual(bindings.map((line) => [line.x1, line.y1, line.x2, line.y2]), uniformRows.map((row) => [row.x1, row.y1, row.x2, row.y2]));
});

test('foundation platforms can be excluded without changing the house pile layout', () => {
  const project = createDefaultProject();
  const included = calculateFoundation(project.plan, { ...project.settings.piles, includePlatforms: true });
  const excluded = calculateFoundation(project.plan, { ...project.settings.piles, includePlatforms: false });
  assert.equal(excluded.platformPiles, 0);
  assert.equal(excluded.housePiles, included.housePiles);
  assert.ok(excluded.totalPiles <= included.totalPiles);
});

test('pile rows share one pile at corners and crossing nodes', () => {
  const project = createDefaultProject();
  project.plan.platforms = [];
  project.plan.piles = [];
  project.plan.pileRows = [
    { id: 'horizontal', x1: 0, y1: 4, x2: 10, y2: 4, count: 3, group: 'house' },
    { id: 'vertical', x1: 5, y1: 0, x2: 5, y2: 8, count: 3, group: 'house' },
    { id: 'corner', x1: 10, y1: 4, x2: 10, y2: 8, count: 2, group: 'house' }
  ];
  const foundation = calculateFoundation(project.plan, project.settings.piles);
  assert.equal(foundation.totalPiles, 6, 'the crossing and shared corner are each counted once');
  assert.equal(foundation.points.filter((point) => point.x === 5 && point.y === 4).length, 1);
  assert.equal(foundation.points.filter((point) => point.x === 10 && point.y === 4).length, 1);
});

test('new SIP projects calculate adhesive and fasteners from joints and nodes', () => {
  const project = createDefaultProject();
  const result = calculateProject(project);
  assert.equal(project.settings.sip.consumablesMode, 'node');
  assert.equal(result.sip.consumables.mode, 'node');
  result.sip.consumables.rows.forEach((row) => {
    const joinery = result.sip.joinery.rows.find((item) => item.key === row.key);
    assert.equal(row.foamUnits, Math.ceil((joinery.jointLength + joinery.endBoardLength) * project.settings.formulas.foamUnitsPerJointMeter));
    assert.ok(row.seamCount > 0);
    assert.ok(row.edgeCount > 0);
    if (row.key === 'floor') assert.equal(row.structuralCount, 0, 'floor-to-rostverk screws are represented once by the wall starter node');
    else assert.ok(row.structuralCount > 0);
    assert.match(row.structuralSize, /^8×(180|220|280)$/);
    assert.equal(row.stapleCount, Math.ceil(row.sealLength * project.settings.formulas.sipSealStaplesPerMeter));
  });
  assert.ok(result.lines.some((line) => line.name.includes('3,8×41') && line.name.includes('шт')));
  assert.ok(result.lines.some((line) => line.name.includes('4,2×75') && line.name.includes('шт')));
  assert.ok(result.lines.some((line) => line.id === 'sip:seal-floor' && line.price === 25 && !line.pricePending));
});

test('SIP T-junctions and roof support nodes produce the book fastener set', () => {
  const project = createDefaultProject();
  project.settings.sip.partitionType = 'sip';
  project.settings.roof.type = 'sip';
  const result = calculateProject(project);
  const partitions = result.sip.consumables.rows.find((row) => row.key === 'partitions');
  assert.ok(partitions.universalScrewCount > 0);
  assert.equal(partitions.universalScrewCount % project.settings.formulas.sipUniversalScrewsPerTNode, 0);
  assert.ok(result.lines.some((line) => line.id === 'sip:universal-screws-partitions' && /6×120/.test(line.name)));
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-fasteners' && /точек опирания/.test(line.name)));
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-ridge-plates' && line.price === 80 && !line.pricePending));
  assert.ok(result.lines.some((line) => line.id === 'roof:sip-ridge-plate-screws' && /шт/.test(line.name)));
});

test('quick SIP consumables preserve the version 78 area formulas', () => {
  const project = createDefaultProject();
  project.settings.sip.consumablesMode = 'quick';
  const result = calculateProject(project);
  result.sip.consumables.rows.forEach((row) => {
    const cutting = result.sip.cutting.find((item) => item.key === row.key);
    assert.equal(row.foamUnits, Math.ceil(cutting.panels * project.settings.formulas.foamUnitsPerPanel));
    assert.equal(row.structuralKg, Math.round(cutting.area * project.settings.formulas.structuralFastenerKgPerM2 * 1000) / 1000);
    assert.equal(row.seamKg, Math.round(cutting.area * project.settings.formulas.seamScrewKgPerM2 * 1000) / 1000);
  });
  assert.ok(result.lines.some((line) => line.id === 'sip:spiral-fasteners-floor'));
  assert.ok(result.lines.some((line) => line.id === 'sip:fasteners-floor' && line.catalogId === 'MAT-081' && line.price > 0));
  assert.equal(result.lines.some((line) => /undefined/.test(line.name)), false);
  const flow = calculationFlowRows(project, result).find((row) => row.target === 'Общая позиция «Саморезы конст.»');
  assert.equal(flow.result, result.sip.consumables.totals.structuralKg);
  assert.equal(flow.unit, 'кг');
  assert.ok(flow.result > 0);
});

test('node SIP fasteners cover floor, ceiling and strengthened exterior openings', () => {
  const project = createDefaultProject();
  const withEntrance = calculateProject(project);
  const wallWithEntrance = withEntrance.sip.consumables.rows.find((row) => row.key === 'walls');
  project.plan.openings = [];
  const withoutOpenings = calculateProject(project);
  const wallWithoutOpenings = withoutOpenings.sip.consumables.rows.find((row) => row.key === 'walls');
  assert.ok(wallWithEntrance.structuralCount > wallWithoutOpenings.structuralCount);
  const floor = withEntrance.sip.consumables.rows.find((row) => row.key === 'floor');
  assert.equal(floor.structuralCount, 0, '8x320 is not duplicated between the floor and starter-board rows');
  assert.ok(floor.supportBoardScrewCount > 0);
  assert.equal(floor.universalScrewCount, floor.supportBoardScrewCount);
  assert.ok(withEntrance.sip.consumables.rows.find((row) => row.key === 'ceiling').structuralCount > 0);
  withEntrance.lines.filter((line) => /^sip:fasteners-/.test(line.id)).forEach((line) => {
    assert.equal(line.unit, 'шт');
    assert.equal(Number.isInteger(line.qty), true);
    assert.ok(line.price > 0);
  });
});

test('migration keeps old projects on quick SIP consumables unless they chose a mode', () => {
  const legacy = createDefaultProject();
  legacy.appVersion = 78;
  delete legacy.settings.sip.consumablesMode;
  assert.equal(migrateProject(legacy).settings.sip.consumablesMode, 'quick');

  const explicit = createDefaultProject();
  explicit.appVersion = 78;
  explicit.settings.sip.consumablesMode = 'node';
  assert.equal(migrateProject(explicit).settings.sip.consumablesMode, 'node');
});

test('migration preserves the old area partition formula while new projects use assembly mode', () => {
  const current = createDefaultProject();
  assert.equal(current.settings.sip.partitionCalculationMode, 'linear');
  const legacy = createDefaultProject();
  legacy.appVersion = 120;
  delete legacy.settings.sip.partitionCalculationMode;
  assert.equal(migrateProject(legacy).settings.sip.partitionCalculationMode, 'area');
});

test('old flat-roof projects keep the horizontal calculation until slope mode is selected', () => {
  const legacy = createDefaultProject();
  legacy.appVersion = 121;
  legacy.settings.roof.shape = 'flat';
  delete legacy.settings.roof.flatSlopeMode;
  delete legacy.settings.roof.flatSlopeDirection;
  delete legacy.settings.roof.flatSlopePercent;
  const migrated = migrateProject(legacy);
  const result = calculateProject(migrated);

  assert.equal(migrated.settings.roof.flatSlopeMode, 'none');
  assert.equal(result.roof.geometry.slopeCoefficient, 1);
  assert.equal(result.roof.gableArea, 0);
});

test('version 100 projects copy their protected structural-screw price into the new size rows', () => {
  const legacy = createDefaultProject();
  legacy.appVersion = 100;
  legacy.priceMat = legacy.priceMat.filter((item) => !['MAT-200', 'MAT-201', 'MAT-202', 'MAT-203', 'MAT-204', 'MAT-205'].includes(item.id));
  legacy.priceMat.find((item) => item.id === 'MAT-081').price = 777;
  const migrated = migrateProject(legacy);
  ['MAT-200', 'MAT-201', 'MAT-202', 'MAT-203'].forEach((id) => {
    assert.equal(migrated.priceMat.find((item) => item.id === id).price, 777);
  });
  assert.equal(migrated.priceMat.find((item) => item.id === 'MAT-204').price, 25);
  assert.equal(migrated.priceMat.find((item) => item.id === 'MAT-205').price, 80);
});

test('version 83 catalog contains all SIP panel families at approved prices', () => {
  const project = createDefaultProject();
  const prices = new Map(project.priceMat.map((item) => [item.name, item.price]));
  assert.equal(prices.get('СИП-панель PPS 2500×1250×124 мм'), 5623);
  assert.equal(prices.get('СИП-панель PPS 2500×1250×174 мм'), 6543);
  assert.equal(prices.get('СИП-панель PPS 2500×1250×224 мм'), 7463);
  assert.equal(prices.get('СИП-панель минвата 2500×1250×124 мм'), 8331);
  assert.equal(prices.get('СИП-панель минвата 2500×1250×174 мм'), 10283);
  assert.equal(prices.get('СИП-панель минвата 2500×1250×224 мм'), 12313);
  assert.equal(prices.get('СИП-панель CSP PPS 2500×1250×124 мм'), 7123);
  assert.equal(prices.get('СИП-панель CSP PPS 2500×1250×174 мм'), 8043);
  assert.equal(prices.get('СИП-панель CSP PPS 2500×1250×224 мм'), 8963);
  assert.equal(prices.get('Металлочерепица окрашенный (полиэстер) 0,45 мм'), 840);
});

test('SIP partitions use their selected panel family and thickness', () => {
  const project = createDefaultProject();
  project.settings.sip.partitionType = 'sip';
  project.settings.sip.partitionPanelFamily = 'mineral-wool';
  project.settings.sip.partitionThickness = '174';
  const result = calculateProject(project);
  const partitionPanel = result.lines.find((line) => line.id === 'sip:panel-partitions');
  assert.equal(partitionPanel.catalogId, 'MAT-194');
  assert.equal(partitionPanel.price, 10283);
  assert.ok(result.sip.cutting.some((row) => row.key === 'partitions' && row.panels > 0));
  assert.equal(result.lines.some((line) => line.id === 'sip:partition-board'), false);
});

test('frame partitions can use 50x150 boards with proportional volume and section-specific labor', () => {
  const project = createDefaultProject();
  project.settings.sip.partitionType = 'frame';
  project.settings.sip.partitionFrameSection = '50x100';
  const standard = calculateProject(project);
  const standardBoard = standard.lines.find((line) => line.id === 'sip:partition-board');
  const standardLabor = standard.lines.find((line) => line.id === 'sip:partition-work');
  project.settings.sip.partitionFrameSection = '50x150';
  const deep = calculateProject(project);
  const deepBoard = deep.lines.find((line) => line.id === 'sip:partition-board');
  const deepLabor = deep.lines.find((line) => line.id === 'sip:partition-work');
  assert.equal(standardBoard.catalogId, 'MAT-027');
  assert.equal(deepBoard.catalogId, 'MAT-023');
  assert.equal(Math.round(deepBoard.quantity * 1000), Math.round(standardBoard.quantity * 1500));
  assert.equal(standardLabor.price,2000);
  assert.equal(deepLabor.catalogId,'LAB-018');
  assert.equal(deepLabor.price,2300);
  assert.match(deepBoard.name, /50×150/);
  assert.match(deepBoard.name, /шт × 6 м/);
});

test('frame partition assembly counts studs, plates, opening trim and whole stock boards', () => {
  const project = createDefaultProject();
  const length = 10;
  const base = calculateFramePartitionAssembly({ ...project.plan, openings: [] }, length, project.settings.formulas, '50x100');
  const withDoor = calculateFramePartitionAssembly({
    ...project.plan,
    openings: [{ id: 'inside-door', type: 'door', doorType: 'interior', width: 0.9, height: 2.1, outer: false }],
  }, length, project.settings.formulas, '50x100');
  assert.equal(base.baseStudCount, Math.ceil(length / 0.64) + 1);
  assert.equal(base.plateLength, length * 2);
  assert.equal(withDoor.openingStudCount, 2);
  assert.equal(withDoor.openingTrimLength, 0.9);
  assert.ok(withDoor.boardCount > base.boardCount);
  assert.equal(withDoor.volume, Math.round(withDoor.boardCount * 6 * 0.05 * 0.1 * 1000) / 1000);
});

test('SIP guide keeps printed pages, scope, limits and calculation status for every rule', () => {
  assert.ok(SIP_GUIDE_ENTRIES.length >= 7);
  SIP_GUIDE_ENTRIES.forEach((entry) => {
    assert.ok(entry.pages);
    assert.ok(entry.scope);
    assert.ok(entry.limits);
    assert.ok(['reference', 'candidate', 'confirmed'].includes(entry.status));
  });
});

test('roof covering selection switches metal tile and soft roof OSB', () => {
  const metal = createDefaultProject();
  metal.settings.roof.covering = 'metal-tile';
  const metalResult = calculateProject(metal);
  assert.equal(metalResult.lines.find((line) => line.id === 'roof:cover').catalogId, 'MAT-037');
  assert.equal(metalResult.lines.find((line) => line.id === 'roof:cover').price, 840);

  const soft = createDefaultProject();
  soft.settings.roof.covering = 'soft';
  const softResult = calculateProject(soft);
  assert.equal(softResult.lines.find((line) => line.id === 'roof:cover').catalogId, 'MAT-199');
  assert.ok(softResult.lines.some((line) => line.id === 'roof:roof-osb' && line.qty > 0));
  assert.ok(softResult.lines.some((line) => line.id === 'roof:roof-osb-work' && line.qty > 0));
  assert.equal(softResult.lines.some((line) => line.id === 'roof:roof-screws'), false);
});

test('cold framed gables receive OSB sheets even with profiled covering', () => {
  const project = createDefaultProject();
  project.settings.roof.covering = 'profile';
  project.settings.roof.gableType = 'cold';
  const result = calculateProject(project);
  const osb = result.lines.find((line) => line.id === 'roof:roof-osb');
  assert.equal(osb.catalogId, 'MAT-111');
  assert.ok(osb.qty > 0);
  assert.equal(osb.source, 'gables');
});

test('hip roof adds 25 percent material quantity and 50 percent labor cost without changing the price list', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'hip';
  project.plan.platforms[0].roof.mode = 'cold';
  const result = calculateProject(project);
  const cover = result.lines.find((line) => line.id === 'roof:cover');
  const coverWork = result.lines.find((line) => line.id === 'roof:cover-work');
  const terraceCover = result.lines.find((line) => line.id === 'roof:platform-terrace-main-cover');
  assert.equal(cover.quantityCoefficient, 1.25);
  assert.equal(cover.qty, Math.round(cover.baseQty * 1.25 * 100) / 100);
  assert.equal(coverWork.costCoefficient, 1.5);
  assert.equal(coverWork.price, coverWork.basePrice * 1.5);
  assert.equal(terraceCover.quantityCoefficient, undefined);
  assert.equal(project.priceMat.find((item) => item.id === 'MAT-041').price, 800);
  assert.equal(project.priceLab.find((item) => item.id === 'LAB-031').price, 700);
  assert.equal(result.roof.materialComplexityCoefficient, 1.25);
  assert.equal(result.roof.laborComplexityCoefficient, 1.5);
});

test('gable roof keeps base quantities and labor prices', () => {
  const project = createDefaultProject();
  project.settings.roof.shape = 'gable';
  const result = calculateProject(project);
  const cover = result.lines.find((line) => line.id === 'roof:cover');
  const coverWork = result.lines.find((line) => line.id === 'roof:cover-work');
  assert.equal(cover.quantityCoefficient, undefined);
  assert.equal(coverWork.costCoefficient, undefined);
  assert.equal(coverWork.price, 700);
});
