import { platformStairs, stairFootprint } from "./platform-stairs.js";
import { exteriorHeight, partitionHeight, hasHorizontalCeiling } from './floor-height.js';
import { partitionRuns } from '../react/planner/geometry.js';
import clipping from 'polygon-clipping';
import { existingWallLength } from '../react/planner/existing-building.js';
import {openingShapeArea} from './opening-shape.js';
const DEFAULT_TOLERANCE = 0.04;

const round = (value, digits = 3) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

const roomPoints = (room = {}) =>
  Array.isArray(room.points) && room.points.length >= 3
    ? room.points
    : [
        { x: room.x, y: room.y },
        { x: (room.x || 0) + (room.w || 0), y: room.y },
        { x: (room.x || 0) + (room.w || 0), y: (room.y || 0) + (room.h || 0) },
        { x: room.x, y: (room.y || 0) + (room.h || 0) },
      ];

export const polygonArea = (points = []) => {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
};

const mergeIntervals = (intervals, tolerance) => {
  const sorted = intervals
    .map(([start, end]) => [Math.min(start, end), Math.max(start, end)])
    .sort((left, right) => left[0] - right[0]);
  const merged = [];
  sorted.forEach((interval) => {
    const last = merged[merged.length - 1];
    if (!last || interval[0] > last[1] + tolerance)
      merged.push(interval.slice());
    else last[1] = Math.max(last[1], interval[1]);
  });
  return merged.reduce(
    (sum, [start, end]) => sum + Math.max(0, end - start),
    0,
  );
};

const openingArea = (opening) =>
  opening.facadeId ? openingShapeArea(opening) : Math.max(0, Number(opening.width) || 0) *
  Math.max(0, Number(opening.height) || 0);

const houseContourPoints = (plan) =>
  Array.isArray(plan?.house?.points) && plan.house.points.length >= 3
    ? plan.house.points
    : [
        { x: 0, y: 0 },
        { x: Number(plan?.house?.w) || 0, y: 0 },
        { x: Number(plan?.house?.w) || 0, y: Number(plan?.house?.h) || 0 },
        { x: 0, y: Number(plan?.house?.h) || 0 },
      ];

const polygonPerimeter = (points) =>
  points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + Math.hypot(next.x - point.x, next.y - point.y);
  }, 0);

const pointSegmentDistance = (point, a, b) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = lengthSquared
    ? Math.max(
        0,
        Math.min(
          1,
          ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared,
        ),
      )
    : 0;
  return Math.hypot(point.x - (a.x + ratio * dx), point.y - (a.y + ratio * dy));
};

const isOuterEdge = (a, b, plan, tolerance) => {
  const wall = Number(plan.wallThickness) || 0.174;
  const contour = houseContourPoints(plan);
  return contour.some((edgeStart, index) => {
    const edgeEnd = contour[(index + 1) % contour.length];
    return (
      pointSegmentDistance(a, edgeStart, edgeEnd) <= wall + tolerance &&
      pointSegmentDistance(b, edgeStart, edgeEnd) <= wall + tolerance
    );
  });
};

const inferOuterOpening = (opening, plan, tolerance) => {
  if (typeof opening.outer === "boolean") return opening.outer;
  const wall = Number(plan.wallThickness) || 0.174;
  const axes = [
    wall / 2,
    plan.house.w - wall / 2,
    wall / 2,
    plan.house.h - wall / 2,
  ];
  const coordinate = opening.orientation === "v" ? opening.x : opening.y;
  const relevant =
    opening.orientation === "v" ? axes.slice(0, 2) : axes.slice(2);
  return relevant.some((axis) => Math.abs(coordinate - axis) <= tolerance * 3);
};

export function calculatePlanMetrics(plan, tolerance = DEFAULT_TOLERANCE) {
  if (!plan?.house)
    throw new TypeError("Для расчёта нужен план с габаритами дома");
  const horizontal = new Map();
  const vertical = new Map();
  const diagonal = new Map();

  const addSegment = (a, b, allowOuter = false) => {
    if (!allowOuter && isOuterEdge(a, b, plan, tolerance)) return;
    if (Math.abs(a.y - b.y) <= tolerance) {
      const key = round((a.y + b.y) / 2, 2);
      if (!horizontal.has(key)) horizontal.set(key, []);
      horizontal.get(key).push([a.x, b.x]);
      return;
    }
    if (Math.abs(a.x - b.x) <= tolerance) {
      const key = round((a.x + b.x) / 2, 2);
      if (!vertical.has(key)) vertical.set(key, []);
      vertical.get(key).push([a.y, b.y]);
      return;
    }
    const first = `${round(a.x, 2)}:${round(a.y, 2)}`;
    const second = `${round(b.x, 2)}:${round(b.y, 2)}`;
    const key = first < second ? `${first}|${second}` : `${second}|${first}`;
    diagonal.set(key, Math.hypot(b.x - a.x, b.y - a.y));
  };

  let roomArea = 0;
  let openCeilingArea = 0;
  let extensionArea = 0;
  let extensionPerimeterDelta = 0;
  (plan.rooms || []).forEach((room) => {
    const points = roomPoints(room);
    if (room.include !== false) {
      const area = polygonArea(points);
      roomArea += area;
      if (room.extension) extensionArea += area;
      if (room.ceilingMode === "open-rafter") {
        const configured =
          room.openCeilingArea == null
            ? area
            : Math.max(0, Number(room.openCeilingArea) || 0);
        const opening=plan.layoutMode==='walls'&&room.ceilingBoundaryPoints?.length>=3?polygonArea(room.ceilingBoundaryPoints):area;
        openCeilingArea += Math.min(opening,room.openCeilingArea==null?opening:configured);
      }
    }
    if (room.extension) {
      let perimeter = 0;
      let attached = 0;
      for (let index = 0; index < points.length; index += 1) {
        const a = points[index];
        const b = points[(index + 1) % points.length];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        perimeter += length;
        if (isOuterEdge(a, b, plan, tolerance)) attached += length;
      }
      extensionPerimeterDelta += perimeter - attached * 2;
      return;
    }
    for (let index = 0; index < points.length; index += 1) {
      addSegment(points[index], points[(index + 1) % points.length]);
    }
  });
  (plan.walls || []).forEach((wall) =>
    addSegment({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }),
  );

  let partitionLength = partitionRuns(plan).reduce((sum,[a,b])=>sum+Math.hypot(b.x-a.x,b.y-a.y),0);
  const roomShapes=(plan.rooms||[]).filter(r=>r.include!==false).map(r=>[roomPoints(r).map(p=>[p.x,p.y])]);
  if(roomShapes.length)roomArea=clipping.union(...roomShapes).reduce((sum,poly)=>sum+poly.reduce((s,ring,i)=>s+(i?-1:1)*polygonArea(ring.map(([x,y])=>({x,y}))),0),0);

  let exteriorOpeningsArea = 0;
  let interiorOpeningsArea = 0;
  let windowArea = 0;
  let doorArea = 0;
  (plan.openings || []).forEach((opening) => {
    const area = openingArea(opening);
    if (opening.includeInEstimate !== false) {
      if (opening.type === "window") windowArea += area;
      if (opening.type === "door") doorArea += area;
    }
    if (opening.subtractFromSip !== false) {
      if (inferOuterOpening(opening, plan, tolerance))
        exteriorOpeningsArea += opening.facadeId?openingShapeArea(opening,0,exteriorHeight(plan)):area;
      else if (opening.type === "door") interiorOpeningsArea += area;
    }
  });

  const wallHeight = exteriorHeight(plan);
  let exteriorGapLength = 0;
  let interiorGapLength = 0;
  (plan.wallGaps || []).forEach((gap) => {
    const width = Math.max(0, Number(gap.width) || 0);
    if (inferOuterOpening(gap, plan, tolerance)) exteriorGapLength += width;
    else interiorGapLength += width;
  });
  partitionLength = Math.max(0, partitionLength - interiorGapLength);
  const houseContour = houseContourPoints(plan);
  const contourDefined = plan.house.contourDefined !== false;
  const perimeter = contourDefined
    ? Math.max(0, polygonPerimeter(houseContour) + extensionPerimeterDelta - existingWallLength(plan))
    : 0;
  const floorArea = contourDefined ? polygonArea(houseContour) + extensionArea : 0;
  openCeilingArea = Math.min(floorArea, openCeilingArea);
  const ceilingArea = hasHorizontalCeiling(plan) ? Math.max(0, floorArea - openCeilingArea) : 0;
  const partitionGrossArea = partitionLength * partitionHeight(plan);
  const platformArea = (plan.platforms || []).reduce(
    (sum, platform) =>
      platform.include === false
        ? sum
        : sum + Math.max(0, platform.w || 0) * Math.max(0, platform.h || 0),
    0,
  );

  return {
    roomArea: round(roomArea, 2),
    floorArea: round(floorArea, 2),
    ceilingArea: round(ceilingArea, 2),
    openCeilingArea: round(openCeilingArea, 2),
    unassignedArea: round(Math.max(0, floorArea - roomArea), 2),
    perimeter: round(perimeter, 2),
    exteriorWallGrossArea: round(perimeter * wallHeight, 2),
    exteriorOpeningsArea: round(exteriorOpeningsArea, 2),
    exteriorWallNetArea: round(
      Math.max(
        0,
        perimeter * wallHeight -
          exteriorOpeningsArea -
          exteriorGapLength * wallHeight,
      ),
      2,
    ),
    partitionLength: round(partitionLength, 2),
    partitionGrossArea: round(partitionGrossArea, 2),
    interiorOpeningsArea: round(interiorOpeningsArea, 2),
    partitionNetArea: round(
      Math.max(0, partitionGrossArea - interiorOpeningsArea),
      2,
    ),
    wallGapLength: round(exteriorGapLength + interiorGapLength, 2),
    windowArea: round(windowArea, 2),
    doorArea: round(doorArea, 2),
    totalOpeningsArea: round(windowArea + doorArea, 2),
    platformArea: round(platformArea, 2),
  };
}

const CUTTING_RULES = {
  floor: { label: "Пол", waste: 1 },
  secondFloor: {
    label: "Межэтажное перекрытие / пол 2 этажа",
    waste: 1,
  },
  walls: { label: "Стены", waste: 1.05 },
  wallsSecondFloor: {
    label: "Наружные стены 2 этажа",
    waste: 1.05,
  },
  ceiling: { label: "Потолок", waste: 1.03 },
  partitions: { label: "Перегородки", waste: 1.05 },
  partitionsSecondFloor: {
    label: "Перегородки 2 этажа",
    waste: 1.05,
  },
  gables: { label: "Фронтоны SIP", waste: 1.1 },
  roof: { label: "Крыша", waste: 1.1 },
};

const isGridLine = (value, module) => {
  if (!(module > 0)) return false;
  const ratio = value / module;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6;
};

function contourCutLength(points, widthModule, lengthModule, swap = false) {
  if (!Array.isArray(points) || points.length < 3) return Infinity;
  const xs = points.map((point) => Number(point.x) || 0);
  const ys = points.map((point) => Number(point.y) || 0);
  const originX = Math.min(...xs);
  const originY = Math.min(...ys);
  const xModule = swap ? lengthModule : widthModule;
  const yModule = swap ? widthModule : lengthModule;
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    const dx = (Number(next.x) || 0) - (Number(point.x) || 0);
    const dy = (Number(next.y) || 0) - (Number(point.y) || 0);
    const length = Math.hypot(dx, dy);
    if (Math.abs(dx) < 1e-8)
      return sum + (isGridLine((Number(point.x) || 0) - originX, xModule) ? 0 : length);
    if (Math.abs(dy) < 1e-8)
      return sum + (isGridLine((Number(point.y) || 0) - originY, yModule) ? 0 : length);
    return sum + length;
  }, 0);
}

export function calculateGridContourCutLength(
  points,
  panelWidth = 1.25,
  panelLength = 2.5,
) {
  return round(
    Math.min(
      contourCutLength(points, panelWidth, panelLength, false),
      contourCutLength(points, panelWidth, panelLength, true),
    ),
    3,
  );
}

export function calculateWallCutLength(
  wallRuns,
  wallHeight,
  panelWidth = 1.25,
  panelLength = 2.5,
  openingCutLength = 0,
) {
  const height = Math.max(0, Number(wallHeight) || 0);
  const runs = (wallRuns || []).map((run) => Math.max(0, Number(run) || 0));
  const endTrims = runs.reduce(
    (sum, run) => sum + (isGridLine(run, panelWidth) ? 0 : height),
    0,
  );
  const topTrims = isGridLine(height, panelLength)
    ? 0
    : runs.reduce((sum, run) => sum + run, 0);
  return round(endTrims + topTrims + Math.max(0, Number(openingCutLength) || 0), 3);
}

function calculateCuttingRows(keys, surfaces, options = {}) {
  const panelArea = Math.max(0.1, Number(options.panelArea) || 3.125);
  const stockPanelWidth = Math.max(0.2, Number(options.panelWidth) || 1.25);
  const panelLength = Math.max(0.5, Number(options.panelLength) || 2.5);
  const extraWaste =
    1 + Math.max(0, Number(options.extraWastePercent) || 0) / 100;
  return keys.map((key) => {
    const rule = CUTTING_RULES[key];
    const area = Math.max(0, Number(surfaces?.[key]) || 0);
    const productionPanels = area > 0 ? Math.ceil(area / panelArea) : 0;
    const panels =
      area > 0 ? Math.ceil((area / panelArea) * rule.waste * extraWaste) : 0;
    const purchasedArea = panels * panelArea;
    const requestedLayoutWidth = Number(options.layoutWidths?.[key]);
    const layoutWidth =
      ["floor", "secondFloor", "ceiling", "roof"].includes(key) &&
      requestedLayoutWidth > 0
        ? Math.min(stockPanelWidth, requestedLayoutWidth)
        : stockPanelWidth;
    const stripsPerPanel = Math.max(
      1,
      Math.ceil(stockPanelWidth / layoutWidth - 1e-9),
    );
    const splitCutMeters =
      productionPanels * Math.max(0, stripsPerPanel - 1) * panelLength;
    const configuredCutLength = Number(options.cutLengths?.[key]);
    const trimCutMeters = Number.isFinite(configuredCutLength)
      ? Math.max(0, configuredCutLength)
      : area > 0 && !isGridLine(area, panelArea)
        ? stockPanelWidth
        : 0;
    return {
      key,
      label: rule.label,
      area: round(area, 2),
      panels,
      productionPanels,
      purchasedArea: round(purchasedArea, 2),
      offcutArea: round(Math.max(0, purchasedArea - area), 2),
      layoutWidth: round(layoutWidth, 3),
      stripsPerPanel,
      splitCutMeters: round(splitCutMeters, 1),
      trimCutMeters: round(trimCutMeters, 1),
      cutMeters: round(trimCutMeters + splitCutMeters, 1),
    };
  });
}

export function calculateSipCutting(surfaces, options = {}) {
  const keys = ["floor"];
  if (options.includeSecondFloor === true) keys.push("secondFloor");
  keys.push("walls");
  if (options.includeSecondFloorWalls === true) keys.push("wallsSecondFloor");
  keys.push("ceiling");
  if (options.includePartitions === true) keys.push("partitions");
  if (options.includeSecondFloorPartitions === true)
    keys.push("partitionsSecondFloor");
  if (options.includeGables === true) keys.push("gables");
  return calculateCuttingRows(keys, surfaces, options);
}

export function calculateSipRoofCutting(area, options = {}) {
  return calculateCuttingRows(["roof"], { roof: area }, options)[0];
}

export function roofGeometry({
  span,
  ridgeLength,
  wallLength,
  ridgeHeight,
  shape = "gable",
  eaveOverhang = 0,
  gableOverhang = 0,
  slopePercent = 0,
  includeSlopeGables = false,
}) {
  const safeSpan = Math.max(0, Number(span) || 0);
  const safeLength = Math.max(0, Number(ridgeLength) || 0);
  const safeWallLength = Math.max(
    0,
    Number(wallLength ?? ridgeLength) || 0,
  );
  const safeHeight = Math.max(0, Number(ridgeHeight) || 0);
  const safeEaveOverhang = Math.max(0, Number(eaveOverhang) || 0);
  const safeGableOverhang = Math.max(0, Number(gableOverhang) || 0);
  const roofSpan = safeSpan + safeEaveOverhang * 2;
  const roofLength = safeLength + safeGableOverhang * 2;
  if (shape === "flat") {
    const safeSlopePercent = Math.min(100, Math.max(0, Number(slopePercent) || 0));
    const slopeCoefficient = Math.hypot(1, safeSlopePercent / 100);
    const slopeLength = roofSpan * slopeCoefficient;
    const wallSlopeLength = safeSpan * slopeCoefficient;
    const rise = safeSpan * safeSlopePercent / 100;
    const area = roofLength * slopeLength;
    const slopeSideWallArea = safeSpan * rise;
    const slopeHighWallArea = safeWallLength * rise;
    const slopeEnclosureArea = slopeSideWallArea + slopeHighWallArea;
    return {
      shape: "flat",
      slopeLength: round(slopeLength, 3),
      wallSlopeLength: round(wallSlopeLength, 3),
      slopeArea: round(area, 2),
      totalSlopeArea: round(area, 2),
      gableArea: includeSlopeGables ? round(slopeEnclosureArea, 2) : 0,
      slopeSideWallArea: includeSlopeGables ? round(slopeSideWallArea, 2) : 0,
      slopeHighWallArea: includeSlopeGables ? round(slopeHighWallArea, 2) : 0,
      slopeCoefficient: round(slopeCoefficient, 3),
      slopePercent: round(safeSlopePercent, 2),
      rise: round(rise, 3),
      roofSpan: round(roofSpan, 3),
      roofLength: round(roofLength, 3),
      eaveOverhang: round(safeEaveOverhang, 3),
      gableOverhang: round(safeGableOverhang, 3),
    };
  }
  const halfSpan = safeSpan / 2;
  const wallSlopeLength = Math.hypot(halfSpan, safeHeight);
  // Ridge height is measured over the wall. Continue the rafter's slope
  // through the horizontal eave projection, as in the 3D roof model.
  const slopeCoefficient = halfSpan > 0 ? wallSlopeLength / halfSpan : 1;
  const slopeLength = wallSlopeLength + safeEaveOverhang * slopeCoefficient;
  if (shape === "hip") {
    const shortWall = Math.min(safeSpan, safeLength);
    const longWall = Math.max(safeSpan, safeLength);
    const halfHipSpan = shortWall / 2;
    const hipWallSlope = Math.hypot(halfHipSpan, safeHeight);
    const slopeCoefficient = halfHipSpan > 0 ? hipWallSlope / halfHipSpan : 1;
    const hipRoofSpan = shortWall + safeEaveOverhang * 2;
    const hipRoofLength = longWall + safeEaveOverhang * 2;
    const hipRidgeLength = Math.max(0, hipRoofLength - hipRoofSpan);
    const hipLength = Math.hypot(hipRoofSpan / Math.sqrt(2), safeHeight);
    return {
      shape: "hip",
      slopeLength: round((hipRoofSpan / 2) * slopeCoefficient, 3),
      wallSlopeLength: round(hipWallSlope, 3),
      slopeArea: round((hipRoofSpan * hipRoofLength * slopeCoefficient) / 4, 2),
      totalSlopeArea: round(hipRoofSpan * hipRoofLength * slopeCoefficient, 2),
      gableArea: 0,
      slopeCoefficient: round(slopeCoefficient, 3),
      roofSpan: round(hipRoofSpan, 3),
      roofLength: round(hipRoofLength, 3),
      ridgeLength: round(hipRidgeLength, 3),
      hipLength: round(hipLength * 4, 3),
      eaveOverhang: round(safeEaveOverhang, 3),
      gableOverhang: 0,
    };
  }
  return {
    shape: "gable",
    slopeLength: round(slopeLength, 3),
    wallSlopeLength: round(wallSlopeLength, 3),
    slopeArea: round(roofLength * slopeLength, 2),
    totalSlopeArea: round(roofLength * slopeLength * 2, 2),
    gableArea: round(safeSpan * safeHeight, 2),
    slopeCoefficient: round(slopeCoefficient, 3),
    roofSpan: round(roofSpan, 3),
    roofLength: round(roofLength, 3),
    eaveOverhang: round(safeEaveOverhang, 3),
    gableOverhang: round(safeGableOverhang, 3),
  };
}

export function planFootprintBounds(plan) {
  const contour = houseContourPoints(plan);
  const bounds = {
    minX: Math.min(...contour.map((point) => point.x)),
    minY: Math.min(...contour.map((point) => point.y)),
    maxX: Math.max(...contour.map((point) => point.x)),
    maxY: Math.max(...contour.map((point) => point.y)),
  };
  (plan?.platforms || []).forEach((platform) => {
    let minX = Number(platform.x) || 0;
    let minY = Number(platform.y) || 0;
    let maxX = minX + (Number(platform.w) || 0);
    let maxY = minY + (Number(platform.h) || 0);
    for (const r of platformStairs(platform).map(stairFootprint)) {
      minX=Math.min(minX,r.x); minY=Math.min(minY,r.y);
      maxX=Math.max(maxX,r.x+r.w); maxY=Math.max(maxY,r.y+r.h);
    }
    bounds.minX = Math.min(bounds.minX, minX);
    bounds.minY = Math.min(bounds.minY, minY);
    bounds.maxX = Math.max(bounds.maxX, maxX);
    bounds.maxY = Math.max(bounds.maxY, maxY);
  });
  return bounds;
}

export function chooseDimensionSides(plan) {
  const bounds = planFootprintBounds(plan);
  const width = Number(plan?.house?.w) || 0;
  const height = Number(plan?.house?.h) || 0;
  const leftObstruction = Math.max(0, -bounds.minX);
  const rightObstruction = Math.max(0, bounds.maxX - width);
  const topObstruction = Math.max(0, -bounds.minY);
  const bottomObstruction = Math.max(0, bounds.maxY - height);
  return {
    vertical: leftObstruction <= rightObstruction ? "left" : "right",
    horizontal: topObstruction <= bottomObstruction ? "top" : "bottom",
    bounds,
  };
}
