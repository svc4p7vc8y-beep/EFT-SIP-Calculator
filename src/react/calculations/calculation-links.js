import { resolveRoofAxes } from "../../calculations/roof-orientation.js";
import { isInteriorDoor } from './opening-types.js';
import { SYSTEM_VOLUMES, utilityModes, utilitySources } from './engineering-sources.js';
import { DEFAULT_ENGINEERING, waterModes } from './engineering-model.js';
import { networkLength3d, resolvedNetworkRoutes } from '../state/placement-networks.js';

const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

export const DEFAULT_LINKS = {
  roofRidgeFromPlan: true,
  engineeringFromPlan: true,
  internalFinishFromPlan: true,
  externalFinishFromPlan: true,
  deliveryVolumeFromPlan: true
};

export const DEFAULT_FORMULAS = {
  roofRidgeExtra: 1,
  cableMetersPerM2: 1.2,
  electricPointsPerM2: 0.5,
  waterPipeMetersPerM2: 0.35,
  waterPointsPerWetRoom: 3,
  sewerMetersPerWetRoom: 5,
  sewerPointsPerWetRoom: 2,
  ventMetersPerWetRoom: 3,
  ventGrillesPerWetRoom: 1,
  cargoM3PerM2: 0.18,
  terraceCargoM3PerM2: 0.08,
  internalPartitionFaces: 2,
  laminateShare: 0.75,
  tileShare: 0.25,
  panelArea: 3.125,
  panelWidth: 1.25,
  panelLength: 2.5,
  sipTimberReservePercent: 5,
  sipTimberStockLength: 6,
  partitionBoardM3PerM2: 0.014,
  partitionStudClearSpacingM: 0.59,
  partitionTopPlateLayers: 1,
  partitionOpeningExtraStuds: 2,
  partitionBoardStockLengthM: 6,
  foamUnitsPerPanel: 0.5,
  structuralFastenerKgPerM2: 0.045,
  seamScrewKgPerM2: 0.012,
  spiralPackPerPanels: 35,
  foamUnitsPerJointMeter: 0.035,
  sipSeamScrewSpacingM: 0.15,
  sipPanelSupportScrews: 8,
  sipEdgeScrewSpacingM: 0.4,
  sipBindingScrewSpacingM: 1.5,
  sipSupportBoardScrewSpacingM: 1.25,
  sipCornerScrewSpacingM: 1.5,
  sipEntranceOpeningFastenerMultiplier: 1.5,
  sipGarageOpeningFastenerMultiplier: 2,
  sipUniversalScrewsPerTNode: 2,
  sipUniversalScrewKgEach: 0.02,
  sipSealStaplesPerMeter: 16,
  sipSealStaplesPerPack: 1000,
  sipRoofSupportPointsPerPanel: 2,
  sipRidgePlateScrews: 8,
  sipSeamScrewKgEach: 0.003,
  sipEdgeScrewKgEach: 0.006,
  sipStructuralScrewKg124: 0.055,
  sipStructuralScrewKg174: 0.068,
  sipStructuralScrewKg224: 0.086,
  sipStructuralScrewKg320: 0.1,
  pileConcreteM3: 0.01333,
  pileScrewKg: 0.12,
  pileLagScrews: 4,
  bindingPackScrewSpacingM: 0.5,
  rafterLinearMPerM2: 2.456,
  hangingRafterReserve: 1.2,
  layeredRafterReserve: 1.12,
  trussRafterReserve: 1.55,
  gableBoardM3PerM2: 0.015,
  lathM3PerM2: 0.00655,
  roofScrewsPerM2: 8,
  roofFramingNailKgEach: 0.006,
  roofLathNailKgEach: 0.004,
  roofRafterSupportNails: 3,
  roofRafterRidgeNails: 3,
  roofRafterTieNails: 3,
  roofAngleNailsPerBracket: 5,
  roofLathNailsPerCrossing: 2,
  roofTrussPlatesPerFrame: 6,
  ridgeReserve: 1.1,
  mauerlatReserve: 1.05,
  mauerlatAnchorSpacing: 1.2,
  mauerlatScrewSpacing: 0.6,
  mauerlatScrewRows: 2,
  ridgeBeamReserve: 1.05,
  roofTrimReserve: 1.1,
  gutterBracketSpacing: 0.6,
  gutterOutletSpacing: 12,
  downpipeClampSpacing: 1.5,
  rafterInsulationThicknessM: 0.2,
  vaporBarrierRollArea: 70,
  terraceRoofPostSpacing: 3,
  terraceFrameBoardM3PerM2: 0.024,
  terraceDeckReserve: 1.05,
  terraceScrewKgPerM2: 0.12
};

const WET_ROOM = /(сануз|ванн|душ|котель|бойлер|кухн)/i;

function measureWaterRoutes(placement, plans) {
  const routes = placement?.networks?.plumbing || [];
  const count = routes.filter(route => route.floor >= 1 && route.floor <= plans.length).length;
  if (!count) return { count, length: 0, warning: 'Нет трасс водоснабжения. Выберите расчёт по площади или укажите длину вручную.' };
  const resolved = plans.flatMap((plan, index) => resolvedNetworkRoutes(placement, 'plumbing', index + 1, plan));
  if (resolved.length !== count || resolved.some(route => route.outsideContour || !(networkLength3d(route.points) > 0))) {
    return { count, length: 0, warning: 'Проверьте контур и концы трасс водоснабжения. Длина не определена.' };
  }
  const length = round(resolved.reduce((sum, route) => sum + networkLength3d(route.points), 0), 3);
  const mismatch = resolved.some(route => route.diameterMm !== 20 || !/pp-?r/i.test(route.material));
  return { count, length, warning: mismatch ? 'Материал или диаметр трасс отличается от PPR 20 мм либо не задан. В смете применена цена PPR 20 мм.' : '' };
}

export function deriveLinkedInputs(project, metrics) {
  const links = { ...DEFAULT_LINKS, ...(project.settings.links || {}) };
  const f = { ...DEFAULT_FORMULAS, ...(project.settings.formulas || {}) };
  const settings = project.settings;
  const roofAxes = resolveRoofAxes(project.plan, settings.roof);
  const floorCount = Math.max(1, Math.min(2, Number(project.meta?.floors) || 1));
  const activePlans = [project.plan, ...(project.upperFloors || []).slice(0, floorCount - 1)];
  const wetRooms = activePlans.flatMap((plan) => plan.rooms || []).filter((room) => room.include !== false && WET_ROOM.test(room.name || '')).length;
  const interiorDoors = activePlans.flatMap((plan) => plan.openings || []).filter(opening => isInteriorDoor(opening) && opening.include !== false && opening.includeInEstimate !== false).length;
  const detailed = settings.engineering.assemblyVersion === 1;
  const modes = detailed ? waterModes(settings.engineering, links.engineeringFromPlan)
    : { waterAuto: links.engineeringFromPlan, waterPointsAuto: links.engineeringFromPlan };
  const systemModes = detailed ? utilityModes(settings.engineering, links.engineeringFromPlan, DEFAULT_ENGINEERING) : null;
  const systems = detailed ? utilitySources(project, activePlans, metrics, wetRooms, f, systemModes) : null;
  const waterRoutes = detailed && project.services?.engineeringPlumbing ? measureWaterRoutes(project.placement, activePlans) : null;
  const pipeLength = detailed && settings.engineering.waterFromRoutes
    ? waterRoutes?.length ?? 0 : metrics.roomArea * f.waterPipeMetersPerM2;
  const platformArea = metrics.platformArea || 0;
  const value = (auto, computed, manual) => round(auto ? computed : manual, 3);
  return {
    links,
    formulas: f,
    wetRooms,
    waterModes: modes,
    systemModes, systems,
    waterRoutes,
    roof: {
      ridgeAxis: roofAxes.ridgeAxis,
      span: roofAxes.span,
      ridgeBaseLength: roofAxes.ridgeBaseLength,
      ridgeLength: value(links.roofRidgeFromPlan, roofAxes.ridgeBaseLength + f.roofRidgeExtra, settings.roof.ridgeLength)
    },
    engineering: {
      cableRoute: systems?.electric.length ?? value(links.engineeringFromPlan, metrics.roomArea * f.cableMetersPerM2, settings.engineering.cableRoute),
      electricPoints: systems?.electric.points ?? Math.round(value(links.engineeringFromPlan, metrics.roomArea * f.electricPointsPerM2, settings.engineering.electricPoints)),
      waterPipe: value(modes.waterAuto, pipeLength, settings.engineering.waterPipe),
      waterPoints: detailed && !modes.waterPointsAuto ? Math.ceil(settings.engineering.waterPoints)
        : Math.round(value(modes.waterPointsAuto, wetRooms * f.waterPointsPerWetRoom, settings.engineering.waterPoints)),
      sewerLength: systems?.sewer.length ?? value(links.engineeringFromPlan, wetRooms * f.sewerMetersPerWetRoom, settings.engineering.sewerLength),
      sewerPoints: systems?.sewer.points ?? Math.round(value(links.engineeringFromPlan, wetRooms * f.sewerPointsPerWetRoom, settings.engineering.sewerPoints)),
      ventDuct: systems?.ventilation.length ?? value(links.engineeringFromPlan, wetRooms * f.ventMetersPerWetRoom, settings.engineering.ventDuct),
      ventGrilles: systems?.ventilation.points ?? Math.round(value(links.engineeringFromPlan, wetRooms * f.ventGrillesPerWetRoom, settings.engineering.ventGrilles))
    },
    internal: {
      wallArea: value(links.internalFinishFromPlan, metrics.exteriorWallNetArea + metrics.partitionNetArea * f.internalPartitionFaces, settings.internal.wallArea),
      ceilingArea: value(links.internalFinishFromPlan, metrics.ceilingArea, settings.internal.ceilingArea),
      laminateArea: value(links.internalFinishFromPlan, metrics.roomArea * f.laminateShare, settings.internal.laminateArea),
      tileArea: value(links.internalFinishFromPlan, metrics.roomArea * f.tileShare, settings.internal.tileArea),
      doors: Math.round(value(links.internalFinishFromPlan, interiorDoors, settings.internal.doors))
    },
    external: {
      facadeArea: value(links.externalFinishFromPlan, metrics.exteriorCladdingArea ?? metrics.exteriorWallNetArea, settings.external.facadeArea),
      windArea: value(links.externalFinishFromPlan, metrics.exteriorCladdingArea ?? metrics.exteriorWallNetArea, settings.external.windArea),
      insulationArea: value(links.externalFinishFromPlan, metrics.exteriorCladdingArea ?? metrics.exteriorWallNetArea, settings.external.insulationArea),
      metalArea: value(links.externalFinishFromPlan, metrics.exteriorCladdingArea ?? metrics.exteriorWallNetArea, settings.external.metalArea),
      soffitArea: value(links.externalFinishFromPlan, metrics.perimeter * 0.6, settings.external.soffitArea)
    },
    delivery: {
      cargoVolume: value(links.deliveryVolumeFromPlan, metrics.roomArea * f.cargoM3PerM2 + platformArea * f.terraceCargoM3PerM2, settings.delivery.cargoVolume)
    }
  };
}

export function calculationFlowRows(project, calculation) {
  const { metrics, inputs } = calculation;
  const f = inputs.formulas;
  const floorMetricRows = metrics.floorPlans || [];
  const exteriorWallFormula = floorMetricRows
    .map(
      ({ floor, plan, metrics: floorMetrics }) =>
        `${floor} эт.: ${floorMetrics.perimeter} × ${plan.wallHeight} − ${floorMetrics.exteriorOpeningsArea}`,
    )
    .join("; ");
  const partitionFormula = floorMetricRows
    .map(
      ({ floor, plan, metrics: floorMetrics }) =>
        `${floor} эт.: ${floorMetrics.partitionLength} × ${plan.floorType === 'attic' ? plan.partitionHeight : plan.wallHeight} − ${floorMetrics.interiorOpeningsArea}`,
    )
    .join("; ");
  return [
    { group: 'Геометрия', source: 'Контуры всех этажей', formula: floorMetricRows.map(({ floor, metrics: floorMetrics }) => `${floor} эт.: ${floorMetrics.floorArea} м²`).join('; '), result: metrics.totalFloorArea, unit: 'м²', target: 'Пол 1 этажа, межэтажное перекрытие и пол 2 этажа' },
    { group: 'Геометрия', source: 'Лестничный проём между этажами', formula: `${metrics.secondFloorOpeningWidth || 0} × ${metrics.secondFloorOpeningLength || 0}`, result: metrics.secondFloorOpeningArea || 0, unit: 'м²', target: 'Вычет из межэтажного SIP-перекрытия; обозначение и полезная площадь обоих этажей' },
    { group: 'Геометрия', source: metrics.floorPlans?.at(-1)?.plan.floorType === 'attic' ? 'Потолок мансарды по выбранному режиму' : 'Комнаты «Второй свет»', formula: metrics.floorPlans?.at(-1)?.plan.floorType === 'attic' && !metrics.floorPlans.at(-1).plan.atticHorizontalCeiling ? 'Горизонтальный потолок отключён; скаты — отдельная кровля' : `${metrics.floorPlans?.at(-1)?.metrics.floorArea || metrics.floorArea} − ${metrics.openCeilingArea}`, result: metrics.ceilingArea, unit: 'м²', target: 'Горизонтальный СИП-потолок' },
    { group: 'Геометрия', source: 'Комнаты плана', formula: 'Сумма площадей включённых комнат', result: metrics.roomArea, unit: 'м²', target: 'Отделка и инженерия' },
    { group: 'Геометрия', source: 'Периметр × высота − окна/двери', formula: exteriorWallFormula, result: metrics.exteriorWallNetArea, unit: 'м²', target: 'СИП-стены обоих этажей, фасад' },
    { group: 'Геометрия', source: 'Уникальные перегородки каждого этажа', formula: partitionFormula, result: metrics.partitionNetArea, unit: 'м²', target: 'Перегородки обоих этажей, внутренняя отделка' },
    { group: 'Фундамент', source: 'Свайные ряды + пристройки', formula: 'Объединение совпадающих точек', result: calculation.foundation.totalPiles, unit: 'шт', target: 'Сваи, оголовки, крепёж, работы' },
    { group: 'Фундамент', source: 'Нарисованные линии обвязки', formula: `ceil(${calculation.foundation.bindingLength} м × ${calculation.foundation.bindingLayers} слоя ÷ 6 м)`, result: calculation.foundation.boardCount, unit: 'досок по 6 м', target: `Доска обвязки 50×150 · ${calculation.foundation.boardVolume} м³` },
    { group: 'Фундамент', source: 'Пакет досок обвязки', formula: `ceil(${calculation.foundation.bindingLength} м ÷ ${f.bindingPackScrewSpacingM} м) × ${Math.max(0, calculation.foundation.bindingLayers - 1)} соединяемых слоя`, result: Math.ceil(calculation.foundation.bindingLength / f.bindingPackScrewSpacingM) * Math.max(0, calculation.foundation.bindingLayers - 1), unit: 'шт', target: 'Саморезы 6×120 для сборки обвязки' },
    { group: 'СИП', source: 'Пол + межэтажное перекрытие + наружные стены + потолок', formula: `ceil(чистая площадь ÷ ${f.panelArea} × запас)`, result: calculation.sip.cutting.reduce((sum, row) => sum + row.panels, 0), unit: 'панелей', target: 'Закупка целых СИП-панелей' },
    { group: 'СИП', source: 'Контуры, проёмы и раскладка 1250/625 мм', formula: 'подрезка негабаритных границ + контуры проёмов + продольный роспуск рабочих панелей', result: calculation.sip.cutting.reduce((sum, row) => sum + row.cutMeters, 0), unit: 'м реза', target: 'Раскрой СИП без резки запасных панелей' },
    { group: 'СИП', source: 'Межпанельные швы', formula: `длина швов + ${f.sipTimberReservePercent}%; ceil(Σ ÷ ${f.sipTimberStockLength} м)`, result: calculation.sip.joinery.totalJointPurchaseLength, unit: 'м закупки', target: 'Термобрус / пакет досок / цельный брус' },
    { group: 'СИП', source: 'Низ, верх, наружные углы и контуры проёмов', formula: `открытые торцы + ${f.sipTimberReservePercent}%; ceil(Σ ÷ ${f.sipTimberStockLength} м)`, result: calculation.sip.joinery.totalEndBoardPurchaseLength, unit: 'м закупки', target: 'Торцевая доска по толщине панели' },
    { group: 'СИП', source: calculation.sip.consumables.mode === 'quick' ? 'Площадь SIP-конструкций · сохранённый быстрый режим' : 'Опорные контуры пола/перекрытия/потолка, обвязки, углы, Т-узлы и наружные проёмы', formula: calculation.sip.consumables.mode === 'quick' ? `площадь × ${f.structuralFastenerKgPerM2} кг/м²` : `фактические узлы с шагами ${f.sipBindingScrewSpacingM} м / ${f.sipCornerScrewSpacingM} м; подробности — «Метизы по узлам»`, result: calculation.sip.consumables.mode === 'quick' ? calculation.sip.consumables.totals.structuralKg : calculation.sip.consumables.totals.structuralCount, unit: calculation.sip.consumables.mode === 'quick' ? 'кг' : 'шт', target: calculation.sip.consumables.mode === 'quick' ? 'Общая позиция «Саморезы конст.»' : 'Раздельные позиции 6×120, 8×180, 8×220, 8×280, 8×320 и проектные размеры' },
    { group: 'СИП', source: 'Т-образные узлы и опорный брус пола/потолка', formula: `${f.sipUniversalScrewsPerTNode} самореза на Т-узел; опорный брус с шагом ${f.sipSupportBoardScrewSpacingM} м`, result: calculation.sip.consumables.totals.universalScrewCount, unit: 'шт', target: 'Саморезы 6×120' },
    { group: 'СИП', source: project.settings.sip.partitionCalculationMode === 'area' ? 'Площадь каркасных перегородок · сохранённый старый режим' : 'Длина перегородок, стойки, нижняя и верхняя обвязки, проёмы', formula: project.settings.sip.partitionCalculationMode === 'area' ? `площадь × ${f.partitionBoardM3PerM2} м³/м²` : `чистый шаг стоек ${f.partitionStudClearSpacingM} м; верхних обвязок ${f.partitionTopPlateLayers}; закупка по ${f.partitionBoardStockLengthM} м`, result: metrics.partitionLength, unit: 'м.п.', target: 'Каркас перегородок 50×100 / 50×150' },
    { group: 'СИП', source: 'Линии опирания и обвязки SIP', formula: `${calculation.sip.consumables.totals.sealLength} м × ${f.sipSealStaplesPerMeter} скоб/м`, result: calculation.sip.consumables.totals.stapleCount, unit: 'скоб', target: 'Уплотнительная лента 5 мм и скобы T53' },
    { group: 'Кровля', source: 'Габарит дома и направление конька', formula: `${inputs.roof.ridgeAxis === 'y' ? 'ширина' : 'длина'} дома + ${f.roofRidgeExtra}`, result: inputs.roof.ridgeLength, unit: 'м', target: 'Конёк и площадь скатов', auto: inputs.links.roofRidgeFromPlan },
    { group: 'Кровля', source: 'Центральная линия мауэрлата на краю потолка', formula: `${calculation.roof.mauerlatLayout === 'perimeter' ? 'наружный периметр' : calculation.roof.mauerlatLayout === 'supports' ? 'опорные стены' : 'отключён'} × ${f.mauerlatReserve}; ceil(Σ ÷ 6 м)`, result: calculation.roof.mauerlatPurchaseLength, unit: 'м.п.', target: `Мауэрлат ${calculation.roof.mauerlatProfile} плашмя · ${calculation.roof.mauerlatBoardCount || 0} заготовок по 6 м` },
    { group: 'Кровля', source: 'Крепление мауэрлата к стенам', formula: calculation.roof.mauerlatFastener === 'sip-screws' ? `${calculation.roof.mauerlatFastenerPoints || 0} точек × ${calculation.roof.mauerlatScrewRows || 0} ряда` : calculation.roof.mauerlatFastener === 'anchors' ? `по сегментам с шагом до ${calculation.roof.mauerlatFastenerSpacing || 0} м` : 'крепление отключено', result: calculation.roof.mauerlatFastener === 'sip-screws' ? calculation.roof.mauerlatScrewCount : calculation.roof.mauerlatAnchors, unit: 'шт', target: calculation.roof.mauerlatFastener === 'anchors' ? 'Анкер-шпильки М12' : 'Конструкционные саморезы по толщине SIP-стены' },
    { group: 'Кровля', source: 'SIP-панели кровли и коньковые стыки', formula: `${f.sipRoofSupportPointsPerPanel} точки опирания на панель; ${f.sipRidgePlateScrews} саморезов на пластину`, result: calculation.roof.sipSupportScrewCount || 0, unit: 'конструкционных саморезов', target: `${calculation.roof.sipSupportScrewSize || 'по толщине панели'}; ${calculation.roof.sipRidgePlateCount || 0} коньковых пластин` },
    { group: 'Кровля', source: 'Стропильная схема', formula: `ceil(${calculation.roof.rafterStructure?.frameLength || 0} ÷ (${calculation.roof.rafterStructure?.step || 0} + 0,05)) + 1 = ${calculation.roof.rafterStructure?.pairCount || 0} пар; пиломатериал ceil(Σ ÷ 6)`, result: calculation.roof.rafterBoardCount, unit: 'досок по 6 м', target: `Стропила ${(calculation.roof.rafterStructure?.section || '50x150').replace('x', '×')}` },
    ...(calculation.roof.layeredRidgeLength > 0 ? [{ group: 'Кровля', source: 'Два ряда конькового прогона 100×50 мм · согласованная сметная комплектация', formula: `2 × ceil(${calculation.roof.layeredRidgeLength} м × ${f.ridgeBeamReserve} ÷ 6 м)`, result: calculation.roof.layeredRidgeBoardCount, unit: 'досок по 6 м', target: 'Верхний и нижний ряд; стойки и несущая способность — по конструктивному проекту' }] : []),
    { group: 'Кровля', source: 'Узлы стропил по СП 31-105-2002', formula: `опоры ${calculation.roof.rafterSupportNodeCount || 0} + конёк + затяжки; минимум ${f.roofRafterSupportNails}/${f.roofRafterRidgeNails}/${f.roofRafterTieNails} гвоздя`, result: calculation.roof.framingNailCount || 0, unit: 'гвоздей', target: 'Крепление стропил от 80 мм; уголки при выбранном усиленном узле' },
    { group: 'Кровля', source: 'Пересечения обрешётки со стропилами', formula: `${calculation.roof.lathCrossingCount || 0} × ${f.roofLathNailsPerCrossing}`, result: calculation.roof.lathNailCount || 0, unit: 'гвоздей/саморезов', target: 'Крепление обрешётки' },
    { group: 'Кровля', source: 'Линия конька', formula: `длина конька × ${f.ridgeBeamReserve}`, result: calculation.roof.ridgeBeamPurchaseLength, unit: 'м.п.', target: 'Коньковая доска и обязательная коньковая планка' },
    { group: 'Кровля', source: 'Карнизы и торцы скатов', formula: `карнизы 2L; торцы 4 × длина ската; запас ${f.roofTrimReserve}`, result: (project.settings.roof.includeEaveTrim === false ? 0 : calculation.roof.mainEaveTrimPurchaseLength) + (project.settings.roof.includeVergeTrim === false ? 0 : calculation.roof.mainVergeTrimPurchaseLength), unit: 'м.п.', target: 'Выбранные доборные планки с монтажом' },
    { group: 'Кровля', source: 'Площадь скатов и шаг обрешётки', formula: 'Площадь скатов ÷ длина ската × число рядов (три сплошных у каждого края, остальные с заданным шагом); ceil(Σ ÷ 6)', result: calculation.roof.mainLathBoardCount || 0, unit: 'досок по 6 м', target: 'Обрешётка 25×100 и её монтаж' },
    { group: 'Кровля', source: 'Карнизы основной крыши', formula: project.settings.roof.includeGutter === true ? `жёлоб ${calculation.roof.gutterLength || 0} м; выпусков ${calculation.roof.gutterOutlets || 0}; трубы ${calculation.roof.downpipeLength || 0} м` : 'водосточная система отключена', result: calculation.roof.gutterLength || 0, unit: 'м.п.', target: 'Комплект водостока и монтаж' },
    { group: 'Кровля', source: 'Фронтоны основной крыши и пристроек', formula: calculation.roof.flatSlopeMode === 'structural' ? `боковые треугольники ${calculation.roof.flatSideWallArea || 0} м² + высокая сторона ${calculation.roof.flatHighWallArea || 0} м²` : 'Σ основание × высота ÷ 2 × количество', result: calculation.roof.gableArea, unit: 'м²', target: 'Каркасные или SIP-фронтоны, облицовка и работы' },
    { group: 'Кровля', source: 'Наружный край кровель террас', formula: `ceil(длина ÷ ${f.terraceRoofPostSpacing}) + 1`, result: calculation.roof.terracePostCount, unit: 'столбов', target: 'Брус 100×100 или 150×100 по толщине стен' },
    { group: 'Кровля', source: 'Зоны второго света', formula: `на полностью СИП-кровле — 0, иначе площадь зоны × коэффициент ската`, result: calculation.roof.insulatedRafterArea, unit: 'м²', target: 'Стропила, минвата и пароизоляция' },
    { group: 'Террасы', source: 'Площадки плана', formula: 'Σ ширина × глубина', result: calculation.terrace.area, unit: 'м²', target: 'Настил, каркас, лестницы, кровля' },
    { group: 'Проёмы', source: 'Окна, двери и ворота всех этажей', formula: 'Изделия окон и ворот: ширина × высота; двери: поштучно', result: calculation.metrics.floorPlans.reduce((sum, item) => sum + (item.plan.openings || []).length, 0), unit: 'шт', target: 'Вычеты стен, изделия, монтаж' },
    ...(inputs.systems ? Object.entries(SYSTEM_VOLUMES).filter(([,spec]) => project.services?.[spec.service]).map(([id,spec]) => ({
      group:'Инженерия', source:spec.label, formula:inputs.systems[id].formula,
      result:inputs.engineering[spec.length], unit:'м', target:spec.label, auto:inputs.systems[id].mode !== 'manual',
    })) : [{ group: 'Инженерия', source: 'Площадь + названия мокрых комнат', formula: `${metrics.roomArea} м²; мокрых комнат: ${inputs.wetRooms}`, result: inputs.engineering.cableRoute, unit: 'м кабеля', target: 'Электрика, канализация, вентиляция', auto: inputs.links.engineeringFromPlan }]),
    ...(project.services?.engineeringPlumbing ? [{
      group: 'Инженерия', source: 'Внутренняя разводка воды',
      formula: !inputs.waterModes.waterAuto ? 'Ручная длина' : inputs.waterRoutes && project.settings.engineering.waterFromRoutes
        ? 'Сумма длин трасс водоснабжения в 3D' : `${metrics.roomArea} м² × ${f.waterPipeMetersPerM2} м/м²`,
      result: inputs.engineering.waterPipe, unit: 'м', target: 'Водоснабжение', auto: inputs.waterModes.waterAuto,
    }] : []),
    { group: 'Отделка', source: 'Стены, перегородки, пол и двери плана', formula: `наружные стены + перегородки × ${f.internalPartitionFaces}`, result: inputs.internal.wallArea, unit: 'м²', target: 'Внутренняя и наружная отделка', auto: inputs.links.internalFinishFromPlan && inputs.links.externalFinishFromPlan },
    { group: 'Доставка', source: 'Дом + террасы', formula: `${metrics.roomArea} × ${f.cargoM3PerM2} + ${metrics.platformArea} × ${f.terraceCargoM3PerM2}`, result: inputs.delivery.cargoVolume, unit: 'м³', target: 'Разгрузка и число рейсов', auto: inputs.links.deliveryVolumeFromPlan }
  ];
}
