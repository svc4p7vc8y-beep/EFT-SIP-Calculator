import { automaticLathStep } from '../calculations/roof-lathing.js';
import {drawHouseRectangle, projectDimensions} from './house-dimensions.js';
import {applyParameterTemplate} from './parameter-templates.js';
import {fitFoundationToFloor, needsBuildingFoundationDatum} from './foundation-fit.js';
import { blockDimensions, blockRows } from '../calculations/foundation-block.js';
import {validDimensions} from '../planner/dimensions-3d.js';
import {normalizeTechnicalAssignment} from './technical-assignment.js';
import { exteriorHeight, partitionHeight } from '../../calculations/floor-height.js';
import { normalizeCargoVolumes } from '../calculations/delivery-volume.js';
import { deliveryDefaults, normalizeDelivery } from '../calculations/delivery-options.js';
import { upgradePartitionDoors } from './partition-door-upgrade.js';
import { GATE_MATERIALS } from '../data/garage-gates.js';
import catalog from "../data/default-catalog.json" with { type: "json" };
import { normalizeSipPanelOrder } from '../calculations/sip-panel-order.js';
import { normalizeStairDirection } from "../planner/stair-steps.js";
import { EXTERIOR_MATERIALS, EXTERIOR_LABOR } from '../data/exterior-catalog.js';
import { DEFAULT_EXTERIOR, normalizeExterior } from '../calculations/exterior-model.js';
import { INTERNAL_MATERIALS, INTERNAL_LABOR } from '../data/internal-catalog.js';
import { DEFAULT_INTERNAL, normalizeInternal } from '../calculations/internal-model.js';
import { ENGINEERING_MATERIALS, ENGINEERING_LABOR } from '../data/engineering-catalog.js';
import { utilityModes } from '../calculations/engineering-sources.js';
import { DEFAULT_ENGINEERING, normalizeEngineering, waterModes } from '../calculations/engineering-model.js';
import { normalizeTerracePlatform } from "../../calculations/terrace-model.js";
import {
  DEFAULT_FORMULAS,
  DEFAULT_LINKS,
} from "../calculations/calculation-links.js";
import { bindingLinesFromPileRows } from "../calculations/foundation-model.js";
import {
  createDefaultPriceAdjustments,
  normalizePriceAdjustments,
} from "../calculations/price-adjustments.js";
import { createDefaultRequest, normalizeRequest } from './request-model.js';
import { normalizeEstimateImages } from './estimate-images.js';
import { normalizeProductionCutting } from './production-cutting.js';
import { normalizeFloorOpenings } from '../planner/floor-openings.js';
import { normalizeDocumentation } from './project-documentation.js';
import { DEFAULT_TIERED_ROOF, normalizeTieredRoof } from '../calculations/tiered-roof.js';
import { normalizeResidentialStandards } from './residential-standards.js';
import { createPlacement, normalizePlacement } from './placement-model.js';
import { normalizeEstimateFiles } from './estimate-files.js';
import { normalizeWindowProducts, normalizeWindowPresets, normalizeWindowTariffs } from './window-products.js';
import { normalizeInsideSlab } from '../calculations/inside-slab.js';
import { normalizeFoundationSlab } from '../calculations/foundation-slab.js';
import { normalizeStructuralEngine } from './structural-engine.js';

import {reconcilePlanProducts} from './window-opening-link.js';
export const REACT_PROJECT_VERSION = 245;
// Keep the established storage namespace so upgrading the application does not
// hide the user's autosave or price list. migrateProject upgrades the payload.
export const REACT_AUTOSAVE_KEY = "eft-react-project-v46";
export const REACT_BACKUPS_KEY = "eft-react-backups-v46";

const clone = (value) => structuredClone(value);
const today = () => {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const DEFAULT_PRICE_MATERIALS = [...catalog.priceMat, ...GATE_MATERIALS, ...EXTERIOR_MATERIALS, ...INTERNAL_MATERIALS, ...ENGINEERING_MATERIALS];
const DEFAULT_PRICE_LABOR = [...catalog.priceLab, ...EXTERIOR_LABOR, ...INTERNAL_LABOR, ...ENGINEERING_LABOR];

export function createDefaultPriceLists() {
  return {
    priceMat: clone(DEFAULT_PRICE_MATERIALS),
    priceLab: clone(DEFAULT_PRICE_LABOR),
  };
}

function summarizePriceList(current, defaults) {
  const currentById = new Map((current || []).map((item) => [item.id, item]));
  const defaultById = new Map(defaults.map((item) => [item.id, item]));
  let priceChanged = 0;
  let added = 0;
  let removed = 0;
  currentById.forEach((item, id) => {
    const baseline = defaultById.get(id);
    if (!baseline) added += 1;
    else if (Number(item.price) !== Number(baseline.price)) priceChanged += 1;
  });
  defaultById.forEach((_, id) => {
    if (!currentById.has(id)) removed += 1;
  });
  return { priceChanged, added, removed, total: priceChanged + added + removed };
}

export function summarizePriceCatalogChanges(project) {
  const materials = summarizePriceList(project?.priceMat, DEFAULT_PRICE_MATERIALS);
  const labor = summarizePriceList(project?.priceLab, DEFAULT_PRICE_LABOR);
  return {
    priceChanged: materials.priceChanged + labor.priceChanged,
    added: materials.added + labor.added,
    removed: materials.removed + labor.removed,
    total: materials.total + labor.total,
  };
}

function polygonRoom(id, name, points, extra = {}) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    id,
    name,
    points: points.map(([x, y]) => ({ x, y })),
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
    include: true,
    bearing: false,
    ceilingMode: "flat",
    ...extra,
  };
}

export function createDefaultPlan() {
  const e = 0.174;
  const plan = {
    house: { w: 8.66, h: 12.975 },
    wallHeight: 2.5,
    wallThickness: 0.174,
    partitionThickness: 0.1,
    partitionJunctions: 'butt',
    zoom: 100,
    showPiles: true,
    showBinding: true,
    showPlan: true,
    showRoof: false,
    showStructuralFrame: false,
    showLabels: true,
    showDimensions: true,
    existingBuilding: null,
    attachment: null,
    rooms: [
      polygonRoom(
        "room-1",
        "Спальня / шкаф",
        [
          [e, e],
          [4.874, e],
          [4.874, 4.204],
          [e, 4.204],
        ],
        { note: "шкаф" },
      ),
      polygonRoom("room-2", "Спальня", [
        [4.874, e],
        [8.486, e],
        [8.486, 3.374],
        [4.874, 3.374],
      ]),
      polygonRoom("room-3", "Спальня", [
        [e, 4.204],
        [3.174, 4.204],
        [3.174, 8.331],
        [e, 8.331],
      ]),
      polygonRoom(
        "room-4",
        "Коридор",
        [
          [4.874, 3.374],
          [8.486, 3.374],
          [8.486, 5.4],
          [4.874, 5.4],
          [4.874, 9.126],
          [7.5, 9.126],
          [7.5, 9.884],
          [4.874, 9.884],
          [4.874, 8.331],
          [3.174, 8.331],
          [3.174, 4.204],
          [4.874, 4.204],
        ],
        { note: "помещение неправильной формы" },
      ),
      polygonRoom("room-5", "Котельная", [
        [4.874, 5.4],
        [8.486, 5.4],
        [8.486, 7.025],
        [4.874, 7.025],
      ]),
      polygonRoom("room-6", "Санузел", [
        [4.874, 7.025],
        [8.486, 7.025],
        [8.486, 9.126],
        [4.874, 9.126],
      ]),
      polygonRoom(
        "room-7",
        "Кухня-гостиная",
        [
          [e, 8.331],
          [4.874, 8.331],
          [4.874, 9.884],
          [7.286, 9.884],
          [7.286, 12.801],
          [e, 12.801],
        ],
        { note: "подсобка кухни" },
      ),
      polygonRoom("room-8", "Подсобка кухни", [
        [7.286, 9.884],
        [8.486, 9.884],
        [8.486, 12.801],
        [7.286, 12.801],
      ]),
    ],
    walls: [],
    wallGaps: [],
    openings: [
      {
        id: "door-main",
        type: "door",
        doorType: "entrance",
        width: 0.96,
        height: 2.05,
        hinge: "right",
        swing: "out",
        x: 8.573,
        y: 4.45,
        orientation: "v",
        outer: true,
      },
    ],
    dimensions: [],
    annotations: [],
    platforms: [
      normalizeTerracePlatform({
        id: "terrace-main",
        kind: "terrace",
        x: 0,
        y: 12.975,
        w: 8.66,
        h: 2.425,
        include: true,
        steps: 3,
        stairWidth: 1.6,
        riser: 0.18,
        tread: 0.3,
        stairSide: "bottom",
        stairDirection: "toward",
      }),
      normalizeTerracePlatform({
        id: "porch-main",
        kind: "porch",
        x: 8.66,
        y: 3.374,
        w: 1,
        h: 2.1,
        include: true,
        steps: 3,
        stairWidth: 1,
        riser: 0.175,
        tread: 0.28,
        stairSide: "right",
        stairDirection: "toward",
      }),
    ],
    pileRows: [
      {
        id: "pile-top",
        name: "Верхний ряд",
        x1: 0,
        y1: 0,
        x2: 8.66,
        y2: 0,
        count: 5,
        group: "house",
      },
      {
        id: "pile-mid",
        name: "Средний ряд",
        x1: 0,
        y1: 6.4875,
        x2: 8.66,
        y2: 6.4875,
        count: 5,
        group: "house",
      },
      {
        id: "pile-bottom",
        name: "Нижний ряд",
        x1: 0,
        y1: 12.975,
        x2: 8.66,
        y2: 12.975,
        count: 5,
        group: "house",
      },
      {
        id: "pile-left",
        name: "Левый ряд",
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 12.975,
        count: 7,
        group: "house",
      },
      {
        id: "pile-right",
        name: "Правый ряд",
        x1: 8.66,
        y1: 0,
        x2: 8.66,
        y2: 12.975,
        count: 7,
        group: "house",
      },
    ],
    piles: [],
  };
  plan.bindingLines = bindingLinesFromPileRows(plan.pileRows);
  return plan;
}

export function createEmptyPlan() {
  const plan = {
    house: { w: 10, h: 8 },
    wallHeight: 2.5,
    wallThickness: 0.174,
    partitionThickness: 0.1,
    partitionJunctions: 'butt',
    zoom: 100,
    showPiles: true,
    showBinding: true,
    showPlan: true,
    showRoof: false,
    showStructuralFrame: false,
    showLabels: true,
    showDimensions: true,
    existingBuilding: null,
    attachment: null,
    rooms: [],
    walls: [],
    wallGaps: [],
    openings: [],
    dimensions: [],
    annotations: [],
    platforms: [],
    piles: [],
    pileRows: [
      {
        id: "pile-top",
        name: "Верхний ряд",
        x1: 0,
        y1: 0,
        x2: 10,
        y2: 0,
        count: 6,
        group: "house",
      },
      {
        id: "pile-mid",
        name: "Средний ряд",
        x1: 0,
        y1: 4,
        x2: 10,
        y2: 4,
        count: 6,
        group: "house",
      },
      {
        id: "pile-bottom",
        name: "Нижний ряд",
        x1: 0,
        y1: 8,
        x2: 10,
        y2: 8,
        count: 6,
        group: "house",
      },
    ],
  };
  plan.bindingLines = bindingLinesFromPileRows(plan.pileRows);
  return plan;
}

/** A truly clean drawing sheet. Nominal size only keeps the first view readable. */
export function createBlankPlan() {
  const plan = createEmptyPlan();
  plan.house = { w: 10, h: 8, contourDefined: false };
  plan.pileRows = [];
  plan.bindingLines = [];
  plan.piles = [];
  plan.excludedPiles = [];
  return plan;
}

/**
 * Creates an editable upper-floor sheet from the current house contour.
 * The first-floor plan remains the compatibility source for the foundation.
 */
export function createUpperFloorPlan(basePlan = createEmptyPlan()) {
  const source = normalizePlan(basePlan);
  return {
    ...createBlankPlan(),
    house: clone(source.house),
    existingBuilding: clone(source.existingBuilding),
    attachment: clone(source.attachment),
    wallHeight: source.wallHeight,
    wallThickness: source.wallThickness,
    partitionThickness: source.partitionThickness,
    partitionJunctions: source.partitionJunctions,
    zoom: source.zoom,
    showPiles: false,
    showBinding: false,
    showPlan: true,
    showRoof: false,
    showStructuralFrame: false,
    showLabels: source.showLabels !== false,
    showDimensions: source.showDimensions !== false,
    rooms: [],
    walls: [],
    wallGaps: [],
    openings: [],
    dimensions: [],
    annotations: [],
    platforms: [],
    piles: [],
    pileRows: [],
    bindingLines: [],
    excludedPiles: [],
    floorOpening: { x: 0, y: 0, width: 0, length: 0, direction: "right" },
  };
}

export function ensureProjectFloorCount(project, requestedCount) {
  const count = Math.max(1, Math.min(2, Math.round(Number(requestedCount) || 1)));
  const existing = Array.isArray(project.upperFloors) ? project.upperFloors : [];
  const upperFloors = existing
    .slice(0, Math.max(0, count - 1))
    .map((plan) => normalizePlan(plan));
  while (upperFloors.length < count - 1) {
    upperFloors.push(createUpperFloorPlan(project.plan));
  }
  project.meta = { ...(project.meta || {}), floors: count };
  project.upperFloors = upperFloors;
  return project;
}

export function createCompactPlan() {
  const e = 0.174;
  const plan = createEmptyPlan();
  plan.house = { w: 10, h: 7 };
  plan.rooms = [
    polygonRoom("compact-kitchen", "Кухня", [
      [e, e],
      [3.2, e],
      [3.2, 3.2],
      [e, 3.2],
    ]),
    polygonRoom("compact-bath", "Санузел", [
      [3.2, e],
      [5.2, e],
      [5.2, 2.45],
      [3.2, 2.45],
    ]),
    polygonRoom("compact-boiler", "Котельная", [
      [5.2, e],
      [7, e],
      [7, 2.45],
      [5.2, 2.45],
    ]),
    polygonRoom("compact-bed1", "Спальня 1", [
      [7, e],
      [9.826, e],
      [9.826, 3.45],
      [7, 3.45],
    ]),
    polygonRoom("compact-living", "Гостиная", [
      [e, 3.2],
      [5.2, 3.2],
      [5.2, 6.826],
      [e, 6.826],
    ]),
    polygonRoom("compact-hall", "Холл", [
      [3.2, 2.45],
      [7, 2.45],
      [7, 4.25],
      [5.2, 4.25],
      [5.2, 3.2],
      [3.2, 3.2],
    ]),
    polygonRoom("compact-bed2", "Спальня 2", [
      [5.2, 4.25],
      [9.826, 4.25],
      [9.826, 6.826],
      [5.2, 6.826],
    ]),
  ];
  plan.pileRows = [
    {
      id: "compact-row-1",
      name: "Ряд 1",
      x1: 0,
      y1: 0,
      x2: 10,
      y2: 0,
      count: 6,
      group: "house",
    },
    {
      id: "compact-row-2",
      name: "Ряд 2",
      x1: 0,
      y1: 3.5,
      x2: 10,
      y2: 3.5,
      count: 6,
      group: "house",
    },
    {
      id: "compact-row-3",
      name: "Ряд 3",
      x1: 0,
      y1: 7,
      x2: 10,
      y2: 7,
      count: 6,
      group: "house",
    },
  ];
  plan.bindingLines = bindingLinesFromPileRows(plan.pileRows);
  return plan;
}

export function createDefaultProject() {
  const plan = createDefaultPlan();
  const prices = createDefaultPriceLists();
  const project = {
    format: "eft-project",
    schemaVersion: 4,
    appVersion: REACT_PROJECT_VERSION,
    technicalAssignment: null,
    documentation: normalizeDocumentation(),
    savedAt: new Date().toISOString(),
    meta: {
      projectNum: "0001",
      projectName: "",
      projectDescription: "",
      customer: "",
      phone: "",
      email: "",
      buildingType: "Жилой дом",
      address: "",
      author: "",
      date: today(),
      floors: 1,
    },
    plan,
    upperFloors: [],
    placement: createPlacement(),
    windowProducts: [],
    windowPresets: [],
    windowTariffs: [],
    estimateImages: [],
    estimateFiles: [],
    construction: {
      floorPanels: [],
      wallPanels: [],
      ceilingPanels: [],
      splines: [],
      starterBoards: [],
      topBoards: [],
      edgeBoards: [],
      rafters: [],
      mauerlat: [],
      lath: [],
      counterLath: [],
    },
    nodes: [],
    services: {
      foundation: true,
      sipFloor: true,
      sipSecondFloor: true,
      sipWalls: true,
      sipCeiling: true,
      partitions: true,
      roof: true,
      terrace: true,
      openings: true,
      windows: true,
      doors: true,
      delivery: true,
      engineeringElectric: false,
      engineeringPlumbing: false,
      engineeringSewerage: false,
      engineeringVentilation: false,
      engineeringHeating: false,
      internalFinish: false,
      externalFinish: false,
    },
    settings: {
      windowInstallationRateRubM2:3000,
      piles: {
        pileType: "screw",
        bindingOnly: false,
        screwPileVariant: "108-2500",
        pileExposureMm: 300,
        blockDimensions: blockDimensions(),
        blockInstallation: true,
        blocksPerSupport: 1,
        spacing: 2.5,
        autoLayoutMode: "uniform",
        layoutReference: "outer",
        autoRowSpacing: 2.5,
        autoIncludeInteriorWalls: true,
        includePlatforms: true,
        autoSyncBinding: true,
        boardVolumePerMeter: 0.0225,
        bindingLayers: 3,
        bindingType: "boards",
        bindingBoardWidthMm: 50,
        bindingBoardHeightMm: 150,
        boardStockLength: 6,
        concreteBase: { enabled: true, length: null, anchorSpacingM: 1.2, anchorCount: null },
      },
      foundation: normalizeFoundationSlab(),
      insideSlab: normalizeInsideSlab(),
      structuralEngine: normalizeStructuralEngine(),
      sip: {
        floorThickness: "224",
        wallThickness: "174",
        ceilingThickness: "224",
        floorPanelFamily: "pps",
        wallPanelFamily: "pps",
        ceilingPanelFamily: "pps",
        partitionType: "frame",
        partitionFrameSection: "50x100",
        partitionCalculationMode: "linear",
        partitionThickness: "124",
        partitionPanelFamily: "pps",
        floorPanelWidth: "1.25",
        secondFloorThickness: "224",
        secondFloorPanelFamily: "pps",
        secondFloorPanelWidth: "1.25",
        ceilingPanelWidth: "1.25",
        connectorType: "board-pack",
        wastePercent: 5,
        consumablesMode: "node",
        foamScope: "joints-and-edges",
      },
      terrace: { deckBoard: '45x145' },
      nodeFasteners: {
        reservePercent: 10,
        packSizes: {},
        lastCalculatedAt: null,
      },
      productionCutting: normalizeProductionCutting(),
      roof: {
        sipPanelThickness: null,
        lathOverhangFrontM:0,
        lathOverhangBackM:0,
        shape: "gable",
        ridgeAxis: "x",
        flatSlopeMode: "none",
        flatSlopeDirection: "back",
        flatSlopePercent: 3,
        flatFrameDepthMm: 300,
        flatParapetMode: "none",
        flatParapetHeightMm: 900,
        flatOpenSide: "back",
        flatOpenOverhangMm: 500,
        flatDrainCount: 2,
        flatCoverSystem: "sheet",
        flatDeckMaterial: "csp",
        flatDeckLayers: 2,
        flatOsbThicknessMm: 12,
        flatOsbLayers: 2,
        flatOsbFastenersKgPerM2: 0.1,
        flatWaterproofUpstandMm: 900,
        flatWaterproofOutsideMm: 100,
        type: "cold",
        sipFrameMode: "standard",
        includeCovering: true,
        covering: "profile",
        ridgeHeight: 1.8,
        ridgeLength: 9.66,
        wastePercent: 10,
        warmPercent: 0,
        eaveOverhang: 0.5,
        gableOverhang: 0.3,
        structureMode: "auto",
        rafterSystem: "hanging",
        rafterStep: 0.6,
        rafterSection: "50x150",
        hangingRiegelEnabled: true,
        hangingRiegelHeightPercent: 50,
        layeredFrameEnabled: true,
        layeredFrameMode: 'auto',
        layeredFrameCount: 2,
        layeredFramePositions: [],
        layeredFramePostSpacingMode: 'auto',
        layeredFramePostSpacingMm: 1000,
        lathStep: automaticLathStep('profile'),
        lathStepCovering: 'profile',
        slateWindClips: false,
        mauerlatLayout: "perimeter",
        mauerlatProfile: "100x150",
        mauerlatFastener: "sip-screws",
        rafterSupportConnection: "nails",
        showRoofCover: true,
        showMauerlat: true,
        showRafters: true,
        showLath: true,
        showCounterLath: false,
        includeEaveTrim: true,
        includeVergeTrim: false,
        includeRidgeSeal: false,
        includeGutter: false,
        snowGuards: { mode: "none", firstLength: null, secondLength: null, materialPrice: null, laborPrice: null },
        gableType: "auto",
        gableCount: 2,
        gableSideTypes: { first: 'auto', second: 'auto' },
        tiered: clone(DEFAULT_TIERED_ROOF),
      },
      delivery: {
        ...deliveryDefaults,
        distance: 30,
        volumeGroups: {},
        trips: 2,
        cargoVolume: 40,
        baseTrip: 7000,
        perKm: 50,
        unloadingPerM3: 500,
      },
      engineering: {
        ...clone(DEFAULT_ENGINEERING),
      },
      internal: clone(DEFAULT_INTERNAL),
      external: {
        facadeArea: 130,
        windArea: 100,
        insulationArea: 110,
        woodArea: 40,
        metalArea: 120,
        soffitArea: 63,
        cornerLength: 14,
        ...clone(DEFAULT_EXTERIOR),
      },
      print: {
        includePlan: true,
        separatePlanSheets: true,
        includeRoof: false,
        separatePileSheet: false,
        separateRoofSheet: true,
        showContour: true,
        showRooms: true,
        showOpenings: true,
        showPlatforms: true,
        showPiles: true,
        showBinding: true,
        showDimensions: true,
        compactAccessories: true,
        maximumCompact: false,
        superCompact: false,
        includeLabor: true,
        includeAccessories: true,
      },
      links: clone(DEFAULT_LINKS),
      formulas: clone(DEFAULT_FORMULAS),
      priceAdjustments: createDefaultPriceAdjustments(),
    },
    priceMat: prices.priceMat,
    priceLab: prices.priceLab,
    request: createDefaultRequest({
      projectNum: "0001",
      customer: "",
      address: "",
      author: "",
      date: today(),
    }),
    estimateOverrides: [],
    sipPanelOrder: normalizeSipPanelOrder(),
    customEstimateLines: [],
    customEstimateGroups: [],
  };
  project.settings.residentialStandards = normalizeResidentialStandards(null, project);
  return project;
}

export function createProjectWithCurrentPrices(currentProject) {
  const next = createDefaultProject();
  if (Array.isArray(currentProject?.priceMat))
    next.priceMat = clone(currentProject.priceMat);
  if (Array.isArray(currentProject?.priceLab))
    next.priceLab = clone(currentProject.priceLab);
  if (currentProject?.settings?.residentialStandards)
    next.settings.residentialStandards = normalizeResidentialStandards(currentProject.settings.residentialStandards, next);
  return next;
}

export function createNewBlankProject(currentProject, details = {}) {
  const next = createProjectWithCurrentPrices(currentProject);
  next.plan = createBlankPlan();
  // New house geometry already includes both gable overhangs. Imported
  // projects and any explicit template additions retain their own values.
  next.settings.formulas.roofRidgeExtra=0;
  next.meta.projectName = String(details.projectName || '').trim();
  next.meta.customer = String(details.customer || '').trim();
  next.meta.address = String(details.address || '').trim();
  next.meta.buildingType = details.buildingType || 'Жилой дом';
  const size = projectDimensions(details.length, details.width);
  if (size?.error) throw new Error(size.error);
  if (size) drawHouseRectangle(next.plan, size);
  if (details.template) applyParameterTemplate(next, details.template);
  // Prepare the complete first revision before saving or opening a shared tab.
  if (needsBuildingFoundationDatum(next)) fitFoundationToFloor(next);
  next.plan.showPiles = false;
  next.plan.showBinding = false;
  return next;
}

export function normalizePlan(plan) {
  const fallback = createDefaultPlan();
  if (!plan?.house || !Array.isArray(plan.rooms)) return fallback;
  const normalizedPileRows = Array.isArray(plan.pileRows)
    ? plan.pileRows
    : fallback.pileRows;
  const house = { ...fallback.house, ...plan.house };
  const floorOpeningWidth = Math.min(
    Math.max(0, Number(plan.floorOpening?.width) || 0),
    Math.max(0, Number(house.w) || 0),
  );
  const floorOpeningLength = Math.min(
    Math.max(0, Number(plan.floorOpening?.length) || 0),
    Math.max(0, Number(house.h) || 0),
  );
  const hasFloorOpening = floorOpeningWidth > 0 && floorOpeningLength > 0;
  const centeredX = hasFloorOpening
    ? Math.max(0, ((Number(house.w) || 0) - floorOpeningWidth) / 2)
    : 0;
  const centeredY = hasFloorOpening
    ? Math.max(0, ((Number(house.h) || 0) - floorOpeningLength) / 2)
    : 0;
  const floorOpeningX = Number.isFinite(Number(plan.floorOpening?.x))
    ? Number(plan.floorOpening.x)
    : centeredX;
  const floorOpeningY = Number.isFinite(Number(plan.floorOpening?.y))
    ? Number(plan.floorOpening.y)
    : centeredY;
  return {
    ...fallback,
    ...plan,
    ...(plan.coldWallIndices!=null?{coldWallIndices:[...new Set((Array.isArray(plan.coldWallIndices)?plan.coldWallIndices:[])
      .filter(i=>Number.isInteger(i)&&i>=0&&i<(house.points?.length||4)))]}:{}),
    ...(plan.coldDividers!=null?{coldDividers:(Array.isArray(plan.coldDividers)?plan.coldDividers:[])
      .filter(d=>d&&Number.isInteger(d.from)&&Number.isInteger(d.to)&&d.from!==d.to&&house.points?.[d.from]&&house.points?.[d.to])}:{}),
    facades:Array.isArray(plan.facades)?plan.facades.filter(f=>f&&typeof f==='object'&&typeof f.id==='string').slice(0,24).map(f=>({...f,posts:Array.isArray(f.posts)?f.posts.slice(0,12).map(Number):[],links:Array.isArray(f.links)?f.links.slice(0,50):[]})):[],
    partitionJunctions: plan.partitionJunctions === 'axes' ? 'axes' : 'butt',
    house,
    existingBuilding: Array.isArray(plan.existingBuilding?.points) && plan.existingBuilding.points.length >= 3
      ? { id: 'existing-1', referenceOnly: true, wallHeightMm: null, baseZMm: null, ...plan.existingBuilding }
      : null,
    attachment: plan.attachment?.wallMode === 'existing' && Array.isArray(plan.attachment.sharedEdges)
      ? { ...plan.attachment, wallMode: 'existing' }
      : null,
    floorType: plan.floorType === 'attic' ? 'attic' : 'regular',
    wallHeight: exteriorHeight(plan),
    partitionHeight: plan.floorType === 'attic' ? partitionHeight(plan) : exteriorHeight(plan),
    atticHorizontalCeiling: plan.atticHorizontalCeiling === true,
    rooms: plan.rooms.map((room, index) => ({
      include: true,
      bearing: false,
      ceilingMode: "flat",
      id: room.id || `room-${index + 1}`,
      ...room,
      ceilingMode:
        room.ceilingMode === "open"
          ? "open-rafter"
          : room.ceilingMode || "flat",
    })),
    platforms: (plan.platforms || []).map(normalizeTerracePlatform),
    openings: (plan.openings || []).map((opening) => ({
      includeInEstimate: true,
      subtractFromSip: true,
      ...opening,
      ...(opening.type === "window" ? { windowType: opening.windowType || "standard" } : {}),
      ...(opening.type === "door" && opening.doorType === "garage"
        ? { garageDoorType: opening.garageDoorType || "sectional-warm" }
        : {}),
      ...(opening.type === "door" && opening.doorType !== "garage" && opening.outer !== false
        ? { entranceDoorType: opening.entranceDoorType || "standard" }
        : {}),
    })),
    excludedPiles: plan.excludedPiles || [],
    pileRows: normalizedPileRows,
    bindingLines: Array.isArray(plan.bindingLines)
      ? plan.bindingLines
      : bindingLinesFromPileRows(normalizedPileRows),
    piles: plan.piles || [],
    annotations: Array.isArray(plan.annotations) ? plan.annotations : [],
    floorOpening: {
      x: Math.max(0, Math.min(floorOpeningX, Math.max(0, house.w - floorOpeningWidth))),
      y: Math.max(0, Math.min(floorOpeningY, Math.max(0, house.h - floorOpeningLength))),
      width: floorOpeningWidth,
      length: floorOpeningLength,
      direction: normalizeStairDirection(plan.floorOpening?.direction),
    },
    ...(Array.isArray(plan.floorOpenings)?{floorOpenings:normalizeFloorOpenings(plan.floorOpenings).map(o=>({...o,direction:normalizeStairDirection(o.direction)}))}:{}),
  };
}

const V51_FRAME_CATALOG_IDS = new Set([
  "MAT-013",
  "MAT-014",
  "MAT-015",
  "MAT-186",
  "MAT-187",
  "MAT-188",
]);
const V61_CATALOG_IDS = new Set(["MAT-009"]);
const V65_CATALOG_IDS = new Set([
  "MAT-001",
  "MAT-013",
  "MAT-015",
  "MAT-037",
  "MAT-038",
  "MAT-039",
  "MAT-040",
  "MAT-041",
  "MAT-050",
  "MAT-069",
  "MAT-076",
  "MAT-082",
  "MAT-083",
  "MAT-084",
  "MAT-086",
  "MAT-089",
  "MAT-094",
  "MAT-186",
  "MAT-187",
  "LAB-002",
  "LAB-031",
  "LAB-033",
  "LAB-041",
  "LAB-042",
]);
const V83_CATALOG_IDS = new Set([
  "MAT-010",
  "MAT-011",
  "MAT-012",
  "MAT-037",
  "MAT-193",
  "MAT-194",
  "MAT-195",
  "MAT-196",
  "MAT-197",
  "MAT-198",
  "MAT-199",
  "LAB-112",
  "LAB-113",
]);

function normalizeCatalog(items, defaults, upgradeIds = new Set()) {
  if (!Array.isArray(items)) return clone(defaults);
  const defaultById = new Map(defaults.map((item) => [item.id, item]));
  const normalized = items.map((item) => {
    const fallback = defaultById.get(item.id);
    if (fallback && upgradeIds.has(item.id)) return clone(fallback);
    const normalizedItem = Number(item.price) === 0 && Number(fallback?.price) > 0
      ? { ...item, price: fallback.price, ...(fallback.priceEstimated ? { priceEstimated: true, priceNote: fallback.priceNote } : {}) }
      : { ...item };
    if (Number(normalizedItem.price) > 0) delete normalizedItem.pricePending;
    return normalizedItem;
  });
  const existingIds = new Set(normalized.map((item) => item.id));
  return normalized.concat(
    defaults.filter((item) => !existingIds.has(item.id)).map(clone),
  );
}

export function migrateProject(raw) {
  const base = createDefaultProject();
  if (!raw || typeof raw !== "object") return base;
  const savedVersion = Number(raw.appVersion);
  const preserveLegacyConsumables =
    (!Number.isFinite(savedVersion) || savedVersion < 79) &&
    !raw.settings?.sip?.consumablesMode;
  const preserveLegacyPartitionCalculation =
    (!Number.isFinite(savedVersion) || savedVersion < 121) &&
    !raw.settings?.sip?.partitionCalculationMode;
  const upgradeFrameCatalog =
    !Number.isFinite(savedVersion) || savedVersion < 51;
  const upgradeV61Catalog = !Number.isFinite(savedVersion) || savedVersion < 61;
  const upgradeV65Catalog = !Number.isFinite(savedVersion) || savedVersion < 65;
  const upgradeV83Catalog = !Number.isFinite(savedVersion) || savedVersion < 83;
  const materialUpgradeIds = new Set([
    ...(upgradeFrameCatalog ? V51_FRAME_CATALOG_IDS : []),
    ...(upgradeV61Catalog ? V61_CATALOG_IDS : []),
    ...(upgradeV65Catalog
      ? [...V65_CATALOG_IDS].filter((id) => id.startsWith("MAT-"))
      : []),
    ...(upgradeV83Catalog
      ? [...V83_CATALOG_IDS].filter((id) => id.startsWith("MAT-"))
      : []),
  ]);
  const laborUpgradeIds = new Set([
    ...(upgradeV65Catalog
      ? [...V65_CATALOG_IDS].filter((id) => id.startsWith("LAB-"))
      : []),
    ...(upgradeV83Catalog
      ? [...V83_CATALOG_IDS].filter((id) => id.startsWith("LAB-"))
      : []),
  ]);
  const params = Array.isArray(raw.params)
    ? raw.params.map((entry) => Number(entry?.val) || 0)
    : [];
  const meta = raw.meta || {
    projectNum: raw.projectNum || "",
    customer: raw.cust || "",
    address: raw.addr || "",
    author: raw.author || "",
    date: raw.date || today(),
    floors: Number(raw.floors) || 1,
  };
  const plan = normalizePlan(raw.plan);
  upgradePartitionDoors(plan,savedVersion);
  if (params[3]) plan.wallHeight = params[3];
  const requestedFloorCount = Math.max(
    1,
    Math.min(2, Math.round(Number(meta.floors) || 1)),
  );
  const upperFloors = (Array.isArray(raw.upperFloors) ? raw.upperFloors : [])
    .slice(0, requestedFloorCount - 1)
    .map(normalizePlan);
  for(const upper of upperFloors)upgradePartitionDoors(upper,savedVersion,false);
  // Older upper floors copied the footprint but lost the two host-wall links.
  // Repair only an unchanged copied footprint; an edited upper contour keeps
  // its own wall layout and must be reconciled by the project author.
  if ((!Number.isFinite(savedVersion) || savedVersion < 230) && plan.attachment?.wallMode === 'existing') {
    for (const upper of upperFloors) {
      if (!upper.attachment && JSON.stringify(upper.house.points) === JSON.stringify(plan.house.points)) {
        upper.existingBuilding = clone(plan.existingBuilding);
        upper.attachment = clone(plan.attachment);
      }
    }
  }
  while (upperFloors.length < requestedFloorCount - 1) {
    upperFloors.push(createUpperFloorPlan(plan));
  }
  const normalizedPriceMat = normalizeCatalog(
    raw.priceMat,
    base.priceMat,
    materialUpgradeIds,
  );
  // Only the former standard C21 price is upgraded; project-specific edits stay intact.
  if (!Number.isFinite(savedVersion) || savedVersion < 173) {
    const c21 = normalizedPriceMat.find((item) => item.id === "MAT-041");
    if (c21 && Number(c21.price) === 620) c21.price = 800;
  }
  const normalizedPriceLab = normalizeCatalog(raw.priceLab, base.priceLab, laborUpgradeIds);
  const oldStairs = normalizedPriceLab.find(row=>row.id==='LAB-044');
  let estimateOverrides = Array.isArray(raw.estimateOverrides) ? raw.estimateOverrides : [];
  if (!Number.isFinite(savedVersion) || savedVersion < 242) {
    // Never reinterpret an explicitly priced flight as a square metre.
    estimateOverrides = estimateOverrides.map(o=>o.lineId==='terrace:steps-work' &&
      (o.price!=null || o.qty!=null) && (!o.unit || o.unit==='шт')
      ? {...o,unit:'шт',price:o.price ?? (oldStairs?.unit==='шт' ? oldStairs.price : 8000)} : o);
    if (!raw.localPriceCatalog && !raw.sharedPriceCatalog) {
      for (const [id,unit,previous] of [['LAB-044','шт',8000],['LAB-ROOF-SLATE','м2',700]]) {
        const row = normalizedPriceLab.find(item=>item.id===id);
        if (row?.unit===unit && Number(row.price)===previous)
          Object.assign(row,base.priceLab.find(item=>item.id===id));
      }
    }
  }
  // Only replace the old bundled rates once. Restored catalogs, offline
  // server snapshots, project overrides and subsequent edits stay untouched.
  if ((!Number.isFinite(savedVersion) || savedVersion < 239) && !raw.localPriceCatalog && !raw.sharedPriceCatalog) {
    for (const [rows,defaults,id,previous,oldName] of [
      [normalizedPriceMat,base.priceMat,'MAT-180',9500],
      [normalizedPriceLab,base.priceLab,'LAB-068',7500],
      [normalizedPriceMat,base.priceMat,'MAT-217',900,'Порог межкомнатный'],
    ]) {
      const row=rows.find(item=>item.id===id);
      const current=defaults.find(item=>item.id===id);
      if (row && current && row.unit===current.unit && row.name===(oldName||current.name) && Number(row.price)===previous) {
        row.price=current.price;
        if (oldName) Object.assign(row,{name:current.name,priceNote:current.priceNote,priceEstimated:current.priceEstimated});
      }
    }
  }
  // Replace only the untouched old reference rate; retain a saved custom rate.
  if (!Number.isFinite(savedVersion) || savedVersion < 178) {
    const snowWork = normalizedPriceLab.find((item) => item.id === "LAB-037");
    if (snowWork && Number(snowWork.price) === 2500) snowWork.price = 550;
  }
  if (!Number.isFinite(savedVersion) || savedVersion < 173) {
    const profileWork = normalizedPriceLab.find((item) => item.id === "LAB-031");
    if (profileWork?.name === "Монтаж кровельного покрытия — профлист С-21")
      profileWork.name = "Монтаж кровельного покрытия — профлист";
  }
  const savedMaterialIds = new Set(
    (Array.isArray(raw.priceMat) ? raw.priceMat : []).map((item) => item.id),
  );
  // Upgrade the old standard rate only; keep individual saved price edits.
  if (!Number.isFinite(savedVersion) || savedVersion < 165) {
    const deck = normalizedPriceMat.find(item => item.id === 'MAT-028');
    const board = normalizedPriceMat.find(item => item.id === 'MAT-006');
    if (deck && (!savedMaterialIds.has(deck.id) || Number(deck.price) === 26400)) {
      deck.price = Math.round(Number(board?.price || 340) / (.045 * .145) * 100) / 100;
    }
  }
  const legacyStructuralPrice = Number(
    (Array.isArray(raw.priceMat) ? raw.priceMat : []).find(
      (item) => item.id === "MAT-081",
    )?.price,
  );
  if (legacyStructuralPrice > 0) {
    normalizedPriceMat.forEach((item) => {
      if (
        ["MAT-200", "MAT-201", "MAT-202", "MAT-203"].includes(item.id) &&
        !savedMaterialIds.has(item.id)
      )
        item.price = legacyStructuralPrice;
    });
  }
  const migrated = {
    ...base,
    ...raw,
    format: "eft-project",
    schemaVersion: 4,
    appVersion: REACT_PROJECT_VERSION,
    meta: { ...base.meta, ...meta, floors: requestedFloorCount },
    dimensions3d: validDimensions(raw.dimensions3d),
    documentation: normalizeDocumentation(raw.documentation),
    plan,
    upperFloors,
    placement: normalizePlacement(raw.placement,[plan,...upperFloors]),
    windowProducts: normalizeWindowProducts(raw.windowProducts),
    windowPresets: normalizeWindowPresets(raw.windowPresets),
    windowTariffs: normalizeWindowTariffs(raw.windowTariffs),
    estimateImages: normalizeEstimateImages(raw.estimateImages),
    estimateFiles: normalizeEstimateFiles(raw.estimateFiles),
    construction: Object.fromEntries(
      Object.keys(base.construction).map((key) => [
        key,
        Array.isArray(raw.construction?.[key]) ? raw.construction[key] : [],
      ]),
    ),
    nodes: Array.isArray(raw.nodes)
      ? raw.nodes.filter((node) => node && typeof node === "object")
      : [],
    services: { ...base.services, ...(raw.services || {}), windows: raw.services?.windows ?? (raw.services?.openings !== false), doors: raw.services?.doors ?? (raw.services?.openings !== false) },
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      piles: {
        ...base.settings.piles, autoLayoutMode: 'nodes', ...(raw.settings?.piles || {}),
        blockDimensions: blockDimensions(raw.settings?.piles?.blockDimensions),
        blocksPerSupport: blockRows(raw.settings?.piles?.blocksPerSupport),
        blockInstallation: raw.settings?.piles?.blockInstallation !== false,
        screwPileVariant: ['legacy', '108-2500', '89-3000', '89-2500', '76-2500'].includes(raw.settings?.piles?.screwPileVariant)
          ? raw.settings.piles.screwPileVariant : (!Number.isFinite(savedVersion) || savedVersion < 235) ? 'legacy' : '108-2500',
        concreteBase: { ...base.settings.piles.concreteBase, ...(raw.settings?.piles?.concreteBase || {}) },
      },
      foundation: normalizeFoundationSlab(raw.settings?.foundation),
      insideSlab: normalizeInsideSlab(raw.settings?.insideSlab || {}),
      structuralEngine: normalizeStructuralEngine(raw.settings?.structuralEngine),
      sip: {
        ...base.settings.sip,
        connectorType: 'thermal',
        ...(raw.settings?.sip || {}),
        ...(preserveLegacyConsumables ? { consumablesMode: "quick" } : {}),
        ...(preserveLegacyPartitionCalculation
          ? { partitionCalculationMode: "area" }
          : {}),
      },
      terrace: {
        ...base.settings.terrace,
        deckBoard: ['none','28x145'].includes(raw.settings?.terrace?.deckBoard) ? raw.settings.terrace.deckBoard : '45x145',
      },
      nodeFasteners: {
        ...base.settings.nodeFasteners,
        ...(raw.settings?.nodeFasteners || {}),
        packSizes: {
          ...base.settings.nodeFasteners.packSizes,
          ...(raw.settings?.nodeFasteners?.packSizes || {}),
        },
      },
      roof: {
        ...base.settings.roof,
        ...(savedVersion >= 309 && savedVersion < 456 ? {includeEaveTrim:false} : {}),
        ...(!Number.isFinite(savedVersion) || savedVersion < 309 ? {
          includeEaveTrim:true,includeVergeTrim:true,includeRidgeSeal:true,
        } : {}),
        ...(raw.settings?.roof || {}),
        lathStep: raw.settings?.roof?.lathStep > 0
          ? raw.settings.roof.lathStep : automaticLathStep(raw.settings?.roof?.covering || 'profile'),
        lathStepCovering: raw.settings?.roof?.lathStepCovering || raw.settings?.roof?.covering || 'profile',
        lathOverhangFrontM:Math.max(0,Math.min(2,Number(raw.settings?.roof?.lathOverhangFrontM)||0)),
        lathOverhangBackM:Math.max(0,Math.min(2,Number(raw.settings?.roof?.lathOverhangBackM)||0)),
        sipPanelThickness: ['124','174','224'].includes(String(raw.settings?.roof?.sipPanelThickness))?String(raw.settings.roof.sipPanelThickness):String(raw.settings?.sip?.ceilingThickness||base.settings.sip.ceilingThickness),
        snowGuards: { ...base.settings.roof.snowGuards, ...(raw.settings?.roof?.snowGuards || {}) },
        gableSideTypes: { ...base.settings.roof.gableSideTypes, ...(raw.settings?.roof?.gableSideTypes || {}) },
        tiered: normalizeTieredRoof(raw.settings?.roof?.tiered),
      },
      productionCutting: normalizeProductionCutting(raw.settings?.productionCutting),
      delivery: {
        ...base.settings.delivery,
        ...normalizeDelivery(raw.settings?.delivery),
        volumeGroups: normalizeCargoVolumes(raw.settings?.delivery?.volumeGroups),
      },
      engineering: {
        ...normalizeEngineering({
          ...base.settings.engineering,
          ...(raw.settings?.engineering || {}),
          ...waterModes(raw.settings?.engineering || {}, raw.settings?.links?.engineeringFromPlan),
          ...utilityModes(raw.settings?.engineering || {}, raw.settings?.links?.engineeringFromPlan, DEFAULT_ENGINEERING),
          // Existing active estimates retain their old eight-line calculation
          // until the manager explicitly upgrades the engineering section.
          assemblyVersion: raw.settings?.engineering?.assemblyVersion
            ?? (Object.entries(raw.services || {}).some(([key, value]) => key.startsWith('engineering') && value) ? 0 : 1),
        }),
      },
      internal: normalizeInternal({
        ...base.settings.internal,
        ...(raw.settings?.internal || {}),
        // Existing projects retain the exact former formula until the manager
        // explicitly switches them to the room-by-room assembly.
        assemblyVersion: raw.settings?.internal?.assemblyVersion ?? 0,
        mode: raw.settings?.internal?.mode ?? 'legacy',
      }),
      external: normalizeExterior({
        ...base.settings.external,
        ...(raw.settings?.external || {}),
        assemblyVersion: raw.settings?.external?.assemblyVersion ?? (raw.services?.externalFinish ? 0 : 1),
      }),
      print: { ...base.settings.print, ...(raw.settings?.print || {}) },
      links: { ...base.settings.links, ...(raw.settings?.links || {}) },
      formulas: {
        ...base.settings.formulas,
        ...(raw.settings?.formulas || {}),
        // User-approved v197 scheme: replace the former standard double plate.
        ...((!Number.isFinite(savedVersion) || savedVersion < 197) && Number(raw.settings?.formulas?.partitionTopPlateLayers) === 2 ? {partitionTopPlateLayers:1} : {}),
      },
      priceAdjustments: normalizePriceAdjustments(
        raw.settings?.priceAdjustments,
      ),
    },
    priceMat: normalizedPriceMat,
    priceLab: normalizedPriceLab,
    request: normalizeRequest(raw.request, meta),
    estimateOverrides,
    sipPanelOrder: normalizeSipPanelOrder(raw.sipPanelOrder),
    customEstimateLines: Array.isArray(raw.customEstimateLines)
      ? raw.customEstimateLines
      : [],
    customEstimateGroups: Array.isArray(raw.customEstimateGroups)
      ? raw.customEstimateGroups.filter((group) => group && typeof group.id === 'string' && typeof group.name === 'string')
      : [],
  };
  reconcilePlanProducts(migrated);
  migrated.technicalAssignment = raw.technicalAssignment ? normalizeTechnicalAssignment(raw.technicalAssignment, migrated) : null;
  migrated.settings.residentialStandards = normalizeResidentialStandards(raw.settings?.residentialStandards, migrated);
  return migrated;
}

export function loadInitialProject() {
  try {
    const saved = localStorage.getItem(REACT_AUTOSAVE_KEY);
    return saved ? migrateProject(JSON.parse(saved)) : createDefaultProject();
  } catch {
    return createDefaultProject();
  }
}
