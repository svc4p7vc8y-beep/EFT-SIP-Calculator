import {timberTreatmentVolume} from './timber-treatment.js';
import { platformStairs } from "../../calculations/platform-stairs.js";
import { foundationBlock } from './foundation-block.js';
import {ceilingOpenings} from './ceiling-openings.js';
import {referenceWindowInstallation,explicitWindowInstallation} from './window-installation.js';
import {interfloorVoids} from './interfloor-voids.js';
import {lathOverhangMm,roofCoverExtension} from './roof-lath-overhang.js';
import {partitionMaterialQuantities,hasPartitionMaterials} from './partition-material-quantities.js';
import {sipGableTimber} from './sip-gable-timber.js';
import {roofPanelThickness} from './roof-panel-settings.js';
import {platformRoofSupportLayout,platformPostAnchor} from './platform-roof-support-layout.js';
import {includeWindowProductInEstimate} from '../state/window-estimate.js';
import {terraceBalconies} from './terrace-balconies.js';
import {railingEstimateLines} from './platform-railings.js';
import {createWindowFromDesign,supplierAreaEstimate} from '../state/window-products.js';
import {cornerPlanStations} from './corner-rafters.js';
import clipping from 'polygon-clipping';
import {additionDecks,sipFootprint} from './addition-floors.js';
import {coldFrameMembers} from './cold-walls.js';
import {wallProfileArea} from './second-light-wall.js';
import {facadeExclusionArea,facadeExclusionShape,facadeCladdingShape} from './facade-area.js';
import {openingShapeArea} from '../../calculations/opening-shape.js';
import {mainRoofModel,sharedGableProfile} from './shared-roof-supports.js';
import { hasSeparateOverhangs, roofOverhangValue } from './roof-overhangs.js';
import {partitionTopFit,partitionProfileArea,partitionProfileTopLength} from './partition-top-fit.js';
import { SIP_ORDER_SECTION, SIP_ORDER_TITLE, sipPanelOrderLines } from './sip-panel-order.js';
import {sipPartitionShares} from './partition-sip-selection.js';
import {partitionLayers,shapeAreaM2} from './partition-layers.js';
import {roofStockMinimum,budgetBinding,priceTails,packMembers,calculateProductionCutting,portalStock} from './production-cutting.js';
import {calculateAssemblyPlan} from './production-assembly.js';
import {normalizeProductionCutting} from '../state/production-cutting.js';
import {roofProject} from './roof-project.js';
import {
  calculateGridContourCutLength,
  calculatePlanMetrics,
  calculateSipCutting,
  calculateSipRoofCutting,
  calculateWallCutLength,
  roofGeometry,
} from "../../calculations/plan-metrics.js";
import { flatRoofSlopeDirection, resolveRoofAxes } from "../../calculations/roof-orientation.js";
import { bearingEdges, partitionProfileShares } from './bearing-walls.js';
import { clearGapPositions } from './clear-gap-framing.js';
import { slateLayout } from './slate-roof.js';
import { roofLathRows, roofLathStep } from './roof-lathing.js';
import { gluedRidgeLayout } from './roof-glued-ridge.js';
import { exteriorWallConstruction, wallTrimLength } from './wall-construction.js';
import { partitionSegments, partitionReinforcements, reinforcementBoardCount } from './partition-construction.js';
import { projectOpeningInserts } from './sip-opening-inserts.js';
import { calculateTerraceRoof } from "../../calculations/terrace-model.js";
import { calculateFoundation, calculateConcreteBase } from "./foundation-model.js";
import { calculateInsideSlab } from './inside-slab.js';
import { calculateFoundationSlab } from './foundation-slab.js';
import { deriveLinkedInputs } from "./calculation-links.js";
import { gateEstimateLines } from './garage-gates.js';
import { openingSupplyEnabled } from './opening-scope.js';
import { isInteriorDoor } from './opening-types.js';
import { envelopeGeometry } from './envelope-geometry.js';
import { finishScene } from './finish-scene.js';
import { shapeArea } from '../../calculations/opening-shape.js';
import { calculateExterior, gableFinishMode } from './exterior-model.js';
import { calculateInternal, doorThresholdLines } from './internal-model.js';
import { deliveryItems, includesKitAssembly, normalizeDelivery } from './delivery-options.js';
import { saunaIncomplete } from './sauna-details.js';
import { BOREHOLE, calculateEngineering } from './engineering-model.js';
import { exteriorHeight, partitionHeight, hasHorizontalCeiling } from '../../calculations/floor-height.js';
import { floorOpeningSummary } from '../planner/floor-openings.js';
import {
  calculateSipConsumables,
  calculateFramePartitionAssembly,
  calculateSipJoinery,
  gridJointLength,
  resolveSipSupportScrew,
  resolveSipStructuralScrew,
  sipTimberProfile,
} from "./sip-joinery.js";
import { calculateConstructionNodes } from './construction-nodes.js';
import { calculateSnowGuards } from './snow-guards.js';
import { calculatedWindowHeaders } from './window-support-headers.js';
import { productionEstimateLines } from './production-estimate.js';
import { calculateTieredRoofGeometry, normalizeTieredRoof, resolveTieredGables } from './tiered-roof.js';
import { mauerlatProfile, mauerlatWallRuns, mauerlatRunLength } from './roof-wall-plate.js';
import { isAxisAlignedRectangleContour } from './roof-contour.js';
import { hangingRiegelEnabled, hangingRiegelRatio, RIEGEL_PROFILE } from './hanging-riegel.js';
import { fitSharedPurlinPosts, layeredFrameLayout, layeredFramePurchases } from './layered-frame.js';
import { platformDeckEnabled, platformDeckFrame, PLATFORM_FRAME_BOARD_WIDTH_MM, PLATFORM_FRAME_BOARD_DEPTH_MM, PLATFORM_FRAME_RESERVE, PLATFORM_DECK_THICKNESS_MM } from './platform-deck-frame.js';
import { withSipGableRafters } from './gable-rafter-stations.js';
import { contourRoofOutline, contourRoofStrip, contourProjectedArea, facetedRoofArea } from './contour-roof-geometry.js';
import { pitchedContourRoof } from './pitched-contour-roof.js';
import { sharedRoofFootprint } from './shared-roof-footprint.js';
import { flatRoofFootprint, flatRoofParapetRuns, flatRoofProjectedArea } from './flat-roof-assembly.js';
import { windowGeometry, windowPrice, glazingName, glazingKind } from '../state/window-products.js';
import { screwPileKit } from '../data/foundation-kits.js';

const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

const formatNumberForName = (value) => String(round(value, 2)).replace(".", ",");

function catalogIndex(project) {
  const entries = [...project.priceMat, ...project.priceLab];
  return {
    entries,
    panelLength:Number(project.settings.formulas.panelLength)||2.5,
    authoritative: project.sharedPriceCatalog?.source === 'server',
    byId: new Map(entries.map((item) => [item.id, item])),
    exact: new Map(
      entries.map((item) => [item.name.toLocaleLowerCase("ru"), item]),
    ),
  };
}

function findCatalog(index, query, kind) {
  const normalized = query.toLocaleLowerCase("ru");
  const exact = index.exact.get(normalized);
  if (exact && (!kind || exact.kind === kind)) return exact;
  return index.entries.find(
    (item) =>
      (!kind || item.kind === kind) &&
      item.name.toLocaleLowerCase("ru").includes(normalized),
  );
}

function frameCatalog(index,profile) {
  const normalized=profile.replace(/[хx]/g,'×');
  const id={'25×100':'MAT-025','25×150':'MAT-026','50×100':'MAT-027','50×150':'MAT-023','50×200':'MAT-024','45×145':'MAT-006','45×195':'MAT-007','45×95':'MAT-008'}[normalized];
  if(id)return index.byId.get(id);
  const dimensions=normalized.split('×').map(Number);
  return index.entries.find(item=>item.kind==='material'&&/доск/i.test(item.name)&&['м³','м3','м.п.','м'].includes(item.unit)&&(()=>{const m=item.name.match(/(\d+)\s*[×xх*]\s*(\d+)/i);return m&&((Number(m[1])===dimensions[0]&&Number(m[2])===dimensions[1])||(Number(m[1])===dimensions[1]&&Number(m[2])===dimensions[0]));})());
}

function makeLine(index, section, query, qty, options = {}) {
  if(index.panelLength===2.8&&query.startsWith('СИП-панель ')){
    query=query.replace('2500×1250','2800×1250');
    options={...options,...(options.name?{name:options.name.replace('2500×1250','2800×1250')}:{})};
  }
  const amount = Math.max(0, Number(qty) || 0);
  if (!amount) return null;
  const item = options.catalogId ? index.byId.get(options.catalogId) : findCatalog(index, query, options.kind);
  const price = index.authoritative ? (Number(item?.price) || 0) : (options.projectPrice != null ? Math.max(0, Number(options.projectPrice) || 0) : (Number(item?.price) || Number(options.price) || 0));
  return {
    id: `${section}:${options.key || query}`,
    section,
    catalogId: item?.id,
    catalogName: item?.name,
    name: options.name || item?.name || query,
    unit: options.unit || item?.unit || "шт",
    qty: round(amount, options.digits ?? 2),
    price: price * (Number(options.priceMultiplier) || 1),
    kind: item?.kind || options.kind || "material",
    source: options.source || section,
    estimateGroup: options.estimateGroup,
    ...((index.authoritative ? !(price > 0) : item?.pricePending === true && !(price > 0)) ? { pricePending: true } : {}),
    ...(options.exactQuantity === true ? { exactQuantity: true } : {}),
  };
}

function compact(lines) {
  return lines.filter(Boolean);
}

function housePerimeterRuns(plan = {}) {
  const points = Array.isArray(plan.house?.points) ? plan.house.points : [];
  if (points.length >= 3) {
    return points.map((point, index) => {
      const next = points[(index + 1) % points.length];
      return Math.hypot(
        (Number(next?.x) || 0) - (Number(point?.x) || 0),
        (Number(next?.y) || 0) - (Number(point?.y) || 0),
      );
    }).filter((length) => length > 0.001);
  }
  const width = Math.max(0, Number(plan.house?.w) || 0);
  const height = Math.max(0, Number(plan.house?.h) || 0);
  return [width, height, width, height].filter(Boolean);
}

function houseContourPoints(plan = {}) {
  const points = Array.isArray(plan.house?.points) ? plan.house.points : [];
  if (points.length >= 3) return points;
  const width = Math.max(0, Number(plan.house?.w) || 0);
  const height = Math.max(0, Number(plan.house?.h) || 0);
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}

function openingCutLength(plan = {}, outer) {
  return (plan.openings || []).reduce((sum, opening) => {
    if ((opening.outer !== false) !== outer || opening.subtractFromSip === false)
      return sum;
    return (
      sum +
      2 *
        (Math.max(0, Number(opening.width) || 0) +
          Math.max(0, Number(opening.height) || 0))
    );
  }, 0);
}

function roomPerimeter(room = {}, field = null) {
  const points = Array.isArray(room.points) && room.points.length >= 3
    ? room.points
    : [
        { x: room.x, y: room.y },
        { x: (Number(room.x) || 0) + (Number(room.w) || 0), y: room.y },
        {
          x: (Number(room.x) || 0) + (Number(room.w) || 0),
          y: (Number(room.y) || 0) + (Number(room.h) || 0),
        },
        { x: room.x, y: (Number(room.y) || 0) + (Number(room.h) || 0) },
      ];
  if(field&&!clipping.intersection(field.shape,[points.map(p=>[p.x,p.y])]).length)return 0;
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + Math.hypot(
      (Number(next.x) || 0) - (Number(point.x) || 0),
      (Number(next.y) || 0) - (Number(point.y) || 0),
    );
  }, 0);
}

function resolveRafterStructure(project, geometry, frameLength) {
  const roof = project.settings.roof || {};
  const automatic = (roof.structureMode || "auto") === "auto";
  const floorCount = Math.max(1, Math.min(2, Number(project.meta?.floors) || 1));
  const roofSupportPlan =
    floorCount > 1 ? project.upperFloors?.[floorCount - 2] || project.plan : project.plan;
  const hasBearingSupport = bearingEdges(roofSupportPlan).length>0;
  const system =
    geometry.shape === "flat"
      ? "flat"
      : geometry.shape === 'tiered'
        ? 'layered'
      : automatic
        ? hasBearingSupport
          ? "layered"
          : "hanging"
        : ["hanging", "layered", "truss"].includes(roof.rafterSystem)
          ? roof.rafterSystem
          : "hanging";
  const requestedGap=Number(project.settings.productionCutting?.rafterClearGapMm);
  const step = requestedGap>0 ? requestedGap/1000 : automatic
    ? 0.6
    : Math.min(1.2, Math.max(0.3, Number(roof.rafterStep) || 0.6));
  const section = automatic
    ? (geometry.wallSlopeLength || geometry.slopeLength) <= 7
      ? "50x150"
      : "50x200"
    : ["50x100", "50x200"].includes(roof.rafterSection)
      ? roof.rafterSection
      : "50x150";
  const boardWidth = 0.05;
  const module = step + boardWidth;
  const positions=requestedGap>0&&frameLength>0?clearGapPositions(boardWidth*500,Math.max(boardWidth*500,frameLength*1000-boardWidth*500),boardWidth*1000,requestedGap):null;
  const interiorCount = positions ? positions.length : frameLength > 0 ? Math.ceil(frameLength / module) + 1 : 0;
  const endOverhangMm = geometry.shape === 'gable' && roof.type !== 'sip' && system !== 'truss' && Number(roof.gableOverhang) > 0 ? Number(roof.gableOverhang) * 1000 : 0;
  const interiorPositions = positions || Array.from({ length: interiorCount }, (_, i) => interiorCount > 1 ? frameLength * 1000 * i / (interiorCount - 1) : frameLength * 500);
  const detailedPositions = endOverhangMm && project.settings.productionCutting?.roofDesign?.enabled && frameLength > 0
    ? clearGapPositions(boardWidth * 500, (frameLength * 1000 + 2 * endOverhangMm) - boardWidth * 500, boardWidth * 1000, step * 1000).map(value => value - endOverhangMm)
    : null;
  const basePositions = detailedPositions || (endOverhangMm && interiorCount ? [-endOverhangMm, ...interiorPositions, frameLength * 1000 + endOverhangMm] : interiorPositions);
  const cornerPositions=roof.type!=='sip'&&['gable','flat','tiered'].includes(geometry.shape)?cornerPlanStations(project,basePositions,frameLength*1000,roof.ridgeAxis):basePositions;
  const allPositions = geometry.shape === 'gable'
    ? withSipGableRafters(project, cornerPositions, frameLength * 1000, boardWidth * 1000)
    : cornerPositions;
  const pairCount = allPositions ? allPositions.length : interiorCount;
  const legCount = geometry.shape === "flat" ? pairCount : pairCount * 2;
  return {
    automatic,
    system,
    step,
    section,
    boardWidth,
    module,
    frameLength,
    pairCount,
    endPairCount: endOverhangMm && pairCount >= 2 ? 2 : 0,
    positions: allPositions,
    legCount,
  };
}

function applyProjectEstimateEdits(project, sections, roofSystem, windowHeaders) {
  const overrides = new Map(
    (project.estimateOverrides || []).map((item) => [item.lineId, item]),
  );
  const customBySection = new Map();
  (project.customEstimateLines || []).forEach((line) => {
    if (!customBySection.has(line.section))
      customBySection.set(line.section, []);
    customBySection.get(line.section).push({
      ...line,
      custom: true,
      qty: Math.max(0, Number(line.qty) || 0),
      price: Math.max(0, Number(line.price) || 0),
      kind: line.kind === "labor" ? "labor" : "material",
    });
  });
  const allSections = [...sections, ...(project.customEstimateGroups || []).map((group) => ({ key: group.id, title: group.name.trim() || 'Новая группа', lines: [], custom: true }))];
  const projectSupportLines = productionEstimateLines(project, roofSystem, windowHeaders);
  return allSections.map((section) => {
    const sourceLines=['roof','sip'].includes(section.key)?[...section.lines,...projectSupportLines.filter(line=>line.section===section.key)]:section.lines;
    const generated = sourceLines.flatMap((line) => {
      const override = overrides.get(line.id);
      if (!override) return [line];
      const catalogMatches =
        override.catalogId === undefined ||
        override.catalogId === null ||
        override.catalogId === line.catalogId;
      if (!catalogMatches) return [line];
      if (override.excluded) return [];
      return [
        {
          ...line,
          ...Object.fromEntries(
            (project.sharedPriceCatalog?.source === 'server' ? ["name", "qty", "price"] : ["name", "kind", "unit", "qty", "price"])
              .filter((key) => override[key] !== undefined)
              .map((key) => [key, override[key]]),
          ),
          projectOverride: true,
          pricePending: !(Number(override.price ?? line.price) > 0),
        },
      ];
    });
    return {
      ...section,
      lines: [...generated, ...(customBySection.get(section.key) || [])],
    };
  });
}

function sipPanelName(thickness, family = "pps") {
  const familyName =
    family === "mineral-wool"
      ? "минвата"
      : family === "csp-pps"
        ? "CSP PPS"
        : "PPS";
  return `СИП-панель ${familyName} 2500×1250×${thickness} мм`;
}

function roofCoveringSpec(value) {
  if (value === 'slate') return {
    key: 'slate', material: 'Шифер волновой', labor: 'Монтаж волнового шифера (справочно)',
    label: 'Шифер волновой 40/150 · 8 волн · 1750×1130×5,8 мм', screws: false, osb: false,
  };
  if (value === "profile-st15")
    return {
      key: "profile-st15",
      material: "Профлист ST15 окрашенный",
      labor: "Монтаж кровельного покрытия — профлист",
      label: "Профлист ST15",
      screws: true,
      osb: false,
    };
  if (value === "metal-tile")
    return {
      key: "metal-tile",
      material: "Металлочерепица окрашенный",
      labor: "Монтаж металлочерепицы",
      label: "Металлочерепица",
      screws: true,
      osb: false,
    };
  if (value === "soft")
    return {
      key: "soft",
      material: "Гибкая черепица",
      labor: "Монтаж мягкой кровли",
      label: "Мягкая кровля",
      screws: false,
      osb: true,
    };
  return {
    key: "profile",
    material: "Профлист С-21 окрашенный",
    labor: "Монтаж кровельного покрытия — профлист",
    label: "Профлист С-21",
    screws: true,
    osb: false,
  };
}

function applyMainRoofComplexity(lines, shape) {
  if (shape !== "hip") return lines;
  const discreteUnits = new Set(["шт", "уп", "рулон", "компл"]);
  return lines.map((line) => {
    if (String(line.source || "").startsWith("platform-")) return line;
    if (line.kind === "labor") {
      return {
        ...line,
        basePrice: line.price,
        price: round(line.price * 1.5, 2),
        costCoefficient: 1.5,
        costReason: "Вальмовая кровля: сложность работ +50%",
      };
    }
    if (line.exactQuantity) return line;
    const adjustedQty = discreteUnits.has(line.unit)
      ? Math.ceil(line.qty * 1.25)
      : round(line.qty * 1.25, line.unit === "м³" ? 3 : 2);
    return {
      ...line,
      baseQty: line.qty,
      qty: adjustedQty,
      quantityCoefficient: 1.25,
      costReason: "Вальмовая кровля: запас материалов +25%",
    };
  });
}

function calculateBuildingMetrics(project) {
  const floorCount = Math.max(
    1,
    Math.min(2, Math.round(Number(project.meta?.floors) || 1)),
  );
  const plans = [project.plan, ...(project.upperFloors || []).slice(0, floorCount - 1)];
  const floorPlans = plans.map((plan, index) => ({
    floor: index + 1,
    plan,
    metrics: (()=>{
      const measured=calculatePlanMetrics(plan),voids=ceilingOpenings(plan,{boundary:project.settings.productionCutting.ceilingVoidBoundary});
      const original={...measured,...(!voids.issues.length&&index===plans.length-1&&hasHorizontalCeiling(plan)?{ceilingArea:round(Math.max(0,measured.floorArea-voids.area),2),ceilingConstructionOpeningArea:round(voids.area,2),ceilingExteriorStripArea:round(voids.exteriorStripAreaM2,2)}:{})};
      const walls=exteriorWallConstruction(plan,project.settings.sip,project.settings.roof,index===plans.length-1,project.services.roof,project.services.sipCeiling);
      const roofSettings=project.settings.roof;
      const gross=plan.house?.contourDefined===false?0:walls.reduce((s,w)=>s+wallProfileArea(w),0);
      const facadeBase=(plan.openings||[]).filter(o=>o.facadeId&&o.include!==false&&o.subtractFromSip!==false).reduce((s,o)=>s+openingShapeArea(o,0,exteriorHeight(plan)),0);
      const facadeExcluded=walls.reduce((s,w)=>s+facadeExclusionArea(plan,`Э${index+1}-С${w.index+1}`,[[[[0,0],[w.length*1000,0],...(w.topProfile||[[0,w.heightStart],[w.length,w.heightEnd]]).toReversed().map(p=>p.map(v=>v*1000))]]]),0);
      const shared=walls.filter(w=>w.retained).reduce((sum,w)=>{
        const dx=(w.b.x-w.a.x)/w.externalLength,dy=(w.b.y-w.a.y)/w.externalLength;
        const holes=(plan.openings||[]).filter(o=>{
          const x=o.x-w.a.x,y=o.y-w.a.y,u=x*dx+y*dy;
          return o.outer!==false&&o.include!==false&&o.subtractFromSip!==false&&u>0&&u<w.externalLength&&Math.abs(x*dy-y*dx)<=w.thickness+.001;
        });
        return sum+wallProfileArea(w)-holes.reduce((s,o)=>s+openingShapeArea(o,0,exteriorHeight(plan)),0);
      },0);
      return {...original,exteriorCladdingArea:round(Math.max(0,gross-original.exteriorOpeningsArea-shared)),exteriorWallGrossArea:round(gross),exteriorWallNetArea:round(Math.max(0,gross-original.exteriorOpeningsArea+facadeBase-facadeExcluded)),wallConstruction:walls};
    })(),
  }));
  const base = floorPlans[0].metrics;
  const floorDeck=sipFootprint(plans[0],'floor');
  if(floorDeck)base.sipFloorArea=floorDeck.area;
  const top = floorPlans.at(-1).metrics;
  const secondPlan = floorPlans[1]?.plan;
  const secondMetrics = floorPlans[1]?.metrics;
  const openingWidth = Math.max(0, Number(secondPlan?.floorOpening?.width) || 0);
  const openingLength = Math.max(0, Number(secondPlan?.floorOpening?.length) || 0);
  const voids=interfloorVoids(project.plan,secondPlan);
  const secondFloorOpeningArea = Math.min(
    Number(base?.floorArea) || 0,
    Number(secondMetrics?.floorArea) || 0,
    floorOpeningSummary(secondPlan,houseContourPoints(secondPlan||project.plan)).area,
  );
  const sum = (key) =>
    round(
      floorPlans.reduce((total, item) => total + (Number(item.metrics[key]) || 0), 0),
      2,
    );
  return {
    ...base,
    floorCount,
    floorPlans,
    firstFloorExteriorWallNetArea: base.exteriorWallNetArea,
    secondFloorExteriorWallNetArea: secondMetrics?.exteriorWallNetArea || 0,
    firstFloorPartitionLength: base.partitionLength,
    secondFloorPartitionLength: secondMetrics?.partitionLength || 0,
    firstFloorPartitionNetArea: base.partitionNetArea,
    secondFloorPartitionNetArea: secondMetrics?.partitionNetArea || 0,
    roomArea: sum("roomArea"),
    unassignedArea: sum("unassignedArea"),
    exteriorWallGrossArea: sum("exteriorWallGrossArea"),
    exteriorWallNetArea: sum("exteriorWallNetArea"),
    exteriorCladdingArea: sum("exteriorCladdingArea"),
    exteriorOpeningsArea: sum("exteriorOpeningsArea"),
    partitionLength: sum("partitionLength"),
    partitionGrossArea: sum("partitionGrossArea"),
    partitionNetArea: sum("partitionNetArea"),
    interiorOpeningsArea: sum("interiorOpeningsArea"),
    windowArea: sum("windowArea"),
    doorArea: sum("doorArea"),
    totalOpeningsArea: sum("totalOpeningsArea"),
    ceilingArea: top.ceilingArea,
    openCeilingArea: top.openCeilingArea,
    secondFloorArea: round(
      Math.max(0, (Number(secondMetrics?.floorArea) || 0) - voids.area),
      2,
    ),
    secondLightOpeningArea: round(voids.secondLightArea,2),
    secondFloorVoidArea: round(voids.area,2),
    secondFloorVoidPerimeter: voids.perimeter,
    secondFloorOpeningArea: round(secondFloorOpeningArea, 2),
    secondFloorOpeningPerimeter: floorOpeningSummary(secondPlan,houseContourPoints(secondPlan||project.plan)).perimeter,
    secondFloorOpeningWidth: openingWidth,
    secondFloorOpeningLength: openingLength,
    secondFloorOpeningX: Math.max(0, Number(secondPlan?.floorOpening?.x) || 0),
    secondFloorOpeningY: Math.max(0, Number(secondPlan?.floorOpening?.y) || 0),
    firstFloorUsableArea: round(
      Math.max(0, (Number(base.floorArea) || 0) - secondFloorOpeningArea),
      2,
    ),
    totalFloorArea: round(base.floorArea + (Number(secondMetrics?.floorArea) || 0), 2),
    totalUsableFloorArea: round(
      base.floorArea +
        (Number(secondMetrics?.floorArea) || 0) -
        secondFloorOpeningArea * (secondMetrics ? 2 : 0) - voids.secondLightArea,
      2,
    ),
  };
}

// Use the production outlines, including corner trims and openings, for both
// schedules. A sheet is counted once even when a door splits it in two.
function exteriorFrameSchedule(project,metrics,inputs,roof){
  if(!project.services.sipWalls||!metrics.floorPlans.some(f=>f.metrics.wallConstruction.some(w=>w.coldFrame)))return null;
  const {surfaces,settings}=calculateProductionCutting(project,{metrics,inputs,roof},{wallEstimate:true});
  const cold=surfaces.filter(s=>s.coldFrame);
  for(const item of metrics.floorPlans){
    const runs=surfaces.filter(s=>s.floor===item.floor);
    const selected=runs.filter(s=>s.coldFrame);
    if(!selected.length)continue;
    item.metrics.coldOpeningIds=selected.flatMap(s=>s.openings.map(o=>o.id));
    item.metrics.coldWallArea=selected.reduce((sum,s)=>sum+s.netAreaM2,0);
    item.metrics.sipWallNetArea=round(runs.filter(s=>!s.coldFrame).reduce((sum,s)=>sum+shapeArea(s.geometry)/1e6,0));
  }
  const boards=cold.flatMap(s=>coldFrameMembers(s,settings));
  const stock=packMembers(boards,6000,Number(settings.kerfMm)||0);
  const extra=boards.filter(b=>b.cutLength>6000).reduce((n,b)=>n+Math.ceil(b.cutLength/6000),0);
  return {
    area:round(cold.reduce((sum,s)=>sum+s.netAreaM2,0),4),
    sheetCount:cold.reduce((sum,s)=>sum+s.coldSheets.length,0),
    boardCount:stock.bars.length+extra,
    blocked:cold.filter(s=>s.blocked).map(s=>s.id)
  };
}

function sipSection(project, metrics, index, inputs, roofResult) {
  const cold=exteriorFrameSchedule(project,metrics,inputs,roofResult);
  const { sip } = project.settings;
  const sipPartitions=partitionMaterialQuantities(project,metrics,'sip'),framePartitions=partitionMaterialQuantities(project,metrics,'frame');
  const hasSipPartitions=sipPartitions.some(p=>p.area>0),hasFramePartitions=framePartitions.some(p=>p.area>0);
  const surfaces = {
    floor: project.services.sipFloor ? (metrics.sipFloorArea??metrics.floorArea) : 0,
    secondFloor:
      project.services.sipSecondFloor && metrics.floorCount > 1
        ? metrics.secondFloorArea
        : 0,
    walls: project.services.sipWalls ? (metrics.floorPlans[0]?.metrics.sipWallNetArea ?? metrics.firstFloorExteriorWallNetArea) : 0,
    wallsSecondFloor:
      project.services.sipWalls && metrics.floorCount > 1
        ? (metrics.floorPlans[1]?.metrics.sipWallNetArea ?? metrics.secondFloorExteriorWallNetArea)
        : 0,
    ceiling: project.services.sipCeiling ? metrics.ceilingArea : 0,
    partitions:
      project.services.partitions
        ? sipPartitions[0]?.area||0
        : 0,
    partitionsSecondFloor:
      project.services.partitions &&
      metrics.floorCount > 1
        ? sipPartitions[1]?.area||0
        : 0,
    gables: Math.max(0, Number(roofResult?.warmGableArea) || 0),
  };
  const f = inputs.formulas;
  const firstPlan = metrics.floorPlans?.[0]?.plan || project.plan;
  const secondPlan = metrics.floorPlans?.[1]?.plan;
  const topPlan = metrics.floorPlans?.at(-1)?.plan || project.plan;
  const cutContour=(current,layer,width)=>{
    const outlines=sipFootprint(current,layer)?.contours??[houseContourPoints(current)];
    return outlines.reduce((sum,points)=>sum+calculateGridContourCutLength(points,Number(width)||f.panelWidth,f.panelLength),0);
  };
  const floorCutLength=cutContour(firstPlan,'floor',sip.floorPanelWidth);
  const stairOpeningCutLength = metrics.secondFloorVoidPerimeter || metrics.secondFloorOpeningPerimeter || 0;
  const ceilingField=sipFootprint(topPlan,'ceiling');
  const ceilingOpeningCutLength = (topPlan.rooms || [])
    .filter((room) => room.include !== false && room.ceilingMode === "open")
    .reduce((sum, room) => sum + roomPerimeter(room,ceilingField), 0);
  const wallCutLengthFor = plan => {
    if(!plan)return 0;
    const floor=metrics.floorPlans.find(item=>item.plan===plan)?.metrics;
    const walls=floor?.wallConstruction||exteriorWallConstruction(plan,sip,project.settings.roof,plan===topPlan,project.services.roof);
    const openings=(plan.openings||[]).filter(o=>!floor?.coldOpeningIds?.includes(o.id));
    return wallTrimLength(walls.filter(w=>!w.coldFrame),f.panelWidth,f.panelLength)+openingCutLength({openings},true);
  };
  const partitionCutLengthFor = (plan, length) =>
    plan
      ? calculateWallCutLength(
          [length],
          partitionHeight(plan),
          f.panelWidth,
          f.panelLength,
          openingCutLength(plan, false),
        )
      : 0;
  const cutting = calculateSipCutting(surfaces, {
    panelArea: f.panelArea,
    panelWidth: f.panelWidth,
    panelLength: f.panelLength,
    extraWastePercent: sip.wastePercent,
    includePartitions: hasSipPartitions,
    includeSecondFloorWalls: surfaces.wallsSecondFloor > 0,
    includeSecondFloorPartitions: surfaces.partitionsSecondFloor > 0,
    includeSecondFloor: surfaces.secondFloor > 0,
    includeGables: surfaces.gables > 0,
    layoutWidths: {
      floor: sip.floorPanelWidth,
      secondFloor: sip.secondFloorPanelWidth,
      ceiling: sip.ceilingPanelWidth,
    },
    cutLengths: {
      floor: floorCutLength,
      secondFloor: secondPlan
        ? calculateGridContourCutLength(
            houseContourPoints(secondPlan),
            Number(sip.secondFloorPanelWidth) || f.panelWidth,
            f.panelLength,
          ) + stairOpeningCutLength
        : 0,
      walls: wallCutLengthFor(firstPlan),
      wallsSecondFloor: wallCutLengthFor(secondPlan),
      ceiling: cutContour(topPlan,'ceiling',sip.ceilingPanelWidth) + ceilingOpeningCutLength,
      partitions: partitionCutLengthFor(
        sipPartitions[0]?.plan,
        sipPartitions[0]?.length,
      ),
      partitionsSecondFloor: partitionCutLengthFor(
        sipPartitions[1]?.plan,
        sipPartitions[1]?.length,
      ),
      gables:
        roofResult?.mainRoofShape === "gable"
          ? 4 * Math.max(0, Number(roofResult.geometry?.wallSlopeLength) || 0)
          : 0,
    },
  });
  const byKey = new Map(cutting.map((row) => [row.key, row]));
  const panelGroups = [
    ["floor", sip.floorThickness, sip.floorPanelFamily],
    [
      "secondFloor",
      sip.secondFloorThickness,
      sip.secondFloorPanelFamily,
    ],
    ["walls", sip.wallThickness, sip.wallPanelFamily],
    ["wallsSecondFloor", sip.wallThickness, sip.wallPanelFamily],
    ["ceiling", sip.ceilingThickness, sip.ceilingPanelFamily],
    ["partitions", sip.partitionThickness, sip.partitionPanelFamily],
    [
      "partitionsSecondFloor",
      sip.partitionThickness,
      sip.partitionPanelFamily,
    ],
  ];
  const groupNames = {
    floor: "Пол",
    secondFloor: "Межэтажное перекрытие / пол 2 этажа",
    walls: "Наружные стены 1 этажа",
    wallsSecondFloor: "Наружные стены 2 этажа",
    ceiling: "Потолок",
    partitions: "Перегородки 1 этажа",
    partitionsSecondFloor: "Перегородки 2 этажа",
  };
  const joinery = calculateSipJoinery(
    project.plan,
    project.plan.house?.contourDefined === false
      ? {
          ...project.services,
          sipFloor: false,
          sipWalls: false,
          sipCeiling: false,
          partitions: false,
        }
      : project.services,
    {...sip,partitionType:hasSipPartitions?"sip":"frame"},
    f,
    {...metrics,partitionMaterialDefault:metrics.floorPlans.some(({plan})=>hasPartitionMaterials(plan,sip.partitionType))?sip.partitionType:null,firstFloorPartitionLength:sipPartitions[0]?.length||0,secondFloorPartitionLength:sipPartitions[1]?.length||0,firstFloorPartitionNetArea:sipPartitions[0]?.area||0,secondFloorPartitionNetArea:sipPartitions[1]?.area||0},
    project.settings.productionCutting,
  );
  const consumables = calculateSipConsumables(cutting, joinery, sip, f);
  const consumablesByKey = new Map(
    consumables.rows.map((row) => [row.key, row]),
  );
  const lines=additionDecks(project).flatMap(deck=>deckLineItems(project,index,inputs,[],deck));
  if(cold){
    const add=(key,catalogId,qty,name)=>lines.push(makeLine(index,'sip',catalogId,qty,{
      catalogId,name,key:'cold-'+key,source:'cold-wall',estimateGroup:'Каркасные наружные стены',
      digits:4,exactQuantity:true
    }));
    add('frame','MAT-023',cold.boardCount*.045,'Каркас наружных стен · доска 50×150 мм · '+cold.boardCount+' шт × 6 м');
    add('osb','MAT-111',cold.sheetCount,'Обшивка наружных стен · ОСБ-3 12 мм · 1250×2500 мм');
    add('assembly','LAB-018',cold.area,'Монтаж наружного каркаса 50×150 мм (ориентировочно)');
    add('sheathing','LAB-065',cold.area,'Монтаж ОСБ на наружные стены (ориентировочно)');
  }
  panelGroups.forEach(([key, thickness, family]) => {
    const row = byKey.get(key);
    if (!row?.area) return;
    const lineOptions = {
      source: `sip-${key}`,
      estimateGroup: groupNames[key],
    };
    const panelShares=key.startsWith('partitions')?sipPartitionShares(key==='partitions'?sipPartitions[0]?.plan:sipPartitions[1]?.plan,thickness):[{thickness,share:1}];
    for(const selected of panelShares)lines.push(
      makeLine(index, "sip", sipPanelName(selected.thickness, family), panelShares.length===1?row.panels:Math.ceil(row.panels*selected.share), {
        key: panelShares.length===1?`panel-${key}`:`panel-${key}-${selected.thickness}`,
        ...lineOptions,
      }),
    );
    const installQuery =
      key === "ceiling"
        ? "Монтаж сип-панели потолка"
        : key.startsWith("partitions")
          ? "Монтаж сип-перегородок"
          : "Монтаж сип-панели пол/стены";
    lines.push(
      makeLine(index, "sip", installQuery, row.area, {
        key: `install-${key}`,
        kind: "labor",
        ...lineOptions,
      }),
    );
    lines.push(
      makeLine(index, "sip", "Раскрой сип-панелей", row.cutMeters, {
        key: `cut-${key}`,
        kind: "labor",
        ...lineOptions,
      }),
    );
    const usage = consumablesByKey.get(key);
    lines.push(
      makeLine(
        index,
        "sip",
        "Пеноклей для СИП-панелей 650 мл",
        usage.foamUnits,
        {
          key: `foam-${key}`,
          name:
            consumables.mode === "node"
              ? `Пеноклей для СИП-панелей 650 мл · ${round(usage.foamLength, 1)} м швов`
              : undefined,
          ...lineOptions,
        },
      ),
    );
    if (consumables.mode === "node") {
      const bySize = new Map();
      (usage.structuralBreakdown || []).forEach((item) => {
        const current = bySize.get(item.size) || { ...item, count: 0, ruleCodes: [] };
        current.count += item.count;
        current.ruleCodes.push(item.ruleCode);
        bySize.set(item.size, current);
      });
      [...bySize.values()]
        .sort((left, right) => Number(right.size === usage.structuralSize) - Number(left.size === usage.structuralSize))
        .forEach((item) => {
          const keepsLegacyId = item.size === usage.structuralSize;
          lines.push(makeLine(index, "sip", `Саморез конструкционный ${item.size} мм`, item.count, {
            key: keepsLegacyId ? `fasteners-${key}` : `fasteners-${key}-${item.size.replace(/\D/g, "-")}`,
            unit: "шт",
            priceMultiplier: item.kgEach,
            exactQuantity: true,
            name: `Саморезы конструкционные ${item.size} · ${item.count} шт · ${item.ruleCodes.join(", ")}`,
            ...lineOptions,
          }));
        });
    } else {
      lines.push(
        makeLine(index, "sip", "Саморезы конст.", usage.structuralKg, {
          key: `fasteners-${key}`,
          unit: "кг",
          ...lineOptions,
        }),
      );
    }
    if (consumables.mode === "node") {
      lines.push(
        makeLine(
          index,
          "sip",
          "Лента уплотнительная из вспененного полиэтилена 5 мм",
          usage.sealLength,
          {
            key: `seal-${key}`,
            unit: "м.п.",
            name: `Лента уплотнительная 5 мм · ${round(usage.sealLength, 1)} м`,
            ...lineOptions,
          },
        ),
      );
      lines.push(
        makeLine(
          index,
          "sip",
          "Скобы",
          Math.ceil(
            usage.stapleCount /
              Math.max(1, Number(f.sipSealStaplesPerPack) || 1000),
          ),
          {
            key: `seal-staples-${key}`,
            unit: "уп",
            name: `Скобы T53 10 мм · ${usage.stapleCount} шт`,
            ...lineOptions,
          },
        ),
      );
      lines.push(
        makeLine(
          index,
          "sip",
          "Саморезы 6х120",
          usage.universalScrewCount *
            Math.max(0, Number(f.sipUniversalScrewKgEach) || 0.02),
          {
            key: `universal-screws-${key}`,
            unit: "кг",
            name: `Саморезы 6×120 · ${usage.universalScrewCount} шт для Т-узлов`,
            ...lineOptions,
          },
        ),
      );
      lines.push(
        makeLine(index, "sip", "Саморезы 3.5 x 41", usage.seamKg, {
          key: `seam-screws-${key}`,
          unit: "кг",
          name: `Саморезы 3,8×41 · ${usage.seamCount} шт`,
          ...lineOptions,
        }),
      );
      lines.push(
        makeLine(index, "sip", "Саморезы 4.2 x 75", usage.edgeKg, {
          key: `edge-screws-${key}`,
          unit: "кг",
          name: `Саморезы 4,2×75 · ${usage.edgeCount} шт`,
          ...lineOptions,
        }),
      );
    } else {
      lines.push(
        makeLine(index, "sip", "Саморезы 4.2 x 75", usage.seamKg, {
          key: `seam-screws-${key}`,
          unit: "кг",
          ...lineOptions,
        }),
      );
      lines.push(
        makeLine(index, "sip", "Крепёж спиральный", usage.spiralPacks, {
          key: `spiral-fasteners-${key}`,
          unit: "уп",
          ...lineOptions,
        }),
      );
    }
  });
  if (project.services.partitions) {
    const detailed=project.settings.productionCutting.detailedFrameEstimate!==false&&sip.partitionCalculationMode!=='area';
    const partitionFrameSection = /^\d+[x×х]\d+$/.test(sip.partitionFrameSection||'') ? sip.partitionFrameSection.replace(/[×х]/g,'x') : '50x100';
    const partitionBoardQuery = partitionFrameSection === "50x150"
      ? "Доска ест. влажн. сосна 50х150мм"
      : "Доска ест.влажн. сосна 50*100мм";
    const [frameWidth,frameDepth]=partitionFrameSection.split('x').map(Number),partitionVolumeFactor=frameWidth*frameDepth/5000;
    const baseCatalog=frameCatalog(index,partitionFrameSection),baseUnit=baseCatalog?.unit||'м³';
    [
      {
        key: "partitions",
        area: framePartitions[0]?.area||0,
        suffix: "",
      },
      {
        key: "partitionsSecondFloor",
        area: framePartitions[1]?.area||0,
        suffix: "-secondFloor",
      },
    ].forEach(({ key, area, suffix }, floorIndex) => {
      if (!(area > 0)) return;
      const partitionPlan = framePartitions[floorIndex]?.plan || project.plan;
      const partitionLength = framePartitions[floorIndex]?.length||0;
      const assembly = calculateFramePartitionAssembly(
        partitionPlan,
        partitionLength,
        f,
        partitionFrameSection,
        framePartitions[floorIndex]?.fit,
      );
      const linearMode = sip.partitionCalculationMode !== "area";
      const boardVolume = linearMode
        ? assembly.volume
        : area * f.partitionBoardM3PerM2 * partitionVolumeFactor;
      const shares=partitionProfileShares(partitionPlan,partitionFrameSection);
      const customProfiles=shares.some(s=>s.profile!==partitionFrameSection);
      if(!detailed&&customProfiles){
        for(const share of shares){
          const [widthMm,depthMm]=share.profile.split('x').map(Number),depth=depthMm/1000;
          const requiredLength=linearMode?assembly.requiredLength:boardVolume/(frameWidth*frameDepth/1e6);
          const boardCount=Math.ceil(requiredLength*share.share/assembly.stockLength);
          const query={'50x100':'Доска ест.влажн. сосна 50*100мм','50x150':'Доска ест. влажн. сосна 50х150мм','50x200':'Доска ест. влажн. сосна 50х200мм'}[share.profile];
          const item=frameCatalog(index,share.profile),unit=item?.unit||'м³',qty=['м.п.','м'].includes(unit)?boardCount*assembly.stockLength:boardCount*assembly.stockLength*widthMm/1000*depth;
          lines.push(makeLine(index,'sip',query||`Доска ${share.profile}`,round(qty,3),{key:`partition-board${suffix}-${share.profile}`,catalogId:item?.id,unit,source:key,estimateGroup:groupNames[key],name:`Каркас перегородок · доска ${share.profile.replace('x','×')} мм · ${boardCount} шт × ${assembly.stockLength} м · распределение по длинам стен`}));
        }
      } else if(!detailed) lines.push(
        makeLine(
          index,
          "sip",
          baseCatalog?.name||`Доска каркаса ${partitionFrameSection}`,
          ['м.п.','м'].includes(baseUnit)?boardVolume/(frameWidth*frameDepth/1e6):boardVolume,
          {
            key: `partition-board${suffix}`,
            unit: baseUnit,
            catalogId: baseCatalog?.id,
            source: key,
            estimateGroup: groupNames[key],
            name: linearMode
              ? `Каркас перегородок · доска ${partitionFrameSection.replace("x", "×")} мм · ${assembly.boardCount} шт × ${assembly.stockLength} м · ${assembly.studCount} стоек`
              : `Каркас перегородок · доска ${partitionFrameSection.replace("x", "×")} мм`,
          },
        ),
      );
      // Net faces (doors and gaps removed) determine the area charged at each rate.
      // Keep the original line key on the default section for saved price overrides.
      const weights=new Map();
      if(shares.length>1)partitionReinforcements(project,metrics.floorPlans[floorIndex].plan,floorIndex+1,false,metrics.partitionFitContext,({s,geometry,isSip})=>{
        if(isSip)return;
        const id=s.frameProfile.replace(/[×х]/g,'x');
        const extra=s.topProfile?partitionProfileArea(s.topProfile)-s.width*s.height/1e6:0;
        weights.set(id,(weights.get(id)||0)+Math.max(0,shapeAreaM2(geometry)+extra));
      });
      const sum=[...weights.values()].reduce((s,n)=>s+n,0);
      const groups=sum>0?Array.from(weights,([profile,n])=>({profile,share:n/sum})):shares;
      groups.sort((a,b)=>Number(b.profile===partitionFrameSection)-Number(a.profile===partitionFrameSection));
      let allocated=0;
      groups.forEach(({profile,share},i)=>{
        const net=i===groups.length-1?round(area-allocated,2):round(area*share,2);
        allocated+=net;
        lines.push(makeLine(index,'sip','Возведение перегородок из доски 100х50',net,{
          key:'partition-work'+suffix+(i?'-'+profile:''),
          catalogId:profile==='50x150'?'LAB-018':'LAB-020',
          kind:'labor',source:key,estimateGroup:groupNames[key],
          name:'Монтаж каркасных перегородок · доска '+profile.replace('x','×')+' мм',
        }));
      });
    });
    const extras=new Map();
    for(const item of metrics.floorPlans)for(const member of partitionReinforcements(project,item.plan,item.floor,detailed,metrics.partitionFitContext)){
      const key=member.profile,group=extras.get(key)||{length:0,count:0,members:[]};group.length+=member.cutLength/1000;group.count++;group.members.push(member);extras.set(key,group);
    }
    for(const [profile,group]of extras){
      const catalogId=frameCatalog(index,profile)?.id;
      const stock=Number(project.settings.productionCutting.stockLengthMm)/1000||6;
      const boards=reinforcementBoardCount(group.members,stock*1000,Number(project.settings.productionCutting.kerfMm)||0),[width,depth]=profile.split('×').map(Number);
      const oversize=group.members.filter(m=>m.cutLength>stock*1000).length;
      const key=detailed?(profile===partitionFrameSection.replace('x','×')?'partition-board':`partition-board-${profile}`):`partition-reinforcement-${profile}`;
      const unit=index.byId.get(catalogId)?.unit||'м³',qty=['м.п.','м'].includes(unit)?boards*stock:boards*stock*width*depth/1e6;
      lines.push(makeLine(index,'sip','Доска каркаса перегородок',qty,{key,catalogId,unit,digits:4,source:detailed?'partition-detail':'partition-reinforcement',estimateGroup:detailed?'Каркас и усиление перегородок':'Усиление и закладные перегородок',name:`${detailed?'Каркас перегородок по деталировке':'Усиление перегородок'} ${profile} мм · ${boards} шт × ${stock} м · ${group.count} деталей${oversize?` · предварительно: ${oversize} деталей длиннее хлыста; стыки по проекту`:''}`}));
    }
    for(const [i,row]of (project.settings.productionCutting.partitionFasteners||[]).entries()){
      const c=index.byId.get(row.catalogId);if(!c||row.qty===''||!(Number(row.qty)>0))continue;
      lines.push(makeLine(index,'sip',c.name,Number(row.qty),{key:`partition-project-fastener-${row.id||i}`,catalogId:c.id,unit:c.unit,source:'partition-project-fastener',estimateGroup:'Каркас и усиление перегородок',name:`${c.name} · крепёж перегородок по проекту`}));
    }
  }
  const openingInserts=new Map();
  for(const member of projectOpeningInserts(project,metrics.floorPlans,roofResult?.windowHeaders)){const group=openingInserts.get(member.profile)||[];group.push(member);openingInserts.set(member.profile,group);}
  for(const [profile,members]of openingInserts){const stock=Number(project.settings.productionCutting.stockLengthMm)||6000,boards=reinforcementBoardCount(members,stock,Number(project.settings.productionCutting.kerfMm)||0);
    const item=frameCatalog(index,profile),unit=item?.unit||'м.п.',[width,depth]=profile.split(/[×xх]/).map(Number);
    const qty=['м.п.','м'].includes(unit)?boards*stock/1000:boards*stock*width*depth/1e9;
    lines.push(makeLine(index,'sip',`Доска сухая строганая ${profile} мм`,qty,{key:`opening-inserts-${profile}`,catalogId:item?.id,unit,digits:unit==='м3'||unit==='м³'?4:2,source:'sip-opening-inserts',estimateGroup:'Обрамление проёмов',name:`Дополнительные доски проёмов ${profile} мм · ${members.length} деталей · ${boards} шт × ${stock/1000} м`}));
  }
  const timberRows=joinery.rows.flatMap(row=>{
    if(!row.key.startsWith('partitions'))return [row];
    const shares=sipPartitionShares(row.key==='partitions'?sipPartitions[0]?.plan:sipPartitions[1]?.plan,sip.partitionThickness);
    if(shares.length===1&&Number(shares[0].thickness)===Number(row.panelThickness))return [row];
    return shares.map(selected=>{
      const jointLength=row.jointLength*selected.share,endBoardLength=row.endBoardLength*selected.share;
      const jointStockPieces=Math.ceil(jointLength/row.stockLength),endBoardStockPieces=Math.ceil(endBoardLength/row.stockLength);
      return {...row,...sipTimberProfile(selected.thickness),baseKey:row.key,key:`${row.key}-${selected.thickness}`,jointLength,endBoardLength,jointStockPieces,endBoardStockPieces,jointPurchaseLength:jointStockPieces*row.stockLength,endBoardPurchaseLength:endBoardStockPieces*row.stockLength};
    });
  });
  timberRows.forEach((row) => {
    const key = `${row.key}-connector`;
    if (joinery.type === "thermal") {
      const query = `Термобрус 95×${row.thermalDepth} мм`;
      lines.push(
        makeLine(
          index,
          "sip",
          query,
          row.jointPurchaseLength,
          {
            key,
            unit: "м.п.",
            name: `${query} · ${row.jointStockPieces} шт × ${formatNumberForName(row.stockLength)} м`,
            source: `sip-${row.key}-joints`,
            estimateGroup: groupNames[row.baseKey||row.key],
          },
        ),
      );
    } else if (joinery.type === "board-pack" || joinery.type === 'board-kit') {
      const query = joinery.type === 'board-kit'
        ? `Комплект для пакета досок 95×${row.endBoardDepth} мм для СИП ${row.panelThickness} мм`
        : `Пакет клеёных досок 95×${row.endBoardDepth} мм для СИП ${row.panelThickness} мм`;
      lines.push(
        makeLine(
          index,
          "sip",
          query,
          row.jointPurchaseLength,
          {
            key,
            unit: "м.п.",
            name: `${query} · ${row.jointStockPieces} шт × ${formatNumberForName(row.stockLength)} м`,
            source: `sip-${row.key}-joints`,
            estimateGroup: groupNames[row.baseKey||row.key],
          },
        ),
      );
    } else {
      const query = `Брус соединительный ест. влажности 100×${row.core} мм`;
      lines.push(
        makeLine(index, "sip", query, row.jointPurchaseLength, {
          key,
          unit: "м.п.",
          name: `${query} · ${row.jointStockPieces} шт × ${formatNumberForName(row.stockLength)} м`,
          source: `sip-${row.key}-joints`,
          estimateGroup: groupNames[row.baseKey||row.key],
        }),
      );
    }
    const edgeQuery = `Доска сухая строганая ${row.endBoardDepth}×45 мм`;
    lines.push(
      makeLine(
        index,
        "sip",
        edgeQuery,
        row.endBoardPurchaseLength,
        {
          key: `${row.key}-edge-board`,
          unit: "м.п.",
          name: `${edgeQuery} · ${row.endBoardStockPieces} шт × ${formatNumberForName(row.stockLength)} м`,
          source: `sip-${row.key}-edges`,
          estimateGroup: groupNames[row.baseKey||row.key],
        },
      ),
    );
  });
  const groupOrder = new Map(
    ["Пол", "Наружные стены", "Потолок", "Перегородки"].map((name, order) => [
      name,
      order,
    ]),
  );
  return {
    lines: compact(lines).sort(
      (a, b) =>
        (groupOrder.get(a.estimateGroup) ?? 99) -
        (groupOrder.get(b.estimateGroup) ?? 99),
    ),
    cutting,
    joinery,
    consumables,
    ...(cold?{cold}:{}),
  };
}

function slabBaseLines(index,slab,inside) {
  const {stonePacking,xpsThicknessMm}=slab.settings;
  const bags=stonePacking==='bag', thin=xpsThicknessMm===50;
  const target=inside?'под стяжку':'под плиту';
  const base=(key,catalogId,name,qty,unit,priceMultiplier=1)=>makeLine(index,'foundation',name,qty,{
    key:(inside?'inside-':'slab-')+key, catalogId, name, unit, priceMultiplier, digits:unit==='м3'?3:2,
    estimateGroup:inside?'Внутренняя стяжка':key==='stone'?'Основание плиты':'Утепление плиты',
    source:inside?'inside-slab':'foundation-slab',
  });
  return [
    base('stone',bags?'MAT-FOUNDATION-STONE-BAG':'MAT-FOUNDATION-STONE',
      `Щебень 5–20 мм ${target} · ${bags?'мешок 30 кг · '+slab.stonePurchaseM3+' м³':'навалом, без доставки'}`,
      bags?slab.stoneBags:slab.stonePurchaseM3,bags?'шт':'м3'),
    base('xps',thin?'MAT-FOUNDATION-XPS-50':'MAT-FOUNDATION-XPS',
      `XPS ${target} ${xpsThicknessMm} мм · ${slab.xpsSheets} шт. × 0,69 м²${thin||xpsThicknessMm===100?'':' · ориентир по толщине от 100 мм'}`,
      slab.xpsSheets*.69,'м2',thin?1:xpsThicknessMm/100),
  ];
}

function insideSlabLines(index,slab) {
  if (!slab.active) return [];
  const group='Внутренняя стяжка';
  const s=slab.settings;
  const line=(key,catalogId,name,qty,unit='м3',kind='material')=>makeLine(index,'foundation',name,qty,{
    key:'inside-'+key, catalogId, name, estimateGroup:group, source:'inside-slab',unit,kind,digits:unit==='м3'?3:2,
  });
  // Project rates are independent of the shared price list. The estimate's
  // per-line overrides still take priority, just like other project edits.
  const priced=(row,rate)=>row && rate!=null
    ? {...row,price:rate,pricePending:false,projectOverride:true} : row;
  return compact([
    s.meshWorkEnabled && slab.meshCards>0 && priced(line('mesh-work','LAB-INSIDE-MESH',
      `Укладка армирующей сетки · ${slab.zone} · слоёв ${s.meshLayers}`,
      slab.areaM2*s.meshLayers,'м2','labor'),s.meshWorkPrice),
    s.stoneDeliveryEnabled && slab.stonePurchaseM3>0 && priced(line('stone-delivery','MAT-091',
      `Доставка щебня под стяжку · ${slab.stonePurchaseM3} м³`,s.stoneTrips,'рейс'),s.stoneDeliveryPrice),
    line('concrete','MAT-FOUNDATION-CONCRETE-B25',`Бетон B25 · стяжка ${slab.settings.thicknessMm} мм · ${slab.zone} · ${slab.areaM2} м²`,slab.concreteOrderM3),
    line('work','LAB-FOUNDATION-CONCRETE-PLACE','Укладка бетона внутренней стяжки',slab.concreteNetM3,'м3','labor'),
    line('sand','MAT-154','Песок под стяжку',slab.sandPurchaseM3),
    ...slabBaseLines(index,slab,true),
    line('geotextile','MAT-144','Геотекстиль под стяжку',slab.geotextileAreaM2,'м2'),
    line('film','MAT-113','Плёнка 200 мкм под стяжку',slab.filmAreaM2,'м2'),
    line('mesh','MAT-FOUNDATION-MESH-5',`Сетка сварная 100×100 мм Ø5 мм · карта 2×3 м · нахлёст ${slab.settings.meshOverlapMm} мм · слоёв ${slab.settings.meshLayers}${slab.settings.meshCardsManual?' · вручную':''}`,slab.meshCards,'шт'),
  ]);
}

function foundationSection(project, index, inputs) {
  const foundation = calculateFoundation(project.plan, project.settings.piles);
  const concreteBase = calculateConcreteBase(
    project.plan, project.settings.piles?.concreteBase || {},
    !project.services.foundation && (project.services.sipFloor || project.services.sipWalls),
  );
  foundation.concreteBase = concreteBase;
  if (!project.services.foundation) return { foundation, lines: compact([
    makeLine(index, 'foundation', 'Брус ест.влажн. сосна 100×150 мм', concreteBase.beamVolume, {
      key: 'concrete-base-beam', catalogId: 'MAT-018', unit: 'м3', digits: 3,
      name: `Лежачий брус 100×150 мм по готовому бетону · ${concreteBase.beamCount} шт × 6 м`,
      source: 'concrete-base',
    }),
    makeLine(index, 'foundation', 'Отсечная гидроизоляция Технониколь 200 мм × 20 м', concreteBase.stripRolls, {
      key: 'concrete-base-strip', catalogId: 'MAT-249', unit: 'рулон', exactQuantity: true,
      source: 'concrete-base',
    }),
    makeLine(index, 'foundation', 'Анкер клиновой М12×200 для бетона', concreteBase.anchorCount, {
      key: 'concrete-base-anchors', catalogId: 'MAT-248', unit: 'шт', exactQuantity: true,
      name: `Анкеры к готовому бетону М12×200 · ${concreteBase.anchorCount} шт`,
      source: 'concrete-base',
    }),
    makeLine(index, 'foundation', 'Укладка и анкеровка лежачего бруса 100×150 по бетону', concreteBase.length, {
      key: 'concrete-base-work', catalogId: 'LAB-132', kind: 'labor', unit: 'м.п.',
      source: 'concrete-base',
    }),
  ]) };
  if (project.settings.piles?.pileType === 'slab') {
    const slab = calculateFoundationSlab(project.plan, project.settings.foundation);
    foundation.slab = slab;
    if (!slab.active) return { foundation, lines: [] };
    return { foundation, lines: compact([
      makeLine(index, 'foundation', 'Бетон B25 для фундаментной плиты', slab.concreteOrderM3, {
        key: 'slab-concrete', catalogId: 'MAT-FOUNDATION-CONCRETE-B25', unit: 'м3', digits: 3,
        estimateGroup: 'Фундаментная плита', source: 'foundation-slab',
        name: `Бетон B25 · плита ${slab.settings.thicknessMm} мм · нетто ${slab.concreteNetM3} м³`,
      }),
      makeLine(index, 'foundation', 'Укладка бетона фундаментной плиты', slab.concreteNetM3, {
        key: 'slab-concrete-work', catalogId: 'LAB-FOUNDATION-CONCRETE-PLACE', kind: 'labor', unit: 'м3', digits: 3,
        estimateGroup: 'Фундаментная плита', source: 'foundation-slab',
      }),
      makeLine(index, 'foundation', 'Комплект опалубки фундаментной плиты', slab.perimeterM, {
        key: 'slab-formwork', catalogId: 'MAT-FOUNDATION-FORMWORK', unit: 'м.п.',
        estimateGroup: 'Фундаментная плита', source: 'foundation-slab',
      }),
      makeLine(index, 'foundation', 'Песок для подсыпки траншеи', slab.sandPurchaseM3, {
        key: 'slab-sand', catalogId: 'MAT-154', unit: 'м3', digits: 3,
        estimateGroup: 'Основание плиты', source: 'foundation-slab',
        name: `Песок для основания · уплотнённый объём ${slab.sandCompactedM3} м³`,
      }),
      ...slabBaseLines(index,slab,false),
      makeLine(index, 'foundation', 'Геотекстиль', slab.geotextileAreaM2, {
        key: 'slab-geotextile', catalogId: 'MAT-144', unit: 'м2',
        estimateGroup: 'Основание плиты', source: 'foundation-slab',
      }),
      makeLine(index, 'foundation', 'Плёнка 200 мкм', slab.filmAreaM2, {
        key: 'slab-film', catalogId: 'MAT-113', unit: 'м2',
        estimateGroup: 'Основание плиты', source: 'foundation-slab',
      }),

      slab.settings.blind.enabled && makeLine(index, 'foundation', 'Бетон B25 для фундаментной плиты', slab.blindConcreteOrderM3, {
        key: 'blind-concrete', catalogId: 'MAT-FOUNDATION-CONCRETE-B25', unit: 'м3', digits: 3,
        estimateGroup: 'Отмостка', source: 'foundation-slab',
        name: `Бетон B25 · отмостка ${slab.settings.blind.thicknessMm} мм · нетто ${slab.blindConcreteNetM3} м³`,
      }),
      slab.settings.blind.enabled && makeLine(index, 'foundation', 'Укладка бетона фундаментной плиты', slab.blindConcreteNetM3, {
        key: 'blind-concrete-work', catalogId: 'LAB-FOUNDATION-CONCRETE-PLACE', kind: 'labor', unit: 'м3', digits: 3,
        estimateGroup: 'Отмостка', source: 'foundation-slab', name: 'Укладка бетона отмостки',
      }),
    ]) };
  }
  budgetBinding(project,foundation);
  const count = foundation.totalPiles;
  const concretePiles = project.settings.piles?.pileType === 'reinforcedConcrete';
  const blocks = project.settings.piles?.pileType === 'concreteBlock';
  const block = blocks && foundationBlock(project.settings.piles);
  const installedPackage = concretePiles || blocks;
  // Keep the real points for binding labor, fasteners, joints and the drawings.
  const bindingOnly = project.settings.piles.bindingOnly === true && !blocks;
  foundation.bindingOnly = bindingOnly;
  const pileKit = installedPackage || bindingOnly ? null : screwPileKit(project.settings.piles?.screwPileVariant);
  const legacyScrewPiles = !bindingOnly && !installedPackage && !pileKit;
  const bindingPackSpacing = Math.max(0.05, Number(inputs.formulas.bindingPackScrewSpacingM) || 0.5);
  const bindingPackInterfaces = Math.max(0, foundation.bindingLayers - 1);
  const bindingPackScrewCount = Math.ceil(foundation.bindingLength / bindingPackSpacing) * bindingPackInterfaces;
  const bindingPackScrewKg = bindingPackScrewCount * Math.max(0, Number(inputs.formulas.sipUniversalScrewKgEach) || 0.02);
  return {
    foundation,
    lines: compact([
      blocks ? makeLine(index, 'foundation', 'Блок фундаментный бетонный', foundation.totalBlocks, {
        key: block.key, catalogId: block.catalogId, exactQuantity: true,
        name: `Блок фундаментный бетонный ${block.size} · ${block.installation}${block.rows > 1 ? ` · по ${block.rows} шт. на опору` : ""}`,
      }) : concretePiles && !bindingOnly ? makeLine(index, 'foundation', 'Свая железобетонная забивная (С30.15)', count, {
        key: 'concrete-piles', catalogId: 'MAT-JB-C30-15', exactQuantity: true,
        name: 'Свая железобетонная забивная (С30.15) · с оголовком и установкой',
      }) : pileKit ? makeLine(index, 'foundation', pileKit.label, count, {
        key: 'piles', catalogId: pileKit.catalogId, exactQuantity: true,
        name: `${pileKit.label} · установка, оголовок, пескобетон`,
      }) : null,
      !bindingOnly && !installedPackage && makeLine(
        index,
        "foundation",
        "Разбивка осей фундамента (1 свая)",
        count,
        { key: "axes", kind: "labor" },
      ),
      legacyScrewPiles && makeLine(index, "foundation", "Монтаж свай", count, {
        key: "pile-work",
        kind: "labor",
      }),
      legacyScrewPiles && makeLine(index, "foundation", "Винтовые сваи 108мм", count, {
        key: "piles",
      }),
      legacyScrewPiles && makeLine(
        index,
        "foundation",
        "Пескобетон М300",
        count * inputs.formulas.pileConcreteM3,
        { key: "concrete", unit: "м³", digits: 3 },
      ),
      legacyScrewPiles && makeLine(index, "foundation", "Оголовок для свай", count, {
        key: "heads",
      }),
      legacyScrewPiles && makeLine(index, "foundation", "Монтаж оголовков", count, {
        key: "heads-work",
        kind: "labor",
      }),
      makeLine(index, "foundation", "Монтаж обвязки", count, {
        key: "binding-work",
        kind: "labor",
      }),
      makeLine(
        index,
        "foundation",
        foundation.bindingType==='timber' ? "Брус ест.влажн. сосна 150×150 мм" : "Доска ест. влажн. сосна 50х150мм",
        foundation.boardVolume,
        {
          key: "binding-board",
          digits: 9, unit: "м³",
          exactQuantity: true,
          name: `${foundation.bindingType==='timber'?'Брус':'Доска'} обвязки ${foundation.bindingProfile} мм · ${foundation.boardCount} шт × 6 м${foundation.bindingBudget?.preliminary?" · предварительно":""}`,
        },
      ),
      makeLine(
        index,
        "foundation",
        "Саморезы 6х120",
        bindingPackScrewKg,
        {
          key: "binding-screws",
          unit: "кг",
          digits: 3,
          name: `Саморезы 6×120 для сборки ${foundation.bindingLayers}-слойной обвязки · ${bindingPackScrewCount} шт`,
        },
      ),
      !blocks && makeLine(
        index,
        "foundation",
        "Глухари",
        count * inputs.formulas.pileLagScrews,
        {
          key: "binding-lag-screws",
          unit: "шт",
          name: "Глухари для крепления обвязки",
        },
      ),
    ]),
  };
}

function roofSection(project, metrics, index, inputs, footprint) {
  if (!project.services.roof || project.plan.house?.contourDefined === false)
    return {
      lines: [],
      extensionLines: [],
      geometry: null,
      terraceRoofs: [],
      coldArea: 0,
      warmArea: 0,
      coldSlopeArea: 0,
      warmSlopeArea: 0,
      gableArea: 0,
      insulatedRafterArea: 0,
      terracePostCount: 0,
      totalArea: 0,
      mauerlatLength: 0,
      mauerlatPurchaseLength: 0,
      ridgeBeamLength: 0,
      ridgeBeamPurchaseLength: 0,
      mainEaveTrimPurchaseLength: 0,
      mainVergeTrimPurchaseLength: 0,
    };
  const { roof } = project.settings;
  const effectiveFlatDirection = flatRoofSlopeDirection(roof);
  const axisPlan = footprint.included.length ? { house: { points: footprint.points } } : project.plan;
  const roofAxes = resolveRoofAxes(axisPlan, { ...roof, flatSlopeDirection: effectiveFlatDirection });
  const covering = roofCoveringSpec(roof.covering);
  const includeCovering = roof.includeCovering !== false;
  const osbSheetArea = 1.25 * 2.5;
  const span = roofAxes.span;
  const mainRoofShape = ["flat", "hip", "tiered"].includes(roof.shape)
    ? roof.shape
    : "gable";
  const flatSlopeMode = mainRoofShape === "flat" && ["tapered", "structural"].includes(roof.flatSlopeMode)
    ? roof.flatSlopeMode
    : "none";
  const flatSlopePercent = flatSlopeMode === "none"
    ? 0
    : Math.min(100, Math.max(0, Number(roof.flatSlopePercent) || 0));
  const hasStructuralFlatGables = flatSlopeMode === "structural" && flatSlopePercent > 0;
  const eaveOverhang = hasSeparateOverhangs(roof) ? (roofOverhangValue(roof,'overhangFirstM','eaveOverhang')+roofOverhangValue(roof,'overhangSecondM','eaveOverhang'))/2 : Math.max(0, Number(roof.eaveOverhang) || 0);
  const gableOverhang = hasSeparateOverhangs(roof) ? (roofOverhangValue(roof,'overhangFrontM','gableOverhang')+roofOverhangValue(roof,'overhangBackM','gableOverhang'))/2 : Math.max(0, Number(roof.gableOverhang) || 0);
  let geometry = mainRoofShape === 'tiered' ? calculateTieredRoofGeometry({
    span, ridgeLength: inputs.roof.ridgeLength, eaveOverhang, gableOverhang,
    tiered: roof.tiered,
  }) : roofGeometry({
    span,
    ridgeLength: inputs.roof.ridgeLength,
    wallLength: roofAxes.ridgeBaseLength,
    ridgeHeight: roof.ridgeHeight,
    shape: mainRoofShape,
    eaveOverhang,
    gableOverhang,
    slopePercent: flatSlopePercent,
    includeSlopeGables: hasStructuralFlatGables,
  });
  let pitched = null;
  let pitchedError = '';
  if (['flat', 'tiered', 'gable', 'hip'].includes(mainRoofShape)) {
    const contour = footprint.points.map(point => [Number(point.x) * 1000, Number(point.y) * 1000]);
    const xs = contour.map(point => point[0]), ys = contour.map(point => point[1]);
    const isRectangle = isAxisAlignedRectangleContour(contour);
    const design = project.settings.productionCutting?.roofDesign;
    if ((!isRectangle || footprint.included.length || hasSeparateOverhangs(roof)) && ['gable', 'hip'].includes(mainRoofShape) && !design?.manualFaces?.length
      && !(mainRoofShape === 'hip' && design?.hipGeometry?.mode === 'contour')) {
      try {
        pitched = pitchedContourRoof(footprint.points, {
          shape: mainRoofShape, axis: roofAxes.ridgeAxis, eave: eaveOverhang, gable: gableOverhang,
          ridgeHeight: Number(roof.ridgeHeight) || 0, overhangs: roof,
          guidePoints: footprint.included.length ? houseContourPoints(metrics.floorPlans?.at(-1)?.plan || project.plan) : undefined,
        });
        const area = round(facetedRoofArea({ ...pitched, maxHeight: 1 }, 1), 2);
        const projected = contourProjectedArea(pitched.facets.map(f => f.vertices.map(p => [p.x * 1000, p.y * 1000])));
        geometry = { ...geometry, slopeArea: round(area / 2, 2), totalSlopeArea: area,
          slopeCoefficient: round(area / (projected || 1), 3) };
      } catch (error) { pitchedError = error.message; }
    }
    if ((!isRectangle || hasSeparateOverhangs(roof)) && ['flat', 'tiered'].includes(mainRoofShape)) {
      try {
        const outline = contourRoofOutline(contour, roofAxes.ridgeAxis, eaveOverhang * 1000, gableOverhang * 1000, roof);
        const projected = contourProjectedArea([outline]);
        if (mainRoofShape === 'flat') {
          const area = round(projected * Math.hypot(1, flatSlopePercent / 100), 2);
          geometry = { ...geometry, slopeArea: area, totalSlopeArea: area };
        } else {
          const crossValues = roofAxes.ridgeAxis === 'x' ? ys : xs;
          const crossMin = Math.min(...crossValues), crossMax = Math.max(...crossValues);
          const upperSideSecond = roof.tiered?.upperSide === 'second';
          const joint = upperSideSecond ? crossMax - geometry.upperSpan * 1000 : crossMin + geometry.upperSpan * 1000;
          const stripAxis = roofAxes.ridgeAxis === 'x' ? 'y' : 'x';
          const upper = contourRoofStrip(outline, stripAxis,
            upperSideSecond ? joint - geometry.jointOverhang * 1000 : crossMin - eaveOverhang * 1000,
            upperSideSecond ? crossMax + eaveOverhang * 1000 : joint + geometry.jointOverhang * 1000);
          const lower = contourRoofStrip(outline, stripAxis,
            upperSideSecond ? crossMin - eaveOverhang * 1000 : joint,
            upperSideSecond ? joint : crossMax + eaveOverhang * 1000);
          const upperArea = round(contourProjectedArea(upper) * Math.hypot(1, geometry.upperRise / (geometry.upperSpan || 1)), 2);
          const lowerArea = round(contourProjectedArea(lower) * Math.hypot(1, geometry.lowerRise / (geometry.lowerSpan || 1)), 2);
          geometry = { ...geometry, upperArea, lowerArea, slopeArea: round((upperArea + lowerArea) / 2, 2),
            totalSlopeArea: round(upperArea + lowerArea, 2), slopeCoefficient: round((upperArea + lowerArea) / (projected || 1), 3) };
        }
      } catch { /* roofProject reports invalid contours; keep the last estimable quantities visible. */ }
    }
  }
  const topContourMm = houseContourPoints(metrics.floorPlans?.at(-1)?.plan || project.plan)
    .map(point => [Number(point.x) * 1000, Number(point.y) * 1000]);
  const flatParapetActive = mainRoofShape === 'flat' && ['flashing', 'closed', 'open'].includes(roof.flatParapetMode);
  const flatRuns = flatParapetActive ? flatRoofParapetRuns(topContourMm, roof) : [];
  const flatParapetLength = flatRuns.reduce((sum, run) => sum + run.length / 1000, 0);
  if (flatParapetActive && topContourMm.length >= 3) {
    const footprint = flatRoofFootprint(topContourMm, roof);
    const area = round(flatRoofProjectedArea(footprint) * Math.hypot(1, flatSlopePercent / 100), 2);
    const xs = footprint.map(point => point[0]), ys = footprint.map(point => point[1]);
    const width = (Math.max(...xs) - Math.min(...xs)) / 1000;
    const height = (Math.max(...ys) - Math.min(...ys)) / 1000;
    geometry = { ...geometry, totalSlopeArea: area, slopeArea: area, roofLength: roofAxes.ridgeAxis === 'x' ? width : height,
      roofSpan: roofAxes.ridgeAxis === 'x' ? height : width, eaveOverhang: 0, gableOverhang: 0 };
  }
  const mainArea = geometry.totalSlopeArea;
  const mainWarmPercent =
    roof.type === "sip" ? 100 : roof.type === "combo" ? roof.warmPercent : 0;
  // A void in the ceiling does not replace a full SIP slope with a cold
  // rafter assembly. Keep partial and explicitly mixed levels independent.
  const fullSipRoof = roof.type === 'sip' || (roof.type === 'combo' &&
    (mainRoofShape === 'tiered' ? normalizeTieredRoof(roof.tiered).warmLevel === 'both' : Number(mainWarmPercent) === 100));
  const insulatedRafterArea = fullSipRoof ? 0 : Math.min(
    mainArea,
    (metrics.openCeilingArea || 0) * geometry.slopeCoefficient,
  );
  const tieredWarmLevel = normalizeTieredRoof(roof.tiered).warmLevel;
  const tieredWarmArea = tieredWarmLevel === 'both' ? mainArea
    : tieredWarmLevel === 'lower' ? geometry.lowerArea : geometry.upperArea;
  const mainWarmSlopeArea = fullSipRoof ? mainArea : Math.max(0,
    (mainRoofShape === 'tiered' && roof.type === 'combo' ? tieredWarmArea : (mainArea * mainWarmPercent) / 100)
      - insulatedRafterArea,
  );
  const mainColdSlopeArea = mainArea - mainWarmSlopeArea;
  const tieredUpperWarmBase = roof.type === 'sip' || (roof.type === 'combo' && tieredWarmLevel !== 'lower')
    ? geometry.upperArea || 0 : 0;
  const tieredLowerWarmBase = roof.type === 'sip' || (roof.type === 'combo' && tieredWarmLevel !== 'upper')
    ? geometry.lowerArea || 0 : 0;
  const tieredWarmBase = tieredUpperWarmBase + tieredLowerWarmBase;
  const tieredWarmFactor = tieredWarmBase ? mainWarmSlopeArea / tieredWarmBase : 0;
  const tieredUpperColdShare = geometry.upperArea ? 1 - tieredUpperWarmBase * tieredWarmFactor / geometry.upperArea : 0;
  const tieredLowerColdShare = geometry.lowerArea ? 1 - tieredLowerWarmBase * tieredWarmFactor / geometry.lowerArea : 0;
  let warmSlopeArea = mainWarmSlopeArea;
  let coldSlopeArea = mainColdSlopeArea;
  const terraceRoofs = (project.services.terrace ? project.plan.platforms || [] : [])
    .filter((platform) => platform.include !== false)
    .map((platform) => ({
      platform,
      result: calculateTerraceRoof(platform, project.plan.house, {
        mainSlopeCoefficient: geometry.slopeCoefficient,
        mainRoof: roof,
        wallPanelThickness: project.settings.sip.wallThickness,
        postSpacing: inputs.formulas.terraceRoofPostSpacing,
      }),
    }));
  terraceRoofs.forEach(({ platform, result }) => {
    if (result.mode === "warm") warmSlopeArea += result.netArea;
    if (result.mode === "cold") coldSlopeArea += result.netArea;
  });
  const supportsMainGables = mainRoofShape === "gable" || mainRoofShape === 'tiered' || hasStructuralFlatGables;
  const mainGableType =
    !supportsMainGables || roof.gableType === "none"
      ? "none"
      : roof.gableType === "cold"
        ? "cold"
        : roof.gableType === "sip"
          ? "sip"
          : roof.type === "sip"
            ? "sip"
            : "cold";
  const mainGableCount =
    supportsMainGables
      ? Math.min(2, Math.max(0, Math.round(Number(roof.gableCount) || 0)))
      : 0;
  const topPlan=metrics.floorPlans.at(-1).plan;
  const constructedWalls=exteriorWallConstruction(topPlan,project.settings.sip,roof,true,true).filter(w=>!w.retained);
  const triangleArea=(wall)=>{
    const full=wall.externalLength,h=Number(roof.ridgeHeight)||0;
    const removed=trim=>h*Math.max(0,trim)**2/(full||1);
    return Math.max(0,full*h/2-removed(wall.trimStart)-removed(wall.trimEnd));
  };
  const endAxis=roofAxes.ridgeAxis==='y'?'y':'x';
  const endWalls=constructedWalls.filter(w=>Math.abs(w.a[endAxis]-w.b[endAxis])<.001).sort((a,b)=>a.a[endAxis]-b.a[endAxis]);
  const sharedProfiles=footprint.included.length?constructedWalls.flatMap(w=>{const p=sharedGableProfile({mainRoofShape,footprint,ridgeAxis:roofAxes.ridgeAxis},w.start,w.end,(Number(roof.ridgeHeight)||0)*1000);return p?[{...p,wall:w}]:[];}):[];
  const sharedAreas=[0,1].map(side=>sharedProfiles.filter(p=>p.side===side).reduce((n,p)=>n+p.area,0));
  const gableAreas=(sharedProfiles.length?sharedAreas:mainRoofShape==='gable'&&endWalls.length===2?endWalls.map(w=>{
    const span=w.externalLength*1000,rise=(Number(roof.ridgeHeight)||0)*1000,base=exteriorHeight(topPlan)*1000,trim=w.trimStart*1000,width=w.length*1000;
    const triangle=[[[[-trim,base],[span/2-trim,base+rise],[span-trim,base]]]];
    const envelope=clipping.intersection(triangle,[[[0,base],[width,base],[width,base+rise],[0,base+rise]]]);
    return Math.max(0,triangleArea(w)-facadeExclusionArea(topPlan,`Э${metrics.floorPlans.length}-С${w.index+1}`,envelope));
  }):[geometry.gableArea/2,geometry.gableArea/2]).map((area,i)=>project.settings.productionCutting.excludedGables?.includes(`ФР-${i+1}`)?0:area);
  const flatSides=constructedWalls.filter(w=>Math.abs(w.heightStart-w.heightEnd)>.0001).slice(0,mainGableCount);
  const actualFlatSideArea=flatSides.reduce((s,w)=>s+w.length*((w.heightStart+w.heightEnd)/2-w.baseHeight),0);
  const actualFlatHighArea=constructedWalls.filter(w=>Math.abs(w.heightStart-w.heightEnd)<=.0001).reduce((s,w)=>s+w.length*Math.max(0,w.heightStart-w.baseHeight),0);
  const mainFlatSideWallArea = hasStructuralFlatGables
    ? actualFlatSideArea
    : 0;
  const mainFlatHighWallArea = hasStructuralFlatGables
    ? actualFlatHighArea
    : 0;
  const tieredGables = mainRoofShape === 'tiered' ? resolveTieredGables(roof, geometry) : null;
  const gableSideTypes = roof.gableSideTypes || {};
  const mixedGableAreas = mainRoofShape === 'gable' && roof.type === 'combo'
    ? Array.from({ length: mainGableCount }, (_, index) => {
      const selected = gableSideTypes[index ? 'second' : 'first'];
      const type = mainGableType === 'none' ? 'none'
        : selected === 'sip' ? 'sip' : selected === 'frame' ? 'cold' : mainGableType;
      return { type, area: gableAreas[index] };
    }) : null;
  const mainGableArea = tieredGables ? tieredGables.totalArea : mixedGableAreas
    ? mixedGableAreas.reduce((sum, item) => sum + (item.type === 'none' ? 0 : item.area), 0) :
    mainGableType === "none"
      ? 0
      : hasStructuralFlatGables
        ? 0 // The sloped extension is part of the cut exterior SIP wall.
        : gableAreas.slice(0,mainGableCount).reduce((s,a)=>s+a,0);
  const mainColdGableArea = tieredGables ? tieredGables.coldArea : mixedGableAreas
    ? mixedGableAreas.filter(item => item.type === 'cold').reduce((sum, item) => sum + item.area, 0)
    : mainGableType === "cold" ? mainGableArea : 0;
  const mainWarmGableArea = tieredGables ? tieredGables.warmArea : mixedGableAreas
    ? mixedGableAreas.filter(item => item.type === 'sip').reduce((sum, item) => sum + item.area, 0)
    : mainGableType === "sip" && !hasStructuralFlatGables ? mainGableArea : 0;
  let coldGableArea = mainColdGableArea;
  let warmGableArea = mainWarmGableArea;
  terraceRoofs.forEach(({ result }) => {
    if (result.gableType === "cold") coldGableArea += result.gableArea;
    if (result.gableType === "sip") warmGableArea += result.gableArea;
  });
  const coldArea = coldSlopeArea + coldGableArea;
  const warmArea = warmSlopeArea + warmGableArea;
  const gableArea = coldGableArea + warmGableArea;
  const totalSlopeArea = coldSlopeArea + warmSlopeArea;
  const totalArea = totalSlopeArea + gableArea;
  const sipFrameMode = roof.sipFrameMode === "reinforced" ? "reinforced" : "standard";
  const sipFrameStep = sipFrameMode === "reinforced" ? 0.625 : 1.25;
  const sipCutting = calculateSipRoofCutting(warmSlopeArea, {
    panelArea: inputs.formulas.panelArea,
    panelWidth: inputs.formulas.panelWidth,
    panelLength: inputs.formulas.panelLength,
    extraWastePercent: project.settings.sip.wastePercent,
    layoutWidths: { roof: sipFrameStep },
  });
  const gableSipCutting = calculateSipRoofCutting(warmGableArea, {
    panelArea: inputs.formulas.panelArea,
    panelWidth: inputs.formulas.panelWidth,
    panelLength: inputs.formulas.panelLength,
    extraWastePercent: project.settings.sip.wastePercent,
    layoutWidths: { roof: sipFrameStep },
  });
  const mainSipCutting = calculateSipRoofCutting(mainWarmSlopeArea, {
    panelArea: inputs.formulas.panelArea,
    panelWidth: inputs.formulas.panelWidth,
    panelLength: inputs.formulas.panelLength,
    extraWastePercent: project.settings.sip.wastePercent,
    layoutWidths: { roof: sipFrameStep },
  });
  const mainGableSipCutting = calculateSipRoofCutting(mainWarmGableArea, {
    panelArea: inputs.formulas.panelArea,
    panelWidth: inputs.formulas.panelWidth,
    panelLength: inputs.formulas.panelLength,
    extraWastePercent: project.settings.sip.wastePercent,
    layoutWidths: { roof: sipFrameStep },
  });
  const warmGableShapes=[];
  if(mainRoofShape==='gable'&&mainWarmGableArea>0){
    for(let side=0;side<mainGableCount;side++){
      if((mixedGableAreas?.[side]?.type||mainGableType)!=='sip'||project.settings.productionCutting.excludedGables?.includes(`ФР-${side+1}`))continue;
      if(sharedProfiles.length){
        for(const profile of sharedProfiles.filter(p=>p.side===side)){
          const base=exteriorHeight(topPlan)*1000,shape=[[profile.polygon.map(([x,y])=>[x,y+base])]],net=clipping.difference(shape,facadeExclusionShape(topPlan,`Э${metrics.floorPlans.length}-С${profile.wall.index+1}`,shape));
          warmGableShapes.push(net.map(p=>p.map(r=>r.map(([x,y])=>[x/1000,y/1000]))));
        }
        continue;
      }
      const w=endWalls[side];if(!w)continue;
      const width=w.externalLength*1000,rise=(Number(roof.ridgeHeight)||0)*1000,base=exteriorHeight(topPlan)*1000,trim=w.trimStart*1000;
      const shape=clipping.intersection([[[[-trim,base],[width/2-trim,base+rise],[width-trim,base],[-trim,base]]]],[[[[0,base],[w.length*1000,base],[w.length*1000,base+rise],[0,base+rise],[0,base]]]]);
      const net=clipping.difference(shape,facadeExclusionShape(topPlan,`Э${metrics.floorPlans.length}-С${w.index+1}`,shape));
      warmGableShapes.push(net.map(p=>p.map(r=>r.map(([x,y])=>[x/1000,y/1000]))));
    }
  }
  if(tieredGables)for(const zone of tieredGables.zones.filter(z=>z.type==='sip'&&Math.abs(z.area-z.calculatedArea)<.01)){
    const width=Number(zone.internal?geometry.junctionLength:zone.key.startsWith('upper')?geometry.upperSpan:geometry.lowerSpan),height=Number(zone.internal?geometry.stepHeight:zone.key.startsWith('upper')?geometry.upperRise:geometry.lowerRise);
    if(width>0&&height>0)warmGableShapes.push([[[[0,0],[width,0],...(zone.internal?[[width,height],[0,height]]:[[width,height]]),[0,0]]]]);
  }
  const gableTimber=sipGableTimber(warmGableShapes,inputs.formulas.panelWidth,inputs.formulas.panelLength,inputs.formulas.sipTimberReservePercent,inputs.formulas.sipTimberStockLength);
  const gableProfile=sipTimberProfile(project.settings.sip.wallThickness),gableConnectorType=project.settings.sip.connectorType||'thermal';
  const gableConnectorQuery=['board-pack','board-kit'].includes(gableConnectorType)?`${gableConnectorType==='board-kit'?'Комплект для пакета досок':'Пакет клеёных досок'} 95×${gableProfile.endBoardDepth} мм для СИП ${gableProfile.panelThickness} мм`:gableConnectorType==='solid'?`Брус соединительный ест. влажности 100×${gableProfile.core} мм`:`Термобрус 95×${gableProfile.thermalDepth} мм`;
  const mainSipFramePlaneCount = mainRoofShape === "gable" || mainRoofShape === 'tiered' ? 2 : 1;
  const mainSipFrameWarmShare = mainArea ? mainWarmSlopeArea / mainArea : 0;
  const mainSipFrameNetLength = mainSipCutting.panels
    ? mainRoofShape === 'tiered'
      ? (() => {
          const tieredWarm = roof.type === 'sip' ? ['upper', 'lower']
            : roof.type === 'combo' ? tieredWarmLevel === 'both' ? ['upper', 'lower'] : [tieredWarmLevel]
              : [];
          return tieredWarm.reduce((sum, level) => sum + gridJointLength(
            geometry.roofLength, level === 'upper' ? geometry.upperSlopeLength : geometry.lowerSlopeLength,
            sipFrameStep, inputs.formulas.panelLength,
          ), 0) * tieredWarmFactor;
        })()
      : gridJointLength(
        geometry.roofLength,
        geometry.slopeLength,
        sipFrameStep,
        inputs.formulas.panelLength,
      ) * mainSipFramePlaneCount * mainSipFrameWarmShare
    : 0;
  const mainSipFrameRequiredLength =
    mainSipFrameNetLength *
    (1 + Math.max(0, Number(inputs.formulas.sipTimberReservePercent) || 5) / 100);
  const mainSipFrameStockLength = Math.max(
    0.5,
    Number(inputs.formulas.sipTimberStockLength) || 6,
  );
  const mainSipFramePieces = mainSipFrameRequiredLength
    ? Math.ceil(mainSipFrameRequiredLength / mainSipFrameStockLength)
    : 0;
  const mainSipFramePurchaseLength = mainSipFramePieces * mainSipFrameStockLength;
  const mainSipFrameProfile = sipTimberProfile(roofPanelThickness(project));
  const mainSipFrameConnectorType = project.settings.sip.connectorType || "thermal";
  const mainSipFrameCatalogQuery = mainSipFrameConnectorType === "board-pack" || mainSipFrameConnectorType === 'board-kit'
    ? `${mainSipFrameConnectorType === 'board-kit' ? 'Комплект для пакета досок' : 'Пакет клеёных досок'} 95×${mainSipFrameProfile.endBoardDepth} мм для СИП ${mainSipFrameProfile.panelThickness} мм`
    : mainSipFrameConnectorType === "solid"
      ? `Брус соединительный ест. влажности 100×${mainSipFrameProfile.core} мм`
      : `Термобрус 95×${mainSipFrameProfile.thermalDepth} мм`;
  const sipRoofSupportPointsPerPanel = Math.max(
    1,
    Math.round(Number(inputs.formulas.sipRoofSupportPointsPerPanel) || 2),
  );
  const mainSipSupportScrew = resolveSipSupportScrew(
    roofPanelThickness(project),
    inputs.formulas,
  );
  const mainSipSupportScrewCount =
    mainSipCutting.panels * sipRoofSupportPointsPerPanel;
  const mainSipRidgeRun =
    mainRoofShape === "flat" || mainRoofShape === 'tiered'
      ? 0
      : mainRoofShape === "hip"
        ? geometry.ridgeLength
        : geometry.roofLength;
  const mainSipRidgePlateCount = mainSipCutting.panels
    ? Math.max(
        0,
        Math.ceil(mainSipRidgeRun / Math.max(0.2, inputs.formulas.panelWidth)) -
          1,
      )
    : 0;
  const mainSipRidgePlateScrewCount =
    mainSipRidgePlateCount *
    Math.max(0, Math.round(Number(inputs.formulas.sipRidgePlateScrews) || 8));
  const mainSipRidgePlateScrewKg =
    mainSipRidgePlateScrewCount *
    Math.max(0, Number(inputs.formulas.sipEdgeScrewKgEach) || 0.006);
  const mainGableSupportScrew = resolveSipStructuralScrew(
    project.settings.sip.wallThickness,
    inputs.formulas,
  );
  const mainGableSupportScrewCount =
    mainGableSipCutting.panels * sipRoofSupportPointsPerPanel;
  const houseLength = roofAxes.ridgeBaseLength;
  const rafterStructure = resolveRafterStructure(
    project,
    geometry,
    houseLength,
  );
  const rafterSection = rafterStructure.section;
  const rafterDepth = Number(rafterSection.split('x')[1]) / 1000;
  const riegelTopContour = houseContourPoints(project.upperFloors?.at(-1) || project.plan);
  const rectangularRoof = riegelTopContour.length === 4 && riegelTopContour.every((a, i) => {
    const b = riegelTopContour[(i + 1) % riegelTopContour.length];
    return a.x === b.x || a.y === b.y;
  });
  const riegelHeightRatio = hangingRiegelRatio(roof);
  const detailedRafters = project.settings.productionCutting?.roofDesign?.enabled === true;
  const detailedRiegelCount = detailedRafters ? rafterStructure.positions.filter(position=>position>=-1&&position<=roofAxes.ridgeBaseLength*1000+1).length : rafterStructure.pairCount - rafterStructure.endPairCount;
  const riegelCount = rectangularRoof && !project.settings.productionCutting?.roofDesign?.manualFaces?.length
    && roof.type === 'cold' && hangingRiegelEnabled(roof, {
    mainRoofShape, rafterStructure, coldSlopeArea: mainColdSlopeArea,
  }) ? detailedRiegelCount : 0;
  const riegelLength = riegelCount ? span * (1 - riegelHeightRatio) : 0;
  // One unspliced piece per pair. Short pieces may share a 6 m blank; long
  // pieces stay in the estimate but require a different blank or designed joint.
  const riegelPiecesPerBlank = riegelLength > 0 && riegelLength <= 6
    ? Math.max(1, Math.floor(6 / (riegelLength + 0.005))) : 0;
  const riegelBoardCount = riegelPiecesPerBlank
    ? Math.ceil(Math.ceil(riegelCount / riegelPiecesPerBlank) * 1.1) : 0;
  const riegelVolume = riegelBoardCount
    ? riegelBoardCount * 6 * 0.025 * 0.15
    : Math.ceil(riegelCount * riegelLength * 0.025 * 0.15 * 1.1 * 1000) / 1000;
  let terracePostCount = terraceRoofs.reduce(
    (sum, item) => sum + item.result.postCount,
    0,
  );
  const plateProfile = mauerlatProfile(roof);
  const perimeterRuns = housePerimeterRuns(project.plan);
  const configuredMauerlatLayout = ["perimeter", "supports", "none"].includes(
    roof.mauerlatLayout,
  )
    ? roof.mauerlatLayout
    : "perimeter";
  // A complete SIP roof bears on the walls; keep the saved layout for a later
  // switch back to a cold or partially warm roof.
  const mauerlatLayout = roof.type === "sip" ||
    (roof.type === "combo" && Number(roof.warmPercent) >= 100)
    ? "none" : configuredMauerlatLayout;
  const plateGeometry = mauerlatWallRuns(project, { ...roof, shape: mainRoofShape, mauerlatLayout }, roofAxes.ridgeAxis, terraceRoofs);
  const supportedPlateGeometry = mauerlatWallRuns(project, { ...roof, shape: mainRoofShape, mauerlatLayout, gableOverhang: 0 }, roofAxes.ridgeAxis);
  const mauerlatRuns = supportedPlateGeometry.runs.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000);
  const mauerlatLength = mauerlatRunLength(plateGeometry.runs);
  const layeredFrame = layeredFrameLayout(project, { metrics, roof: {
    mainRoofShape, rafterStructure, coldSlopeArea: mainColdSlopeArea, mauerlatLength, terraceRoofs, footprint,
  } }, roofAxes.ridgeAxis === 'x'
    ? { x: 0, y: 0, width: houseLength * 1000, height: span * 1000 }
    : { x: 0, y: 0, width: span * 1000, height: houseLength * 1000 },
  roofAxes.ridgeAxis, Number(project.settings.productionCutting?.stockLengthMm) || 6000);
  if(project.services.terrace&&project.services.roof&&terraceRoofs.length){
    const supportModel=mainRoofModel(project,{geometry,footprint,pitched,mainRoofShape,ridgeAxis:roofAxes.ridgeAxis,flatSlopeMode,rafterStructure,mauerlatLength,terraceRoofs},metrics);
    for(const entry of terraceRoofs){
      const result=entry.result,layout=platformRoofSupportLayout(project,entry.platform,result,supportModel,inputs.formulas.terraceRoofPostSpacing);
      fitSharedPurlinPosts(entry.platform, layout.posts, layeredFrame);
      result.supportLayout=layout;result.sharedPosts=layout.posts;result.postCount=layout.posts.length;
      result.postLength=round(layout.posts.reduce((n,p)=>n+(p.b[2]-p.a[2])/1000,0),3);
      const [w,d]=result.postSection.split('x').map(Number);
      result.postVolume=round(result.postLength*w*d/1e6,3);
      result.wallPlateLength=round(layout.ties.filter(p=>p.wallLedger).reduce((n,p)=>n+Math.hypot(...p.a.map((v,i)=>p.b[i]-v))/1000,0),3);
      result.wallPlateVolume=result.wallPlateLength*plateProfile.heightMm*plateProfile.widthMm/1e6;
      result.tieLength=round(layout.ties.filter(p=>!p.wallLedger).reduce((n,p)=>n+Math.hypot(...p.a.map((v,i)=>p.b[i]-v))/1000,0),3);
      result.tieVolume=round(result.tieLength*w*d/1e6,3);
    }
    terracePostCount=terraceRoofs.reduce((n,e)=>n+e.result.postCount,0);
  }
  const mauerlatPurchaseLength =
    mauerlatLength * inputs.formulas.mauerlatReserve;
  const mauerlatBoardCount = mauerlatPurchaseLength
    ? Math.ceil(mauerlatPurchaseLength / 6)
    : 0;
  const mauerlatVolume = mauerlatBoardCount * 6 * plateProfile.heightMm * plateProfile.widthMm / 1e6;
  const mauerlatFastener = ["sip-screws", "anchors", "none"].includes(
    roof.mauerlatFastener,
  )
    ? roof.mauerlatFastener
    : "sip-screws";
  const mauerlatFastenerSpacing = Math.max(
    0.1,
    mauerlatFastener === "anchors"
      ? inputs.formulas.mauerlatAnchorSpacing
      : inputs.formulas.mauerlatScrewSpacing,
  );
  const mauerlatFastenerPoints =
    mauerlatFastener === "none"
      ? 0
      : mauerlatRuns.reduce(
          (sum, length) => sum + Math.ceil(length / mauerlatFastenerSpacing) + 1,
          0,
        );
  const mauerlatAnchors =
    mauerlatFastener === "anchors" ? mauerlatFastenerPoints : 0;
  const mauerlatScrewRows = Math.max(
    1,
    Math.round(Number(inputs.formulas.mauerlatScrewRows) || 2),
  );
  const mauerlatScrewCount =
    mauerlatFastener === "sip-screws"
      ? mauerlatFastenerPoints * mauerlatScrewRows
      : 0;
  const mauerlatScrew = resolveSipStructuralScrew(
    project.settings.sip.wallThickness,
    inputs.formulas,
  );
  const ridgeBeamLength =
    mainRoofShape === "flat" || mainRoofShape === 'tiered'
      ? 0
      : mainRoofShape === "hip"
        ? geometry.ridgeLength + geometry.hipLength
        : geometry.roofLength;
  const replaceRidge=project.settings.productionCutting?.roofFrameConfig?.replaceRidge===true&&(project.settings.productionCutting.roofSupports||[]).some(s=>s.autoLayout==='roof-support-frame'&&s.type==='purlin');
  // Package ridge is not inferred from hanging rafters. A framed layered axis
  // is already represented by its purlin or continuation beam.
  const gluedRidge = gluedRidgeLayout(project, false, terraceRoofs);
  const ridgeBeamPurchaseLength =
    replaceRidge?0:(ridgeBeamLength - gluedRidge.mainLength) * inputs.formulas.ridgeBeamReserve;
  // Two specified 50×100 ridge rows for a layered scheme are budgeted separately.
  // Bearing posts and beam sizing still require the structural project.
  const layeredRidgeLength =
    !replaceRidge && rafterStructure.system === "layered" && mainColdSlopeArea > 0 && mainRoofShape !== 'tiered'
      ? mainRoofShape === "hip" ? geometry.ridgeLength : Math.max(0, geometry.roofLength - gluedRidge.mainLength)
      : 0;
  const layeredRidgePurchaseLength =
    layeredRidgeLength * inputs.formulas.ridgeBeamReserve;
  const layeredRidgeBoardCount = layeredRidgePurchaseLength
    ? Math.ceil(layeredRidgePurchaseLength / 6) * 2
    : 0;
  const layeredRidgeVolume = layeredRidgeBoardCount * 6 * 0.05 * 0.1;
  const rafterReserve =
    rafterStructure.system === "truss"
      ? inputs.formulas.trussRafterReserve
      : rafterStructure.system === "hanging"
        ? inputs.formulas.hangingRafterReserve
        : inputs.formulas.layeredRafterReserve;
  const hipRafterLength = mainRoofShape === "hip" ? geometry.hipLength : 0;
  const mainRafterLegLength = mainColdSlopeArea
    ? mainRoofShape === 'tiered'
      ? rafterStructure.pairCount * (geometry.upperSlopeLength * tieredUpperColdShare + geometry.lowerSlopeLength * tieredLowerColdShare)
      : rafterStructure.legCount * geometry.slopeLength + hipRafterLength
    : 0;
  const mainRafterRequiredLength =
    mainRafterLegLength * rafterReserve + ridgeBeamPurchaseLength - layeredRidgePurchaseLength;
  const mainRafterBoardCount = mainRafterRequiredLength
    ? Math.ceil(mainRafterRequiredLength / 6)
    : 0;
  const mainRafterPurchaseLength = mainRafterBoardCount * 6;
  const mainRafterVolume = mainRafterPurchaseLength * 0.05 * rafterDepth;
  const lathStep = roofLathStep(roof);
  const flatBitumen = mainRoofShape === 'flat' && roof.flatCoverSystem === 'bitumen' && includeCovering;
  const isSlate = covering.key === 'slate' && includeCovering && !flatBitumen;
  const lathExtension = isSlate || lathOverhangMm(roof).some(Boolean)
    ? roofCoverExtension(mainRoofModel(project,{geometry,footprint,pitched,mainRoofShape,ridgeAxis:roofAxes.ridgeAxis,flatSlopeMode,flatSlopeDirection:effectiveFlatDirection,rafterStructure,mauerlatLength,terraceRoofs},metrics), roof, roofAxes.ridgeAxis, lathStep * 1000)
    : {extraAreaM2:0,extraLathM:0,issues:[]};
  const slate = isSlate ? slateLayout(lathExtension.faces, roof) : null;
  const mainCoverArea = slate?.groups.main?.area || mainArea + lathExtension.extraAreaM2;
  const coverAxisExtensionM=lathExtension.extraAreaM2>0?lathOverhangMm(roof).reduce((s,n)=>s+n,0)/1000:0;
  const ridgeCoverLength=ridgeBeamLength>0?ridgeBeamLength+coverAxisExtensionM:0;
  const mainEaveLength =
    mainRoofShape === "flat"
      ? 0
      : mainRoofShape === "hip"
        ? 2 * (geometry.roofLength + geometry.roofSpan)
        : (geometry.roofLength+coverAxisExtensionM) * 2;
  const mainVergeLength =
    mainRoofShape === "gable" ? geometry.slopeLength * 4
      : mainRoofShape === 'tiered' ? (geometry.upperSlopeLength + geometry.lowerSlopeLength) * 2 : 0;
  const mainEaveTrimPurchaseLength = includeCovering
    ? mainEaveLength * inputs.formulas.roofTrimReserve
    : 0;
  const mainVergeTrimPurchaseLength = includeCovering
    ? mainVergeLength * inputs.formulas.roofTrimReserve
    : 0;
  const mainCoverPurchaseArea = includeCovering
    ? mainCoverArea * (1 + roof.wastePercent / 100)
    : 0;
  const gableFinish = gableFinishMode(project, inputs.links);
  const coveredEnds = gableFinish==='roof' ? (tieredGables ? tieredGables.exteriorArea : mainGableArea) : 0;
  const mainGablePurchaseArea = coveredEnds * (1 + roof.wastePercent / 100);
  const mainConstructionArea = includeCovering ? mainCoverArea + coveredEnds : 0;
  const tieredJoinPieces = mainRoofShape === 'tiered' && includeCovering
    ? Math.ceil(geometry.junctionLength * inputs.formulas.roofTrimReserve / 1.25) : 0;
  const mainGableBoardRequiredLength =
    (mainColdGableArea * inputs.formulas.gableBoardM3PerM2) / (0.05 * 0.15);
  const mainGableBoardCount = mainGableBoardRequiredLength
    ? Math.ceil(mainGableBoardRequiredLength / 6)
    : 0;
  const mainGableBoardVolume = mainGableBoardCount * 6 * 0.05 * 0.15;
  const lathRafterRun = rectangularRoof && mainColdSlopeArea > 0 && rafterStructure.system !== 'truss'
    && ['gable', 'tiered'].includes(mainRoofShape) && rafterStructure.positions.length > 1
    ? mainRoofShape === 'gable' && gableOverhang > 0
      ? houseLength + 2 * gableOverhang
      : (rafterStructure.positions.at(-1) - rafterStructure.positions[0]) / 1000 : null;
  const baseLathRequiredLength = includeCovering && mainArea
    ? mainRoofShape === 'tiered' && Number(geometry.upperSlopeLength) > 0 && Number(geometry.lowerSlopeLength) > 0
      ? ['upper', 'lower'].reduce((sum, level) => sum + (lathRafterRun ?? Number(geometry[`${level}Area`]) / Number(geometry[`${level}SlopeLength`]))
        * roofLathRows(Number(geometry[`${level}SlopeLength`]) * 1000, lathStep * 1000, 100, covering.key).length, 0)
      : Number(geometry.slopeLength) > 0
      ? (lathRafterRun != null ? 2 * lathRafterRun : mainArea / Number(geometry.slopeLength))
        * roofLathRows(Number(geometry.slopeLength) * 1000, lathStep * 1000, 100, covering.key).length
      : mainArea / lathStep + mainEaveLength
    : 0;
  const mainLathRequiredLength = slate?.groups.main?.lathLength || baseLathRequiredLength + (includeCovering ? lathExtension.extraLathM : 0);
  const mainLathBoardCount = mainLathRequiredLength
    ? Math.ceil(mainLathRequiredLength / 6)
    : 0;
  const mainLathVolume = mainLathBoardCount * 6 * 0.025 * 0.1;
  const hasTimberRafters = mainColdSlopeArea > 0 && mainRoofShape !== "flat";
  const rafterSupportNodeCount = !hasTimberRafters
    ? 0
    : mainRoofShape === 'tiered'
      ? rafterStructure.legCount * 2
    : mainRoofShape === "hip"
      ? perimeterRuns.reduce(
          (sum, length) => sum + Math.ceil(length / rafterStructure.module),
          0,
        )
      : rafterStructure.legCount;
  const rafterSupportConnection =
    roof.rafterSupportConnection === "angles" ? "angles" : "nails";
  const rafterSupportBracketCount =
    rafterSupportConnection === "angles" ? rafterSupportNodeCount : 0;
  const rafterSupportNailCount =
    rafterSupportNodeCount *
    Math.max(
      0,
      Math.round(
        Number(
          rafterSupportConnection === "angles"
            ? inputs.formulas.roofAngleNailsPerBracket
            : inputs.formulas.roofRafterSupportNails,
        ) || 0,
      ),
    );
  const rafterRidgeNailCount =
    (mainRoofShape === 'tiered' ? 0 : rafterSupportNodeCount) *
    Math.max(
      0,
      Math.round(Number(inputs.formulas.roofRafterRidgeNails) || 0),
    );
  const rafterTieJointCount =
    rafterStructure.system === "hanging" && hasTimberRafters
      ? rafterStructure.pairCount * 2
      : 0;
  const rafterTieNailCount =
    rafterTieJointCount *
    Math.max(
      0,
      Math.round(Number(inputs.formulas.roofRafterTieNails) || 0),
    );
  const framingNailCount =
    rafterSupportNailCount + rafterRidgeNailCount + rafterTieNailCount;
  const framingNailKg =
    framingNailCount *
    Math.max(0, Number(inputs.formulas.roofFramingNailKgEach) || 0);
  const lathCrossingCount = hasTimberRafters
    ? Math.ceil(mainLathRequiredLength / Math.max(0.1, rafterStructure.module))
    : 0;
  const lathNailCount =
    lathCrossingCount *
    Math.max(
      0,
      Math.round(Number(inputs.formulas.roofLathNailsPerCrossing) || 0),
    );
  const lathNailKg =
    lathNailCount *
    Math.max(0, Number(inputs.formulas.roofLathNailKgEach) || 0);
  const trussPlateCount =
    rafterStructure.system === "truss" && hasTimberRafters
      ? rafterStructure.pairCount *
        Math.max(
          0,
          Math.round(Number(inputs.formulas.roofTrussPlatesPerFrame) || 0),
        )
      : 0;
  // Reuse this same sheet map in production. Shared roofs have no separate
  // platform area. Fastener packs are rounded once for the whole project.
  const slateTotals = slate?.totals;
  function slateSheets(group, area, key, source, suffix = '') {
    if (!slate || !area) return null;
    let qty = slate.groups[group]?.purchased;
    if (!qty) {
      slate.issues.push('Шифер · нет раскладки ' + (suffix || 'основной кровли') + '. Количество ориентировочное по площади, крепёж требует проверки.');
      qty = Math.ceil(area / 1.575 * (1 + roof.wastePercent / 100));
      slateTotals.purchased += qty;
    }
    return makeLine(index, 'roof', covering.material, qty, {
      key, source, catalogId: 'MAT-ROOF-SLATE', unit: 'шт', exactQuantity: true,
      name: covering.label + suffix,
    });
  }
  const extensionLines = compact([
    ...terraceRoofs.flatMap(({ platform, result }) => {
      if(platform.roof?.mode==='shared'&&result.postCount){
        const key=`platform-${String(platform.id).replace(/[^a-zа-я0-9-]/gi,'-')}`,source=`${key}-roof`,title=platform.kind==='porch'?'крыльца':'террасы';
        const query=result.postSection==='100x100'?'Брус ест.влажн. сосна 100×100 мм':'Брус мауэрлата ест.влажн. сосна 150×100 мм';
        return [makeLine(index,'roof',query,result.postVolume,{key:`${key}-posts-${result.postSection}`,unit:'м³',digits:3,name:`Опорные столбы общей кровли ${title} ${result.postSection.replace('x','×')} мм · ${result.postCount} шт`,source}),
          makeLine(index,'roof',query,result.tieVolume,{key:`${key}-outer-tie-${result.postSection}`,unit:'м³',digits:3,name:`Обвязка по наружным столбам ${title} ${result.postSection.replace('x','×')} мм · ${result.tieLength} м`,source})];
      }
      if (result.mode === "none" || !result.netArea) return [];
      const key = `platform-${String(platform.id).replace(/[^a-zа-я0-9-]/gi, "-")}`;
      const title = platform.kind === "porch" ? "крыльца" : "террасы";
      const source = `${key}-roof`;
      const coldSlope = result.mode === "cold" ? result.netArea : 0;
      const coldGable = result.gableType === "cold" ? result.gableArea : 0;
      const warmSlope = result.mode === "warm" ? result.netArea : 0;
      const warmGable = result.gableType === "sip" ? result.gableArea : 0;
      const terraceSlate = slate?.groups['terrace:' + platform.id];
      const constructionArea = (terraceSlate?.area || result.netArea) + (gableFinish === 'roof' ? result.gableArea : 0);
      const slopeSip = calculateSipRoofCutting(warmSlope, {
        panelArea: inputs.formulas.panelArea,
        panelWidth: inputs.formulas.panelWidth,
        panelLength: inputs.formulas.panelLength,
        extraWastePercent: project.settings.sip.wastePercent,
        layoutWidths: { roof: sipFrameStep },
      });
      const gableSip = calculateSipRoofCutting(warmGable, {
        panelArea: inputs.formulas.panelArea,
        panelWidth: inputs.formulas.panelWidth,
        panelLength: inputs.formulas.panelLength,
        extraWastePercent: project.settings.sip.wastePercent,
        layoutWidths: { roof: sipFrameStep },
      });
      const slopeSupportScrew = resolveSipSupportScrew(
        roofPanelThickness(project),
        inputs.formulas,
      );
      const slopeSupportScrewCount =
        slopeSip.panels * sipRoofSupportPointsPerPanel;
      const slopeRidgePlateCount = slopeSip.panels
        ? Math.max(
            0,
            Math.ceil(
              result.ridgeLength /
                Math.max(0.2, Number(inputs.formulas.panelWidth) || 1.25),
            ) - 1,
          )
        : 0;
      const slopeRidgePlateScrewCount =
        slopeRidgePlateCount *
        Math.max(
          0,
          Math.round(Number(inputs.formulas.sipRidgePlateScrews) || 8),
        );
      const gableSupportScrew = resolveSipStructuralScrew(
        project.settings.sip.wallThickness,
        inputs.formulas,
      );
      const gableSupportScrewCount =
        gableSip.panels * sipRoofSupportPointsPerPanel;
      const terraceGableCount=Math.max(1,Number(platform.roof?.gableCount)||1),terraceGableHeight=result.roofWidth>0?result.gableArea*2/(result.roofWidth*terraceGableCount):0;
      const terraceGableTimber=sipGableTimber(result.gableType==='sip'&&terraceGableHeight>0?Array.from({length:terraceGableCount},()=>[[[[0,0],[result.roofWidth,0],[result.roofWidth/2,terraceGableHeight],[0,0]]]]):[],inputs.formulas.panelWidth,inputs.formulas.panelLength,inputs.formulas.sipTimberReservePercent,inputs.formulas.sipTimberStockLength);
      const postQuery =
        result.postSection === "100x100"
          ? "Брус ест.влажн. сосна 100×100 мм"
          : "Брус мауэрлата ест.влажн. сосна 150×100 мм";
      const gluedTerraceLength = gluedRidge.terraces.find(item => item.id === platform.id)?.length || 0;
      const ridgeBeamPurchaseLength =
        Math.max(0, result.ridgeLength - gluedTerraceLength) * inputs.formulas.ridgeBeamReserve;
      // A terrace without a continuation of a bearing frame has no ridge purlin.
      const layeredTerraceRidgeLength = 0;
      const layeredTerraceRidgePurchaseLength =
        layeredTerraceRidgeLength * inputs.formulas.ridgeBeamReserve;
      const layeredTerraceRidgeBoardCount = layeredTerraceRidgePurchaseLength
        ? Math.ceil(layeredTerraceRidgePurchaseLength / 6) * 2
        : 0;
      const layeredTerraceRidgeVolume = layeredTerraceRidgeBoardCount * 6 * 0.05 * 0.1;
      const terraceRafterRequiredLength =
        (coldSlope / rafterStructure.step) * rafterReserve +
        ridgeBeamPurchaseLength - layeredTerraceRidgePurchaseLength;
      const terraceRafterBoardCount = terraceRafterRequiredLength
        ? Math.ceil(terraceRafterRequiredLength / 6)
        : 0;
      const terraceRafterVolume =
        terraceRafterBoardCount * 6 * 0.05 * rafterDepth;
      const gableBoardRequiredLength =
        (coldGable * inputs.formulas.gableBoardM3PerM2) / (0.05 * 0.15);
      const gableBoardCount = gableBoardRequiredLength
        ? Math.ceil(gableBoardRequiredLength / 6)
        : 0;
      const gableBoardVolume = gableBoardCount * 6 * 0.05 * 0.15;
      const lathRequiredLength = terraceSlate?.lathLength || (result.netArea && result.slopeLength
        ? result.netArea / result.slopeLength
          * (Math.max(0, (result.shape === 'gable' ? result.roofRun : result.roofWidth) - .05)
            / Math.max(.05, result.shape === 'gable' ? result.roofRun : result.roofWidth))
          * roofLathRows(result.slopeLength * 1000, lathStep * 1000, 100, covering.key).length
        : 0);
      const lathBoardCount = lathRequiredLength
        ? Math.ceil(lathRequiredLength / 6)
        : 0;
      const lathVolume = lathBoardCount * 6 * 0.025 * 0.1;
      const terraceFrameCount = coldSlope
        ? Math.ceil(
            (result.shape === "gable" ? result.roofRun : result.roofWidth) /
              rafterStructure.module,
          ) + 1
        : 0;
      const terraceSupportNodeCount = terraceFrameCount * 2;
      const terraceRidgeNodeCount =
        result.shape === "gable" ? terraceFrameCount * 2 : 0;
      const terraceBracketCount =
        rafterSupportConnection === "angles" ? terraceSupportNodeCount : 0;
      const terraceFramingNailCount =
        terraceSupportNodeCount *
          Math.max(
            0,
            Math.round(
              Number(
                rafterSupportConnection === "angles"
                  ? inputs.formulas.roofAngleNailsPerBracket
                  : inputs.formulas.roofRafterSupportNails,
              ) || 0,
            ),
          ) +
        terraceRidgeNodeCount *
          Math.max(
            0,
            Math.round(Number(inputs.formulas.roofRafterRidgeNails) || 0),
          );
      const terraceFramingNailKg =
        terraceFramingNailCount *
        Math.max(0, Number(inputs.formulas.roofFramingNailKgEach) || 0);
      const terraceLathCrossingCount = coldSlope
        ? Math.ceil(lathRequiredLength / Math.max(0.1, rafterStructure.module))
        : 0;
      const terraceLathNailCount =
        terraceLathCrossingCount *
        Math.max(
          0,
          Math.round(Number(inputs.formulas.roofLathNailsPerCrossing) || 0),
        );
      const terraceLathNailKg =
        terraceLathNailCount *
        Math.max(0, Number(inputs.formulas.roofLathNailKgEach) || 0);
      const eaveTrimPurchaseLength =
        result.eaveLength * inputs.formulas.roofTrimReserve;
      const vergeTrimPurchaseLength =
        result.vergeLength * inputs.formulas.roofTrimReserve;
      const osbArea =
        (covering.osb ? result.purchaseArea : 0) +
        (coldGable ? result.gablePurchaseArea : 0);
      const osbSheets = osbArea ? Math.ceil(osbArea / osbSheetArea) : 0;
      return [
        makeLine(index, "roof", "Монтаж стропильной системы", coldSlope, {
          key: `${key}-rafters-work`,
          kind: "labor",
          name: `Монтаж стропильной системы ${title}`,
          source,
        }),
        makeLine(
          index,
          "roof",
          rafterSection === "50x100" ? "Доска ест.влажн. сосна 50*100мм" : rafterSection === "50x200"
            ? "Доска ест. влажн. сосна 50х200мм"
            : "Доска ест. влажн. сосна 50х150мм",
          terraceRafterVolume,
          {
            key: `${key}-rafters`,
            unit: "м³",
            digits: 3,
            name: `Стропильная доска ${rafterSection.replace("x", "×")} мм · ${terraceRafterBoardCount} шт × 6 м${layeredTerraceRidgeLength ? '' : ', включая коньковый прогон'} · кровля ${title}`,
            source,
          },
        ),
        makeLine(index, "roof", "Доска ест.влажн. сосна 50*100мм", layeredTerraceRidgeVolume, {
          key: `${key}-layered-ridge-boards`,
          unit: "м³",
          digits: 3,
          name: `Коньковый прогон 100×50 мм · верхний и нижний ряд · ${layeredTerraceRidgeBoardCount} шт × 6 м · кровля ${title}`,
          source,
        }),
        makeLine(index, "roof", "Пакет клеёных досок 3×50×150 мм (145×150 мм)", gluedTerraceLength * inputs.formulas.ridgeBeamReserve, {
          key: `${key}-glued-ridge`, unit: "м.п.", digits: 2,
          name: `Клеёный коньковый прогон · пакет клеёных досок 3×50×150 мм (145×150 мм) · кровля ${title}`,
          source,
        }),
        makeLine(index, "roof", "Монтаж конькового прогона", gluedTerraceLength, {
          key: `${key}-glued-ridge-work`, kind: "labor",
          name: `Монтаж клеёного конькового прогона 3×50×150 мм · кровля ${title}`,
          source,
        }),
        makeLine(index, "roof", "Монтаж конькового прогона", layeredTerraceRidgeLength * 2, {
          key: `${key}-layered-ridge-work`,
          kind: "labor",
          name: `Монтаж двух рядов конькового прогона 100×50 мм · кровля ${title}`,
          source,
        }),
        makeLine(
          index,
          "roof",
          "Уголок усиленный 90×70×55×2.5",
          terraceBracketCount,
          {
            key: `${key}-rafter-support-brackets`,
            unit: "шт",
            name: `Уголки опор стропил · кровля ${title} · ${terraceBracketCount} шт`,
            source,
            exactQuantity: true,
          },
        ),
        makeLine(
          index,
          "roof",
          "Гвозди/саморезы для обрешётки",
          terraceFramingNailKg,
          {
            key: `${key}-framing-nails`,
            unit: "кг",
            digits: 3,
            name: `Гвозди от 80 мм для стропильных узлов · кровля ${title} · ${terraceFramingNailCount} шт`,
            source,
            exactQuantity: true,
          },
        ),
        makeLine(
          index,
          "roof",
          "Доска ест. влажн. сосна 50х150мм",
          gableBoardVolume,
          {
            key: `${key}-gable-frame`,
            unit: "м³",
            digits: 3,
            name: `Каркас фронтона ${title} · доска 50×150 мм · ${gableBoardCount} шт × 6 м`,
            source,
          },
        ),
        makeLine(index, "roof", "Монтаж каркаса фронтонов", coldGable, {
          key: `${key}-gable-frame-work`,
          kind: "labor",
          name: `Монтаж каркаса фронтона ${title}`,
          source,
        }),
        makeLine(
          index,
          "roof",
          "Монтаж обрешётки и контробрешётки",
          result.netArea,
          {
            key: `${key}-lath-work`,
            kind: "labor",
            name: `Монтаж обрешётки кровли ${title}`,
            source,
          },
        ),
        makeLine(index, "roof", "Доска ест.влажн. сосна 25*100мм", lathVolume, {
          key: `${key}-lath`,
          unit: "м³",
          digits: 3,
          name: `Обрешётка кровли ${title} · шаг ${Math.round(lathStep * 1000)} мм · доска 25×100 мм · ${lathBoardCount} шт × 6 м`,
          source,
        }),
        makeLine(
          index,
          "roof",
          "Гвозди/саморезы для обрешётки",
          terraceLathNailKg,
          {
            key: `${key}-lath-fasteners`,
            unit: "кг",
            digits: 3,
            name: `Крепёж обрешётки · кровля ${title} · ${terraceLathNailCount} шт`,
            source,
            exactQuantity: true,
          },
        ),
        makeLine(
          index,
          "roof",
          "Гидро-ветрозащитная мембрана",
          Math.ceil(constructionArea / 70),
          {
            key: `${key}-membrane`,
            unit: "рулон",
            name: `Гидро-ветрозащитная мембрана · кровля ${title}`,
            source,
          },
        ),
        covering.key === 'slate' ? slateSheets('terrace:' + platform.id, constructionArea, key + '-cover', source, ' · кровля ' + title) : makeLine(
          index,
          "roof",
          covering.material,
          result.purchaseArea + (gableFinish === 'roof' ? result.gablePurchaseArea : 0),
          {
            key: `${key}-cover`,
            unit: "м²",
            name: `${covering.label} · кровля ${title}`,
            source,
          },
        ),
        makeLine(index, "roof", covering.labor, covering.key === 'slate' && !isSlate ? 0 : constructionArea, {
          key: `${key}-cover-work`,
          kind: "labor",
          ...(covering.key.startsWith("profile") ? { catalogId: "LAB-031" } : covering.key === 'slate' ? { catalogId: 'LAB-ROOF-SLATE' } : {}),
          name: covering.key === 'slate' ? covering.labor + ' · кровля ' + title : covering.key.startsWith("profile") ? `Монтаж профлиста · кровля ${title}` : `Монтаж: ${covering.label.toLocaleLowerCase("ru")} · кровля ${title}`,
          unit: "м²",
          source,
        }),
        covering.screws
          ? makeLine(
              index,
              "roof",
              "Саморезы кровельные",
              Math.ceil(constructionArea * inputs.formulas.roofScrewsPerM2),
              {
                key: `${key}-roof-screws`,
                unit: "шт",
                name: `Саморезы кровельные · кровля ${title}`,
                source,
              },
            )
          : null,
        makeLine(index, "roof", "ОСБ-3 12 мм 1250×2500 мм", osbSheets, {
          key: `${key}-osb`,
          unit: "шт",
          name: `ОСБ-3 12 мм · ${covering.osb ? "сплошной настил мягкой кровли" : "обшивка каркасного фронтона"} ${title}`,
          source,
        }),
        makeLine(index, "roof", "Монтаж подкладочного слоя ОСБ/ГВЛВ", osbArea, {
          key: `${key}-osb-work`,
          kind: "labor",
          name: `Монтаж ОСБ · кровля/фронтон ${title}`,
          unit: "м²",
          source,
        }),
        makeLine(
          index,
          "roof",
          "Планка конька",
          result.ridgeLength * inputs.formulas.ridgeReserve,
          {
            key: `${key}-ridge`,
            unit: "м.п.",
            name: `Планка конька · кровля ${title}`,
            source,
          },
        ),
        makeLine(index, "roof", "Монтаж конька", result.ridgeLength, {
          key: `${key}-ridge-work`,
          kind: "labor",
          name: `Монтаж планки конька · кровля ${title}`,
          source,
        }),
        roof.includeRidgeSeal !== false
          ? makeLine(
              index,
              "roof",
              "Уплотнитель универсальный под конёк",
              result.ridgeLength * inputs.formulas.ridgeReserve,
              {
                key: `${key}-ridge-seal`,
                unit: "м.п.",
                name: `Уплотнитель под конёк · кровля ${title}`,
                source,
              },
            )
          : null,
        roof.includeEaveTrim !== false
          ? makeLine(
              index,
              "roof",
              "Планка карнизная",
              eaveTrimPurchaseLength,
              {
                key: `${key}-eave-trim`,
                unit: "м.п.",
                name: `Планка карнизная · кровля ${title}`,
                source,
              },
            )
          : null,
        roof.includeEaveTrim !== false
          ? makeLine(
              index,
              "roof",
              "Монтаж карнизных планок",
              result.eaveLength,
              {
                key: `${key}-eave-trim-work`,
                kind: "labor",
                name: `Монтаж карнизных планок · кровля ${title}`,
                source,
              },
            )
          : null,
        roof.includeVergeTrim !== false
          ? makeLine(
              index,
              "roof",
              "Планка торцевая",
              vergeTrimPurchaseLength,
              {
                key: `${key}-verge-trim`,
                unit: "м.п.",
                name: `Планка торцевая (ветровая) · кровля ${title}`,
                source,
              },
            )
          : null,
        roof.includeVergeTrim !== false
          ? makeLine(index, "roof", "Монтаж торцевых", result.vergeLength, {
              key: `${key}-verge-trim-work`,
              kind: "labor",
              name: `Монтаж торцевых (ветровых) планок · кровля ${title}`,
              source,
            })
          : null,
        makeLine(
          index,
          "roof",
          sipPanelName(
            roofPanelThickness(project),
            project.settings.sip.ceilingPanelFamily,
          ),
          slopeSip.panels,
          {
            key: `${key}-sip-panel`,
            name: `${sipPanelName(roofPanelThickness(project), project.settings.sip.ceilingPanelFamily)} · кровля ${title}`,
            source,
          },
        ),
        makeLine(index, "roof", "Монтаж СИП-кровли", slopeSip.area, {
          key: `${key}-sip-install`,
          kind: "labor",
          name: `Монтаж СИП-кровли ${title}`,
          source,
        }),
        makeLine(index, "roof", "Раскрой сип-панелей", slopeSip.cutMeters, {
          key: `${key}-sip-cut`,
          kind: "labor",
          name: `Раскрой СИП-панелей · кровля ${title}`,
          source,
        }),
        makeLine(
          index,
          "roof",
          "Пеноклей для СИП-панелей 650 мл",
          Math.ceil(slopeSip.panels * inputs.formulas.foamUnitsPerPanel),
          {
            key: `${key}-sip-foam`,
            name: `Пеноклей для СИП-панелей 650 мл · кровля ${title}`,
            source,
          },
        ),
        makeLine(
          index,
          "roof",
          `Саморез конструкционный ${slopeSupportScrew.size} мм`,
          slopeSupportScrewCount,
          {
            key: `${key}-sip-fasteners`,
            unit: "шт",
            priceMultiplier: slopeSupportScrew.kgEach,
            exactQuantity: true,
            name: `Саморезы конструкционные ${slopeSupportScrew.size} · СИП-кровля ${title} · ${slopeSupportScrewCount} точек опирания`,
            source,
          },
        ),
        makeLine(
          index,
          "roof",
          "Пластина коньковая перфорированная 180×65×2 мм",
          slopeRidgePlateCount,
          {
            key: `${key}-sip-ridge-plates`,
            unit: "шт",
            name: `Коньковые пластины SIP-кровли ${title} · ${slopeRidgePlateCount} узлов`,
            source,
          },
        ),
        makeLine(
          index,
          "roof",
          "Саморезы 4.2 x 75",
          slopeRidgePlateScrewCount *
            Math.max(0, Number(inputs.formulas.sipEdgeScrewKgEach) || 0.006),
          {
            key: `${key}-sip-ridge-plate-screws`,
            unit: "кг",
            name: `Саморезы 4,2×75 для коньковых пластин · ${slopeRidgePlateScrewCount} шт · кровля ${title}`,
            source,
          },
        ),
        makeLine(
          index,
          "roof",
          sipPanelName(
            project.settings.sip.wallThickness,
            project.settings.sip.wallPanelFamily,
          ),
          gableSip.panels,
          {
            key: `${key}-gable-sip-panel`,
            name: `${sipPanelName(project.settings.sip.wallThickness, project.settings.sip.wallPanelFamily)} · фронтон ${title}`,
            source,
          },
        ),
        makeLine(index, "roof", "Монтаж сип-панели пол/стены", gableSip.area, {
          key: `${key}-gable-sip-install`,
          kind: "labor",
          name: `Монтаж тёплого SIP-фронтона ${title}`,
          source,
        }),
        makeLine(index, "roof", "Раскрой сип-панелей", gableSip.cutMeters, {
          key: `${key}-gable-sip-cut`,
          kind: "labor",
          name: `Раскрой SIP-фронтона ${title}`,
          source,
        }),
        makeLine(
          index,
          "roof",
          "Пеноклей для СИП-панелей 650 мл",
          Math.ceil(gableSip.panels * inputs.formulas.foamUnitsPerPanel),
          {
            key: `${key}-gable-sip-foam`,
            name: `Пеноклей для СИП-фронтона ${title}`,
            source,
          },
        ),
        makeLine(
          index,
          "roof",
          `Саморез конструкционный ${gableSupportScrew.size} мм`,
          gableSupportScrewCount,
          {
            key: `${key}-gable-sip-fasteners`,
            unit: "шт",
            priceMultiplier: gableSupportScrew.kgEach,
            exactQuantity: true,
            name: `Саморезы конструкционные ${gableSupportScrew.size} · СИП-фронтон ${title} · ${gableSupportScrewCount} точек`,
            source,
          },
        ),
        makeLine(index,'roof',gableConnectorQuery,terraceGableTimber.jointLength,{key:`${key}-gable-sip-connector`,unit:'м.п.',name:`${gableConnectorQuery} · SIP-фронтоны ${title}`,source}),
        makeLine(index,'roof',`Доска сухая строганая ${gableProfile.endBoardDepth}×45 мм`,terraceGableTimber.edgeLength,{key:`${key}-gable-sip-edge`,unit:'м.п.',name:`Доска сухая строганая ${gableProfile.endBoardDepth}×45 мм · торцы SIP-фронтонов ${title}`,source}),
        makeLine(index, "roof", postQuery, result.postVolume, {
          key: `${key}-posts-${result.postSection}`,
          unit: "м³",
          digits: 3,
          name: `Опорные столбы кровли ${title} ${result.postSection.replace("x", "×")} мм · ${result.postCount} шт`,
          source,
        }),
        makeLine(index, "roof", postQuery, result.tieVolume, {
          key: `${key}-outer-tie-${result.postSection}`,
          unit: "м³",
          digits: 3,
          name: `Горизонтальная обвязка по наружным столбам ${title} ${result.postSection.replace("x", "×")} мм · ${result.tieLength} м`,
          source,
        }),
      ];
    }),
    ...terraceRoofs.filter(e=>e.result.wallPlateLength>0).map(({platform,result})=>makeLine(index,'roof',plateProfile.catalogName,result.wallPlateVolume,{key:`platform-${platform.id}-wall-plate`,unit:'м³',digits:6,name:`Мауэрлат террасы у стены ${plateProfile.profile} мм · ${result.wallPlateLength} м`,source:'Фактическая опора стропил террасы у стены. Сечение мауэрлата из проекта; чистый объём без дополнительного запаса. Стыки на непрерывной стеновой опоре; крепёж по рабочему узлу.'})),
  ]);
  const gutterLength = includeCovering && roof.includeGutter === true ? mainEaveLength : 0;
  const mainOsbArea =
    (includeCovering && covering.osb && !flatBitumen ? mainCoverPurchaseArea : 0) +
    mainColdGableArea * (1 + roof.wastePercent / 100);
  const mainOsbSheets = mainOsbArea ? Math.ceil(mainOsbArea / osbSheetArea) : 0;
  const gutterRunCount =
    mainRoofShape === "hip" ? 4 : mainRoofShape === "flat" ? 1 : 2;
  const gutterStockLength = 3;
  const gutterPieces = gutterLength
    ? Math.ceil(gutterLength / gutterStockLength)
    : 0;
  const gutterConnectors = gutterLength
    ? Math.max(0, gutterPieces - gutterRunCount)
    : 0;
  const gutterEndCaps = gutterLength ? gutterRunCount * 2 : 0;
  const gutterBrackets = gutterLength
    ? Math.ceil(gutterLength / inputs.formulas.gutterBracketSpacing) +
      gutterRunCount
    : 0;
  const gutterOutlets = gutterLength
    ? Math.max(
        gutterRunCount,
        gutterRunCount *
          Math.ceil(houseLength / inputs.formulas.gutterOutletSpacing),
      )
    : 0;
  const activeFloorCount = Math.max(
    1,
    Math.min(2, Math.round(Number(project.meta?.floors) || 1)),
  );
  const activeFloorPlans = [
    project.plan,
    ...(project.upperFloors || []).slice(0, activeFloorCount - 1),
  ];
  const facadeHeight = activeFloorPlans.reduce(
    (sum, floorPlan) =>
      sum + exteriorHeight(floorPlan),
    0,
  );
  const downpipeLength = gutterOutlets * facadeHeight;
  const gutterElbows = gutterOutlets * 2;
  const downpipeClamps =
    gutterOutlets *
    (Math.ceil(
      facadeHeight / inputs.formulas.downpipeClampSpacing,
    ) +
      1);
  const snowGuards = calculateSnowGuards(roof, geometry.roofLength, [...project.priceMat, ...project.priceLab]);
  const parapetHeight = Math.max(0, Number(roof.flatParapetHeightMm ?? 900)) / 1000;
  const parapetArea = flatParapetLength * parapetHeight;
  const flatReserve = 1 + Math.max(0, Number(roof.wastePercent) || 0) / 100;
  const flatDeckMaterial = roof.flatDeckMaterial === 'osb' ? 'osb' : 'csp';
  const flatDeckLayers = Math.min(3, Math.max(1, Math.round(Number(roof.flatDeckLayers ?? 2))));
  const flatOsbThickness = roof.flatOsbThicknessMm === 9 ? 9 : 12;
  const waterproofRise = flatParapetActive ? Math.min(parapetHeight, Math.max(0, Number(roof.flatWaterproofUpstandMm ?? 900)) / 1000) : 0;
  const waterproofOutside = flatParapetActive ? Math.max(0, Number(roof.flatWaterproofOutsideMm ?? 100)) / 1000 : 0;
  const waterproofArea = mainArea + flatParapetLength * (waterproofRise + Number(project.settings.sip.wallThickness) / 1000 + waterproofOutside);
  const flatOsbSheets = flatBitumen && flatDeckMaterial === 'osb' ? Math.ceil(waterproofArea * flatReserve / osbSheetArea) * flatDeckLayers : 0;
  const flatCspSheets = flatBitumen && flatDeckMaterial === 'csp' ? Math.ceil(waterproofArea * flatReserve / 4) * flatDeckLayers : 0;
  const flatPrimerBuckets = flatBitumen ? Math.ceil(waterproofArea * 0.2 / (flatDeckMaterial === 'osb' ? 16 : 7)) : 0;
  const flatBaseRolls = flatBitumen ? Math.ceil(waterproofArea * flatReserve / (flatDeckMaterial === 'osb' ? 15 : 9)) : 0;
  const flatTopRolls = flatBitumen ? Math.ceil(waterproofArea * flatReserve / (flatDeckMaterial === 'osb' ? 10 : 9)) : 0;
  const layeredFramePurchasing = layeredFramePurchases(layeredFrame);
  const layeredBridgeLength = scope => (layeredFrame.bridgeItems || []).filter(item => item.scope === scope)
    .reduce((sum, item) => sum + item.length / 1000, 0);
  const lines = [...applyMainRoofComplexity(compact([
    makeLine(
      index,
      "roof",
      plateProfile.catalogName,
      mauerlatVolume,
      {
        key: "mauerlat-timber",
        unit: "м³",
        digits: 3,
        name: `Мауэрлат ${plateProfile.profile} мм · ${mauerlatBoardCount} шт × 6 м`,
        exactQuantity: true,
      },
    ),
    makeLine(index, "roof", "Монтаж мауэрлата", mauerlatLength, {
      key: "mauerlat-work",
      kind: "labor",
      name: `Монтаж мауэрлата ${plateProfile.profile} мм`,
    }),
    makeLine(
      index,
      "roof",
      "Анкер-шпилька для крепления мауэрлата",
      mauerlatAnchors,
      {
        key: "mauerlat-anchors",
        unit: "шт",
        name: `Анкер-шпилька М12×150 · шаг до ${formatNumberForName(mauerlatFastenerSpacing)} м`,
        exactQuantity: true,
      },
    ),
    makeLine(index, "roof", `Саморез конструкционный ${mauerlatScrew.size} мм`, mauerlatScrewCount, {
      key: "mauerlat-screws",
      unit: "шт",
      priceMultiplier: mauerlatScrew.kgEach,
      name: `Конструкционные саморезы ${mauerlatScrew.size} для мауэрлата · ${mauerlatScrewCount} шт, ${mauerlatScrewRows} ряда с шагом до ${formatNumberForName(mauerlatFastenerSpacing)} м`,
      exactQuantity: true,
    }),
    makeLine(
      index,
      "roof",
      "Уголок усиленный 90×70×55×2.5",
      rafterSupportBracketCount,
      {
        key: "rafter-support-brackets",
        unit: "шт",
        name: `Уголок усиленный для опоры стропил · ${rafterSupportNodeCount} узлов`,
        exactQuantity: true,
      },
    ),
    makeLine(index, "roof", "Гвозди/саморезы для обрешётки", framingNailKg, {
      key: "framing-nails",
      unit: "кг",
      digits: 3,
      name: `Гвозди от 80 мм для стропильных узлов · ${framingNailCount} шт`,
      exactQuantity: true,
    }),
    makeLine(
      index,
      "roof",
      "Пластина соединительная 100×240×2",
      trussPlateCount,
      {
        key: "truss-plates",
        unit: "шт",
        name: `Соединительные пластины стропильных ферм · ${trussPlateCount} шт`,
        exactQuantity: true,
      },
    ),
    makeLine(index, "roof", "Монтаж стропильной системы", mainColdSlopeArea, {
      key: "rafters-work",
      kind: "labor",
      name:
        rafterStructure.system === "truss"
          ? "Монтаж стропильных ферм"
          : "Монтаж стропильной системы",
    }),
    makeLine(index, "roof", "Монтаж обрешётки и контробрешётки", includeCovering ? mainCoverArea : 0, {
      key: "lath-work",
      kind: "labor",
    }),
    makeLine(
      index,
      "roof",
      rafterSection === "50x100" ? "Доска ест.влажн. сосна 50*100мм" : rafterSection === "50x200"
        ? "Доска ест. влажн. сосна 50х200мм"
        : "Доска ест. влажн. сосна 50х150мм",
      mainRafterVolume,
      {
        key: "rafters",
        unit: "м³",
        digits: 3,
        name: `${mainRafterLegLength>0?"Стропильная доска":"Коньковая доска"} ${rafterSection.replace("x", "×")} мм · ${mainRafterBoardCount} шт × 6 м${mainRoofShape === "flat" || mainRoofShape === 'tiered' ? "" : layeredRidgeLength ? mainRoofShape === "hip" ? ", включая накосные стропила" : "" : `, включая ${mainRoofShape === "hip" ? "коньковый и накосные стропила" : "коньковый прогон"}`}`,
      },
    ),
    makeLine(index, "roof", "Доска ест.влажн. сосна 50*100мм", layeredRidgeVolume, {
      key: "layered-ridge-boards",
      unit: "м³",
      digits: 3,
      name: `Коньковый прогон 100×50 мм · верхний и нижний ряд · ${layeredRidgeBoardCount} шт × 6 м`,
    }),
    makeLine(index, "roof", "Пакет клеёных досок 3×50×150 мм (145×150 мм)", gluedRidge.mainLength * inputs.formulas.ridgeBeamReserve, {
      key: "second-light-glued-ridge", unit: "м.п.", digits: 2,
      name: "Клеёный коньковый прогон · пакет клеёных досок 3×50×150 мм (145×150 мм) над вторым светом",
    }),
    makeLine(index, "roof", "Монтаж конькового прогона", gluedRidge.mainLength, {
      key: "second-light-glued-ridge-work", kind: "labor",
      name: "Монтаж клеёного конькового прогона над вторым светом",
    }),
    makeLine(index, "roof", "Доска ест.влажн. сосна 25*150мм", riegelVolume, {
      key: "hanging-rigels",
      unit: "м³",
      digits: 3,
      name: `Ригели висячих стропил ${RIEGEL_PROFILE} мм · ${riegelCount} шт × ${formatNumberForName(riegelLength)} м${riegelBoardCount ? ` · ${riegelBoardCount} досок × 6 м с запасом 10%` : ' · нужна заготовка длиннее 6 м или проектный узел соединения'}`,
    }),
    ...layeredFramePurchasing.map(group => makeLine(index, 'roof', group.profile === '100×150'
      ? 'Брус ест.влажн. сосна 100×150 мм' : 'Доска ест. влажн. сосна 50х150мм', group.volume, {
      key: `layered-frame-${group.role}`,
      unit: 'м³', digits: 3,
      name: `${group.role === 'purlin' ? 'Прогоны' : group.role === 'sleeper' ? 'Лежни' : 'Стойки'} наслонной системы ${group.profile} мм · ${group.items.length} деталей · ${group.count} заготовок × ${formatNumberForName(layeredFrame.stockLengthMm / 1000)} м с запасом 10%`,
    })),
    ...[['second-light', 'вторым светом'], ['terrace', 'террасой']].flatMap(([scope, label]) => [
      makeLine(index, 'roof', 'Пакет клеёных досок 3×50×150 мм (145×150 мм)', layeredBridgeLength(scope) * inputs.formulas.ridgeBeamReserve, {
        key: `layered-bridge-${scope}`, unit: 'м.п.', digits: 2,
        name: `Пакет клеёных досок 3×50×150 мм (145×150 мм) · балки по осям верхних прогонов над ${label}`,
      }),
      makeLine(index, 'roof', 'Монтаж конькового прогона', layeredBridgeLength(scope), {
        key: `layered-bridge-${scope}-work`, kind: 'labor',
        name: `Монтаж пакетных балок над ${label}`,
      }),
    ]),
    makeLine(index, "roof", "Монтаж конькового прогона", layeredRidgeLength * 2, {
      key: "layered-ridge-work",
      kind: "labor",
      name: "Монтаж двух рядов конькового прогона 100×50 мм",
    }),
    makeLine(
      index,
      "roof",
      "Доска ест. влажн. сосна 50х150мм",
      mainGableBoardVolume,
      {
        key: "gable-frame",
        unit: "м³",
        digits: 3,
        name: `${hasStructuralFlatGables ? "Каркас холодной зашивки перепада высот" : "Каркас холодных фронтонов"} · доска 50×150 мм · ${mainGableBoardCount} шт × 6 м`,
        source: "gables",
      },
    ),
    makeLine(index, "roof", "Монтаж каркаса фронтонов", mainColdGableArea, {
      key: "gable-frame-work",
      kind: "labor",
      name: hasStructuralFlatGables
        ? "Монтаж каркаса зашивки перепада высот"
        : "Монтаж каркаса фронтонов",
      source: "gables",
    }),
    makeLine(index, "roof", "Доска ест.влажн. сосна 25*100мм", mainLathVolume, {
      key: "lath",
      unit: "м³",
      digits: 3,
      name: `Обрешётка 25×100 мм · шаг ${Math.round(lathStep * 1000)} мм · ${mainLathBoardCount} шт × 6 м`,
    }),
    makeLine(
      index,
      "roof",
      "Гидро-ветрозащитная мембрана",
      flatBitumen ? 0 : Math.ceil(mainConstructionArea / 70),
      { key: "membrane", unit: "рулон" },
    ),
    ...(slateTotals ? [
      ['NAILS', 'Гвозди шиферные', slateTotals.nailPacks],
      ['WASHERS', 'Шайбы кровельные', slateTotals.washerPacks],
      ['CLIPS', 'Скоба противоветровая', slateTotals.clips],
    ].map(([code, label, qty]) => makeLine(index, 'roof', label, qty, {
      catalogId: 'MAT-SLATE-' + code, key: 'slate-' + code.toLowerCase(), exactQuantity: true,
    })) : []),
    isSlate ? slateSheets('main', mainConstructionArea, 'cover', 'roof') : makeLine(
      index,
      "roof",
      covering.material,
      includeCovering && !flatBitumen ? mainCoverPurchaseArea + mainGablePurchaseArea : 0,
      { key: "cover", unit: "м²", name: covering.label },
    ),
    makeLine(index, "roof", covering.labor, flatBitumen ? 0 : mainConstructionArea, {
      key: "cover-work",
      kind: "labor",
      ...(covering.key.startsWith("profile") ? { catalogId: "LAB-031" } : covering.key === 'slate' ? { catalogId: 'LAB-ROOF-SLATE' } : {}),
      name: isSlate ? covering.labor : `Монтаж: ${covering.label.toLocaleLowerCase("ru")} · основная кровля`,
      unit: "м²",
    }),
    covering.screws && !flatBitumen
      ? makeLine(
          index,
          "roof",
          "Саморезы кровельные",
          Math.ceil(mainConstructionArea * inputs.formulas.roofScrewsPerM2),
          { key: "roof-screws", unit: "шт" },
        )
      : null,
    makeLine(index, "roof", "ОСБ-3 12 мм 1250×2500 мм", mainOsbSheets, {
      key: "roof-osb",
      unit: "шт",
      name: `ОСБ-3 12 мм · ${covering.osb ? "сплошной настил мягкой кровли" : hasStructuralFlatGables ? "обшивка каркасной зашивки перепада высот" : "обшивка каркасных фронтонов"}`,
      source: covering.osb ? "roof-cover" : "gables",
    }),
    makeLine(index, "roof", "Монтаж подкладочного слоя ОСБ/ГВЛВ", mainOsbArea, {
      key: "roof-osb-work",
      kind: "labor",
      name: hasStructuralFlatGables
        ? "Монтаж ОСБ кровли/зашивки перепада высот"
        : "Монтаж ОСБ кровли/фронтонов",
      unit: "м²",
      source: covering.osb ? "roof-cover" : "gables",
    }),
    makeLine(
      index,
      "roof",
      "Гвозди/саморезы для обрешётки",
      lathNailKg,
      {
        key: "general-fasteners",
        unit: "кг",
        digits: 3,
        name: `Гвозди/саморезы обрешётки · ${lathCrossingCount} пересечений, ${lathNailCount} шт`,
        exactQuantity: true,
      },
    ),
    includeCovering ? makeLine(
      index,
      "roof",
      "Планка конька",
      ridgeCoverLength * inputs.formulas.ridgeReserve,
      { key: "ridge", unit: "м.п." },
    ) : null,
    includeCovering ? makeLine(index, "roof", "Монтаж конька", ridgeCoverLength, {
      key: "ridge-work",
      kind: "labor",
      name: "Монтаж планки конька",
    }) : null,
    includeCovering && roof.includeRidgeSeal !== false
      ? makeLine(
          index,
          "roof",
          "Уплотнитель универсальный под конёк",
          ridgeCoverLength * inputs.formulas.ridgeReserve,
          {
            key: "ridge-seal",
            unit: "м.п.",
            name: "Уплотнитель универсальный под конёк",
          },
        )
      : null,
    makeLine(index, 'roof', 'Планка примыкания разноуровневой кровли 1,25 м', tieredJoinPieces, {
      key: 'tiered-junction-flashing', catalogId: 'MAT-247', unit: 'шт', exactQuantity: true,
      name: `Планка примыкания двух уровней · ${tieredJoinPieces} шт × 1,25 м`,
      source: 'tiered-junction',
    }),
    makeLine(index, 'roof', 'Монтаж планки примыкания разноуровневой кровли', tieredJoinPieces ? geometry.junctionLength : 0, {
      key: 'tiered-junction-work', catalogId: 'LAB-131', kind: 'labor', unit: 'м.п.',
      name: 'Монтаж планки примыкания двух уровней', source: 'tiered-junction',
    }),
    includeCovering && roof.includeEaveTrim !== false
      ? makeLine(
          index,
          "roof",
          "Планка карнизная",
          mainEaveTrimPurchaseLength,
          { key: "eave-trim", unit: "м.п." },
        )
      : null,
    includeCovering && roof.includeEaveTrim !== false
      ? makeLine(index, "roof", "Монтаж карнизных планок", mainEaveLength, {
          key: "eave-trim-work",
          kind: "labor",
        })
      : null,
    includeCovering && roof.includeVergeTrim !== false
      ? makeLine(
          index,
          "roof",
          "Планка торцевая",
          mainVergeTrimPurchaseLength,
          {
            key: "verge-trim",
            unit: "м.п.",
            name: "Планка торцевая (ветровая)",
          },
        )
      : null,
    includeCovering && roof.includeVergeTrim !== false
      ? makeLine(index, "roof", "Монтаж торцевых", mainVergeLength, {
          key: "verge-trim-work",
          kind: "labor",
          name: "Монтаж торцевых (ветровых) планок",
        })
      : null,
    makeLine(index, "roof", "Жёлоб водосточный", gutterLength, {
      key: "gutter",
      unit: "м.п.",
    }),
    makeLine(index, "roof", "Соединитель жёлоба", gutterConnectors, {
      key: "gutter-connectors",
      unit: "шт",
    }),
    makeLine(index, "roof", "Заглушка жёлоба", gutterEndCaps, {
      key: "gutter-end-caps",
      unit: "шт",
    }),
    makeLine(index, "roof", "Кронштейн жёлоба", gutterBrackets, {
      key: "gutter-brackets",
      unit: "шт",
    }),
    makeLine(index, "roof", "Воронка водосточная", gutterOutlets, {
      key: "gutter-outlets",
      unit: "шт",
    }),
    makeLine(index, "roof", "Труба водосточная", downpipeLength, {
      key: "downpipes",
      unit: "м.п.",
    }),
    makeLine(index, "roof", "Колено (отвод) трубы", gutterElbows, {
      key: "gutter-elbows",
      unit: "шт",
    }),
    makeLine(index, "roof", "Хомут крепления трубы", downpipeClamps, {
      key: "downpipe-clamps",
      unit: "шт",
    }),
    makeLine(
      index,
      "roof",
      "Монтаж водосточной системы (жёлоб)",
      gutterLength,
      { key: "gutter-work", kind: "labor", unit: "м.п." },
    ),
    makeLine(index, "roof", "Монтаж водосточных труб", downpipeLength, {
      key: "downpipe-work",
      kind: "labor",
      unit: "м.п.",
    }),
    makeLine(
      index,
      "roof",
      "Утеплитель 100 мм П50-60",
      insulatedRafterArea * inputs.formulas.rafterInsulationThicknessM,
      {
        key: "open-rafter-insulation",
        unit: "м³",
        digits: 3,
        source: "open-rafter",
      },
    ),
    makeLine(
      index,
      "roof",
      "Укладка утеплителя стен 50 мм",
      insulatedRafterArea,
      {
        key: "open-rafter-insulation-work",
        kind: "labor",
        name: `Укладка минваты в стропила ${Math.round(inputs.formulas.rafterInsulationThicknessM * 1000)} мм`,
        unit: "м²",
        priceMultiplier: inputs.formulas.rafterInsulationThicknessM / 0.05,
        source: "open-rafter",
      },
    ),
    makeLine(
      index,
      "roof",
      'Пароизоляция "В"',
      Math.ceil(
        insulatedRafterArea / Math.max(1, inputs.formulas.vaporBarrierRollArea),
      ),
      { key: "open-rafter-vapor", unit: "рулон", source: "open-rafter" },
    ),
    makeLine(index, "roof", "Монтаж пароизоляции В", insulatedRafterArea, {
      key: "open-rafter-vapor-work",
      kind: "labor",
      source: "open-rafter",
    }),
    makeLine(
      index,
      "roof",
      sipPanelName(
        roofPanelThickness(project),
        project.settings.sip.ceilingPanelFamily,
      ),
      mainSipCutting.panels,
      { key: "sip-panel", source: "sip-roof" },
    ),
    makeLine(
      index,
      "roof",
      mainSipFrameCatalogQuery,
      mainSipFramePurchaseLength,
      {
        key: "sip-frame",
        unit: "м.п.",
        name: `${mainSipFrameCatalogQuery} · ${sipFrameMode === "reinforced" ? "Усиленный" : "Обычный"} каркас SIP-кровли · шаг ${Math.round(sipFrameStep * 1000)} мм · ${mainSipFramePieces} шт × ${formatNumberForName(mainSipFrameStockLength)} м`,
        source: "sip-roof",
      },
    ),
    makeLine(index, "roof", "Монтаж СИП-кровли", mainSipCutting.area, {
      key: "sip-install",
      kind: "labor",
      source: "sip-roof",
    }),
    makeLine(index, "roof", "Раскрой сип-панелей", mainSipCutting.cutMeters, {
      key: "sip-cut",
      kind: "labor",
      source: "sip-roof",
    }),
    makeLine(
      index,
      "roof",
      "Пеноклей для СИП-панелей 650 мл",
      Math.ceil(mainSipCutting.panels * inputs.formulas.foamUnitsPerPanel),
      { key: "sip-foam", source: "sip-roof" },
    ),
    makeLine(
      index,
      "roof",
      `Саморез конструкционный ${mainSipSupportScrew.size} мм`,
      mainSipSupportScrewCount,
      {
        key: "sip-fasteners",
        unit: "шт",
        priceMultiplier: mainSipSupportScrew.kgEach,
        exactQuantity: true,
        name: `Саморезы конструкционные ${mainSipSupportScrew.size} · SIP-кровля · ${mainSipSupportScrewCount} точек опирания`,
        source: "sip-roof",
      },
    ),
    makeLine(
      index,
      "roof",
      "Пластина коньковая перфорированная 180×65×2 мм",
      mainSipRidgePlateCount,
      {
        key: "sip-ridge-plates",
        unit: "шт",
        name: `Коньковые пластины SIP-кровли · ${mainSipRidgePlateCount} узлов`,
        source: "sip-roof",
      },
    ),
    makeLine(
      index,
      "roof",
      "Саморезы 4.2 x 75",
      mainSipRidgePlateScrewKg,
      {
        key: "sip-ridge-plate-screws",
        unit: "кг",
        name: `Саморезы 4,2×75 для коньковых пластин · ${mainSipRidgePlateScrewCount} шт`,
        source: "sip-roof",
      },
    ),
    makeLine(
      index,
      "roof",
      sipPanelName(
        project.settings.sip.wallThickness,
        project.settings.sip.wallPanelFamily,
      ),
      mainGableSipCutting.panels,
      { key: "gable-sip-panel", source: "gables" },
    ),
    makeLine(
      index,
      "roof",
      "Монтаж сип-панели пол/стены",
      mainGableSipCutting.area,
      {
        key: "gable-sip-install",
        kind: "labor",
        name: hasStructuralFlatGables
          ? "Монтаж SIP-зашивки перепада высот"
          : "Монтаж тёплых SIP-фронтонов",
        source: "gables",
      },
    ),
    makeLine(
      index,
      "roof",
      "Раскрой сип-панелей",
      mainGableSipCutting.cutMeters,
      { key: "gable-sip-cut", kind: "labor", source: "gables" },
    ),
    makeLine(
      index,
      "roof",
      "Пеноклей для СИП-панелей 650 мл",
      Math.ceil(mainGableSipCutting.panels * inputs.formulas.foamUnitsPerPanel),
      { key: "gable-sip-foam", source: "gables" },
    ),
    makeLine(
      index,
      "roof",
      `Саморез конструкционный ${mainGableSupportScrew.size} мм`,
      mainGableSupportScrewCount,
      { key: "gable-sip-fasteners", unit: "шт", priceMultiplier: mainGableSupportScrew.kgEach, exactQuantity: true, source: "gables" },
    ),
    makeLine(index,'roof',gableConnectorQuery,gableTimber.jointLength,{key:'gable-sip-connector',unit:'м.п.',name:`${gableConnectorQuery} · соединения SIP-фронтонов`,source:'Геометрические швы фронтона, действующие шаг, запас и длина заготовки SIP-каркаса'}),
    makeLine(index,'roof',`Доска сухая строганая ${gableProfile.endBoardDepth}×45 мм`,gableTimber.edgeLength,{key:'gable-sip-edge',unit:'м.п.',name:`Доска сухая строганая ${gableProfile.endBoardDepth}×45 мм · торцы SIP-фронтонов`,source:'Периметр панелей и проёмов фронтона; действующий запас и длина заготовки SIP-каркаса'}),
    ...extensionLines,
  ]), mainRoofShape), ...compact([
    makeLine(index, 'roof', 'Снегозадержатель трубчатый Grand Line New 3 м', snowGuards.kits, {
      key: 'snow-guard-kits', catalogId: 'MAT-246', unit: 'компл', exactQuantity: true,
      projectPrice: roof.snowGuards?.materialPrice,
      name: `Снегозадержатели · ${snowGuards.firstKits} + ${snowGuards.secondKits} комплектов по 3 м`,
    }),
    makeLine(index, 'roof', 'Монтаж снегозадержателей', snowGuards.totalLength, {
      key: 'snow-guard-work', catalogId: 'LAB-037', kind: 'labor', unit: 'м.п.',
      projectPrice: roof.snowGuards?.laborPrice,
      name: `Монтаж снегозадержателей · ${formatNumberForName(snowGuards.totalLength)} м`,
    }),
    makeLine(index, 'roof', sipPanelName(project.settings.sip.wallThickness, project.settings.sip.wallPanelFamily),
      flatParapetActive ? Math.ceil(parapetArea * flatReserve / osbSheetArea) : 0,
      { key: 'flat-parapet-panels', name: `SIP-панели парапета ${Math.round(parapetHeight * 1000)} мм`, unit: 'шт' }),
    makeLine(index, 'roof', 'Монтаж сип-панели пол/стены', flatParapetActive ? parapetArea : 0,
      { key: 'flat-parapet-work', kind: 'labor', name: 'Монтаж SIP-парапета', unit: 'м²' }),
    makeLine(index, 'roof', 'Саморезы 4.2 x 75', flatParapetActive ? round(flatParapetLength * 0.1, 3) : 0,
      { key: 'flat-parapet-fasteners', catalogId: 'MAT-078', unit: 'кг', name: 'Крепёж парапета · предварительно 0,1 кг/м.п.', digits: 3 }),
    makeLine(index, 'roof', 'Планка примыкания разноуровневой кровли 1,25 м', flatParapetActive && !flatBitumen ? Math.ceil(flatParapetLength * flatReserve / 1.25) : 0,
      { key: 'flat-parapet-flashing', catalogId: 'MAT-247', unit: 'шт', name: 'Планка примыкания листовой кровли к парапету · подобрать профиль' }),
    makeLine(index, 'roof', 'Монтаж планки примыкания разноуровневой кровли', flatParapetActive && !flatBitumen ? flatParapetLength : 0,
      { key: 'flat-parapet-flashing-work', catalogId: 'LAB-131', kind: 'labor', unit: 'м.п.', name: 'Монтаж примыкания кровли к парапету' }),
    makeLine(index, 'roof', 'Воронка парапетная ТП-68/10 ПП 110 мм', roof.flatParapetMode === 'closed' ? Math.max(1, Math.round(Number(roof.flatDrainCount) || 2)) : 0,
      { key: 'flat-parapet-drains', catalogId: 'MAT-FLAT-DRAIN', unit: 'шт' }),
    makeLine(index, 'roof', flatOsbThickness === 9 ? 'ОСБ-3 9 мм 1250×2500 мм' : 'ОСБ-3 12 мм 1250×2500 мм', flatOsbSheets,
      { key: 'flat-osb', catalogId: flatOsbThickness === 9 ? 'MAT-FLAT-OSB9' : 'MAT-111', unit: 'шт', name: `ОСБ-3 ${flatOsbThickness} мм · ${flatDeckLayers} сл. · кровля и примыкания` }),
    makeLine(index, 'roof', 'Монтаж подкладочного слоя ОСБ/ГВЛВ', flatBitumen && flatDeckMaterial === 'osb' ? waterproofArea * flatDeckLayers : 0,
      { key: 'flat-osb-work', catalogId: 'LAB-065', kind: 'labor', unit: 'м²', name: `Монтаж ОСБ · ${flatDeckLayers} сл. · кровля и примыкания` }),
    makeLine(index, 'roof', 'ЦСП 12 мм 3200×1250 мм', flatCspSheets,
      { key: 'flat-csp', catalogId: 'MAT-FLAT-CSP12', unit: 'шт', name: `ЦСП 12 мм · ${flatDeckLayers} сл. · кровля и примыкания` }),
    makeLine(index, 'roof', 'Монтаж ЦСП на кровле', flatBitumen && flatDeckMaterial === 'csp' ? waterproofArea * flatDeckLayers : 0,
      { key: 'flat-csp-work', catalogId: 'LAB-FLAT-CSP', kind: 'labor', unit: 'м²', name: `Монтаж ЦСП · ${flatDeckLayers} сл. · кровля и примыкания` }),
    makeLine(index, 'roof', 'Саморезы 4.2 x 75', flatBitumen ? round(waterproofArea * flatDeckLayers * Math.max(0, Number(roof.flatOsbFastenersKgPerM2 ?? 0.1)), 3) : 0,
      { key: 'flat-deck-fasteners', catalogId: 'MAT-078', unit: 'кг', name: `Крепёж листов ${flatDeckMaterial === 'osb' ? 'ОСБ' : 'ЦСП'} · расход на слой задаётся проектом`, digits: 3 }),
    makeLine(index, 'roof', flatDeckMaterial === 'osb' ? 'Праймер битумный ТЕХНОНИКОЛЬ №01 20 л' : 'Праймер полимерный ТЕХНОНИКОЛЬ №08 10 л', flatPrimerBuckets,
      { key: 'flat-primer', catalogId: flatDeckMaterial === 'osb' ? 'MAT-FLAT-PRIMER-OSB' : 'MAT-FLAT-PRIMER', unit: 'ведро', name: 'Праймер основания и парапета · расход 0,2 кг/м²' }),
    makeLine(index, 'roof', flatDeckMaterial === 'osb' ? 'Техноэласт С ЭМС самоклеящийся нижний слой 15 м²' : 'Стеклоизол Р ХПП-2.1 нижний слой 9 м²', flatBaseRolls,
      { key: 'flat-waterproof-base', catalogId: flatDeckMaterial === 'osb' ? 'MAT-FLAT-SELF-BASE' : 'MAT-FLAT-HPP', unit: 'рулон' }),
    makeLine(index, 'roof', flatDeckMaterial === 'osb' ? 'Техноэласт ЭКП верхний слой 10 м²' : 'Стеклоизол Р ХКП-3.5 верхний слой 9 м²', flatTopRolls,
      { key: 'flat-waterproof-top', catalogId: flatDeckMaterial === 'osb' ? 'MAT-FLAT-SELF-TOP' : 'MAT-FLAT-HKP', unit: 'рулон' }),
    makeLine(index, 'roof', 'Укладка двух слоёв рулонной гидроизоляции', flatBitumen ? waterproofArea : 0,
      { key: 'flat-waterproof-work', catalogId: 'LAB-FLAT-WATERPROOF', kind: 'labor', unit: 'м²' }),
  ])];
  return {
    lines,
    extensionLines,
    geometry,
    footprint,
    pitched,
    pitchedError,
    tieredGables,
    tieredJoinPieces,
    snowGuards,
    mainRoofShape,
    includeCovering,
    slate, slateTotals,
    gableTimber,
    sipFrameMode,
    sipFrameStep,
    mainSipFrameNetLength: round(mainSipFrameNetLength, 2),
    mainSipFrameRequiredLength: round(mainSipFrameRequiredLength, 2),
    mainSipFramePurchaseLength: round(mainSipFramePurchaseLength, 2),
    mainSipFramePieces,
    ridgeAxis: roofAxes.ridgeAxis,
    flatSlopeMode,
    flatSlopeDirection: effectiveFlatDirection,
    flatSlopePercent,
    flatRise: geometry.rise || 0,
    flatParapetLength: round(flatParapetLength),
    flatParapetArea: round(parapetArea),
    flatWaterproofArea: flatBitumen ? round(waterproofArea) : 0,
    flatSideWallArea:
      mainGableType === "none" ? 0 : round(mainFlatSideWallArea),
    flatHighWallArea:
      mainGableType === "none" ? 0 : round(mainFlatHighWallArea),
    terraceRoofs,
    sipCutting,
    gableSipCutting,
    sipSupportScrewCount: mainSipSupportScrewCount,
    sipSupportScrewSize: mainSipSupportScrew.size,
    sipRidgePlateCount: mainSipRidgePlateCount,
    sipRidgePlateScrewCount: mainSipRidgePlateScrewCount,
    mainGableType,
    mainGableArea: round(mainGableArea),
    gableFinish,
    rafterStructure,
    layeredFrame: { fractions: layeredFrame.fractions, items: layeredFrame.items.length, members: layeredFrame.items, bridgeItems: layeredFrame.bridgeItems || [],
      purchases: layeredFramePurchasing.map(({ role, profile, count, volume }) => ({ role, profile, count, volume })),
      issues: layeredFrame.issues, structuralStatus: 'unverified' },
    hangingRiegel: { count: riegelCount, heightPercent: riegelHeightRatio * 100,
      length: round(riegelLength, 3), boardCount: riegelBoardCount, volume: round(riegelVolume, 3),
      structuralStatus: 'unverified' },
    coldSlopeArea: round(coldSlopeArea),
    mainColdSlopeArea: round(mainColdSlopeArea),
    warmSlopeArea: round(warmSlopeArea),
    coldGableArea: round(coldGableArea),
    warmGableArea: round(warmGableArea),
    coldArea: round(coldSlopeArea),
    warmArea: round(warmSlopeArea),
    coldConstructionArea: round(coldArea),
    warmConstructionArea: round(warmArea),
    gableArea: round(gableArea),
    insulatedRafterArea: round(insulatedRafterArea),
    terracePostCount,
    totalArea: round(totalArea),
    mauerlatLength: round(mauerlatLength, 3),
    tieredStepSupportLength: mainRoofShape === 'tiered' && mauerlatLayout !== 'none' ? geometry.junctionLength : 0,
    mauerlatPurchaseLength: round(mauerlatPurchaseLength, 3),
    mauerlatBoardCount,
    mauerlatProfile: plateProfile.profile,
    mauerlatPlacementIssue: plateGeometry.issue,
    mauerlatAnchors,
    mauerlatLayout,
    mauerlatFastener,
    mauerlatFastenerSpacing: round(mauerlatFastenerSpacing, 3),
    mauerlatFastenerPoints,
    mauerlatScrewRows,
    mauerlatScrewCount,
    mauerlatScrewSize: mauerlatScrew.size,
    rafterSupportConnection,
    rafterSupportNodeCount,
    rafterSupportBracketCount,
    framingNailCount,
    framingNailKg: round(framingNailKg, 3),
    lathCrossingCount,
    lathNailCount,
    lathNailKg: round(lathNailKg, 3),
    trussPlateCount,
    ridgeBeamLength: round(ridgeBeamLength, 3),
    ridgeReplacedByFrame: replaceRidge,
    ridgeBeamPurchaseLength: round(ridgeBeamPurchaseLength, 3),
    layeredRidgeLength: round(layeredRidgeLength, 3),
    layeredRidgeBoardCount,
    layeredRidgeVolume: round(layeredRidgeVolume, 3),
    rafterLegLength: round(mainRafterLegLength, 3),
    rafterRequiredLength: round(mainRafterRequiredLength, 3),
    rafterBoardCount: mainRafterBoardCount,
    rafterPurchaseLength: round(mainRafterPurchaseLength, 3),
    mainEaveLength: round(mainEaveLength, 3),
    mainVergeLength: round(mainVergeLength, 3),
    eaveOverhang: round(eaveOverhang, 3),
    gableOverhang: round(gableOverhang, 3),
    mainEaveTrimPurchaseLength: round(mainEaveTrimPurchaseLength, 3),
    mainVergeTrimPurchaseLength: round(mainVergeTrimPurchaseLength, 3),
    lathStep,
    mainLathRequiredLength: round(mainLathRequiredLength, 3),
    lathExtensionArea: lathExtension.extraAreaM2, lathExtensionLength: lathExtension.extraLathM, lathExtensionIssues:lathExtension.issues,
    mainLathBoardCount,
    gutterLength: round(gutterLength, 3),
    gutterPieces,
    gutterConnectors,
    gutterEndCaps,
    gutterBrackets,
    gutterOutlets,
    downpipeLength: round(downpipeLength, 3),
    gutterElbows,
    downpipeClamps,
    materialComplexityCoefficient: mainRoofShape === "hip" ? 1.25 : 1,
    laborComplexityCoefficient: mainRoofShape === "hip" ? 1.5 : 1,
  };
}

function terraceSection(project, index, inputs, roof, foundation) {
  if (!project.services.terrace) return { lines: [], area: 0, balconies: [] };
  const platforms = project.plan.platforms.filter(p=>p.include!==false);
  const ground = terraceItems(project,index,inputs,roof,foundation,platforms,false);
  const balconies = terraceBalconies(project,roof);
  if (!balconies.length) return {...ground, balconies};
  const upper = terraceItems(project,index,inputs,roof,project.services.foundation ? foundation.foundation : null,balconies,true);
  const lines = upper.lines.map(line=>({
    ...line, id:line.id.replace('terrace:', 'terrace:balcony-'),
    name:'Балконы · '+line.name.replace('террасы и крыльца','').replace('террасы','').trim(),
    source:'По геометрии балконов и расценкам террас. Опирание и крепёж к стенам требуют проверки. '+(line.source||''),
  }));
  return {...ground, balconies, balconyArea:upper.area, lines:[...ground.lines,...lines]};
}

const deckProfiles=[['MAT-028','45×145',.03915,'м³','Доска террасная'],['MAT-TERRACE-BOARD-28-145','28×145',6,'м.п.','Доска террасная']];

function stockBalance(qty,each,minimum=0){
  const count=Math.max(minimum,Math.ceil(qty/each-1e-8));
  return {count,balance:round(count*each-qty,8)};
}

// The platform and the indoor addition share the same catalogue, reserves,
// six-metre packing and labour rates. No outside posts, stairs or railings here.
function deckLineItems(project,index,inputs,platforms,extension=null){
  const deckArea=extension?(extension.deckBoard==='none'?0:extension.area):platforms.filter(p=>platformDeckEnabled(p,project.settings.terrace)).reduce((n,p)=>n+p.w*p.h,0);
  const frameArea=extension?extension.area:platforms.filter(p=>p.joistsEnabled!==false).reduce((n,p)=>n+p.w*p.h,0);
  const perimeter=extension?extension.perimeter:platforms.filter(p=>p.joistsEnabled!==false).reduce((sum,p)=>sum+2*(p.w+p.h),0);
  const deckBoard28=(extension?.deckBoard??project.settings.terrace?.deckBoard)==='28x145';
  const layouts=extension?[extension.layout]:platforms.map(platform=>platformDeckFrame(platform,deckBoard28?28:45));
  const geometricVolume=layouts.reduce((sum,layout)=>sum+layout.frameLengthMm,0)
    * PLATFORM_FRAME_BOARD_WIDTH_MM * PLATFORM_FRAME_BOARD_DEPTH_MM / 1e9 * PLATFORM_FRAME_RESERVE;
  const stringerVolume=layouts.reduce((sum,layout)=>sum+layout.stringerLengthMm,0)
    * PLATFORM_FRAME_BOARD_WIDTH_MM * PLATFORM_FRAME_BOARD_DEPTH_MM / 1e9 * PLATFORM_FRAME_RESERVE;
  const savedFrameNorm=Number(inputs.formulas.terraceFrameBoardM3PerM2);
  const frameVolume=Math.abs(savedFrameNorm-.024)>.000001
    ? perimeter*.05*.15+frameArea*savedFrameNorm : geometricVolume;
  // Same grade, section and supplier code on deck rims, joists and stair stringers.
  const allowance=Math.max(0,Number(project.settings.productionCutting.endAllowanceMm)||0)*2;
  const blanks=layouts.flatMap(layout=>[...layout.members,...layout.stringers]).map(item=>({
    ...item,material:'MAT-023',cutLength:item.length+allowance
  }));
  const mapped=packMembers(blanks,6000,Number(project.settings.productionCutting.kerfMm)||0);
  const long=blanks.filter(item=>item.cutLength>6000);
  const provisional=long.reduce((s,b)=>s+Math.ceil(b.length/Math.max(1,6000-allowance)),0);
  const budgeted=round(frameVolume,3)+round(stringerVolume,3);
  const required=Math.max(mapped.bars.length+provisional,Math.ceil((budgeted-1e-8)/.045));
  const stockExtra=Math.abs(savedFrameNorm-.024)>.000001?0:round(required*.045-budgeted,6);
  const rows=compact([
      stockExtra>0&&makeLine(index,'terrace','Доска 50×150',stockExtra,{
        key:'deck-stock-balance',catalogId:'MAT-023',unit:'м³',digits:6,exactQuantity:true,
        name:'Доска 50×150 мм · добор до '+required+' досок по 6 м для каркаса и тетив'+(long.length?' · предварительно, уточнить стыки ('+long.length+')':''),
      }),
      makeLine(index, "terrace", "Монтаж каркаса террасы", frameArea, {
        key: "frame-work",
        kind: "labor",
        unit: "м²",
      }),
      makeLine(index, "terrace", "Монтаж настила террасы", deckArea, {
        key: "deck-work",
        kind: "labor",
        unit: "м²",
      }),
      makeLine(
        index,
        "terrace",
        "Доска ест. влажн. сосна 50х150мм",
        frameVolume,
        { key: "frame-board", unit: "м³", digits: 3,
          name: Math.abs(savedFrameNorm-.024)>.000001
            ? `Каркас террасы по сохранённой норме ${savedFrameNorm} м³/м²`
            : `Рама и лаги 50×150 мм · шаг не более ${Math.max(...layouts.map(layout=>layout.joistSpacingMm),0)} мм · запас 10%` },
      ),
      makeLine(index, "terrace", "Доска ест. влажн. сосна 50х150мм", stringerVolume,
        { key: "stair-stringers", unit: "м³", digits: 3, name: `Тетивы ступеней 50×150 мм · ${layouts.reduce((sum,layout)=>sum+layout.stringers.length,0)} шт. всего · ширина >1200 мм: 3 тетивы · запас 10%` }),
      makeLine(
        index,
        "terrace",
        deckBoard28 ? "Доска террасная строганая 28×145 мм" : "Доска террасная 45×145 мм",
        deckBoard28
          ? Math.ceil(deckArea / 0.145 * inputs.formulas.terraceDeckReserve * 100) / 100
          : deckArea * PLATFORM_DECK_THICKNESS_MM / 1000 * inputs.formulas.terraceDeckReserve,
        deckBoard28
          ? { key: "deck", catalogId: "MAT-TERRACE-BOARD-28-145", unit: "м.п.", digits: 2,
            name: "Настил 28×145 мм · 145 мм рабочая ширина без зазора · запас по настройке" }
          : { key: "deck", unit: "м³", digits: 3 },
      ),
      makeLine(
        index,
        "terrace",
        "Саморезы 4.2 x 75",
        deckArea * inputs.formulas.terraceScrewKgPerM2,
        { key: "screws", unit: "кг" },
      ),
  ]);
  if(!extension)return rows;
  for(const [catalogId,profile,each,unit,title] of deckProfiles){
    const deck=rows.find(l=>l.catalogId===catalogId);
    if(!deck)continue;
    const {count,balance}=stockBalance(deck.qty,each);
    if(balance>0)rows.push(makeLine(index,'terrace',catalogId,balance,{
      key:'stock-balance-'+catalogId,catalogId,unit,exactQuantity:true,digits:8,
      name:title+' '+profile+' мм · добор до '+count+' шт. по 6 м',
    }));
  }
  return rows.map(line=>({...line,section:'sip',id:line.id.replace('terrace:', 'sip:'+extension.id+'-'),
    source:'addition-floor',estimateGroup:extension.name+(extension.deckBoard==='none'?' · лаги без настила':' · пол по лагам'),
    name:line.name.replace('каркаса и тетив','каркаса пола').replace('террасы','пристройки')}));
}

function terraceItems(project,index,inputs,roof,foundation,platforms,balcony) {
  const posts = balcony ? platforms.flatMap(p=>p.posts)
    : (roof.terraceRoofs||[]).flatMap(e=>e.result.supportLayout?.posts||[]);
  const area = platforms.reduce(
    (sum, platform) => sum + platform.w * platform.h,
    0,
  );
  const flights = platforms.flatMap(platformStairs);
  const stairs = flights.reduce((sum,f)=>sum+f.steps,0);
  const stairArea = flights.reduce((sum,f)=>sum+f.area,0);
  const perPiece = index.byId.get("LAB-044")?.unit === "шт" || project.estimateOverrides?.some(o=>o.lineId==="terrace:steps-work" && o.unit==="шт");
  return {
    area: round(area),
    lines: compact([
      ...railingEstimateLines(project,roof,balcony ? platforms.map(p=>p.railing) : undefined),
      ...(balcony ? ['100×100','150×100'].map(profile=>{
        const matching=posts.filter(p=>p.profile===profile);
        const length=matching.reduce((sum,p)=>sum+p.b[2]-p.a[2],0);
        const [width,depth]=profile.split('×').map(Number);
        return makeLine(index,'terrace',profile==='100×100'?'Брус ест.влажн. сосна 100×100 мм':'Брус мауэрлата ест.влажн. сосна 150×100 мм',
          length*width*depth/1e9, { key:'posts-'+profile, catalogId:profile==='100×100'?'MAT-017':'MAT-020',
            unit:'м³', digits:6, name:`Наружные стойки ${profile} мм · ${matching.length} шт.` });
      }) : []),
      ...['base','pile'].map(mode=>{const qty=posts.filter(p=>platformPostAnchor(p,foundation)===mode).length,id=mode==='base'?'MAT-POST-BASE-ANCHOR':'MAT-POST-PILE-ANCHOR',catalog=project.priceMat.find(r=>r.id===id);return {id:`terrace:post-anchor-${mode}`,section:'terrace',kind:'material',catalogId:id,name:mode==='base'?'Крепление столба к основанию':'Крепление столба к свае',unit:'шт',qty,price:Number(catalog?.price??(mode==='base'?4000:1500)),source:'Цена пользователя от 19.11.2026: основание 4000 ₽/шт., свая 1500 ₽/шт. Тип крепления задаётся для каждого столба; авто — по совпадению со сваей в пределах 100 мм.'};}).filter(line=>line.qty>0),
      ...deckLineItems(project,index,inputs,platforms),
      makeLine(index, "terrace", "Ступень лестницы", stairs, { key: "steps" }),
      makeLine(index, "terrace", "Изготовление лестниц", perPiece ? flights.length : stairArea, {
        key: "steps-work", catalogId:"LAB-044", kind:"labor", digits:6,
        name: perPiece ? "Изготовление лестниц (поштучно)" : "Изготовление лестниц террасы и крыльца (проекция сверху)",
        unit: perPiece ? "шт" : "м²",
      }),
    ]),
  };
}

function openingSection(project, index) {
  if (!project.services.openings) return { lines: [] };
  const lines = [];
  const products = Array.isArray(project.windowProducts) ? project.windowProducts : [];
  const floorCount = Math.max(1, Math.min(2, Number(project.meta?.floors) || 1));
  const openings = [project.plan, ...(project.upperFloors || []).slice(0, floorCount - 1)]
    .flatMap((plan, floorIndex) =>
      (plan.openings || []).map((opening) => ({ ...opening, floor: floorIndex + 1 })),
    );
  const actualOpeningIds = new Set(openings.filter(opening=>opening.type==='window').map(opening=>opening.id));
  const includedWindowIds=new Set(openings.filter(o=>o.type==='window'&&o.includeInEstimate!==false&&o.include!==false).map(o=>o.id));
  const configuredOpeningIds = new Set(products.map(product=>product.openingId).filter(id=>actualOpeningIds.has(id)));
  openings
    .filter((opening) => opening.includeInEstimate !== false)
    .forEach((opening, openingIndex) => {
      // Keep original indexes for saved overrides of the remaining openings.
      if (isInteriorDoor(opening) || !openingSupplyEnabled(project.services,opening.type)) return;
      if (opening.type === 'window' && configuredOpeningIds.has(opening.id)) return;
      const width = Math.round((opening.width || 0.8) * 1000);
      const height = Math.round((opening.height || 2) * 1000);
      const area = round((Number(opening.width) || 0.8) * (Number(opening.height) || 2), 3);
      const garage = opening.type === "door" && opening.doorType === "garage";
      const panoramic = opening.type === "window" && opening.windowType === "panoramic";
      const rollerShutter = garage && opening.garageDoorType === "roller-shutter";
      const thermalBreak = opening.type === "door" && !garage && opening.doorType !== "interior" && opening.entranceDoorType === "thermal-break";
      const type =
        opening.type === "window"
          ? panoramic ? "Панорамное / витражное остекление" : "Окно ПВХ"
          : garage
            ? rollerShutter ? "Роллетные гаражные ворота" : "Ворота гаражные секционные тёплые"
            : opening.doorType === "interior"
              ? "Комплект межкомнатной двери"
              : thermalBreak ? "Дверь входная с терморазрывом" : "Дверь входная";
      const catalogId = opening.type === "window"
        ? panoramic ? "MAT-241" : "MAT-240"
        : garage
          ? rollerShutter ? "MAT-243" : "MAT-242"
          : thermalBreak ? "MAT-244" : undefined;
      const item = catalogId
        ? index.byId.get(catalogId)
        : findCatalog(index, `${type} ${width}`) || findCatalog(index, type);
      const pricedByArea = opening.type === "window" || garage;
      const openingStart = lines.length;
      const gateLines = garage && gateEstimateLines(project, opening, openingIndex);
      if (gateLines) lines.push(...gateLines);
      else lines.push(
        makeLine(
          index,
          "openings",
          item?.name || `${type} ${width}×${height}`,
          pricedByArea ? area : 1,
          {
            key: `opening-${openingIndex}`,
            catalogId,
            name: `${type} ${width}×${height} мм · ${area} м²`,
            unit: pricedByArea ? "м2" : "шт",
            exactQuantity: pricedByArea,
            priceMultiplier: 1,
          },
        ),
      );
      if(panoramic){
        const estimate=supplierAreaEstimate(createWindowFromDesign({id:'plan-panorama',label:'Панорама',widthMm:width,heightMm:height,sections:['fixed']}));
        if(estimate&&area>0){const line=lines[lines.length-1];line.price=round(estimate.unitRub/area,2);line.source=estimate.source;line.priceEstimated=true;}
      }
      const workCatalogId = garage ? "LAB-110" : opening.type === "window"
        ? "LAB-140"
        : thermalBreak
          ? "LAB-141"
          : undefined;
      const work = opening.type === "window"
        ? "Монтаж окна по фактической площади"
        : garage
          ? "Монтаж гаражных ворот"
          : opening.doorType === "interior"
            ? "Установка межкомнатной двери"
            : thermalBreak ? "Монтаж входной двери с терморазрывом" : "Монтаж двери";
      lines.push(opening.type==='window'?referenceWindowInstallation(project,{key:`work-${openingIndex}`,areaM2:area}):makeLine(index,"openings",work,1,{key:`work-${openingIndex}`,kind:"labor",catalogId:workCatalogId,priceMultiplier:1}));
      if(opening.type==='window'){
        const [product,installation]=lines.slice(openingStart);
        if(product)Object.assign(product,{openingId:opening.id,windowRole:'product'});
        if(installation)Object.assign(installation,{openingId:opening.id,windowRole:'installation'});
      }
      if (!garage)
        lines.push(
          makeLine(
            index,
            "openings",
            "Комплект крепежа для монтажа окна / двери",
            1,
            { key: `fastener-${openingIndex}`, unit: "компл" },
          ),
          makeLine(index, 'openings', 'MAT-OPENING-FOAM', 1, {
            catalogId: 'MAT-OPENING-FOAM', key: `foam-${openingIndex}`,
            source: 'Сметный запас: 1 баллон на проём; количество уточняется по монтажному зазору и редактируется в ведомости',
          }),
        );
    });
  const estimatedLinks = new Set();
  for (const product of products) {
    if (!openingSupplyEnabled(project.services,'window')) continue;
    if (!includeWindowProductInEstimate(product, actualOpeningIds.size>0)) continue;
    if (product.openingId && !includedWindowIds.has(product.openingId)) continue;
    if (product.openingId && estimatedLinks.has(product.openingId)) continue;
    if (product.openingId) estimatedLinks.add(product.openingId);
    const quantity = Number(product.quantity) || 0;
    if (quantity <= 0) continue;
    const price = windowPrice(product,project.windowTariffs,project.priceMat);
    const area = windowGeometry(product).areaM2;
    lines.push({
      id:`openings:window-product-${product.id}`, section:'openings',openingId:product.openingId,windowRole:'product',
      catalogId:price.catalogId||'MAT-240', name:`${glazingName(product)}${price.warning?' (ориентир, другое число створок)':''} · ${Math.round(Number(product.widthMm||product.baseWidthMm))}×${Math.round(Number(product.heightMm||Math.max(product.leftHeightMm||0,product.rightHeightMm||0)))} мм · ${area.toFixed(3)} м²`,
      unit:'шт',qty:quantity,price:price.unitRub??0,kind:'material',
      source:price.source||price.label,estimateGroup:'Оконные изделия по конфигуратору',...(price.estimated?{priceEstimated:true}:{}),
      ...(price.unitRub==null?{pricePending:true}:{}),
    });
    // A valid explicit installation replaces the reference row, never adds it twice.
    const installation=explicitWindowInstallation(product);
    if(!installation){
      const line=referenceWindowInstallation(project,{key:`window-installation-${product.id}`,areaM2:area,quantity,mark:product.mark||'',glazing:glazingKind(product)});
      if(line)lines.push({...line,openingId:product.openingId,windowRole:'installation'});
    }
    // Accessories and confirmed manual installation remain project-specific.
    for (const option of product.extraLines||[]) {
      if (!option?.enabled || option.priceRub==null || option.priceRub==='' || !(Number(option.priceRub)>=0) || !option.name || !option.source?.trim()) continue;
      lines.push({id:`openings:window-${product.id}-${option.id}`,section:'openings',...(installation===option?{openingId:product.openingId,windowRole:'installation'}:{}),name:option.name,unit:option.unit||'шт',qty:Number(option.quantity)||1,price:Number(option.priceRub),kind:option.kind==='labor'?'labor':'material',source:option.source||'Тариф проекта для окон',estimateGroup:'Дополнительная комплектация окон'});
    }
  }
  return { lines: compact(lines) };
}

function engineeringSection(project, index, inputs, metrics) {
  const assemblyLine = item => makeLine(index, 'engineering', item.catalogId, item.qty, {
    key: item.key, catalogId: item.catalogId, estimateGroup: item.group, source: 'engineering-assembly', name:item.name,
  });
  if (project.settings.engineering?.assemblyVersion === 1) {
    const calculation = calculateEngineering(project, inputs, metrics);
    return {
      calculation,
      lines: compact(calculation.lines.map(assemblyLine)),
    };
  }
  const s = inputs.engineering;
  const lines = [];
  if (project.services.engineeringElectric) {
    lines.push(
      makeLine(
        index,
        "engineering",
        "Кабель ВВГнг-LS 3×1,5",
        s.cableRoute * 0.45,
        { key: "cable-light", unit: "м" },
      ),
    );
    lines.push(
      makeLine(
        index,
        "engineering",
        "Кабель ВВГнг-LS 3×2,5",
        s.cableRoute * 0.55,
        { key: "cable-power", unit: "м" },
      ),
    );
    lines.push(
      makeLine(
        index,
        "engineering",
        "Монтаж электрической точки",
        s.electricPoints,
        { key: "electric-work", kind: "labor", unit: "точка" },
      ),
    );
  }
  if (project.services.engineeringPlumbing) {
    if (project.settings.engineering?.waterSource === 'borehole') lines.push(assemblyLine(BOREHOLE));
    lines.push(
      makeLine(index, "engineering", "Труба полипропиленовая", s.waterPipe, {
        key: "water-pipe",
        unit: "м",
      }),
    );
    lines.push(
      makeLine(
        index,
        "engineering",
        "Монтаж точки водоснабжения",
        s.waterPoints,
        { key: "water-work", kind: "labor", unit: "точка" },
      ),
    );
  }
  if (project.services.engineeringSewerage) {
    lines.push(
      makeLine(
        index,
        "engineering",
        "Труба канализационная 110",
        s.sewerLength,
        { key: "sewer-pipe", unit: "м" },
      ),
    );
    lines.push(
      makeLine(
        index,
        "engineering",
        "Монтаж внутренней канализации",
        s.sewerPoints,
        { key: "sewer-work", kind: "labor", unit: "точка" },
      ),
    );
  }
  if (project.services.engineeringVentilation) {
    lines.push(
      makeLine(index, "engineering", "Воздуховод", s.ventDuct, {
        key: "vent-duct",
        unit: "м",
      }),
    );
    lines.push(
      makeLine(
        index,
        "engineering",
        "Монтаж вентиляционной решётки",
        s.ventGrilles,
        { key: "vent-work", catalogId: 'LAB-106', kind: "labor", unit: "шт", estimateGroup: 'Вентиляция' },
      ),
      makeLine(index, 'engineering', 'LAB-103', s.ventDuct, {
        key: 'vent-duct-work', catalogId: 'LAB-103', kind: 'labor', estimateGroup: 'Вентиляция',
      }),
    );
  }
  return { lines: compact(lines), calculation: { mode: 'legacy', settings: project.settings.engineering, warnings: [] } };
}

function finishSections(project, index, inputs, metrics) {
  const internal = project.services.doors !== false ? inputs.internal : {...inputs.internal,doors:0};
  const external = inputs.external;
  const layers=partitionLayers(project,metrics);
  const internalCalculation = calculateInternal(project, metrics, {...inputs,internal},layers);
  internalCalculation.layers=layers;
  const internalLines = project.services.internalFinish && internalCalculation.mode === 'rooms'
    ? compact(internalCalculation.lines.map(item => makeLine(index, 'internal', item.description, item.qty, {
        key: item.key,
        catalogId: item.catalogId,
        estimateGroup: item.group,
        source: 'internal-room-assembly',
        name: item.name,
        projectPrice: item.projectPrice,
        priceMultiplier: item.priceMultiplier,
      })))
    : project.services.internalFinish
    ? compact([
        makeLine(
          index,
          "internal",
          "Монтаж имитации бруса внутри",
          internal.wallArea,
          { key: "wall-work", kind: "labor", unit: "м²" },
        ),
        makeLine(
          index,
          "internal",
          "Имитация бруса",
          internal.wallArea * 0.016,
          { key: "wall-material", unit: "м³" },
        ),
        makeLine(index, "internal", "Ламинат", internal.laminateArea * 1.05, {
          key: "laminate",
          unit: "м²",
        }),
        makeLine(index, "internal", "Укладка ламината", internal.laminateArea, {
          key: "laminate-work",
          kind: "labor",
          unit: "м²",
        }),
        makeLine(index, "internal", "Плитка", internal.tileArea * 1.07, {
          key: "tile",
          unit: "м²",
        }),
        makeLine(index, "internal", "Монтаж керамогранита и плитки", internal.tileArea, {
          key: "tile-work",
          kind: "labor",
          unit: "м²",
        }),
        makeLine(
          index,
          "internal",
          "Комплект межкомнатной двери",
          internal.doors,
          { key: "doors", unit: "шт" },
        ),
        makeLine(index, "internal", "Установка межкомнатной двери с добором", internal.doors, {
          key: "doors-work", kind: "labor", unit: "шт",
        }),
        makeLine(index, "internal", "Комплект крепежа для монтажа окна / двери", internal.doors, {
          key: "doors-fasteners", unit: "компл",
        }),
        makeLine(index, 'internal', 'MAT-OPENING-FOAM', Math.ceil(internal.doors), {
          key: 'doors-foam', catalogId: 'MAT-OPENING-FOAM',
          source: 'Сметный запас: 1 баллон на дверь; уточняется в ведомости',
        }),
        ...doorThresholdLines(project.settings.internal,internal.doors).map(row=>
          makeLine(index,'internal',row.description,row.qty,{key:row.key,catalogId:row.catalogId,estimateGroup:row.group})),
      ])
    : [];
  const externalLines = project.services.externalFinish
    ? compact([
        makeLine(
          index,
          "external",
          "Монтаж обрешётки фасада",
          external.facadeArea,
          { key: "facade-work", kind: "labor", unit: "м²" },
        ),
        makeLine(
          index,
          "external",
          "Ветро-влагозащита",
          Math.ceil(external.windArea / 70),
          { key: "wind", unit: "рулон" },
        ),
        makeLine(
          index,
          "external",
          "Утеплитель 50мм",
          external.insulationArea * 0.05,
          { key: "insulation", unit: "м³" },
        ),
        makeLine(
          index,
          "external",
          project.settings.external?.legacyMetalType === 'metal-st15' ? "Профлист ST15 окрашенный" : "Профлист С-21 окрашенный",
          external.metalArea,
          { key: "metal", unit: "м²", catalogId: project.settings.external?.legacyMetalType === 'metal-st15' ? 'MAT-245' : 'MAT-041' },
        ),
        makeLine(
          index,
          "external",
          "Саморезы кровельные",
          Math.ceil(external.metalArea * 8),
          { key: "screws", unit: "шт" },
        ),
      ])
    : [];
  return { internalLines, externalLines, internalCalculation };
}

function deliverySection(project, index, inputs) {
  if (!project.services.delivery) return { lines: [] };
  const d = normalizeDelivery(project.settings.delivery);
  const service=(key,qty=1)=>{
    const item=deliveryItems[key];
    const row=makeLine(index,'delivery',item.label,qty,{key,catalogId:item.id});
    const rate=d[item.key];
    return rate==null?row:{...row,price:rate,projectOverride:true,pricePending:rate<=0};
  };
  const extras=d.cabinMode==='off'?[]:[service('cabin'),service('cabinTrip')];
  if(d.wasteEnabled)extras.push(service('waste',d.wasteCount));
  if(d.allIn)return {lines:[service('total'),...extras]};
  return {
    lines: compact([
      makeLine(
        index,
        "delivery",
        "Доставка — базовая стоимость рейса",
        d.trips,
        { key: "base", unit: "рейс", price: d.baseTrip },
      ),
      makeLine(
        index,
        "delivery",
        "Доставка — стоимость 1 км",
        d.distance * d.trips,
        { key: "distance", unit: "км", price: d.perKm },
      ),
      makeLine(
        index,
        "delivery",
        "Погрузка/разгрузка материала",
        inputs.delivery.cargoVolume,
        { key: "unload", unit: "м³", price: d.unloadingPerM3 },
      ),
      ...extras,
    ]),
  };
}

export function calculateProject(project, { nodeTypeRules = {}, stockCandidate = false } = {}) {
  if(project.settings.sip.panelStockMode==='mixed'&&!stockCandidate){
    const candidates=[2.5,2.8].map(length=>calculateProject({...project,settings:{...project.settings,formulas:{...project.settings.formulas,panelLength:length,panelArea:length*(Number(project.settings.formulas.panelWidth)||1.25)}}},{nodeTypeRules,stockCandidate:true}));
    candidates.sort((a,b)=>Number(b.sip.stockSelection?.status==='calculated')-Number(a.sip.stockSelection?.status==='calculated')||a.totals.total-b.totals.total);
    candidates[0].sip.stockSelection.baseLength=candidates[0].inputs.formulas.panelLength;
    return candidates[0];
  }
  const metrics = calculateBuildingMetrics(project);
  const inputs = deriveLinkedInputs(project, metrics);
  const roofSettings = project.settings.roof;
  const roofDesign = project.settings.productionCutting?.roofDesign;
  const footprintPlan=metrics.floorPlans.at(-1).plan;
  const footprint = sharedRoofFootprint(project.services.terrace?footprintPlan:{...footprintPlan,platforms:[]}, {
    enabled: metrics.floorCount === 1 && ['gable', 'hip'].includes(roofSettings.shape) &&
      !roofDesign?.manualFaces?.length && !(roofSettings.shape === 'hip' && roofDesign?.hipGeometry?.mode === 'contour'),
  });
  if (footprint.included.length && inputs.links.roofRidgeFromPlan) {
    inputs.roof.ridgeLength = resolveRoofAxes({ house: { points: footprint.points } }, roofSettings).ridgeBaseLength + inputs.formulas.roofRidgeExtra;
  }
  const index = catalogIndex(project);
  index.panelLength=inputs.formulas.panelLength;
  const foundation = foundationSection(project, index, inputs);
  foundation.foundation.insideSlab=calculateInsideSlab(project,foundation.foundation);
  foundation.lines.push(...insideSlabLines(index,foundation.foundation.insideSlab));
  const roof = roofSection(project, metrics, index, inputs, footprint);
  roof.windowHeaders = calculatedWindowHeaders(project, roof);
  const topFloor = metrics.floorPlans.at(-1);
  if (topFloor.plan.floorType === 'attic' && !hasHorizontalCeiling(topFloor.plan)) {
    const contour = houseContourPoints(topFloor.plan);
    const rectangular = isAxisAlignedRectangleContour(contour);
    const simple = ['gable', 'flat'].includes(roof.mainRoofShape) && rectangular;
    metrics.atticRoofFinishArea = simple && project.services.roof
      ? round(topFloor.metrics.floorArea * roof.geometry.slopeCoefficient, 3) : null;
    metrics.atticGableFinishArea = simple && project.services.roof ? roof.mainGableArea || 0 : 0;
    if (inputs.links.internalFinishFromPlan) {
      inputs.internal.ceilingArea = metrics.atticRoofFinishArea || 0;
      inputs.internal.wallArea += metrics.atticGableFinishArea;
    }
  }
  // One roof plane model supplies both purchasing and the production partition tops.
  const contour=houseContourPoints(topFloor.plan).map(point=>[point.x*1000,point.y*1000]);
  const xs=contour.map(point=>point[0]),ys=contour.map(point=>point[1]);
  const bounds={x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
  const fitCalculation={metrics,roof};
  const fitAssembly={floors:metrics.floorPlans.map(item=>({contour:houseContourPoints(item.plan).map(p=>[p.x*1000,p.y*1000])})),bounds,axis:roof.ridgeAxis||'x'};
  const fitModel=roofProject(project,fitCalculation,fitAssembly);
  const fitContext={model:fitModel,calculation:fitCalculation,bounds,floorCount:metrics.floorCount};
  Object.defineProperty(metrics,'partitionFitContext',{value:fitContext});
  // Avoid a cyclic metrics object in saved reports and Worker messages.
  fitContext.calculation={roof,metrics:{ceilingArea:metrics.ceilingArea}};
  metrics.partitionFits={};
  if(project.services.partitions&&topFloor.plan.floorType!=='attic'){
    let delta=0,grossArea=0,topLength=0,changed=false;
    for(const [a,b] of partitionSegments(topFloor.plan)){
      const A=[a.x*1000,a.y*1000],B=[b.x*1000,b.y*1000],width=Math.hypot(B[0]-A[0],B[1]-A[1]),height=partitionHeight(topFloor.plan)*1000;
      const profile=partitionTopFit(project,topFloor.plan,topFloor.floor,fitContext,A,B,height);
      const area=profile?partitionProfileArea(profile):width*height/1e6;
      grossArea+=area;topLength+=profile?partitionProfileTopLength(profile):width/1000;
      if(profile){delta+=area-width*height/1e6;changed=true;}
    }
    if(changed){
      const key=topFloor.floor===1?'firstFloorPartitionNetArea':'secondFloorPartitionNetArea';
      metrics[key]=Math.max(0,metrics[key]+delta);metrics.partitionNetArea=Math.max(0,metrics.partitionNetArea+delta);
      topFloor.metrics.partitionNetArea=Math.max(0,topFloor.metrics.partitionNetArea+delta);
      metrics.partitionFits[topFloor.floor]={grossArea,topLength};
      if(inputs.links.internalFinishFromPlan)inputs.internal.wallArea+=delta*2;
    }
  }
  const layout=project.settings.productionCutting?.supportLayout;
  if(layout?.ceiling&&layout.ceilingHeaders!==false&&project.services.sipCeiling&&project.services.sipWalls&&project.services.roof){
    try{
      const axes=calculateProductionCutting(project,{metrics,inputs,foundation:foundation.foundation,roof},{ceilingAxesOnly:true});
      if(axes.length)roof.windowHeaders=calculatedWindowHeaders(project,roof,axes);
    }catch(error){
      roof.windowHeaders.issues.push({message:'Не удалось проверить перемычки под потолком. '+error.message});
    }
  }
  const sip = sipSection(project, metrics, index, inputs, roof);
  const terrace = terraceSection(project, index, inputs, roof, foundation);
  const openings = openingSection(project, index);
  const engineering = engineeringSection(project, index, inputs, metrics);
  let ends=[], envelope;
  if(roof.gableFinish==='facade'||(project.services.externalFinish && project.settings.external.assemblyVersion!==0 && project.settings.external.trimAuto && project.settings.external.trimsEnabled && roof.mainRoofShape==='gable' && inputs.links.externalFinishFromPlan)){
    try {
      const report=calculateProductionCutting(project,{metrics,inputs,foundation:foundation.foundation,sip,roof,terrace},{envelopeOnly:true});
      envelope={report,...envelopeGeometry(report,project)};
      if(roof.gableFinish==='facade')ends=envelope.links
        .filter(l=>l.wall?.exterior || (!l.stale && l.gable.gableAnchor?.exterior))
        .map(({gable,wall})=>({id:gable.id,wallId:wall?.id,area:shapeArea(facadeCladdingShape(gable))/1e6}));
    } catch (error) {
      // Invalid cutting settings must not prevent opening and repairing the project.
      roof.gableFinishWarning='Не удалось рассчитать отделку фронтонов. Проверьте раскрой. '+error.message;
    }
  }
  if (roof.gableFinish === 'facade') {
    // Tiered ends may not have an automatic wall link. Keep manual areas and exclude the inner step.
    if (roof.tieredGables) {
      const linked = new Map(ends.map(end => [end.id, end]));
      ends = roof.tieredGables.zones.flatMap(zone => {
        const id = `ФР-${zone.key}`;
        if (zone.internal || !zone.area || project.settings.productionCutting.excludedGables?.includes(id)) return [];
        return [linked.get(id) || { id, area: zone.area }];
      });
    }
    // Shared roofs already have their exterior ends in the cutting envelope.
    for (const { platform, result } of roof.terraceRoofs) {
      if (result.netArea > 0 && result.gableArea > 0 && platform.roof?.mode !== 'shared') {
        ends.push({ id: `platform-${platform.id}-gable`, area: result.gableArea });
      }
    }
  }
  let exterior = calculateExterior(project, metrics, roof, inputs.external,ends);
  // Legacy manual totals already describe the complete facade. Only extend linked quantities.
  if (project.settings.external.assemblyVersion === 0 && inputs.links.externalFinishFromPlan && exterior.gableArea > 0) {
    for (const key of ['facadeArea', 'windArea', 'metalArea', 'insulationArea']) {
      inputs.external[key] += exterior.gableArea;
    }
  }
  const finishes = finishSections(project, index, inputs, metrics);
  const layers=finishes.internalCalculation.layers;
  for(const item of layers.lines){
    const row=makeLine(index,item.section,item.description||item.catalogId,item.qty,{
      catalogId:item.catalogId,key:item.key,name:item.name,estimateGroup:item.group,
      source:item.stock?'partition-stock':'partition-layer',digits:6,exactQuantity:true
    });
    if(row)(item.section==='sip'?sip.lines:finishes.internalLines).push(row);
  }
  for(const id of new Set(layers.boards.map(b=>b.catalog))){
    const items=layers.boards.filter(b=>b.catalog===id);
    const stock=packMembers(items,6000,Number(project.settings.productionCutting.kerfMm)||0);
    const count=stock.bars.length+items.filter(b=>b.cutLength>6000).reduce((n,b)=>n+Math.ceil(b.cutLength/6000),0);
    const profile=items[0].profile,[w,h]=profile.split('×').map(Number);
    if(stock.unplaced.length)layers.warnings.push('Обрешётка · согласуйте стыки длиннее 6 м');
    finishes.internalLines.push(makeLine(index,'internal',id,count*w*h*6/1e6,{catalogId:id,key:'wall-stock-'+id,
      digits:6,exactQuantity:true,estimateGroup:'Обрешётка перегородок',source:'partition-layer',
      name:'Брусок '+profile+' мм · '+count+' шт × 6 м'}));
  }
  if(envelope && exterior.settings.assemblyVersion !== 0 && exterior.settings.trimAuto && exterior.settings.trimsEnabled && exterior.area>0){
    // Use the pre-reserve dimensions of distinct physical runs. Reapply the
    // normal pack sizes, project waste and labour rates only once.
    const {report,placements,beams,links}=envelope;
    report.visualEstimate={exterior,lines:[...exterior.lines,...roof.lines]};
    const runs=finishScene(report,project,placements,{beams,links}).filter(item=>item.layer==='facadeTrim'&&item.length>0);
    const sumRuns=suffix=>{
      const unique=new Map(runs.filter(item=>item.estimateIds.some(id=>id.endsWith(suffix)))
        .map(item=>[item.detailKey||item.id,item.length]));
      return [...unique.values()].reduce((sum,length)=>sum+length,0)/1000;
    };
    const outerCornerLength=sumRuns('-corners'),finishLength=sumRuns('-finishLength');
    const measured={};
    if(outerCornerLength>0)measured.outerCornerLength=outerCornerLength;
    if(finishLength>0 && exterior.gableArea>0)measured.finishLength=finishLength;
    if(Object.keys(measured).length)exterior=calculateExterior(project,metrics,roof,inputs.external,ends,measured);
  }
  if (project.settings.external.assemblyVersion !== 0) {
    finishes.externalLines = exterior.lines;
    Object.assign(inputs.external, {
      facadeArea: exterior.area,
      windArea: exterior.settings.windEnabled ? exterior.area : 0,
      insulationArea: exterior.settings.insulationEnabled ? exterior.area : 0,
      metalArea: exterior.areas.metal,
      woodArea: exterior.areas.wood,
      soffitArea: exterior.soffitArea,
    });
  } else {
    // A new plinth must not silently switch a saved legacy facade to the new assembly.
    finishes.externalLines.push(...exterior.lines.filter(line => line.id.startsWith('external:plinth-')));
  }
  // Pool equal stock only inside its catalog identity and section. Keep the
  // geometric quantity on its source row so the last offcut is not paid twice.
  let minimum=new Map();
  if(roof.lines.some(l=>l.id==='roof:mauerlat-timber'||['MAT-025','MAT-020'].includes(l.catalogId))){
    try{
      minimum=roofStockMinimum(project,{metrics,inputs,foundation:foundation.foundation,sip,roof,terrace},envelope?.report.assembly);
    }catch(error){
      roof.stockWarning='Сверка с раскроем недоступна · '+error.message;
    }
  }
  for(const [section,rows,part] of [['roof',roof.lines,''],['terrace',terrace.lines,''],['terrace',terrace.lines,'balcony-']]){
    const profiles=section==='roof'?[['MAT-020','150×100',.09,'м³','Брус'],['MAT-018','100×150',.09,'м³','Мауэрлат'],['MAT-023','50×150',.045,'м³','Мауэрлат'],['MAT-025','25×100',.015,'м³','Обрешётка']]:
      [['MAT-020','150×100',.09,'м³','Брус'],...deckProfiles];
    for(const [catalogId,profile,each,unit,title] of profiles){
      const group=rows.filter(l=>l.catalogId===catalogId&&l.unit.replace('3','³')===unit&&l.id.startsWith('terrace:balcony-')===!!part
        &&(title!=='Мауэрлат'||l.id==='roof:mauerlat-timber'));
      if(!group.length)continue;
      const qty=group.reduce((n,l)=>n+l.qty,0);
      const layout=section==='roof'?minimum.get(catalogId):null;
      const {count,balance}=stockBalance(qty,each,layout?.count||0);
      if(balance>0)rows.push(makeLine(index,section,catalogId,balance,{
        key:part+'stock-balance-'+catalogId,catalogId,unit,exactQuantity:true,digits:8,
        name:(part?'Балконы · ':'')+title+' '+profile+' мм · добор до '+count+' шт. по 6 м'+(layout?.pending?' · предварительно, уточнить стыки ('+layout.pending+')':''),
      }));
    }
  }
  if(project.settings.productionCutting?.rafterExtensions){
    const config=normalizeProductionCutting(project.settings.productionCutting);
    const assembly=calculateAssemblyPlan(project,{metrics,inputs,foundation:foundation.foundation,sip,roof,terrace},config);
    const tails=priceTails(assembly,config,project.priceMat||[]);
    const timber=roof.lines.find(l=>l.id==='roof:rafters');
    if(!tails.applied||!timber)roof.extensionWarning=tails.error||'Уточните состав стропильной системы.';
    else {
      const system=roof.rafterStructure.system;
      const reserve=system==='truss'?inputs.formulas.trussRafterReserve:system==='hanging'?inputs.formulas.hangingRafterReserve:inputs.formulas.layeredRafterReserve;
      const oldCount=roof.rafterBoardCount;
      // Replace the removed tail length only. Keep the existing reserve and
      // ridge, and never buy fewer 6 m boards than the actual main cuts need.
      const required=roof.rafterRequiredLength-tails.removed/1000*reserve;
      const packed=tails.mainStock;
      const count=Math.max(Math.ceil(required/6),packed.bars.length+packed.unplaced.length*2);
      timber.qty=round(timber.qty*count/oldCount,6);
      timber.exactQuantity=true;
      timber.name=timber.name.replace(oldCount+' шт × 6 м',count+' шт × 6 м');
      Object.assign(roof,{rafterLegLength:round(roof.rafterLegLength-tails.removed/1000,3),rafterRequiredLength:round(required,3),rafterBoardCount:count,rafterPurchaseLength:count*6});
      roof.lines.push(makeLine(index,'roof',tails.board.id,tails.volume,{key:'rafter-tails',catalogId:tails.board.id,unit:'м³',
        name:'Кобылки '+tails.profile+' мм · '+tails.pairs.length+' шт · '+tails.boardCount+' досок × 6 м',digits:6,exactQuantity:true}),
        makeLine(index,'roof',tails.fastener.id,tails.fastenerUnits,{key:'tail-fasteners',catalogId:tails.fastener.id,
        name:tails.fastener.name+' · крепление кобылок · '+tails.fastenerCount+' шт',digits:6,exactQuantity:true}));
    }
  }
  if(project.settings.productionCutting?.openingPortal){
    const config=normalizeProductionCutting(project.settings.productionCutting);
    const assembly=calculateAssemblyPlan(project,{metrics,inputs,foundation:foundation.foundation,sip,roof,terrace},config);
    if(assembly.portalError)roof.portalError=assembly.portalError;
    const stock=portalStock(assembly,config);
    if(stock.unplaced.length||stock.bars.some(b=>!['50×150','50×200'].includes(b.profile)))
      roof.portalError='Сверьте ручные изменения усиления. За пределами 6 м или при нестандартном сечении цену нужно задать отдельно.';
    for(const [type,profile,catalogId,volume] of [['post','50×150','MAT-023',.045],['beam','50×200','MAT-024',.06]]){
      const count=stock.bars.filter(b=>b.profile===profile).length;
      if(!count)continue;
      const line=makeLine(index,'roof',catalogId,count*volume,{
        key:'portal-b-'+type,catalogId,unit:'м³',digits:6,exactQuantity:true,estimateGroup:'Усиление прохода Б',
        name:'Доска '+profile+' мм · усиление прохода Б · '+(type==='beam'?'балка':'стойки')+' · '+count+' шт × 6 м · предварительно',
        source:'Раскрой усиления по 6 м с пропилом и припусками. Сборка входит в монтаж каркаса. Узел требует расчёта конструктора.'
      });
      if(!line.price)line.pricePending=true;
      roof.lines.push(line);
    }
  }
  const delivery = deliverySection(project, index, inputs);
  const sourceSections = [
    {
      key: "foundation",
      title: foundation.foundation.bindingOnly ? "Обвязка по готовым опорам · без свай" : project.services.foundation ? (project.settings.piles?.pileType==='slab' ? 'Фундаментная плита и основание' : project.settings.piles?.pileType==='concreteBlock' ? 'Фундамент на бетонных блоках и обвязка' : project.settings.piles?.pileType==='reinforcedConcrete' ? "Фундамент на железобетонных забивных сваях и обвязка" : "Свайно-винтовой фундамент и обвязка") : "Обвязка по готовому бетонному основанию",
      lines: foundation.lines,
    },
    { key: "sip", title: "СИП-конструкции и перегородки", lines: sip.lines },
    { key: "roof", title: "Кровля и фронтоны", lines: roof.lines },
    { key: "terrace", title: terrace.balconies.length ? "Террасы, крыльцо и балконы" : "Терраса и крыльцо", lines: terrace.lines },
    { key: "openings", title: "Окна и двери", lines: openings.lines },
    {
      key: "engineering",
      title: "Инженерные системы",
      lines: engineering.lines,
    },
    {
      key: "internal",
      title: "Внутренняя отделка",
      lines: finishes.internalLines,
    },
    {
      key: "external",
      title: "Наружная отделка",
      lines: finishes.externalLines,
    },
    { key: "delivery", title: "Доставка и логистика", lines: delivery.lines },
    { key: SIP_ORDER_SECTION, title: SIP_ORDER_TITLE, lines: sipPanelOrderLines(project) },
  ];
  const applyEdits=()=>applyProjectEstimateEdits(project, sourceSections,roof.rafterStructure?.system,roof.windowHeaders);
  let edited=applyEdits();
  // Price shortages once, after per-section stock minimums and before treatment.
  // A project edit/removal must not silently reappear as a different material.
  let commonStock;
  try {
    const baseLines=edited.flatMap(section=>section.lines);
    commonStock=calculateProductionCutting(project,{metrics,inputs,foundation:foundation.foundation,
      sip,roof,terrace,internal:finishes.internalCalculation,lines:baseLines},{sharedStockOnly:true});
    const overrides=new Map((project.estimateOverrides||[]).map(o=>[o.lineId,o]));
    const protectedIds=new Set();
    for(const s of sourceSections)for(const l of s.lines){
      const o=overrides.get(l.id);
      if(o&&(!o.catalogId||o.catalogId===l.catalogId)&&(o.excluded||o.qty!=null||o.unit!=null||o.kind!=null))protectedIds.add(l.catalogId);
    }
    let changed=false;
    for(const g of commonStock.groups){
      if(!g.deficit)continue;
      const {catalogId,section}=g;
      const key='common-stock-'+catalogId;
      if(protectedIds.has(catalogId)){
        commonStock.warnings.push(catalogId+' · ручное количество сохранено. По карте недостаёт '+g.deficit+' '+g.unit);
        continue;
      }
      const target=sourceSections.find(s=>s.key===section);
      const line=makeLine(index,section,catalogId,g.deficit,{
        catalogId,key,unit:g.unit,digits:9,exactQuantity:true,source:'common-stock',
        estimateGroup:'Пиломатериалы по раскрою',
        name:(index.byId.get(catalogId)?.name||g.name)+' · дополнительно по раскрою, 6 м',
      });
      if(!target||!line?.catalogId||!(line.price>0)){
        commonStock.warnings.push(catalogId+' · для добора требуется цена в прайсе.');continue;
      }
      target.lines=[...target.lines,line];changed=true;
    }
    if(changed)edited=applyEdits();
    const finalLines=edited.flatMap(section=>section.lines);
    for(const g of commonStock.groups){
      const line=finalLines.find(l=>l.source==='common-stock'&&l.catalogId===g.catalogId);
      g.additional=Number(line?.qty)||0;
      g.amount=g.additional*(Number(line?.price)||0);
      g.missing=Math.max(0,Number((g.deficit-g.additional).toFixed(9)));
      if(g.missing&&!protectedIds.has(g.catalogId))commonStock.warnings.push(g.catalogId+' · добор не покрывает потребность. Проверьте изменения сметы.');
    }
  }catch(error){
    // Keep incomplete plans editable. Never present the original price as verified.
    commonStock={groups:[],error:error.message,warnings:['Общий раскрой не рассчитан. '+error.message]};
  }
  // A legacy extra metre can be removed only if a second, independent
  // assembly agrees on both end rafters. Never mutate the saved project.
  const audit=commonStock?.ridgeAudit;
  if(audit?.correctable&&commonStock.ridgeEndsConfirmed&&Number(project.settings.formulas.roofRidgeExtra)===1&&
      !project.settings.roof.keepRidgeExtra&&!roofDesign?.enabled){
    const candidate={...project,settings:{...project.settings,formulas:{...project.settings.formulas,roofRidgeExtra:0}}};
    const next=calculateProject(candidate,{nodeTypeRules,stockCandidate});
    const check=next.commonStock?.ridgeAudit;
    if(check?.delta===0&&next.commonStock.ridgeEndsConfirmed&&check.measured===audit.measured){
      next.roof.ridgeAdjustment={previous:audit.planned,current:check.measured};
      return next;
    }
  }
  if(project.settings.sip.timberTreatment){
    const treatment=makeLine(index,"sip","Огнебиозащита",timberTreatmentVolume(edited),{
      catalogId:"ENG-LAB-TIMBER-TREATMENT",key:"timber-treatment",kind:"labor",unit:"м³",digits:3,
    });
    if(treatment){
      const group=sourceSections.find(s=>s.key==="sip");
      group.lines=[...group.lines,treatment];
      edited=applyEdits();
    }
  }
  const sections = edited.filter(
    (section) =>
      section.lines.length ||
      section.custom ||
      (project.estimateOverrides || []).some(
        (item) => item.section === section.key,
      ),
  );
  // Respect deleted/edited assembly rows and exclusions from the client scope.
  const logistics=sections.find(s=>s.key==='delivery');
  const deliveryOptions=normalizeDelivery(project.settings.delivery);
  if(logistics && !project.services.delivery){
    logistics.lines=[];
  }else if(logistics){
    const automatic=deliveryOptions.cabinMode==='auto';
    const includeCabin=automatic?includesKitAssembly(sections,project.settings.print):deliveryOptions.cabinMode==='on';
    logistics.lines=logistics.lines.flatMap(l=>{
      if(l.id==='delivery:cabin'||l.id==='delivery:cabinTrip')
        return includeCabin?[automatic?{...l,autoCabin:true}:l]:[];
      if(l.id==='delivery:waste')return deliveryOptions.wasteEnabled?[l]:[];
      if(deliveryOptions.allIn)return l.id==='delivery:total'?[{...l,qty:1}]:[];
      return [l];
    });
  }
  const lines = sections.flatMap((section) => section.lines);
  const totals = lines.reduce(
    (acc, line) => {
      const sum = line.qty * line.price;
      if (line.kind === "labor") acc.labor += sum;
      else acc.materials += sum;
      return acc;
    },
    { materials: 0, labor: 0 },
  );
  totals.total = totals.materials + totals.labor;
  const result = {
    commonStock,
    metrics,
    inputs,
    foundation: foundation.foundation,
    sip,
    roof,
    terrace,
    exterior,
    internal: finishes.internalCalculation,
    saunaWarnings: project.services.internalFinish ? finishes.internalCalculation.rooms.flatMap(room=>saunaIncomplete(room,project.settings.internal.reserve)) : [],
    engineering: engineering.calculation,
    sections,
    lines,
    totals,
  };
  const localSipThickness=sip.cutting.some(row=>row.key.startsWith('partitions')&&row.area>0)&&[project.plan,...(project.upperFloors||[])].some(plan=>(plan.walls||[]).some(wall=>[124,174,224].includes(Number(wall.sipThickness)))||(plan.rooms||[]).some(room=>Object.values(room.bearingWalls||{}).some(value=>[124,174,224].includes(Number(value.sipThickness)))));
  if(project.settings.sip.panelStockMode==='mixed'||localSipThickness){
    const production=calculateProductionCutting(project,result);
    const incomplete=production.surfaces.some(s=>s.blocked)||production.panelStock.unplaced.length>0;
    result.sip.stockSelection={status:incomplete?'incomplete':'calculated',formats:[2500,2800],wastePercent:production.panelStock.wastePercent};
    if(!incomplete){
      const groups=new Map(),reserve=1+Math.max(0,Number(project.settings.sip.wastePercent)||0)/100;
      for(const sheet of production.panelStock.sheets){const key=`${sheet.family}:${sheet.thickness}:${sheet.height}`;const row=groups.get(key)||{sheet,count:0};row.count++;groups.set(key,row);}
      const procurement=[...groups.values()].map(({sheet,count})=>makeLine({...index,panelLength:sheet.height/1000},'sip',sipPanelName(sheet.thickness,sheet.family).replace('2500×1250',`${sheet.height}×1250`),Math.ceil(count*reserve),{key:`mixed-panel-${sheet.family}-${sheet.thickness}-${sheet.height}`,source:'sip-mixed-stock',estimateGroup:'SIP-панели · общая закупка по раскрою',exactQuantity:true})).filter(Boolean);
      const isPanel=line=>!line.custom&&line.section!==SIP_ORDER_SECTION&&/^СИП-панель /.test(index.byId.get(line.catalogId)?.name||line.name);
      const protectedCatalogs=new Set(result.lines.filter(line=>isPanel(line)&&line.projectOverride).map(line=>line.catalogId));
      const editableProcurement=applyProjectEstimateEdits({...project,customEstimateLines:[],customEstimateGroups:[]},[{key:'panel-procurement',lines:procurement.filter(line=>!protectedCatalogs.has(line.catalogId))}])[0].lines;
      const revised=result.sections.map(section=>({...section,lines:[...section.lines.filter(line=>!isPanel(line)||line.projectOverride),...(section.key==='sip'?editableProcurement:[])]}));
      result.sections=revised;result.lines=revised.flatMap(section=>section.lines);
      result.sip.lines=revised.find(section=>section.key==='sip')?.lines||[];
      result.roof.lines=revised.find(section=>section.key==='roof')?.lines||[];
      result.totals=result.lines.reduce((sum,line)=>{sum[line.kind==='labor'?'labor':'materials']+=line.qty*line.price;return sum;},{materials:0,labor:0});result.totals.total=result.totals.materials+result.totals.labor;
    }
  }
  result.nodeFasteners = calculateConstructionNodes(project, result, nodeTypeRules);
  return result;
}
