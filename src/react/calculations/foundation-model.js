import {BINDING_STOCK_MM} from './binding-rows.js';
import { foundationBlock } from './foundation-block.js';
import {foundationAxisContour,clipAxisCandidate,bindingPackageWidthMm} from './foundation-reference.js';
import { terraceAttachmentSide } from '../../calculations/terrace-model.js';
import { boundsOf, houseContourPoints, lineEndpoints, pointInPolygon, unifiedWallSegments } from '../planner/geometry.js';

const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

export function pileRowPoints(row) {
  const count = Math.max(2, Math.round(row.count) || 2);
  const length = Math.hypot(row.x2-row.x1,row.y2-row.y1);
  return Array.from({ length: count }, (_, index) => {
    const base=length*index/(count-1);
    const saved=Number(row.pileOffsets?.[index]);
    const offset=index>0&&index<count-1&&Number.isFinite(saved)?saved:0;
    const distance=Math.max(0,Math.min(length,base+offset));
    const ratio = length>0?distance/length:index/(count-1);
    return { x: row.x1 + (row.x2 - row.x1) * ratio, y: row.y1 + (row.y2 - row.y1) * ratio, source: row.group || 'house' };
  });
}

export function pileOffsetAlongRow(row,index,point) {
  const count=Math.max(2,Math.round(row.count)||2),length=Math.hypot(row.x2-row.x1,row.y2-row.y1);
  if(index<=0||index>=count-1||length<.3)return null;
  const raw=((point.x-row.x1)*(row.x2-row.x1)+(point.y-row.y1)*(row.y2-row.y1))/length;
  const positions=pileRowPoints(row);
  const distance=Math.max(
    Math.hypot(positions[index-1].x-row.x1,positions[index-1].y-row.y1)+.1,
    Math.min(raw,Math.hypot(positions[index+1].x-row.x1,positions[index+1].y-row.y1)-.1)
  );
  return Math.round((distance-length*index/(count-1))*1000)/1000;
}

function perimeterRows(platform, spacing, house) {
  const x1 = Number(platform.x) || 0;
  const y1 = Number(platform.y) || 0;
  const x2 = x1 + (Number(platform.w) || 0);
  const y2 = y1 + (Number(platform.h) || 0);
  const count = (length) => Math.max(2, Math.ceil(length / spacing) + 1);
  const houseSide = platform.foundation?.mode === 'shared' ? terraceAttachmentSide(platform, house) : null;
  const attached = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }[houseSide] || null;
  return [
    { side: 'top', x1, y1, x2, y2: y1, count: count(x2 - x1), group: 'platform' },
    { side: 'right', x1: x2, y1, x2, y2, count: count(y2 - y1), group: 'platform' },
    { side: 'bottom', x1, y1: y2, x2, y2, count: count(x2 - x1), group: 'platform' },
    { side: 'left', x1, y1, x2: x1, y2, count: count(y2 - y1), group: 'platform' }
  ].filter((row) => row.side !== attached);
}

function uniquePoints(groups, tolerance = 0.12) {
  const points = [];
  groups.flat().forEach((point) => {
    const existing = points.find((candidate) => Math.hypot(candidate.x - point.x, candidate.y - point.y) <= tolerance);
    if (existing) {
      if (existing.source !== point.source) existing.source = 'shared';
    } else points.push({ ...point });
  });
  return points;
}

// Existing perimeter-minus-attachment rule, now with physical positions.
// A shared attachment is omitted; a separate binding retains all four sides.
// A recessed terrace may share two edges with the building. Match each
// end to the house axes before omitting the portions already on those axes.
function platformRows(plan, platform, settings, spacing, kind) {
  const shared = platform[kind]?.mode === 'shared';
  if (!shared || !settings.alignSharedPlatforms || settings.layoutReference !== 'floorEdges') {
    return perimeterRows({...platform,foundation:{mode:platform[kind]?.mode}},spacing,plan.house);
  }
  const width = bindingPackageWidthMm(settings)/1000;
  let ring;
  try { ring = foundationAxisContour(plan,width*1000); }
  catch { return perimeterRows(platform,spacing,plan.house); }
  const snap = (axis,value) => {
    const nearest = ring.reduce((best,p)=>Math.abs(p[axis]-value)<Math.abs(best-value)?p[axis]:best,Infinity);
    return Math.abs(nearest-value)<=width+.001 ? nearest : value;
  };
  const x=snap('x',platform.x),y=snap('y',platform.y);
  const w=snap('x',platform.x+platform.w)-x,h=snap('y',platform.y+platform.h)-y;
  if (w<=0 || h<=0) return perimeterRows(platform,spacing,plan.house);
  const edges=ring.map((a,i)=>({x1:a.x,y1:a.y,x2:ring[(i+1)%ring.length].x,y2:ring[(i+1)%ring.length].y}));
  return perimeterRows({x,y,w,h},spacing,plan.house).flatMap(line=>
    uncoveredSegments(line,edges).map((part,i)=>({...part,side:i?line.side+'-'+i:line.side,
      count: Math.max(2,Math.ceil(Math.hypot(part.x2-part.x1,part.y2-part.y1)/spacing)+1)})));
}

export function platformBindingLines(plan, settings = {}) {
  if (settings.includePlatforms === false) return [];
  const generated=(plan.platforms || []).filter(p => p.include !== false && p.binding?.mode !== 'none').flatMap(p => {
    return platformRows(plan,p,settings,2.5,'binding').map(r => ({
      ...r, id:`platform-binding-${p.id}-${r.side}`,name:`${p.kind === 'porch' ? 'Крыльцо' : 'Терраса'} · ${r.side}`,
      platformId:p.id, include:true, auto:true
    })).filter(r=>!(plan.bindingLines||[]).some(l=>l.id===r.id&&l.group==='platform'));
  });
  if(!settings.alignSharedPlatforms||!settings.unifySharedBinding||settings.layoutReference!=='floorEdges')return generated;
  // Only for the explicitly confirmed alignment. Adjacent terraces can
  // acquire the exact same edge after snapping to the house axes.
  const shared=new Set((plan.platforms||[]).filter(p=>p.binding?.mode==='shared').map(p=>p.id));
  const edges=[];
  return generated.flatMap(line=>{
    if(!shared.has(line.platformId))return [line];
    const parts=uncoveredSegments(line,edges);
    edges.push(...parts);
    return parts;
  });
}

export function bindingLinesFromPileRows(rows = []) {
  return rows.filter((row) => row.group !== 'platform').map((row, index) => ({
    id: `binding-${row.id || index + 1}`,
    name: `Обвязка ${index + 1}`,
    x1: Number(row.x1) || 0,
    y1: Number(row.y1) || 0,
    x2: Number(row.x2) || 0,
    y2: Number(row.y2) || 0,
    group: 'house',
    include: true,
    auto: true
  }));
}

// Keep the original direction and IDs. Cut only collinear overlaps, including
// reversed manual runs. A crossing alone never shortens a timber.
export function uncoveredSegments(line,others) {
  const {x1,y1,x2,y2}=line, length=Math.hypot(x2-x1,y2-y1);
  if (length<.001) return [];
  const ux=(x2-x1)/length, uy=(y2-y1)/length;
  let spans=[[0,length]];
  for(const other of others){
    const a=other.x1-x1,b=other.y1-y1,c=other.x2-x1,d=other.y2-y1;
    if(Math.abs(a*uy-b*ux)>.001 || Math.abs(c*uy-d*ux)>.001) continue;
    const start=a*ux+b*uy,end=c*ux+d*uy,lo=Math.min(start,end),hi=Math.max(start,end);
    spans=spans.flatMap(([s,e])=>lo>=e-.001||hi<=s+.001?[[s,e]]:
      [[s,lo],[hi,e]].filter(([i,j])=>j-i>.001));
    if(!spans.length)break;
  }
  return spans.map(([s,e],i)=>s===0&&e===length?line:{
    ...line,id:i?line.id+'-part-'+i:line.id,
    x1:round(x1+s*ux,3),y1:round(y1+s*uy,3),x2:round(x1+e*ux,3),y2:round(y1+e*uy,3)
  });
}

export function bindingLinesWithManual(plan,rows){
 const manual=(plan.bindingLines||[]).filter(l=>l.auto===false);
 const generated=bindingLinesFromPileRows(rows);
 return [...manual,...generated.filter(l=>!manual.some(m=>['x1','y1','x2','y2'].every(k=>Math.abs(m[k]-l[k])<.001)))];
}

export function connectedBinding(plan,rows) {
  const lines=(plan.bindingLines||[]).filter(l=>!l.auto);
  for (const line of bindingLinesFromPileRows(rows)) lines.push(...uncoveredSegments(line,lines));
  return lines;
}

export function bindingLinesFromBlockPoints(points=[]) {
  const lines=[];
  for(const axis of ['x','y']){
    const fixed=axis==='x'?'y':'x',groups=new Map();
    for(const p of points){const key=Math.round(p[fixed]*1000);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
    for(const group of groups.values()){
      const sorted=group.toSorted((a,b)=>a[axis]-b[axis]);
      for(let i=1;i<sorted.length;i++){const a=sorted[i-1],b=sorted[i];if(Math.hypot(b.x-a.x,b.y-a.y)<.015)continue;
        lines.push({id:`block-binding-${axis}-${lines.length+1}`,name:'Обвязка между блоками',x1:a.x,y1:a.y,x2:b.x,y2:b.y,group:a.source==='platform'||b.source==='platform'?'platform':'house',include:true,auto:true});}
    }
  }
  return lines;
}

export function generateAutoBindingLines(plan, verticalRows = 4, horizontalRows = 5) {
  const w = Math.max(0.5, Number(plan?.house?.w) || 0.5);
  const h = Math.max(0.5, Number(plan?.house?.h) || 0.5);
  const vCount = Math.max(2, Math.min(24, Math.round(Number(verticalRows) || 4)));
  const hCount = Math.max(2, Math.min(24, Math.round(Number(horizontalRows) || 5)));
  const lines = [];
  for (let index = 0; index < vCount; index += 1) {
    const x = vCount === 1 ? 0 : w * index / (vCount - 1);
    lines.push({ id: `auto-binding-v-${index + 1}`, name: `Авто · вертикаль ${index + 1}`, x1: round(x, 3), y1: 0, x2: round(x, 3), y2: round(h, 3), group: 'house', include: true, auto: true, axis: 'vertical' });
  }
  for (let index = 0; index < hCount; index += 1) {
    const y = hCount === 1 ? 0 : h * index / (hCount - 1);
    lines.push({ id: `auto-binding-h-${index + 1}`, name: `Авто · горизонталь ${index + 1}`, x1: 0, y1: round(y, 3), x2: round(w, 3), y2: round(y, 3), group: 'house', include: true, auto: true, axis: 'horizontal' });
  }
  return lines;
}

function pointOnSegment(point, a, b, tolerance = 0.015) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length <= tolerance) return false;
  const distance = Math.abs((b.x - a.x) * (a.y - point.y) - (a.x - point.x) * (b.y - a.y)) / length;
  if (distance > tolerance) return false;
  return point.x >= Math.min(a.x, b.x) - tolerance && point.x <= Math.max(a.x, b.x) + tolerance
    && point.y >= Math.min(a.y, b.y) - tolerance && point.y <= Math.max(a.y, b.y) + tolerance;
}

function segmentIntersection(first, second, tolerance = 0.015) {
  const p = first.a; const r = { x: first.b.x - first.a.x, y: first.b.y - first.a.y };
  const q = second.a; const s = { x: second.b.x - second.a.x, y: second.b.y - second.a.y };
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const denominator = cross(r, s);
  if (Math.abs(denominator) <= tolerance) return null;
  const qp = { x: q.x - p.x, y: q.y - p.y };
  const t = cross(qp, s) / denominator;
  const u = cross(qp, r) / denominator;
  if (t < -tolerance || t > 1 + tolerance || u < -tolerance || u > 1 + tolerance) return null;
  return { x: p.x + t * r.x, y: p.y + t * r.y };
}

function splitAtFoundationNodes(candidates = []) {
  return candidates.flatMap((candidate, candidateIndex) => {
    const dx = candidate.b.x - candidate.a.x;
    const dy = candidate.b.y - candidate.a.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared <= 0.0001) return [];
    const nodes = [candidate.a, candidate.b];
    candidates.forEach((other, otherIndex) => {
      if (candidateIndex === otherIndex) return;
      const crossing = segmentIntersection(candidate, other);
      if (crossing) nodes.push(crossing);
      [other.a, other.b].forEach((point) => {
        if (pointOnSegment(point, candidate.a, candidate.b)) nodes.push(point);
      });
    });
    const unique = [];
    nodes
      .map((point) => ({
        x: round(point.x, 3), y: round(point.y, 3),
        t: ((point.x - candidate.a.x) * dx + (point.y - candidate.a.y) * dy) / lengthSquared
      }))
      .sort((a, b) => a.t - b.t)
      .forEach((point) => {
        if (!unique.some((item) => Math.hypot(item.x - point.x, item.y - point.y) <= 0.015)) unique.push(point);
      });
    return unique.slice(0, -1).map((point, index) => ({
      ...candidate,
      id: `${candidate.id}-${index + 1}`,
      name: `${candidate.name} · участок ${index + 1}`,
      a: { x: point.x, y: point.y },
      b: { x: unique[index + 1].x, y: unique[index + 1].y }
    })).filter((item) => Math.hypot(item.b.x - item.a.x, item.b.y - item.a.y) >= 0.05);
  });
}

function gridSegmentsInsideContour(contour, rowSpacing, grid) {
  const bounds = boundsOf(contour);
  const segments = [];
  const addAxis = (axis, fixed, index) => {
    const intersections = [];
    contour.forEach((point, edgeIndex) => {
      const next = contour[(edgeIndex + 1) % contour.length];
      if (axis === 'h') {
        if ((point.y <= fixed && next.y > fixed) || (next.y <= fixed && point.y > fixed)) {
          const ratio = (fixed - point.y) / (next.y - point.y);
          intersections.push(point.x + (next.x - point.x) * ratio);
        }
      } else if ((point.x <= fixed && next.x > fixed) || (next.x <= fixed && point.x > fixed)) {
        const ratio = (fixed - point.x) / (next.x - point.x);
        intersections.push(point.y + (next.y - point.y) * ratio);
      }
    });
    intersections.sort((a, b) => a - b);
    for (let pair = 0; pair + 1 < intersections.length; pair += 2) {
      const start = intersections[pair]; const end = intersections[pair + 1];
      const midpoint = axis === 'h' ? { x: (start + end) / 2, y: fixed } : { x: fixed, y: (start + end) / 2 };
      if (!pointInPolygon(midpoint, contour) || end - start < 0.05) continue;
      segments.push({
        id: `auto-grid-${axis}-${index}-${pair / 2 + 1}`,
        name: `Авто · сетка ${axis === 'h' ? 'горизонталь' : 'вертикаль'} ${index}`,
        a: axis === 'h' ? { x: start, y: fixed } : { x: fixed, y: start },
        b: axis === 'h' ? { x: end, y: fixed } : { x: fixed, y: end }
      });
    }
  };
  const verticalIntervals = grid?.columns || Math.max(1, Math.ceil(bounds.w / rowSpacing));
  const horizontalIntervals = grid?.rows || Math.max(1, Math.ceil(bounds.h / rowSpacing));
  for (let index = 1; index < verticalIntervals; index += 1) addAxis('v', bounds.x + bounds.w * index / verticalIntervals, index);
  for (let index = 1; index < horizontalIntervals; index += 1) addAxis('h', bounds.y + bounds.h * index / horizontalIntervals, index);
  return segments;
}

export function generateAutoPileRows(plan, spacing = 2.5, options = {}) {
  if (plan?.house?.contourDefined === false) return [];
  const safeSpacing = Math.max(0.5, Number(spacing) || 2.5);
  const mode = ['nodes', 'uniform', 'contour'].includes(options.mode) ? options.mode : 'nodes';
  const rowSpacing = Math.max(0.5, Number(options.rowSpacing) || safeSpacing);
  const createRow = (id, name, a, b, group = 'house') => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return {
      id, name, x1: round(a.x, 3), y1: round(a.y, 3), x2: round(b.x, 3), y2: round(b.y, 3),
      count: mode==='uniform' && options.grid ? 2 : Math.max(2, Math.ceil(length / safeSpacing) + 1), group, auto: true
    };
  };
  const contour = ['wallAxes','floorEdges'].includes(options.reference)?foundationAxisContour(plan,options.reference==='floorEdges'?options.bindingWidthMm:options.wallThicknessMm):houseContourPoints(plan);
  const rectangleIds = ['auto-top', 'auto-right', 'auto-bottom', 'auto-left'];
  const rectangleNames = ['Авто · верх', 'Авто · справа', 'Авто · низ', 'Авто · слева'];
  const customContour = Array.isArray(plan?.house?.points) && plan.house.points.length >= 3;
  const candidates = contour.map((point, index) => ({
    id: customContour ? `auto-contour-${index + 1}` : rectangleIds[index],
    name: customContour ? `Авто · контур ${index + 1}` : rectangleNames[index],
    a: point,
    b: contour[(index + 1) % contour.length]
  }));
  if (mode === 'uniform') candidates.push(...gridSegmentsInsideContour(contour, rowSpacing, options.grid));
  if (mode === 'nodes' && options.includeInteriorWalls !== false) unifiedWallSegments(plan).forEach((segment, index) => {
    const [a, b] = lineEndpoints(segment);
    const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const inside = midpoint.x >= 0 && midpoint.x <= plan.house.w && midpoint.y >= 0 && midpoint.y <= plan.house.h;
    const first = { x: Math.max(0, Math.min(plan.house.w, a.x)), y: Math.max(0, Math.min(plan.house.h, a.y)) };
    const second = { x: Math.max(0, Math.min(plan.house.w, b.x)), y: Math.max(0, Math.min(plan.house.h, b.y)) };
    if (inside && Math.hypot(second.x - first.x, second.y - first.y) >= 0.5) candidates.push({ id: `auto-inner-${index + 1}`, name: `Авто · под стеной ${index + 1}`, a: first, b: second });
  });
  if (mode === 'nodes' && options.includeInteriorWalls !== false) (plan.walls || []).forEach((wall, index) => {
    const a = { x: wall.x1, y: wall.y1 }; const b = { x: wall.x2, y: wall.y2 };
    if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.5) candidates.push({ id: `auto-wall-${index + 1}`, name: `Авто · отдельная стена ${index + 1}`, a, b });
  });
  return splitAtFoundationNodes(['wallAxes','floorEdges'].includes(options.reference)?candidates.flatMap(c=>clipAxisCandidate(c,contour)):candidates).map((candidate) => createRow(candidate.id, candidate.name, candidate.a, candidate.b));
}

// Store the original grid node on a detached support. Recompute spans from
// that node on each preview, without cumulatively stretching the source rows.
function followSupports(lines,points,settings){
  const shifted=points.filter(p=>p.bindingOrigin);
  if(!shifted.length)return lines;
  const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const base=p=>p.bindingOrigin||p;
  return lines.flatMap(line=>{
    if(!line.auto || (settings.autoSyncBinding===false&&!line.id?.startsWith('binding-centres-')))return [line];
    const a={x:line.x1,y:line.y1},b={x:line.x2,y:line.y2};
    const onLine=p=>pointOnSegment(base(p),a,b,.002);
    if(!shifted.some(onLine))return [line];
    const nodes=points.filter(onLine).sort((p,q)=>distance(base(p),a)-distance(base(q),a));
    if(distance(base(nodes[0]),a)>.002)nodes.unshift(a);
    if(distance(base(nodes.at(-1)),b)>.002)nodes.push(b);
    const path=[];
    for(const p of nodes){
      if(path.length&&distance(p,path.at(-1))<.001)continue;
      if(path.length>=2&&pointOnSegment(path.at(-1),path.at(-2),p,.0005))path.pop();
      path.push(p);
    }
    return path.slice(1).map((p,i)=>({...line,
      id:path.length===2?line.id:line.id+'-joint-'+i,
      x1:round(path[i].x,3),y1:round(path[i].y,3),x2:round(p.x,3),y2:round(p.y,3)}));
  });
}

export function calculateFoundation(plan, settings = {}) {
  if (settings.pileType === 'slab') return {
    foundationType: 'slab', points: [], bindingLines: [], platformBindingLines: [], bindingIssues: [],
    totalPiles: 0, housePiles: 0, platformPiles: 0, sharedPiles: 0, sharedReuseDistance: 0,
    houseBindingLength: 0, platformBindingLength: 0, bindingLength: 0, bindingLayers: 0,
    bindingType: 'none', bindingProfile: '', boardStockLength: 6, requiredBoardLength: 0,
    boardCount: 0, purchaseBoardLength: 0, boardWasteLength: 0, boardVolume: 0,
  };
  const spacing = Math.max(0.5, Number(settings.spacing) || 2.5);
  const houseRows = (plan.pileRows || []).filter((row) => row.group !== 'platform');
  const exclusions = plan.excludedPiles || [];
  const isExcluded = point=>!point.bindingOrigin&&exclusions.some(e=>Math.hypot(e.x-point.x,e.y-point.y)<=.015);
  // Suppress the old node before merging nearby supports, even for a 1 mm edit.
  const housePoints = uniquePoints([houseRows.flatMap(pileRowPoints).filter(p=>!isExcluded(p)).concat((plan.piles || []).filter(p=>p.foundationSource!=='platform').map((pile) => ({ ...pile, source: 'house' })))], 0.05);
  const platforms = settings.includePlatforms === false ? [] : (plan.platforms || []).filter((platform) => platform.include !== false && platform.foundation?.mode !== 'none');
  const platformPoints = [...platforms.flatMap((platform) => platformRows(plan,platform,settings,spacing,'foundation').flatMap(pileRowPoints)),...(settings.includePlatforms===false?[]:(plan.piles||[]).filter(p=>p.foundationSource==='platform'))];
  // Опора террасы/крыльца рядом с домовой опорой считается общей, даже если геометрически точки не совпали идеально.
  // Это убирает бессмысленные дубли свай вдоль примыкания площадки к дому.
  const sharedReuseDistance = Math.max(0.18, Math.min(0.6, Number(settings.sharedPileReuseDistance) || spacing * 0.2));
  const points = housePoints.filter((point) => !isExcluded(point)).map((point) => ({ ...point }));
  platformPoints.forEach((point) => {
    if(isExcluded(point))return;
    const nearbyHouse = points.find((candidate) => (candidate.source === 'house' || candidate.source === 'shared') && Math.hypot(candidate.x - point.x, candidate.y - point.y) <= sharedReuseDistance);
    if (nearbyHouse) { nearbyHouse.source = 'shared'; return; }
    const nearbyPlatform = points.find((candidate) => candidate.source === 'platform' && Math.hypot(candidate.x - point.x, candidate.y - point.y) <= 0.05);
    if (!nearbyPlatform && !isExcluded(point)) points.push({ ...point, source: 'platform' });
  });
  const sharedPiles = points.filter((point) => point.source === 'shared').length;
  const housePiles = points.filter((point) => point.source === 'house' || point.source === 'shared').length;
  const platformPiles = points.filter((point) => point.source === 'platform' || point.source === 'shared').length;
  const blocks=settings.pileType==='concreteBlock';
  const footprint=[houseContourPoints(plan),...platforms.filter(p=>p.binding?.mode!=='none').map(p=>[{x:p.x,y:p.y},{x:p.x+p.w,y:p.y},{x:p.x+p.w,y:p.y+p.h},{x:p.x,y:p.y+p.h}])];
  const inFootprint=p=>footprint.some(contour=>pointInPolygon(p,contour)||contour.some((a,i)=>pointOnSegment(p,a,contour[(i+1)%contour.length])));
  const automaticBlocks=blocks&&settings.autoSyncBinding!==false;
  const bindingLines = automaticBlocks
    ? bindingLinesFromBlockPoints(points).filter(l=>[.1,.25,.5,.75,.9].every(t=>inFootprint({x:l.x1+(l.x2-l.x1)*t,y:l.y1+(l.y2-l.y1)*t})))
    : followSupports(Array.isArray(plan.bindingLines) ? plan.bindingLines : bindingLinesFromPileRows(houseRows),points,settings);
  const lineLength=line=>Math.hypot(line.x2-line.x1,line.y2-line.y1);
  const houseBindingLength = bindingLines.filter((line) => line.include !== false&&line.group!=='platform').reduce((sum, line) => sum + lineLength(line), 0);
  const platformLines = automaticBlocks ? [] : followSupports(platformBindingLines(plan,settings),points,settings);
  const platformBinding = bindingLines.filter(l=>l.include!==false&&l.group==='platform').reduce((s,l)=>s+lineLength(l),0)+platformLines.reduce((sum,line)=>sum+lineLength(line),0);
  const bindingLength = houseBindingLength + platformBinding;
  const bindingType=settings.bindingType==='timber'?'timber':'boards';
  const boardWidth = bindingType==='timber'?0.15:Math.max(0.01, (Number(settings.bindingBoardWidthMm) || 50) / 1000);
  const boardHeight = bindingType==='timber'?0.15:Math.max(0.01, (Number(settings.bindingBoardHeightMm) || 150) / 1000);
  const bindingLayers = bindingType==='timber'?1:Math.max(1, Math.round(Number(settings.bindingLayers) || Math.round((Number(settings.boardVolumePerMeter) || 0.0225) / (boardWidth * boardHeight)) || 3));
  const boardStockLength = BINDING_STOCK_MM/1000;
  const requiredBoardLength = bindingLength * bindingLayers;
  const boardCount = requiredBoardLength ? Math.ceil(requiredBoardLength / boardStockLength) : 0;
  const purchaseBoardLength = boardCount * boardStockLength;
  return {
    foundationType:settings.pileType||'screw',
    points,
    bindingLines,
    platformBindingLines:platformLines,
    bindingIssues:blocks?points.filter(p=>p.source!=='platform'&&!bindingLines.some(l=>Math.hypot(p.x-l.x1,p.y-l.y1)<.015||Math.hypot(p.x-l.x2,p.y-l.y2)<.015)).map(p=>`Блок (${p.x}; ${p.y}) не связан с обвязкой: задайте проектную линию или выровняйте опоры.`):[],
    totalPiles: points.length,
    ...(blocks ? { totalBlocks: foundationBlock(settings, points.length).quantity } : {}),
    housePiles,
    platformPiles,
    sharedPiles,
    sharedReuseDistance: round(sharedReuseDistance, 2),
    houseBindingLength: round(houseBindingLength),
    platformBindingLength: round(platformBinding),
    bindingLength: round(bindingLength),
    bindingLayers,
    bindingType, bindingProfile:`${Math.round(boardWidth*1000)}×${Math.round(boardHeight*1000)}`,
    boardStockLength,
    requiredBoardLength: round(requiredBoardLength, 3),
    boardCount,
    purchaseBoardLength: round(purchaseBoardLength, 3),
    boardWasteLength: round(Math.max(0, purchaseBoardLength - requiredBoardLength), 3),
    boardVolume: round(purchaseBoardLength * boardWidth * boardHeight, 3)
  };
}

// Budget for a prepared concrete base; concrete construction itself is not included.
// Anchor spacing is an editable estimating assumption, not a structural design.
export function calculateConcreteBase(plan, settings = {}, enabled = false) {
  const points = houseContourPoints(plan);
  const perimeter = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + Math.hypot(next.x - point.x, next.y - point.y);
  }, 0);
  const length = settings.length == null || settings.length === ''
    ? perimeter : Math.max(0, Number(settings.length) || 0);
  const anchorSpacingM = Math.min(3, Math.max(0.3, Number(settings.anchorSpacingM) || 1.2));
  const anchorCount = settings.anchorCount == null || settings.anchorCount === ''
    ? Math.ceil(length / anchorSpacingM) : Math.max(0, Math.ceil(Number(settings.anchorCount) || 0));
  const active = enabled && settings.enabled !== false && plan.house?.contourDefined !== false && length > 0;
  const beamCount = active ? Math.ceil(length * 1.1 / 6) : 0;
  return {
    active, perimeter: round(perimeter), length: active ? round(length) : 0,
    beamCount, beamVolume: round(beamCount * 6 * 0.1 * 0.15, 3),
    stripRolls: active ? Math.ceil(length * 1.1 / 20) : 0,
    anchorSpacingM, anchorCount: active ? anchorCount : 0,
  };
}
