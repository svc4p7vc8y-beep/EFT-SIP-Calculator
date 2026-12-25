import {sipFootprint} from './addition-floors.js';
import {partitionMaterial} from '../planner/partition-material.js';
import { exteriorHeight, partitionHeight, hasHorizontalCeiling } from '../../calculations/floor-height.js';
import { floorOpeningSummary } from '../planner/floor-openings.js';
import { partitionRuns } from '../planner/geometry.js';
const round = (value, digits = 3) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

export const SIP_JOINERY_TYPES = [
  { value: "thermal", label: "Термобрус · дорогой" },
  { value: "board-pack", label: "Клеёный пакет · средний" },
  { value: "board-kit", label: "Комплект для пакета досок" },
  { value: "solid", label: "Брус ест. влажности · эконом" },
];

export function sipTimberProfile(panelThickness) {
  const thickness = Number(panelThickness) || 174;
  const core = thickness <= 124 ? 100 : thickness <= 174 ? 150 : 200;
  return {
    panelThickness: thickness,
    core,
    endBoardDepth: core - 5,
    thermalDepth: core - 5,
  };
}

export function gridJointLength(width, height, panelWidth, panelLength) {
  const seams = (across, along, unitAcross, unitAlong) =>
    Math.max(0, Math.ceil(across / unitAcross) - 1) * along +
    Math.max(0, Math.ceil(along / unitAlong) - 1) * across;
  return Math.min(
    seams(width, height, panelWidth, panelLength),
    seams(width, height, panelLength, panelWidth),
  );
}

const lineInsidePolygonLength = (points, coordinate, vertical) => {
  const crossings = [];
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    const startAxis = vertical ? point.x : point.y;
    const endAxis = vertical ? next.x : next.y;
    if (
      !(
        (startAxis <= coordinate && endAxis > coordinate) ||
        (endAxis <= coordinate && startAxis > coordinate)
      )
    )
      return;
    const ratio = (coordinate - startAxis) / (endAxis - startAxis);
    crossings.push(
      (vertical ? point.y : point.x) +
        ratio * ((vertical ? next.y : next.x) - (vertical ? point.y : point.x)),
    );
  });
  crossings.sort((a, b) => a - b);
  let length = 0;
  for (let index = 0; index + 1 < crossings.length; index += 2)
    length += Math.max(0, crossings[index + 1] - crossings[index]);
  return length;
};

const polygonSeamLength = (points, xModule, yModule) => {
  const xs = points.map((point) => Number(point.x) || 0);
  const ys = points.map((point) => Number(point.y) || 0);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  let length = 0;
  for (let x = minX + xModule; x < maxX - 1e-8; x += xModule)
    length += lineInsidePolygonLength(points, x, true);
  for (let y = minY + yModule; y < maxY - 1e-8; y += yModule)
    length += lineInsidePolygonLength(points, y, false);
  return length;
};

export function gridPolygonJointLength(points, panelWidth, panelLength) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  return Math.min(
    polygonSeamLength(points, panelWidth, panelLength),
    polygonSeamLength(points, panelLength, panelWidth),
  );
}

const positive = (value, fallback) =>
  Math.max(0.0001, Number(value) || fallback);
const nonnegative = (value, fallback) =>
  Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;

export function resolveSipStructuralScrew(panelThickness, formulas = {}) {
  const thickness = Number(panelThickness) || 174;
  if (thickness <= 124)
    return {
      size: "8×180",
      kgEach: positive(formulas.sipStructuralScrewKg124, 0.055),
    };
  if (thickness <= 174)
    return {
      size: "8×220",
      kgEach: positive(formulas.sipStructuralScrewKg174, 0.068),
    };
  return {
    size: "8×280",
    kgEach: positive(formulas.sipStructuralScrewKg224, 0.086),
  };
}

export function resolveSipSupportScrew(panelThickness, formulas = {}) {
  const thickness = Number(panelThickness) || 174;
  if (thickness <= 124)
    return {
      size: "8×220",
      kgEach: positive(formulas.sipStructuralScrewKg174, 0.068),
    };
  if (thickness <= 174)
    return {
      size: "8×280",
      kgEach: positive(formulas.sipStructuralScrewKg224, 0.086),
    };
  return {
    size: "8×320",
    kgEach: positive(formulas.sipStructuralScrewKg320, 0.1),
  };
}

const pointDistance = (left, right) =>
  Math.hypot(
    (Number(left?.x) || 0) - (Number(right?.x) || 0),
    (Number(left?.y) || 0) - (Number(right?.y) || 0),
  );

const pointSegmentDistance = (point, start, end) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = lengthSquared
    ? Math.max(
        0,
        Math.min(
          1,
          ((point.x - start.x) * dx + (point.y - start.y) * dy) /
            lengthSquared,
        ),
      )
    : 0;
  return pointDistance(point, {
    x: start.x + ratio * dx,
    y: start.y + ratio * dy,
  });
};

const contourRuns = (plan) => {
  const points = Array.isArray(plan?.house?.points)
    ? plan.house.points
    : [];
  const contour =
    points.length >= 3
      ? points
      : [
          { x: 0, y: 0 },
          { x: Number(plan?.house?.w) || 0, y: 0 },
          {
            x: Number(plan?.house?.w) || 0,
            y: Number(plan?.house?.h) || 0,
          },
          { x: 0, y: Number(plan?.house?.h) || 0 },
        ];
  return contour.map((point, index) => ({
    start: point,
    end: contour[(index + 1) % contour.length],
    length: pointDistance(point, contour[(index + 1) % contour.length]),
  }));
};

const closedRunFastenerCount = (plan, spacing) =>
  contourRuns(plan).reduce(
    (sum, run) => sum + Math.max(1, Math.ceil(run.length / spacing)),
    0,
  );

const rectangularRunFastenerCount = (width, height, spacing) =>
  width > 0 && height > 0
    ? 2 * Math.max(1, Math.ceil(width / spacing)) +
      2 * Math.max(1, Math.ceil(height / spacing))
    : 0;

const openingStructuralFastenerCount = (plan, spacing, formulas = {}) =>
  (plan?.openings || []).reduce((sum, opening) => {
    if (opening.outer === false || opening.subtractFromSip === false) return sum;
    const base = rectangularRunFastenerCount(
      Math.max(0, Number(opening.width) || 0),
      Math.max(0, Number(opening.height) || 0),
      spacing,
    );
    const multiplier =
      opening.type === "door" && opening.doorType === "garage"
        ? nonnegative(formulas.sipGarageOpeningFastenerMultiplier, 2)
        : opening.type === "door" && opening.doorType !== "interior"
          ? nonnegative(formulas.sipEntranceOpeningFastenerMultiplier, 1.5)
          : 1;
    return sum + Math.ceil(base * multiplier);
  }, 0);

export function calculateFramePartitionAssembly(plan, partitionLength, formulas = {}, section = "50x100", fit = null) {
  const length = Math.max(0, Number(partitionLength) || 0);
  const wallHeight = fit&&length>0?fit.grossArea/length:partitionHeight(plan);
  const dimensions=section.split(/[x×х]/).map(Number);
  const boardWidth = dimensions[0]>0?dimensions[0]/1000:0.05;
  const boardDepth = dimensions[1]>0?dimensions[1]/1000:0.1;
  const clearSpacing = positive(formulas.partitionStudClearSpacingM, 0.59);
  const module = clearSpacing + boardWidth;
  const topPlateLayers = Math.max(1, Math.round(nonnegative(formulas.partitionTopPlateLayers, 1)));
  const stockLength = positive(formulas.partitionBoardStockLengthM, 6);
  const openings = (plan?.openings || []).filter(
    (opening) => opening.outer === false && opening.includeInEstimate !== false,
  );
  const baseStudCount = length ? Math.ceil(length / module) + 1 : 0;
  const openingStudCount = openings.length * Math.max(
    0,
    Math.round(nonnegative(formulas.partitionOpeningExtraStuds, 2)),
  );
  const openingTrimLength = openings.reduce((sum, opening) => {
    const width = Math.max(0, Number(opening.width) || 0);
    return sum + width * (opening.type === "window" ? 2 : 1);
  }, 0);
  const plateLength = length + (fit?.topLength??length) * topPlateLayers;
  const requiredLength =
    (baseStudCount + openingStudCount) * wallHeight + plateLength + openingTrimLength;
  const boardCount = requiredLength ? Math.ceil(requiredLength / stockLength) : 0;
  return {
    mode: "linear",
    length: round(length),
    clearSpacing,
    baseStudCount,
    openingStudCount,
    studCount: baseStudCount + openingStudCount,
    plateLength: round(plateLength),
    openingTrimLength: round(openingTrimLength),
    requiredLength: round(requiredLength),
    stockLength,
    boardCount,
    volume: round(boardCount * stockLength * boardWidth * boardDepth),
  };
}

const roomPoints = (room = {}) =>
  Array.isArray(room.points) && room.points.length >= 3
    ? room.points
    : [
        { x: room.x, y: room.y },
        { x: (room.x || 0) + (room.w || 0), y: room.y },
        {
          x: (room.x || 0) + (room.w || 0),
          y: (room.y || 0) + (room.h || 0),
        },
        { x: room.x, y: (room.y || 0) + (room.h || 0) },
      ];

export const detectSipTJunctions = (plan, tolerance = 0.05) => {
  const outerRuns = contourRuns(plan);
  const wallThickness = Math.max(0.05, Number(plan?.wallThickness) || 0.174);
  const rawSegments = [];
  const addSegment = (start, end) => {
    if(plan.partitionMaterialFilter&&partitionMaterial(plan,start,end)!==plan.partitionMaterialFilter)return;
    if (pointDistance(start, end) <= tolerance) return;
    const onOuter = outerRuns.some(
      (run) =>
        pointSegmentDistance(start, run.start, run.end) <=
          wallThickness + tolerance &&
        pointSegmentDistance(end, run.start, run.end) <=
          wallThickness + tolerance,
    );
    if (!onOuter) rawSegments.push({ start, end });
  };
  // Conversion alone must not change the takeoff. Once an axis changes, derive
  // junctions only from wall centerlines, never from both room finish faces.
  const backup=plan.roomLayoutBackup;
  const sameAxes=plan.layoutMode==='walls'&&backup?.axes?.length===plan.walls.length&&
    plan.walls.every((w,i)=>w.include!==false&&[w.x1,w.y1,w.x2,w.y2].every((v,k)=>v===backup.axes[i][k]));
  (plan?.layoutMode==='walls'?(sameAxes?backup.rooms:[]):(plan?.rooms || [])).forEach((room) => {
    const points = roomPoints(room);
    points.forEach((point, index) =>
      addSegment(point, points[(index + 1) % points.length]),
    );
  });
  (plan?.walls || []).forEach((wall) =>
    addSegment(
      { x: Number(wall.x1) || 0, y: Number(wall.y1) || 0 },
      { x: Number(wall.x2) || 0, y: Number(wall.y2) || 0 },
    ),
  );
  const uniqueSegments = [];
  rawSegments.forEach((candidate) => {
    const duplicate = uniqueSegments.some(
      (segment) =>
        (pointDistance(candidate.start, segment.start) <= tolerance &&
          pointDistance(candidate.end, segment.end) <= tolerance) ||
        (pointDistance(candidate.start, segment.end) <= tolerance &&
          pointDistance(candidate.end, segment.start) <= tolerance),
    );
    if (!duplicate) uniqueSegments.push(candidate);
  });
  const candidates = [];
  uniqueSegments.forEach((segment) => {
    [segment.start, segment.end].forEach((point) => {
      if (!candidates.some((item) => pointDistance(item, point) <= tolerance))
        candidates.push(point);
    });
  });
  return candidates.filter((point) => {
    const touchesOuter = outerRuns.some(
      (run) =>
        pointSegmentDistance(point, run.start, run.end) <=
        wallThickness + tolerance,
    );
    const incidentDirections = new Set();
    uniqueSegments.forEach((segment) => {
      const atStart = pointDistance(point, segment.start) <= tolerance;
      const atEnd = pointDistance(point, segment.end) <= tolerance;
      const onMiddle =
        !atStart &&
        !atEnd &&
        pointSegmentDistance(point, segment.start, segment.end) <= tolerance;
      if (!atStart && !atEnd && !onMiddle) return;
      const addDirection = (dx, dy) => {
        const angle = Math.atan2(dy, dx);
        incidentDirections.add(
          Math.round((((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) * 100),
        );
      };
      if (atStart || onMiddle)
        addDirection(
          segment.end.x - segment.start.x,
          segment.end.y - segment.start.y,
        );
      if (atEnd || onMiddle)
        addDirection(
          segment.start.x - segment.end.x,
          segment.start.y - segment.end.y,
        );
    });
    return touchesOuter || incidentDirections.size >= 3;
  });
};

export function calculateSipConsumables(
  cuttingRows,
  joinery,
  sipSettings,
  formulas = {},
) {
  const cuttingByKey = new Map(
    (cuttingRows || []).map((row) => [row.key, row]),
  );
  const mode = sipSettings.consumablesMode === "quick" ? "quick" : "node";
  const includeEdges = sipSettings.foamScope !== "joints";
  const seamSpacing = positive(formulas.sipSeamScrewSpacingM, 0.15);
  const edgeSpacing = positive(formulas.sipEdgeScrewSpacingM, 0.4);
  const universalPerTNode = Math.max(
    0,
    Math.round(nonnegative(formulas.sipUniversalScrewsPerTNode, 2)),
  );
  const supportBoardSpacing = positive(
    formulas.sipSupportBoardScrewSpacingM,
    1.25,
  );
  const staplesPerSealMeter = nonnegative(
    formulas.sipSealStaplesPerMeter,
    16,
  );
  const foamPerMeter = nonnegative(formulas.foamUnitsPerJointMeter, 0.035);
  const supportPerPanel = Math.round(
    nonnegative(formulas.sipPanelSupportScrews, 8),
  );
  const seamKgEach = nonnegative(formulas.sipSeamScrewKgEach, 0.003);
  const edgeKgEach = nonnegative(formulas.sipEdgeScrewKgEach, 0.006);

  const rows = (joinery.rows || []).map((joineryRow) => {
    const cutting = cuttingByKey.get(joineryRow.key) || { panels: 0, area: 0 };
    if (mode === "quick") {
      return {
        key: joineryRow.key,
        label: joineryRow.label,
        mode,
        foamLength: 0,
        foamUnits: Math.ceil(
          cutting.panels * nonnegative(formulas.foamUnitsPerPanel, 0.5),
        ),
        structuralKg: round(
          cutting.area * nonnegative(formulas.structuralFastenerKgPerM2, 0.045),
        ),
        seamKg: round(
          cutting.area * nonnegative(formulas.seamScrewKgPerM2, 0.012),
        ),
        spiralPacks: Math.ceil(
          cutting.panels / positive(formulas.spiralPackPerPanels, 35),
        ),
      };
    }
    const foamLength =
      joineryRow.jointLength + (includeEdges ? joineryRow.endBoardLength : 0);
    const seamCount =
      Math.ceil((joineryRow.jointLength * 2) / seamSpacing) +
      cutting.panels * supportPerPanel;
    const edgeCount = Math.ceil(joineryRow.endBoardLength / edgeSpacing);
    const wallStarterRow = joineryRow.key === "floor"
      ? (joinery.rows || []).find((item) => item.key === "walls")
      : joineryRow.key === "secondFloor"
        ? (joinery.rows || []).find((item) => item.key === "wallsSecondFloor")
        : null;
    const structuralCount = Math.max(
      0,
      Math.round((joineryRow.structuralCount || 0) - (wallStarterRow?.bottomBindingCount || 0)),
    );
    const supportBoardScrewCount = ["floor", "secondFloor", "ceiling"].includes(joineryRow.key)
      ? Math.ceil(Math.max(0, Number(joineryRow.endBoardLength) || 0) / supportBoardSpacing)
      : 0;
    const universalScrewCount = Math.max(
      0,
      Math.round((joineryRow.tNodeCount || 0) * universalPerTNode) + supportBoardScrewCount,
    );
    const sealLength = round(joineryRow.sealLength || 0);
    const stapleCount = Math.ceil(sealLength * staplesPerSealMeter);
    const structural = resolveSipStructuralScrew(joineryRow.panelThickness, formulas);
    const support = resolveSipSupportScrew(joineryRow.supportPanelThickness, formulas);
    const structuralBreakdown = [];
    const addStructural = (ruleCode, count, screw) => {
      const quantity = Math.max(0, Math.round(Number(count) || 0));
      if (!quantity) return;
      structuralBreakdown.push({
        ruleCode,
        count: quantity,
        size: screw.size,
        kgEach: screw.kgEach,
        kg: round(quantity * screw.kgEach),
      });
    };
    if (joineryRow.key.startsWith("walls")) {
      addStructural(
        Number(joineryRow.supportPanelThickness) >= 224
          ? "SIP_START_BOARD_THROUGH_224"
          : "SIP_START_BOARD",
        joineryRow.bottomBindingCount,
        joineryRow.supportPanelThickness ? support : structural,
      );
      addStructural("SIP_TOP_BOARD", joineryRow.topBindingCount, structural);
      addStructural("SIP_WALL_CORNER", joineryRow.cornerStructuralCount, structural);
      addStructural("OPENING_FRAME", joineryRow.openingStructuralCount, structural);
    } else if (["floor", "secondFloor", "ceiling"].includes(joineryRow.key)) {
      addStructural(
        joineryRow.key === "floor"
          ? "SIP_FLOOR_SUPPORT"
          : joineryRow.key === "ceiling"
            ? "SIP_CEILING_SUPPORT"
            : "SIP_WALL_TO_FLOOR",
        structuralCount,
        support,
      );
    } else {
      addStructural("SIP_WALL_CONNECTION", structuralCount, structural);
    }
    const resolvedStructuralCount = structuralBreakdown.reduce((sum, item) => sum + item.count, 0);
    const resolvedStructuralKg = round(structuralBreakdown.reduce((sum, item) => sum + item.kg, 0));
    return {
      key: joineryRow.key,
      label: joineryRow.label,
      mode,
      foamLength: round(foamLength),
      foamUnits: Math.ceil(foamLength * foamPerMeter),
      seamCount,
      seamKg: round(seamCount * seamKgEach),
      edgeCount,
      edgeKg: round(edgeCount * edgeKgEach),
      structuralCount: resolvedStructuralCount,
      structuralSize: structural.size,
      structuralKgEach: structural.kgEach,
      structuralKg: resolvedStructuralKg,
      structuralBreakdown,
      universalScrewCount,
      supportBoardScrewCount,
      sealLength,
      stapleCount,
      spiralPacks: 0,
    };
  });
  return {
    mode,
    foamScope: includeEdges ? "joints-and-edges" : "joints",
    rows,
    totals: rows.reduce(
      (total, row) => ({
        foamLength: round(total.foamLength + (row.foamLength || 0)),
        foamUnits: total.foamUnits + row.foamUnits,
        seamCount: total.seamCount + (row.seamCount || 0),
        edgeCount: total.edgeCount + (row.edgeCount || 0),
        structuralCount: total.structuralCount + (row.structuralCount || 0),
        structuralKg: round(total.structuralKg + (row.structuralKg || 0)),
        universalScrewCount:
          total.universalScrewCount + (row.universalScrewCount || 0),
        sealLength: round(total.sealLength + (row.sealLength || 0)),
        stapleCount: total.stapleCount + (row.stapleCount || 0),
      }),
      {
        foamLength: 0,
        foamUnits: 0,
        seamCount: 0,
        edgeCount: 0,
        structuralCount: 0,
        structuralKg: 0,
        universalScrewCount: 0,
        sealLength: 0,
        stapleCount: 0,
      },
    ),
  };
}

export function calculateSipJoinery(
  plan,
  services,
  sipSettings,
  formulas = {},
  metrics = {},
  productionSettings = {},
) {
  const width = Math.max(0, Number(plan.house?.w) || 0);
  const height = Math.max(0, Number(plan.house?.h) || 0);
  const wallHeight = exteriorHeight(plan);
  const panelWidth = Math.max(0.2, Number(formulas.panelWidth) || 1.25);
  const panelLength = Math.max(0.5, Number(formulas.panelLength) || 2.5);
  const floorLayoutWidth = Math.min(
    panelWidth,
    Math.max(0.2, Number(sipSettings.floorPanelWidth) || panelWidth),
  );
  const ceilingLayoutWidth = Math.min(
    panelWidth,
    Math.max(0.2, Number(sipSettings.ceilingPanelWidth) || panelWidth),
  );
  const secondFloorLayoutWidth = Math.min(
    panelWidth,
    Math.max(0.2, Number(sipSettings.secondFloorPanelWidth) || panelWidth),
  );
  const reserve =
    1 + Math.max(0, Number(formulas.sipTimberReservePercent) || 5) / 100;
  const stockLength = positive(formulas.sipTimberStockLength, 6);
  const bindingSpacing = positive(formulas.sipBindingScrewSpacingM, 1.5);
  const cornerSpacing = positive(formulas.sipCornerScrewSpacingM, 1.5);
  const contourPointsFor = (currentPlan) => {
    const points = Array.isArray(currentPlan?.house?.points)
      ? currentPlan.house.points
      : [];
    if (points.length >= 3) return points;
    const currentWidth = Math.max(0, Number(currentPlan?.house?.w) || 0);
    const currentHeight = Math.max(0, Number(currentPlan?.house?.h) || 0);
    return [
      { x: 0, y: 0 },
      { x: currentWidth, y: 0 },
      { x: currentWidth, y: currentHeight },
      { x: 0, y: currentHeight },
    ];
  };
  const perimeterFor = (currentPlan) => {
    const points = contourPointsFor(currentPlan);
    return points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + Math.hypot(next.x - point.x, next.y - point.y);
    }, 0);
  };
  // Recompute the complete takeoff on the remaining outline. In particular
  // the return against a cold room becomes the end board of the SIP field.
  const deckRows=(current,layer,layoutWidth)=>{
    const rings=sipFootprint(current,layer)?.contours??[contourPointsFor(current)];
    if(!rings.length)return null;
    const sum=fn=>rings.reduce((total,points)=>total+fn({house:{points}}),0);
    const perimeter=sum(perimeterFor);
    return {jointLength:rings.reduce((n,points)=>n+gridPolygonJointLength(points,layoutWidth,panelLength),0),
      endBoardLength:perimeter,sealLength:perimeter,structuralCount:sum(p=>closedRunFastenerCount(p,bindingSpacing))};
  };
  const floorField=deckRows(plan,'floor',floorLayoutWidth);
  const floorPlans = metrics.floorPlans?.length
    ? metrics.floorPlans
    : [{ plan, metrics }];
  const wallAssemblyFor = (item) => {
      const rawPlan=item?.plan||plan;
      const cold=item?.metrics?.coldOpeningIds;
      const currentPlan=cold?{...rawPlan,openings:(rawPlan.openings||[]).filter(o=>!cold.includes(o.id))}:rawPlan;
      const currentWidth = Math.max(0, Number(currentPlan.house?.w) || 0);
      const currentHeight = Math.max(0, Number(currentPlan.house?.h) || 0);
      const currentWallHeight = exteriorHeight(currentPlan);
      const construction=item?.metrics?.wallConstruction?.filter(w=>!w.coldFrame);
      if(cold&&!construction.length)return {empty:true,joints:0,edges:0};
      const currentPerimeter = construction?.length?construction.reduce((s,w)=>s+w.length,0):perimeterFor(currentPlan);
      const openingFasteners = openingStructuralFastenerCount(
        currentPlan,
        bindingSpacing,
        formulas,
      );
      const bindingCount = cold?construction.reduce((sum,w)=>sum+Math.max(1,Math.ceil(w.length/bindingSpacing)),0):closedRunFastenerCount(currentPlan, bindingSpacing);
      const cornerHeights=construction?.length?construction.map(w=>w.heightStart+(w.heightEnd-w.heightStart)*(-w.trimStart)/(w.length||1)):contourPointsFor(currentPlan).map(()=>currentWallHeight);
      const cornerCount = cornerHeights.reduce((s,h)=>s+Math.ceil(h/cornerSpacing)+1,0);
      const wallSeams = (wallLength) =>
        Math.max(0, Math.ceil(wallLength / panelWidth) - 1) * currentWallHeight +
        Math.max(0, Math.ceil(currentWallHeight / panelLength) - 1) * wallLength;
      const openingEdges = (currentPlan.openings || []).reduce(
        (sum, opening) =>
          opening.outer === false || opening.subtractFromSip === false
            ? sum
            : sum +
              2 *
                (Math.max(0, Number(opening.width) || 0) +
                  Math.max(0, Number(opening.height) || 0)),
        0,
      );
      return {
        joints: construction?.length?construction.reduce((sum,w)=>{
          const top=x=>w.heightStart+(w.heightEnd-w.heightStart)*x/w.length;
          let joints=0;
          const anchors=[0,w.length];
          if(productionSettings.partitionSipAlignment!==false){
            const a=w.start||w.a,b=w.end||w.b,dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
            for(const endpoints of partitionRuns(currentPlan))for(const p of endpoints){
              const x=p.x-a.x,y=p.y-a.y,along=(x*dx+y*dy)/(L||1),distance=Math.abs(dx*y-dy*x)/(L||1);
              if(along>.001&&along<w.length-.001&&distance<=(Number(currentPlan.wallThickness)||.174)+.015)anchors.push(along);
            }
          }
          const sorted=[...new Set(anchors.map(x=>Math.round(x*1000)/1000))].sort((a,b)=>a-b);
          for(let i=1;i<sorted.length;i++){
            if(i>1)joints+=Math.max(0,top(sorted[i-1]));
            for(let x=sorted[i-1]+panelWidth;x<sorted[i]-.001;x+=panelWidth)joints+=Math.max(0,top(x));
          }
          for(let y=panelLength;y<Math.max(w.heightStart,w.heightEnd)-.001;y+=panelLength){
            const low=Math.min(w.heightStart,w.heightEnd),high=Math.max(w.heightStart,w.heightEnd);
            joints+=y<=low?w.length:w.length*(high-y)/(high-low);
          }
          return sum+joints;
        },0):contourPointsFor(currentPlan).reduce((sum, point, index) => {
          const next = contourPointsFor(currentPlan)[
            (index + 1) % contourPointsFor(currentPlan).length
          ];
          return sum + wallSeams(Math.hypot(next.x - point.x, next.y - point.y));
        }, 0),
        edges: construction?.length?construction.reduce((s,w)=>s+w.length+Math.hypot(w.length,w.heightEnd-w.heightStart),0)+cornerHeights.reduce((s,h)=>s+h,0)+openingEdges:2 * currentPerimeter + 4 * currentWallHeight + openingEdges,
        sealLength: 2 * currentPerimeter,
        structuralCount: 2 * bindingCount + cornerCount + openingFasteners,
        bottomBindingCount: bindingCount,
        topBindingCount: bindingCount,
        cornerStructuralCount: cornerCount,
        openingStructuralCount: openingFasteners,
        tNodeCount: detectSipTJunctions(metrics.partitionMaterialDefault?{...currentPlan,partitionDefaultType:metrics.partitionMaterialDefault,partitionMaterialFilter:'sip'}:currentPlan).length,
      };
    };
  const firstWallAssembly = wallAssemblyFor(floorPlans[0]);
  const secondWallAssembly = floorPlans[1]
    ? wallAssemblyFor(floorPlans[1])
    : { joints: 0, edges: 0 };
  const topPlan = floorPlans.at(-1)?.plan || plan;
  const topWidth = Math.max(0, Number(topPlan.house?.w) || width);
  const topHeight = Math.max(0, Number(topPlan.house?.h) || height);
  const ceilingField=deckRows(topPlan,'ceiling',ceilingLayoutWidth);
  const secondPlan = floorPlans[1]?.plan;
  const secondWidth = Math.max(0, Number(secondPlan?.house?.w) || 0);
  const secondHeight = Math.max(0, Number(secondPlan?.house?.h) || 0);
  const stairSummary = floorOpeningSummary(secondPlan,contourPointsFor(secondPlan||plan));
  // Same closed-run spacing rule as before, applied once to each union boundary.
  const stairFasteners = stairSummary.geometry.reduce((sum,poly)=>sum+poly.reduce((n,ring)=>{
    const points=ring.slice(0,-1).filter((b,i,list)=>{const a=list[(i+list.length-1)%list.length],c=list[(i+1)%list.length];return Math.abs((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))>1e-8;});
    return n+points.reduce((s,a,i)=>s+Math.max(1,Math.ceil(Math.hypot(a[0]-points[(i+1)%points.length][0],a[1]-points[(i+1)%points.length][1])/bindingSpacing)),0);
  },0),0);
  const rows = [
    services.sipFloor && floorField
      ? {
          key: "floor",
          label: "Пол",
          thickness: sipSettings.floorThickness,
          layoutWidth: floorLayoutWidth,
          ...floorField,
          supportPanelThickness: sipSettings.floorThickness,
        }
      : null,
    services.sipWalls && !firstWallAssembly.empty
      ? {
          key: "walls",
          label: "Наружные стены 1 этажа",
          thickness: sipSettings.wallThickness,
          jointLength: firstWallAssembly.joints,
          endBoardLength: firstWallAssembly.edges,
          sealLength: firstWallAssembly.sealLength,
          structuralCount: firstWallAssembly.structuralCount,
          supportPanelThickness: services.sipFloor ? sipSettings.floorThickness : null,
          bottomBindingCount: firstWallAssembly.bottomBindingCount,
          topBindingCount: firstWallAssembly.topBindingCount,
          cornerStructuralCount: firstWallAssembly.cornerStructuralCount,
          openingStructuralCount: firstWallAssembly.openingStructuralCount,
          tNodeCount: firstWallAssembly.tNodeCount,
        }
      : null,
    services.sipWalls && !secondWallAssembly.empty && floorPlans.length > 1 && exteriorHeight(secondPlan) > 0
      ? {
          key: "wallsSecondFloor",
          label: "Наружные стены 2 этажа",
          thickness: sipSettings.wallThickness,
          jointLength: secondWallAssembly.joints,
          endBoardLength: secondWallAssembly.edges,
          sealLength: secondWallAssembly.sealLength,
          structuralCount: secondWallAssembly.structuralCount,
          supportPanelThickness: services.sipSecondFloor ? sipSettings.secondFloorThickness : null,
          bottomBindingCount: secondWallAssembly.bottomBindingCount,
          topBindingCount: secondWallAssembly.topBindingCount,
          cornerStructuralCount: secondWallAssembly.cornerStructuralCount,
          openingStructuralCount: secondWallAssembly.openingStructuralCount,
          tNodeCount: secondWallAssembly.tNodeCount,
        }
      : null,
    services.sipSecondFloor && Number(metrics.secondFloorArea) > 0
      ? {
          key: "secondFloor",
          label: "Межэтажное перекрытие / пол 2 этажа",
          thickness: sipSettings.secondFloorThickness,
          layoutWidth: secondFloorLayoutWidth,
          jointLength: gridPolygonJointLength(
            contourPointsFor(secondPlan),
            secondFloorLayoutWidth,
            panelLength,
          ),
          endBoardLength:
            2 * (secondWidth + secondHeight) +
            stairSummary.perimeter,
          sealLength:
            perimeterFor(secondPlan) +
            stairSummary.perimeter,
          structuralCount:
            closedRunFastenerCount(secondPlan, bindingSpacing) +
            stairFasteners,
          supportPanelThickness: sipSettings.secondFloorThickness,
        }
      : null,
    services.sipCeiling && ceilingField && hasHorizontalCeiling(topPlan)
      ? {
          key: "ceiling",
          label: "Потолок",
          thickness: sipSettings.ceilingThickness,
          layoutWidth: ceilingLayoutWidth,
          ...ceilingField,
          supportPanelThickness: sipSettings.ceilingThickness,
        }
      : null,
    services.partitions &&
    sipSettings.partitionType === "sip" &&
    Number(metrics.firstFloorPartitionNetArea ?? metrics.partitionNetArea) > 0
      ? {
          key: "partitions",
          label: "Перегородки 1 этажа",
          thickness: sipSettings.partitionThickness,
          jointLength:
            Math.max(
              0,
              Math.ceil(
                (Number(metrics.firstFloorPartitionLength ?? metrics.partitionLength) || 0) /
                  panelWidth,
              ) -
                1,
            ) * partitionHeight(plan),
          endBoardLength:
            (Number(metrics.firstFloorPartitionLength ?? metrics.partitionLength) || 0) * 2 +
            partitionHeight(plan) * 2,
          tNodeCount: firstWallAssembly.tNodeCount,
        }
      : null,
    services.partitions &&
    sipSettings.partitionType === "sip" &&
    Number(metrics.secondFloorPartitionNetArea) > 0
      ? {
          key: "partitionsSecondFloor",
          label: "Перегородки 2 этажа",
          thickness: sipSettings.partitionThickness,
          jointLength:
            Math.max(
              0,
              Math.ceil(
                (Number(metrics.secondFloorPartitionLength) || 0) / panelWidth,
              ) - 1,
            ) * partitionHeight(secondPlan),
          endBoardLength:
            (Number(metrics.secondFloorPartitionLength) || 0) * 2 +
            partitionHeight(secondPlan) * 2,
          tNodeCount: secondWallAssembly.tNodeCount,
        }
      : null,
  ]
    .filter(Boolean)
    .map((row) => ({
      ...row,
      ...sipTimberProfile(row.thickness),
      jointLength: round(row.jointLength * reserve),
      endBoardLength: round(row.endBoardLength * reserve),
    }))
    .map((row) => {
      const jointStockPieces = Math.ceil(row.jointLength / stockLength);
      const endBoardStockPieces = Math.ceil(row.endBoardLength / stockLength);
      return {
        ...row,
        stockLength,
        jointStockPieces,
        jointPurchaseLength: round(jointStockPieces * stockLength),
        endBoardStockPieces,
        endBoardPurchaseLength: round(endBoardStockPieces * stockLength),
      };
    });
  return {
    type: sipSettings.connectorType || "thermal",
    rows,
    totalJointLength: round(
      rows.reduce((sum, row) => sum + row.jointLength, 0),
    ),
    totalEndBoardLength: round(
      rows.reduce((sum, row) => sum + row.endBoardLength, 0),
    ),
    totalJointPurchaseLength: round(
      rows.reduce((sum, row) => sum + row.jointPurchaseLength, 0),
    ),
    totalEndBoardPurchaseLength: round(
      rows.reduce((sum, row) => sum + row.endBoardPurchaseLength, 0),
    ),
  };
}
