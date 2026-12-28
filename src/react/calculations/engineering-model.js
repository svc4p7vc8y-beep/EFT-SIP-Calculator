const n = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const ceil = (value) => Math.ceil(Math.max(0, n(value)));
const reserve = (value, factor) => {
  // 100 × 1.1 × 10 can be 1100.0000000000002. Remove only floating-point noise.
  const tenths = Math.max(0, n(value)) * factor * 10;
  return Math.ceil(tenths - 2 * Number.EPSILON * tenths) / 10;
};
const rank = { rough: 0, prefinish: 1, complete: 2 };

export const ENGINEERING_STAGES = [
  { value: 'rough', label: 'Черновая · трассы и закладные' },
  { value: 'prefinish', label: 'Предчистовая · точки готовы, без приборов' },
  { value: 'complete', label: 'Полная · приборы и пуск' },
];

export const VENTILATION_SOLUTIONS = [
  { value: 'natural', label: 'Бюджетная · КИВ + вытяжка мокрых зон' },
  { value: 'decentralized', label: 'С рекуперацией · комнатные рекуператоры' },
  { value: 'supply', label: 'Компактная · общий приток с подогревом + вытяжка' },
];

export const HEATING_BOILERS = [
  { value: 'none', label: 'Без котла · только тёплый пол' },
  { value: 'electric', label: 'Электрический котёл' },
  { value: 'gas', label: 'Газовый котёл' },
];
export const ELECTRIC_BOILER_POWERS = [6, 9, 12, 15, 18, 24].map(value => ({ value: String(value), label: `${value} кВт` }));
export const GAS_BOILER_POWERS = [12, 18, 24, 30, 35].map(value => ({ value: String(value), label: `${value} кВт` }));

export const EXTERNAL_SEWER_HINT = 'Укажите длину наружной трассы. Труба, прокладка и траншея пока не учтены.';

export const DEFAULT_ENGINEERING = {
  assemblyVersion: 1,
  reserve: 1.1,
  includeDesign: true,
  cableRoute: 120,
  electricPoints: 50,
  waterPipe: 100,
  waterPoints: 5,
  sewerLength: 20,
  sewerPoints: 5,
  ventDuct: 25,
  ventGrilles: 5,
  electricStage: 'prefinish',
  electricAuto: true,
  socketPoints: 24,
  switchPoints: 9,
  lightPoints: 12,
  powerPoints: 5,
  electricCircuits: 7,
  electricPanel: true,
  electricGrounding: true,
  waterStage: 'prefinish',
  waterAuto: true,
  waterSource: 'well',
  wellRings: 6,
  wellRoute: 15,
  wellPump: true,
  wellAutomation: true,
  frostProtection: true,
  waterFilter: true,
  sewerStage: 'prefinish',
  sewerAuto: true,
  sewerSystem: 'rings',
  externalSewerLength: 0,
  septicRings: 4,
  fanStack: true,
  ventilationStage: 'complete',
  ventilationAuto: true,
  ventilationSolution: 'natural',
  supplyDevices: 4,
  extractFans: 2,
  roofPassages: 2,
  transferGrilles: 3,
  heatingStage: 'complete',
  heatingAuto: true,
  heatingArea: 90,
  underfloorHeating: true,
  heatingPipeStepMm: 150,
  heatingMaxLoopLength: 80,
  screedThicknessMm: 70,
  heatingBoilerType: 'electric',
  heatingBoilerPowerKw: 12,
  heatingWaterproofing: true,
  heatingMesh: true,
  heatingRoomThermostats: 6,
};

function descriptor(catalogId, qty, group, key, extra = {}) {
  if (!(n(qty) > 0)) return null;
  return { catalogId, qty, group, key, ...extra };
}

// Older projects had one switch for both water fields and a second switch
// for all utilities. Keep manual lengths and the existing point count when
// the global link was off. Only the old 100 m placeholder follows area.
export function waterModes(settings, engineeringFromPlan) {
  const auto = settings.waterAuto !== false;
  const legacyUnlinked = engineeringFromPlan === false && settings.waterPointsAuto == null;
  return {
    waterAuto: auto && (!legacyUnlinked || n(settings.waterPipe, DEFAULT_ENGINEERING.waterPipe) === DEFAULT_ENGINEERING.waterPipe),
    waterPointsAuto: settings.waterPointsAuto ?? (auto && !legacyUnlinked),
  };
}

export function normalizeEngineering(settings = {}, inputs = {}, metrics = {}) {
  const s = { ...DEFAULT_ENGINEERING, ...settings };
  const linked = inputs || {};
  const hasLinked = (key) => linked[key] !== undefined && linked[key] !== null;
  const hasRoomArea = metrics?.roomArea !== undefined && metrics?.roomArea !== null;
  const hasWetRooms = inputs?.wetRooms !== undefined && inputs?.wetRooms !== null;
  const totalElectric = Math.max(0, Math.round(n(linked.electricPoints, s.electricPoints)));
  const wetRooms = Math.max(0, Math.round(n(inputs.wetRooms, s.extractFans)));
  const roomArea = Math.max(0, n(metrics.roomArea, s.supplyDevices * 25));
  const electricAuto = (s.electricPointsAuto ?? s.electricAuto) && hasLinked('electricPoints');
  const ventilationAuto = s.ventilationPointsAuto ?? s.ventilationAuto;
  const electric = inputs.systems?.electric;
  const devices = electric?.pointMode === 'placed' ? electric.devices : null;
  const socketPoints = devices?.socketPoints ?? (electricAuto ? ceil(totalElectric * 0.48) : ceil(s.socketPoints));
  const switchPoints = devices?.switchPoints ?? (electricAuto ? ceil(totalElectric * 0.18) : ceil(s.switchPoints));
  const lightPoints = devices?.lightPoints ?? (electricAuto ? ceil(totalElectric * 0.24) : ceil(s.lightPoints));
  const powerPoints = devices?.powerPoints ?? (electricAuto ? Math.max(totalElectric ? 1 : 0, totalElectric - socketPoints - switchPoints - lightPoints) : ceil(s.powerPoints));
  const drawnCircuits = electric?.mode === 'routes' && electric.routes.circuits;
  return {
    ...s,
    reserve: Math.max(1, n(s.reserve, 1.1)),
    cableRoute: s.electricAuto ? n(linked.cableRoute, s.cableRoute) : n(s.cableRoute),
    electricPoints: electricAuto ? totalElectric : socketPoints + switchPoints + lightPoints + powerPoints,
    socketPoints,
    switchPoints,
    lightPoints,
    powerPoints,
    electricCircuits: electricAuto ? (drawnCircuits || (totalElectric ? Math.max(3, ceil(totalElectric / 8)) : 0)) : ceil(s.electricCircuits),
    waterPipe: s.waterAuto ? n(linked.waterPipe, s.waterPipe) : n(s.waterPipe),
    waterPoints: (s.waterPointsAuto ?? s.waterAuto) && hasLinked('waterPoints') ? ceil(linked.waterPoints) : ceil(s.waterPoints),
    sewerLength: s.sewerAuto ? n(linked.sewerLength, s.sewerLength) : n(s.sewerLength),
    sewerPoints: (s.sewerPointsAuto ?? s.sewerAuto) && hasLinked('sewerPoints') ? ceil(linked.sewerPoints) : ceil(s.sewerPoints),
    ventDuct: s.ventilationAuto ? n(linked.ventDuct, s.ventDuct) : n(s.ventDuct),
    ventGrilles: ventilationAuto && hasLinked('ventGrilles') ? ceil(linked.ventGrilles) : ceil(s.ventGrilles),
    supplyDevices: ventilationAuto && hasRoomArea ? ceil(roomArea / 25) : ceil(s.supplyDevices),
    extractFans: ventilationAuto && hasWetRooms ? wetRooms : ceil(s.extractFans),
    roofPassages: ventilationAuto && hasWetRooms ? ceil(wetRooms / 2) : ceil(s.roofPassages),
    transferGrilles: ventilationAuto && hasWetRooms ? wetRooms : ceil(s.transferGrilles),
    wellRings: Math.max(1, ceil(s.wellRings)),
    septicRings: Math.max(1, ceil(s.septicRings)),
    wellRoute: Math.max(0, n(s.wellRoute)),
    externalSewerLength: Math.max(0, n(s.externalSewerLength)),
    heatingArea: s.heatingAuto && hasRoomArea ? Math.max(0, roomArea) : Math.max(0, n(s.heatingArea)),
    heatingPipeStepMm: Math.max(100, Math.min(300, ceil(s.heatingPipeStepMm) || 150)),
    heatingMaxLoopLength: Math.max(50, Math.min(120, ceil(s.heatingMaxLoopLength) || 80)),
    screedThicknessMm: Math.max(50, Math.min(150, ceil(s.screedThicknessMm) || 70)),
    heatingBoilerPowerKw: Math.max(3, Math.min(60, n(s.heatingBoilerPowerKw, 12))),
    heatingRoomThermostats: Math.max(0, ceil(s.heatingRoomThermostats)),
  };
}

function heatingBoilerCatalogId(s) {
  if (s.heatingBoilerType === 'none') return null;
  if (s.heatingBoilerType === 'gas') return 'ENG-MAT-HEAT-BOILER-GAS';
  const powers = [6, 9, 12, 15, 18, 24];
  const power = powers.find(value => value >= s.heatingBoilerPowerKw) || 24;
  return `ENG-MAT-HEAT-BOILER-E${power}`;
}

function heatingLines(s) {
  const stageName = ENGINEERING_STAGES.find(item => item.value === s.heatingStage)?.label.split(' · ')[0] || '';
  const group = `Отопление · ${stageName}`;
  const area = s.heatingArea;
  const floorEnabled = s.underfloorHeating && area > 0;
  const pipePerSquareMeter = (1000 / s.heatingPipeStepMm) * 1.05;
  const pipeLength = reserve(area * pipePerSquareMeter, s.reserve);
  const loops = Math.max(1, ceil(pipeLength / s.heatingMaxLoopLength));
  const extraScreedLayers = Math.max(0, (s.screedThicknessMm - 50) / 10);
  const lines = [];
  if (s.includeDesign) lines.push(descriptor('ENG-LAB-HEAT-DESIGN', 1, group, 'heating-design'));
  if (floorEnabled) {
    if (s.heatingWaterproofing) lines.push(descriptor('ENG-MAT-HEAT-WATERPROOFING', reserve(area, s.reserve), group, 'heating-waterproofing'));
    if (s.heatingMesh) lines.push(descriptor('ENG-MAT-HEAT-MESH', reserve(area, s.reserve), group, 'heating-mesh'));
    lines.push(
      descriptor('ENG-MAT-HEAT-PEX16', pipeLength, group, 'heating-pex'),
      descriptor('ENG-MAT-HEAT-TIES', ceil(pipeLength * 2.5), group, 'heating-ties'),
      descriptor('ENG-MAT-HEAT-MANIFOLD', loops, group, 'heating-manifold'),
      descriptor('ENG-MAT-HEAT-DAMPER', reserve(Math.sqrt(area) * 4, s.reserve), group, 'heating-damper'),
      descriptor('ENG-LAB-HEAT-FLOOR', area, group, 'heating-floor-work'),
      descriptor('ENG-LAB-HEAT-PRESSURE', 1, group, 'heating-pressure-test'),
    );
    lines.push(
      descriptor('ENG-MAT-HEAT-SCREED-BASE', area, `${group} · стяжка ${s.screedThicknessMm} мм`, 'heating-screed-base-material'),
      descriptor('ENG-LAB-HEAT-SCREED-BASE', area, `${group} · стяжка ${s.screedThicknessMm} мм`, 'heating-screed-base-work'),
      descriptor('ENG-MAT-HEAT-SCREED-EXTRA', area * extraScreedLayers, `${group} · стяжка ${s.screedThicknessMm} мм`, 'heating-screed-extra'),
    );
  }
  if (floorEnabled && rank[s.heatingStage] >= 1) lines.push(descriptor('ENG-MAT-HEAT-THERMOSTAT', s.heatingRoomThermostats, group, 'heating-thermostats'));
  if (rank[s.heatingStage] >= 1 && s.heatingBoilerType !== 'none') lines.push(
    descriptor(heatingBoilerCatalogId(s), 1, group, 'heating-boiler'),
    descriptor('ENG-MAT-HEAT-SAFETY', 1, group, 'heating-safety'),
    descriptor('ENG-LAB-HEAT-BOILER', 1, group, 'heating-boiler-work'),
  );
  if (rank[s.heatingStage] >= 2 && s.heatingBoilerType !== 'none') lines.push(descriptor('ENG-LAB-HEAT-COMMISSION', 1, group, 'heating-commission'));
  return lines;
}

function electricLines(s, source) {
  const lines = [], factor = s.reserve;
  const points = s.socketPoints + s.switchPoints + s.lightPoints + s.powerPoints;
  const route = reserve(s.cableRoute, factor);
  // Measured cables already include the electrical bill's end allowances and reserve.
  const cables = source?.mode === 'routes' ? source.routes.parts : null;
  const split = cables ? cables.unknown || 0 : route;
  const heavy = cables ? cables.heavy || 0 : s.cableRoute > 0 ? reserve(s.powerPoints * 8, factor) : 0;
  const prepPoints = s.socketPoints + s.switchPoints + s.powerPoints;
  const powerCircuits = s.dedicatedPowerLines ? s.powerPoints
    : Math.min(s.electricCircuits, Math.max(1, ceil(s.powerPoints / 2)));
  const group = `Электрика · ${ENGINEERING_STAGES.find(item => item.value === s.electricStage)?.label.split(' · ')[0] || ''}`;
  if (s.includeDesign) lines.push(descriptor('ENG-LAB-ELEC-DESIGN', 1, group, 'electric-design'));
  lines.push(
    descriptor('MAT-125', (cables?.light || 0) + split * 0.45, group, 'electric-cable-light'),
    descriptor('MAT-126', (cables?.power || 0) + split * 0.55, group, 'electric-cable-power'),
    descriptor('MAT-127', heavy, group, 'electric-cable-heavy'),
    descriptor('MAT-130', route, group, 'electric-conduit'),
    descriptor('MAT-134', ceil(route * 2), group, 'electric-clips'),
    descriptor('MAT-136', ceil(points / 6), group, 'electric-boxes'),
    descriptor('MAT-133', ceil(points * 3), group, 'electric-terminals'),
    descriptor('ENG-MAT-ELEC-CONSUMABLE', 1, group, 'electric-consumables'),
    descriptor('LAB-071', s.cableRoute, group, 'electric-pull'),
    descriptor('LAB-072', s.cableRoute, group, 'electric-route'),
    descriptor('LAB-073', ceil(points / 6), group, 'electric-box-work'),
  );
  if (rank[s.electricStage] >= 1) {
    lines.push(
      descriptor('MAT-135', prepPoints, group, 'electric-podrozetnik'),
      descriptor('MAT-132', s.lightPoints, group, 'electric-light-base'),
      descriptor('LAB-078', prepPoints, group, 'electric-podrozetnik-work'),
    );
    if (s.electricPanel) lines.push(
      descriptor('MAT-142', 1, group, 'electric-panel'),
      descriptor('ENG-MAT-ELEC-PANEL-KIT', 1, group, 'electric-panel-kit'),
      descriptor('MAT-128', 1, group, 'electric-main-breaker'),
      descriptor('MAT-141', 1, group, 'electric-rcd'),
      descriptor('MAT-123', Math.max(1, s.electricCircuits - powerCircuits), group, 'electric-breakers'),
      descriptor('MAT-124', powerCircuits, group, 'electric-power-breakers'),
      descriptor('MAT-137', 1, group, 'electric-voltage-relay'),
      descriptor('ENG-LAB-ELEC-PANEL', 1, group, 'electric-panel-work'),
    );
    if (s.electricGrounding) lines.push(
      descriptor('ENG-MAT-ELEC-GROUND', 1, group, 'electric-ground'),
      descriptor('ENG-LAB-ELEC-GROUND', 1, group, 'electric-ground-work'),
    );
  }
  if (rank[s.electricStage] >= 2) lines.push(
    descriptor('MAT-138', s.socketPoints, group, 'electric-sockets'),
    descriptor('MAT-139', s.powerPoints, group, 'electric-power-sockets'),
    descriptor('MAT-129', s.switchPoints, group, 'electric-switches'),
    descriptor('ENG-MAT-ELEC-FRAME', prepPoints, group, 'electric-frames'),
    descriptor('MAT-140', s.lightPoints, group, 'electric-lights'),
    descriptor('LAB-079', prepPoints, group, 'electric-terminal-work'),
    descriptor('ENG-LAB-ELEC-LIGHT', s.lightPoints, group, 'electric-light-work'),
  );
  return lines;
}

function wellLines(s, group) {
  const lines = [
    descriptor('ENG-MAT-WELL-RING', s.wellRings, group, 'well-rings'),
    descriptor('ENG-LAB-WELL-RING', s.wellRings, group, 'well-ring-work'),
    descriptor('ENG-LAB-WELL-EARTH', Math.round(s.wellRings * 0.95 * 10) / 10, group, 'well-earth'),
    descriptor('ENG-MAT-WELL-SEAL', s.wellRings, group, 'well-seal'),
    descriptor('ENG-MAT-WELL-COVER', 1, group, 'well-cover'),
    descriptor('ENG-MAT-WELL-HATCH', 1, group, 'well-hatch'),
    descriptor('ENG-MAT-WELL-BOTTOM-FILTER', 1, group, 'well-filter-bed'),
    descriptor('ENG-LAB-WELL-HEAD', 1, group, 'well-head-work'),
  ];
  return [...lines,...waterEntryLines(s,group,false)];
}

function waterEntryLines(s,group,borehole) {
  const lines=[
    descriptor('ENG-MAT-PND32', reserve(s.wellRoute, s.reserve), group, 'well-pnd'),
    descriptor('ENG-LAB-WATER-TRENCH', s.wellRoute, group, 'well-trench'),
  ];
  if (s.frostProtection) lines.push(
    descriptor('ENG-MAT-WATER-INSULATION', reserve(s.wellRoute, s.reserve), group, 'well-insulation'),
    descriptor('ENG-MAT-WATER-HEAT-CABLE', reserve(Math.min(s.wellRoute, 10), s.reserve), group, 'well-heat-cable'),
  );
  if (s.wellPump) lines.push(
    descriptor(borehole?'ENG-MAT-BOREHOLE-PUMP':'ENG-MAT-WELL-PUMP', 1, group, 'well-pump'),
    descriptor('ENG-MAT-WELL-SUSPENSION', 1, group, 'well-suspension'),
    descriptor(borehole?'LAB-088':'ENG-LAB-WELL-PUMP', 1, group, 'well-pump-work'),
  );
  if (s.wellAutomation) lines.push(
    descriptor('ENG-MAT-WELL-AUTOMATION', 1, group, 'well-automation',
      borehole?{name:'Автоматика скважинного насоса (справочно)'}:{}),
    descriptor('ENG-LAB-WELL-AUTOMATION', 1, group, 'well-automation-work'),
  );
  if (!borehole && s.waterFilter) lines.push(descriptor('ENG-MAT-WATER-FILTER', 1, group, 'well-water-filter'));
  return lines;
}

// A separate quote for the water source, regardless of the indoor plumbing stage.
export const BOREHOLE = descriptor('ENG-MAT-BOREHOLE', 1, 'Водоснабжение · скважина', 'borehole');

function waterLines(s) {
  const group = `Водоснабжение · ${ENGINEERING_STAGES.find(item => item.value === s.waterStage)?.label.split(' · ')[0] || ''}`;
  const lines = [
    descriptor('MAT-159', reserve(s.waterPipe, s.reserve), group, 'water-pipe'),
    descriptor('ENG-MAT-WATER-FITTINGS', s.waterPoints, group, 'water-fittings'),
    descriptor('LAB-089', s.waterPipe, group, 'water-pipe-work'),
    descriptor('ENG-LAB-WATER-ROUGH-POINT', s.waterPoints, group, 'water-points-work'),
  ];
  if (s.includeDesign) lines.push(descriptor('LAB-092', 1, group, 'water-design'));
  if (s.waterSource === 'borehole') lines.push(BOREHOLE);
  if (rank[s.waterStage]>=1 && s.waterSource==='borehole' && s.boreholeEntry)
    lines.push(...waterEntryLines(s,'Водоснабжение · скважинный ввод',true));
  if (rank[s.waterStage]>=1 && s.waterSource!=='well' && s.mainFilter) lines.push(
    descriptor('ENG-MAT-WATER-FILTER',1,group,'main-filter'),
    descriptor('LAB-098',1,group,'main-filter-work'));
  if (rank[s.waterStage]>=2) {
    if (s.storageHeater) lines.push(descriptor('MAT-178',1,group,'water-heater'),descriptor('LAB-094',1,group,'water-heater-work'));
    if (s.sanitaryFixtures) lines.push(
      descriptor('MAT-182',1,group,'washbasin'),descriptor('MAT-185',1,group,'toilet'),
      descriptor('MAT-184',ceil(s.mixerCount??2),group,'mixers'));
  }
  if (rank[s.waterStage] >= 1 && s.waterSource === 'well') lines.push(...wellLines(s, 'Водоснабжение · колодец'));
  if (rank[s.waterStage] >= 1) lines.push(descriptor('LAB-081', 1, group, 'water-test'));
  if (rank[s.waterStage] >= 2) lines.push(
    descriptor('ENG-MAT-WATER-TERMINAL', s.waterPoints, group, 'water-terminals'),
    descriptor('ENG-LAB-WATER-TERMINAL', s.waterPoints, group, 'water-terminal-work'),
  );
  return lines;
}

function sewerLines(s, source) {
  const pipes = source?.mode === 'routes' ? source.routes.parts : null;
  const split = pipes ? pipes.unknown || 0 : s.sewerLength;
  const group = `Канализация · ${ENGINEERING_STAGES.find(item => item.value === s.sewerStage)?.label.split(' · ')[0] || ''}`;
  const lines = [
    descriptor('ENG-MAT-SEWER50', reserve((pipes?.[50] || 0) + split * 0.65, s.reserve), group, 'sewer-pipe-50'),
    descriptor('MAT-158', reserve((pipes?.[110] || 0) + split * 0.35, s.reserve), group, 'sewer-pipe-110'),
    descriptor('ENG-MAT-SEWER-FITTINGS', s.sewerPoints, group, 'sewer-fittings'),
    descriptor('ENG-LAB-SEWER-ROUGH-POINT', s.sewerPoints, group, 'sewer-point-work'),
  ];
  if (s.includeDesign) lines.push(descriptor('LAB-091', 1, group, 'sewer-design'));
  if (rank[s.sewerStage] >= 1) {
    lines.push(
      descriptor('MAT-158', reserve(s.externalSewerLength, s.reserve), group, 'sewer-outdoor-pipe'),
      descriptor('LAB-085', s.externalSewerLength, group, 'sewer-outdoor-work'),
      descriptor('LAB-093', Math.round(s.externalSewerLength * 0.7 * 10) / 10, group, 'sewer-trench'),
    );
    if (s.sewerSystem === 'rings') lines.push(
      descriptor('ENG-MAT-WELL-RING', s.septicRings, 'Канализация · септик из колец', 'septic-rings'),
      descriptor('ENG-LAB-WELL-RING', s.septicRings, 'Канализация · септик из колец', 'septic-ring-work'),
      descriptor('ENG-MAT-WELL-SEAL', s.septicRings, 'Канализация · септик из колец', 'septic-seal'),
      descriptor('ENG-MAT-WELL-COVER', 1, 'Канализация · септик из колец', 'septic-cover'),
      descriptor('ENG-MAT-WELL-HATCH', 1, 'Канализация · септик из колец', 'septic-hatch'),
      descriptor('ENG-MAT-SEPTIC-FILTER', 1, 'Канализация · септик из колец', 'septic-filter'),
      descriptor('ENG-LAB-WELL-EARTH', Math.round(s.septicRings * 0.95 * 10) / 10, 'Канализация · септик из колец', 'septic-earth'),
      descriptor('ENG-LAB-WELL-HEAD', 1, 'Канализация · септик из колец', 'septic-head-work'),
    );
    if (s.sewerSystem === 'bio') lines.push(
      descriptor('ENG-MAT-BIO-STATION', 1, 'Канализация · станция очистки', 'sewer-bio'),
      descriptor('ENG-LAB-BIO-STATION', 1, 'Канализация · станция очистки', 'sewer-bio-work'),
    );
    if (s.fanStack) lines.push(
      descriptor('ENG-MAT-SEWER-FAN', 1, group, 'sewer-fan-stack'),
      descriptor('LAB-097', 1, group, 'sewer-fan-stack-work'),
    );
    lines.push(descriptor('LAB-087', 1, group, 'sewer-test'));
  }
  if (rank[s.sewerStage] >= 2) lines.push(descriptor('ENG-LAB-SEWER-TERMINAL', s.sewerPoints, group, 'sewer-terminal-work'));
  return lines;
}

function ventilationLines(s, source) {
  const stageName = ENGINEERING_STAGES.find(item => item.value === s.ventilationStage)?.label.split(' · ')[0] || '';
  const group = `Вентиляция · ${stageName}`;
  const devicePoints = s.supplyDevices + s.extractFans;
  const ducts = source?.mode === 'routes' ? source.routes.parts : null;
  const flat = reserve(ducts?.flat || 0, s.reserve);
  const circular = reserve(ducts ? (ducts.round || 0) + (ducts.unknown || 0) : s.ventDuct, s.reserve);
  const duct = circular + flat;
  const lines = [
    descriptor('ENG-MAT-VENT-SLEEVE', devicePoints, group, 'vent-sleeves'),
    descriptor('ENG-LAB-VENT-SIP-HOLE', devicePoints, group, 'vent-sip-holes'),
    descriptor('MAT-166', circular, group, 'vent-duct'),
    descriptor('MAT-167', flat, group, 'vent-duct-flat'),
    descriptor('MAT-169', ceil(duct * 1.5), group, 'vent-holders'),
    descriptor('MAT-175', ceil(duct / 3), group, 'vent-connectors'),
    descriptor('MAT-170', ceil(duct / 5), group, 'vent-elbows'),
    descriptor('MAT-171', ceil(duct / 12), group, 'vent-sealant'),
    descriptor('LAB-103', s.ventDuct, group, 'vent-duct-work'),
    descriptor('ENG-LAB-VENT-PREP-POINT', devicePoints, group, 'vent-prep-work'),
  ];
  if (s.includeDesign) lines.push(descriptor('LAB-104', 1, group, 'vent-design'));
  if (rank[s.ventilationStage] >= 1) lines.push(
    descriptor('MAT-174', s.ventGrilles, group, 'vent-grilles'),
    descriptor('ENG-MAT-VENT-TRANSFER', s.transferGrilles, group, 'vent-transfer'),
    descriptor('ENG-MAT-VENT-DAMPER', s.extractFans, group, 'vent-dampers'),
    descriptor('MAT-173', s.roofPassages, group, 'vent-roof-passages'),
    descriptor('LAB-102', s.roofPassages, group, 'vent-roof-work'),
    descriptor('LAB-106', s.ventGrilles + s.transferGrilles, group, 'vent-grille-work'),
  );
  if (rank[s.ventilationStage] >= 2) {
    if (s.ventilationSolution === 'natural') lines.push(
      descriptor('ENG-MAT-VENT-KIV', s.supplyDevices, 'Вентиляция · КИВ + вытяжка', 'vent-kiv'),
      descriptor('LAB-107', s.supplyDevices, 'Вентиляция · КИВ + вытяжка', 'vent-kiv-work'),
    );
    if (s.ventilationSolution === 'decentralized') lines.push(
      descriptor('ENG-MAT-VENT-RECUP', s.supplyDevices, 'Вентиляция · комнатные рекуператоры', 'vent-recuperators'),
      descriptor('ENG-LAB-VENT-RECUP', s.supplyDevices, 'Вентиляция · комнатные рекуператоры', 'vent-recuperator-work'),
      descriptor('ENG-MAT-VENT-FILTERS', s.supplyDevices, 'Вентиляция · комнатные рекуператоры', 'vent-filters'),
    );
    if (s.ventilationSolution === 'supply') lines.push(
      descriptor('ENG-MAT-VENT-SUPPLY-UNIT', 1, 'Вентиляция · общий приток', 'vent-supply-unit'),
      descriptor('ENG-LAB-VENT-SUPPLY-UNIT', 1, 'Вентиляция · общий приток', 'vent-supply-unit-work'),
      descriptor('ENG-MAT-VENT-SILENCER', 2, 'Вентиляция · общий приток', 'vent-silencers'),
      descriptor('ENG-MAT-VENT-FILTERS', 1, 'Вентиляция · общий приток', 'vent-filters'),
    );
    lines.push(
      descriptor('MAT-168', s.extractFans, group, 'vent-fans'),
      descriptor('LAB-105', s.extractFans, group, 'vent-fan-work'),
      descriptor('LAB-100', 1, group, 'vent-balance'),
    );
  }
  return lines;
}

export function calculateEngineering(project, inputs, metrics) {
  const s = normalizeEngineering({ ...project.settings?.engineering, ...inputs?.waterModes, ...inputs?.systemModes }, { ...inputs?.engineering, wetRooms: inputs?.wetRooms, systems: inputs?.systems }, metrics);
  // Old files did not distinguish an explicit 10 m run from the 10 m preset.
  // Keep the stored value recoverable but do not charge it without confirmation.
  const pendingExternal = s.externalSewerLength === 10 && !s.externalSewerConfirmed;
  if (pendingExternal) s.externalSewerLength = 0;
  const lines = [
    ...(project.services?.engineeringElectric ? electricLines(s, inputs?.systems?.electric) : []),
    ...(project.services?.engineeringPlumbing ? waterLines(s) : []),
    ...(project.services?.engineeringSewerage ? sewerLines(s, inputs?.systems?.sewer) : []),
    ...(project.services?.engineeringVentilation ? ventilationLines(s, inputs?.systems?.ventilation) : []),
    ...(project.services?.engineeringHeating ? heatingLines(s) : []),
  ].filter(Boolean);
  const warnings = Object.values(inputs?.systems || {}).flatMap(item => item.warnings);
  if (project.services?.engineeringSewerage && s.sewerStage !== 'rough' && !s.externalSewerLength && !s.externalSewerConfirmed)
    warnings.push(EXTERNAL_SEWER_HINT);
  if (project.services?.engineeringVentilation) warnings.push('Расходы воздуха, баланс притока/вытяжки, шум и защиту от обмерзания нужно подтвердить схемой по СП 60.13330.2020. Котельная рассчитывается отдельно по паспорту оборудования.');
  if (project.services?.engineeringPlumbing && s.waterAuto && s.waterFromRoutes && inputs?.waterRoutes?.warning) warnings.push(inputs.waterRoutes.warning);
  if (project.services?.engineeringPlumbing && s.waterSource==='borehole' && s.boreholeEntry && s.waterStage!=='rough') {
    if (!(s.wellRoute>0)) warnings.push('Укажите длину ввода от скважины до дома.');
    if (s.wellPump) warnings.push('Подбор насоса и автоматики требует паспорта скважины и расчёта напора.');
  }
  if (project.services?.engineeringPlumbing && s.waterSource === 'well') warnings.push('Глубину колодца и модель насоса подтвердите по пробному бурению, дебиту, уровню воды, глубине промерзания и анализу воды.');
  if (project.services?.engineeringSewerage && s.sewerSystem === 'rings') warnings.push('Септик из колец применяйте только после проверки грунта, уровня грунтовых вод, санитарных расстояний и требуемой герметичности камер.');
  if (project.services?.engineeringElectric) warnings.push('Сечения кабелей, защита групп и заземление проверяются по выделенной мощности и однолинейной схеме; в SIP трассы не должны нарушать силовые узлы.');
  if (project.services?.engineeringHeating && s.underfloorHeating) {
    if (!(s.heatingArea>0)) warnings.push('Задайте площадь укладки тёплого пола. Контуры и стяжка пока не учтены.');
    else warnings.push('Для стяжки нужен отдельный расчёт нагрузок на основание, перекрытие и фундамент.');
  }
  if (project.services?.engineeringHeating) warnings.push('Мощность котла, теплопотери, длины и гидравлическое сопротивление контуров подтверждаются теплотехническим и гидравлическим расчётом. Стяжку над трубой выполняют по проекту пола и требованиям выбранной смеси.');
  return { mode: 'detailed', settings: s, lines, warnings, pendingExternal };
}
