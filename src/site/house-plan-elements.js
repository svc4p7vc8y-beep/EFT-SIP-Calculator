import { pointInPolygon } from '../react/planner/geometry.js';

export function planWalls(footprint, elements) {
  return [
    ...footprint.points.map((start,index) => ({
      id:`outer-${index}`, outer:true, start, end:footprint.points[(index+1)%footprint.points.length],
    })),
    ...elements.filter(({ type }) => type === 'partition').map(({ id, start, end }) => ({ id, start, end, outer:false })),
  ];
}

export function wallLength({ start, end }) {
  return Math.hypot(end[0]-start[0],end[1]-start[1]);
}

export function pointOnWall(wall, distance) {
  const length = wallLength(wall);
  return wall.start.map((value,index) => Math.round(value + (wall.end[index]-value)*distance/length));
}

function insidePartition(element, footprint) {
  const axis = element.start[0] === element.end[0] ? 1 : 0;
  const fixed = element.start[1-axis];
  if (fixed !== element.end[1-axis] || wallLength(element) < 500) return false;
  const [min,max] = [element.start[axis],element.end[axis]].sort((a,b) => a-b);
  const breaks = [min,...footprint.points.map(p => p[axis]).filter(x => x>min && x<max),max].sort((a,b) => a-b);
  const polygon = footprint.points.map(([x,y]) => ({x,y}));
  // Check both sides of the axis through each interval between contour vertices.
  return breaks.slice(1).every((end,index) => {
    const mid = (breaks[index]+end)/2;
    return [-1,1].every(offset => pointInPolygon(axis ? {x:fixed+offset,y:mid} : {x:mid,y:fixed+offset},polygon));
  });
}

export function validatePlanElements(elements, footprint) {
  const walls = new Map(planWalls(footprint,elements).map(wall => [wall.id,wall]));
  const openings = new Map();
  for (const element of elements) {
    const { type, wallId, offset, width, height } = element;
    if (type === 'partition') {
      if (!insidePartition(element,footprint)) return 'Перегородка должна проходить внутри дома и иметь длину не меньше 0,5 м.';
      continue;
    }
    const wall = walls.get(wallId);
    const sill = type === 'window' ? element.sill : 0;
    const exteriorOpening = type !== 'interior';
    if (!wall || wall.outer !== exteriorOpening) return 'Выберите стену для проёма.';
    if (!Number.isInteger(width) || !Number.isInteger(height) || !Number.isInteger(sill) || !Number.isInteger(offset)
      || width < 300 || height < 300 || sill < 0 || height+sill >= footprint.height
      || offset <= 0 || offset+width >= wallLength(wall)) return 'Проём должен помещаться по длине и высоте стены.';
    const spans = openings.get(wallId) || [];
    if (spans.some(span => offset < span.end && offset+width > span.start)) return 'Проёмы на одной стене пересекаются.';
    openings.set(wallId,[...spans,{start:offset,end:offset+width}]);
  }
  return '';
}

export function applyPlanElements(plan, footprint, elements) {
  const walls = new Map(planWalls(footprint,elements).map(wall => [wall.id,wall]));
  plan.walls = elements.filter(({type}) => type === 'partition').map(({ id, start:[x1,y1], end:[x2,y2] }) => ({
    id,x1:x1/1000,y1:y1/1000,x2:x2/1000,y2:y2/1000,
  }));
  plan.openings = elements.filter(({type}) => type !== 'partition').map(element => {
    const { id, type, width, height, sill, offset, wallId } = element;
    const wall = walls.get(wallId);
    const [x,y] = pointOnWall(wall,offset+width/2);
    return {
      id, type:type==='window'?'window':'door', doorType:type==='window'?undefined:type,
      x:x/1000,y:y/1000,width:width/1000,height:height/1000,sillHeight:type==='window'?sill/1000:0,
      outer:wall.outer,orientation:wall.start[0]===wall.end[0]?'v':'h',
      wallRef:wall.outer?'':`wall:${wallId}`, includeInEstimate:true,subtractFromSip:true,
    };
  });
}
