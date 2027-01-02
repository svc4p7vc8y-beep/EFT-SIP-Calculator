import {ceilingOpenings} from './ceiling-openings.js';
import {interfloorVoids} from './interfloor-voids.js';
import {partitionMaterial,partitionMaterialSettings} from '../planner/partition-material.js';
import {roofPanelThickness} from './roof-panel-settings.js';
import {expandMemberPackages} from './member-packages.js';
import {supplementalGables,roofWallClosureProfile,hasLocalGablePeak} from './supplemental-gables.js';
import {sharedGableProfile} from './shared-roof-supports.js';
import {openingPolygon} from '../../calculations/opening-shape.js';
import {facadeReservedShape,facadeEnvelope,facadeLayout} from './facade-design.js';
import {partitionTopFit} from './partition-top-fit.js';
import {mixedPanelStock} from './mixed-panel-stock.js';
import clipping from 'polygon-clipping';
import {applyStructuralOffsets,applyManualWallFrames} from './structural-frame.js';
import { refreshPartitionNotches } from './partition-geometry.js';
import { exteriorHeight, partitionHeight, hasHorizontalCeiling } from '../../calculations/floor-height.js';
import { bearingEdges, bearingForSegment, partitionProfileForSegment, splitAtBearingEdges, splitConnectorsAtBearing } from './bearing-walls.js';
import {sipFootprint} from './addition-floors.js';
import {coldFrameMembers,coldSheets,COLD_WALL_DEPTH} from './cold-walls.js';
import { partitionFrameMembers } from './partition-cutting.js';
import { houseContourPoints, roomPoints, unifiedWallSegments, lineEndpoints, planIssues, partitionDepth } from '../planner/geometry.js';
import { sipTimberProfile } from './sip-joinery.js';
import { normalizeProductionCutting } from '../state/production-cutting.js';
import { cuttingRevision, validateProductionSettings, parseManualPanel, reconcileCutting } from './production-controls.js';
import { buildBinding, calculateAssemblyPlan, calculateCutOperations, gableFrameMembers } from './production-assembly.js';
import { roofCoverLayout } from './roof-cover-layout.js';
import {roofChecks} from './roof-checks.js';
import {roofFacet} from './roof-project.js';
import { exteriorWallConstruction } from './wall-construction.js';
import { partitionSegments, partitionBacking, partitionJunctionStuds } from './partition-construction.js';
import { localWallSettings } from '../planner/wall-layout.js';
import { fullSpanBearingCuts, connectorSupportCheck } from './ceiling-supports.js';
import { buildFirstFloorWallGeometry, compareWallGeometry, openingWallCandidates } from './wall-geometry-adapter.js';
import { evaluateBindingStraightSupport } from './construction-rules.js';
import { gapFragments } from './gap-fragments.js';
import { floorOpenings } from '../planner/floor-openings.js';
import { stairOpeningPolygon } from '../planner/stair-steps.js';
import { fitSipSpline, fitSipEndBoard } from './sip-member-fit.js';
import { fitSipTJunctions, sipMemberIntersections } from './sip-junctions.js';
import {completeSipOpeningBoards} from './sip-opening-frame.js';
import {sipOpeningInserts} from './sip-opening-inserts.js';
import {BINDING_STOCK_MM} from './binding-rows.js';
import {shopTimberStock,sharedTimberBudget} from './shared-timber-stock.js';
import {bindingReview,usesPileBoards,supportStations} from './binding-review.js';
import {packMembers} from './timber-stock.js';
export {packMembers} from './timber-stock.js';
import {reviewTails} from './rafter-extensions.js';
import {attachFrameAxes} from './frame-axes.js';
import {planSpliceSupports,ridgeAudit,confirmedRidgeEnds} from './support-splices.js';
import {attachPlateAxes,isWallPlate} from './wall-plate-stock.js';
import { stockJointPieces } from './member-stock-joints.js';
import { roofFrameSource,FRAME_LAYOUT } from './roof-support-frame.js';
import { effectiveRoofSupports } from './window-support-headers.js';
import { LAYERED_FRAME_SOURCE } from './layered-frame.js';
import { createMarkAllocator, sourceIdentity } from '../state/production-identities.js';
import { constructionSource } from './construction-sources.js';
import { productionLevels } from './production-levels.js';
import { roofAt } from './roof-project.js';
import { atticPartitionProfile,profileHeight } from './attic-partition-profile.js';

const mm = value => Math.round((Number(value) || 0) * 1000);
const round = value => Math.round(value * 1000) / 1000;
const rect = (x, y, w, h) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
const polygon = points => [points.map(p => [mm(p.x), mm(p.y)])];
const presentNumber = value => value !== '' && value != null && Number.isFinite(Number(value));
const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
function roofSupportWallPositions(surface, supports) {
  const a = surface.planStart, b = surface.planEnd;
  const wall = [b[0] - a[0], b[1] - a[1]], length = Math.hypot(...wall);
  if (length < 1) return [];
  const positions = [];
  for (const support of supports) {
    const start = support.a || [support.x1, support.y1];
    const end = support.b || [support.x2, support.y2];
    if (![...start.slice(0, 2), ...end.slice(0, 2)].every(presentNumber)) continue;
    const line = [Number(end[0]) - Number(start[0]), Number(end[1]) - Number(start[1])];
    const relative = [Number(start[0]) - a[0], Number(start[1]) - a[1]];
    const denominator = cross2(wall, line);
    if (Math.abs(denominator) > 1) {
      const along = cross2(relative, line) / denominator;
      const onSupport = cross2(relative, wall) / denominator;
      if (along > 1 / length && along < 1 - 1 / length && onSupport >= -.001 && onSupport <= 1.001)
        positions.push(Math.round(along * length));
    }
    for (const point of [start, end]) {
      const offset = [Number(point[0]) - a[0], Number(point[1]) - a[1]];
      const along = (offset[0] * wall[0] + offset[1] * wall[1]) / length;
      if (along > 1 && along < length - 1 && Math.abs(cross2(wall, offset)) / length <= surface.thickness + 15)
        positions.push(Math.round(along));
    }
  }
  return [...new Set(positions)].sort((x, y) => x - y);
}
export const MIN_PANEL_WIDTH_MM = 250;
const narrowPanelError = (label,minimum=MIN_PANEL_WIDTH_MM,blocker=null) => Object.assign(new Error(`${label}: деталь уже ${minimum} мм; измените шаг, сетку или положение проёма.`), { code:'MIN_PANEL_WIDTH',blocker });
function balancedCells(start, end, maximum, minimum = MIN_PANEL_WIDTH_MM) {
  const length = end - start;
  const count = Math.max(1, Math.ceil(length / maximum));
  if (length < minimum - .001 || length / count < minimum - .001) return null;
  return Array.from({ length: count }, (_, index) => ({ x: start + length * index / count, width: length / count }));
}
// Keep full stock pieces; rebalance only the last pair if its remainder is too narrow.
export function stockCells(start,end,maximum,minimum=MIN_PANEL_WIDTH_MM) {
  const length=end-start;
  if(maximum<minimum)return null;
  if(length<minimum-.001) return null;
  const widths=[];let remaining=length;
  while(remaining>maximum+.001){widths.push(maximum);remaining-=maximum;}
  if(remaining<minimum-.001 && widths.length){const previous=widths.pop();widths.push(previous-minimum+remaining,minimum);}
  else widths.push(remaining);
  let x=start;return widths.map(width=>{const cell={x,width};x+=width;return cell;});
}
// Polygonal facade pockets retain the real SIP area in either stock orientation.
function tileManagedFacade(surface,panelWidth,panelLength,rotated){
 const minimum=surface.minPanelWidthMm??MIN_PANEL_WIDTH_MM,maxX=rotated?panelLength:panelWidth,maxY=rotated?panelWidth:panelLength,result=[];
 for(const geometry of surface.geometry){if(polygonAreaMm(geometry)<1)continue;const box=polygonBounds(geometry),columns=stockCells(box.x,box.x+box.width,maxX,minimum),rows=stockCells(box.y,box.y+box.height,maxY,minimum);
  if(!columns||!rows)throw narrowPanelError(surface.name,minimum,{kind:'panel',name:'Участок SIP между элементами фасада',shape:geometry});
  const parts=[];
  for(const column of columns)for(const row of rows)for(const shape of clipping.intersection([geometry],rect(column.x,row.x,column.width,row.width))){const bounds=polygonBounds(shape),area=polygonAreaMm(shape);if(area<1)continue;parts.push({id:`${surface.id}-P${result.length+parts.length+1}`,surfaceId:surface.id,surface:surface.name,floor:surface.floor,thickness:surface.thickness,family:surface.family,shape,...bounds,area,orientation:rotated?'Горизонтально':'Вертикально',upperCourse:row.x>=panelLength});}
  result.push(...mergeNarrowParts(parts,maxX,maxY,surface.name,minimum).map(part=>({...part,blankWidth:rotated?part.height:part.width,blankHeight:rotated?part.width:part.height})));
 }
 return result;
}
function tileStockWall(surface,panelWidth,panelLength) {
  const minimum=surface.minPanelWidthMm??MIN_PANEL_WIDTH_MM;
  if(surface.managedFacade){
    const choices=surface.layout?.direction==='y'?[true]:surface.layout?.direction==='x'?[false]:[false,true];let last;
    for(const rotated of choices)try{const result=tileManagedFacade(surface,panelWidth,panelLength,rotated);if(rotated)surface.automaticDirection='y';return result;}catch(error){if(error.code!=='MIN_PANEL_WIDTH')throw error;last=error;}
    throw last;
  }

  const bounds=polygonBounds(surface.geometry.flat());
  const anchors=[...new Set([bounds.x,bounds.x+bounds.width,...(surface.partitionSeams||[]),...(surface.roofSupportSeams||[]),...(surface.openings||[]).flatMap(o=>[o.x,o.x+o.width])])].sort((a,b)=>a-b);
  const parts=[];
  for(let i=0;i<anchors.length-1;i++){
    const left=anchors[i],right=anchors[i+1];
    const holes=(surface.openings||[]).filter(o=>o.x<(left+right)/2 && o.x+o.width>(left+right)/2).sort((a,b)=>Number(a.sill)-Number(b.sill));
    const spans=[];let cursor=bounds.y;
    for(const hole of holes){if(Number(hole.sill)>cursor+.001)spans.push([cursor,Number(hole.sill)]);cursor=Math.max(cursor,Number(hole.sill)+hole.height);}
    if(cursor<bounds.y+bounds.height-.001)spans.push([cursor,bounds.y+bounds.height]);
    for(const [bottom,top] of spans){
      if(clipping.intersection(surface.geometry,rect(left,bottom,right-left,top-bottom)).reduce((s,p)=>s+polygonAreaMm(p),0)<1)continue;
      const direction=holes.length ? surface.layout.openingDirections?.[holes[0].key]||surface.layout.direction : surface.layout.direction;
      const options=direction==='y'?[true]:direction==='x'||!holes.length?[false]:[false,true];
      const rowMaximum=rotated=>rotated?panelWidth:panelLength;
      // Keep the adjacent spline clear of the board closing the header pocket.
      const columnsFor=maximum=>{
        const cells=stockCells(left,right,maximum,minimum);
        if (!cells || cells.length<2 || !surface.headerClearances || direction && direction!=='auto') return cells;
        const last=cells.at(-1), previous=cells.at(-2);
        const shift=(surface.headerClearances[right]||0)-last.width;
        if (shift>0 && last.width+shift<=maximum && previous.width-shift>=minimum &&
            (cells.length>2 || previous.width-shift>=(surface.headerClearances[left]||0))) {
          previous.width-=shift;
          last.x-=shift;
          last.width+=shift;
        }
        return cells;
      };
      const candidates=options.map(rotated=>({rotated,columns:columnsFor(rotated?panelLength:panelWidth),rows:stockCells(bottom,top,rowMaximum(rotated),minimum)})).filter(c=>c.columns&&c.rows);
      candidates.sort((a,b)=>a.columns.length*a.rows.length-b.columns.length*b.rows.length);
      const best=candidates[0];if(!best)throw narrowPanelError(surface.name,minimum,{kind:'panel',name:`Полоса у проёма: ${Math.round(right-left)} × ${Math.round(top-bottom)} мм`,shape:rect(left,bottom,right-left,top-bottom)});
      for(const column of best.columns){
      let rows=best.rows;
      if(Math.abs(top-bounds.y-bounds.height)<.01){
        const x=column.x,end=x+column.width;
        let high=top,limit=rowMaximum(best.rotated);
        if(surface.topProfile){
          // A vertical step belongs to two different heights. Only count the
          // roofline segments that actually overlap the inside of this blank.
          const heights=[];
          for(let j=1;j<surface.topProfile.length;j++){
            const [a,h]=surface.topProfile[j-1],[b,k]=surface.topProfile[j];
            const from=Math.max(x,a),to=Math.min(end,b);
            if(to<=from)continue;
            for(const pos of [from,to])heights.push(h+(k-h)*(pos-a)/(b-a));
          }
          if(heights.length){
            high=Math.min(top,Math.max(...heights));
            // Only a blank spanning the step may need a lower seam to avoid
            // leaving a narrow sliver on the short side of the upper piece.
            const low=Math.min(...heights);
            if(surface.exterior&&high-bottom>limit+.001&&low>bottom+minimum&&low<high)
              limit=Math.min(limit,Math.max(minimum,low-bottom-minimum));
          }
        }else if(surface.heightStart!=null&&surface.heightEnd!==surface.heightStart){
          const at=pos=>surface.heightStart+(surface.heightEnd-surface.heightStart)*pos/surface.width;
          high=Math.min(top,Math.max(at(x),at(end)));
        }
        rows=stockCells(bottom,high,limit,minimum);
      }
      if(!rows)throw narrowPanelError(surface.name,minimum);
      for(const row of rows){
        for(const shape of clipping.intersection(surface.geometry,rect(column.x,row.x,column.width,row.width))){
        const box=polygonBounds(shape);if(polygonAreaMm(shape)<1)continue;
        parts.push({id:`${surface.id}-P${parts.length+1}`,surfaceId:surface.id,surface:surface.name,floor:surface.floor,
          thickness:surface.thickness,family:surface.family,shape,...box,area:polygonAreaMm(shape),
          blankWidth:best.rotated?box.height:box.width,blankHeight:best.rotated?box.width:box.height,
          orientation:best.rotated?'Горизонтально':'Вертикально',upperCourse:row.x>bottom+.001});
        }
      }
      }
    }
  }
  return mergeNarrowParts(parts,panelWidth,panelLength,surface.name,minimum);
}
export const polygonAreaMm = poly => poly.reduce((sum, ring, index) => {
  const area = Math.abs(ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  return sum + (index ? -area : area);
}, 0);
export const polygonBounds = poly => {
  const points = poly.flat();
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};
const subtract = (shape, holes) => holes.length ? clipping.difference(shape, ...holes) : clipping.union(shape);

// Joints land on both jambs where the minimum panel size permits. Remaining bays are balanced
// between fixed points and never exceed the selected frame step.
export function wallPanelColumns(bounds, step, openings = [], minimum=MIN_PANEL_WIDTH_MM) {
  const start = bounds.x, end = bounds.x + bounds.width;
  const anchors = [start, end];
  const distanceToGrid = value => {
    const remainder = ((value - start) % step + step) % step;
    return Math.min(remainder, step - remainder);
  };
  for (const opening of [...openings].sort((a,b) => a.x - b.x)) {
    const candidates = [opening.x, opening.x + opening.width]
      .filter(value => value > start + 1 && value < end - 1);
    if (!candidates.length) continue;
    candidates.sort((a,b) => {
      const score = value => distanceToGrid(value) + (Math.min(...anchors.map(anchor => Math.abs(value-anchor))) < step * .25 ? step : 0);
      return score(a) - score(b);
    });
    for(const chosen of candidates) if (anchors.every(value => Math.abs(value - chosen) >= minimum)) anchors.push(chosen);
  }
  anchors.sort((a,b) => a-b);
  const columns = [];
  for (let index=0; index<anchors.length-1; index++) {
    const left=anchors[index], right=anchors[index+1];
    const pieces = balancedCells(left, right, step,minimum);
    if (!pieces) return [];
    columns.push(...pieces);
  }
  return columns;
}

// Horizontal wall panels are cut as bands at the sill and lintel levels.
// This avoids long, narrow L-shaped remnants around doors and windows.
function tileHorizontalWall(surface, panelWidth, panelLength) {
  const minimum=surface.minPanelWidthMm??MIN_PANEL_WIDTH_MM;
  const bounds = polygonBounds(surface.geometry.flat());
  const bottom = bounds.y, top = bounds.y + bounds.height;
  const levels = [...new Set([bottom, top, ...surface.openings.flatMap(opening => [Number(opening.sill), Number(opening.sill) + opening.height])])]
    .filter(value => value >= bottom && value <= top).sort((a,b) => a-b);
  const parts = [];
  for (let band = 0; band < levels.length - 1; band++) {
    const y1 = levels[band], y2 = levels[band + 1];
    const rows = balancedCells(y1, y2, panelWidth,minimum);
    if (!rows) throw narrowPanelError(surface.name,minimum);
    const active = surface.openings.filter(opening => Number(opening.sill) < (y1+y2)/2 && Number(opening.sill)+opening.height > (y1+y2)/2)
      .map(opening => [opening.x, opening.x+opening.width]).sort((a,b)=>a[0]-b[0]);
    const spans = [];
    let cursor = bounds.x;
    for (const [left,right] of active) { if (left > cursor + .001) spans.push([cursor,left]); cursor = Math.max(cursor,right); }
    if (cursor < bounds.x+bounds.width-.001) spans.push([cursor,bounds.x+bounds.width]);
    for (const [left,right] of spans) {
      const columns = balancedCells(left,right,panelLength,minimum);
      if (!columns) throw narrowPanelError(surface.name,minimum);
      for (const row of rows) for (const column of columns) {
        for(const shape of clipping.intersection(surface.geometry,rect(column.x,row.x,column.width,row.width))){
        const box = polygonBounds(shape);
        parts.push({ id: `${surface.id}-P${parts.length+1}`, surfaceId:surface.id, surface:surface.name,
          floor:surface.floor, thickness:surface.thickness, family:surface.family, shape, ...box,
          blankWidth:box.height, blankHeight:box.width, area:polygonAreaMm(shape), upperCourse:row.x>=bottom+panelLength });}

      }
    }
  }
  return parts;
}

function mergeNarrowParts(parts, panelWidth, panelLength, label, minimum=MIN_PANEL_WIDTH_MM) {
  const result = [...parts];
  for (let attempts = 0; attempts < parts.length; attempts++) {
    const index = result.findIndex(part => Math.min(part.width,part.height) < minimum-.001);
    if (index < 0) return result;
    const thin = result[index];
    let best = null;
    for (let otherIndex=0; otherIndex<result.length; otherIndex++) {
      if (otherIndex===index) continue;
      const other=result[otherIndex];
      if (thin.x>other.x+other.width+.001 || other.x>thin.x+thin.width+.001 ||
          thin.y>other.y+other.height+.001 || other.y>thin.y+thin.height+.001) continue;
      const shape=clipping.union(thin.shape,other.shape);
      if (shape.length!==1) continue;
      const box=polygonBounds(shape[0]);
      if (box.width>panelWidth+.001 || box.height>panelLength+.001) continue;
      const score=box.width*box.height - thin.width*thin.height - other.width*other.height;
      if (!best || score<best.score) best={otherIndex,shape:shape[0],box,score};
    }
    if (!best) throw narrowPanelError(label,minimum,{kind:'panel',name:`Узкая деталь ${Math.round(Math.min(thin.width,thin.height))} мм`,shape:thin.shape});
    const survivor=result[best.otherIndex];
    result[best.otherIndex]={...survivor,shape:best.shape,...best.box,area:polygonAreaMm(best.shape),upperCourse:survivor.upperCourse||thin.upperCourse};
    result.splice(index,1);
  }
  if (result.some(part=>Math.min(part.width,part.height)<minimum-.001)) throw narrowPanelError(label,minimum);
  return result;
}

const mergeWalls = segments => {
  const groups = new Map();
  for (const [a, b] of segments) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) continue;
    let ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
    if (ux < -1e-8 || (Math.abs(ux) < 1e-8 && uy < 0)) { ux = -ux; uy = -uy; }
    const offset = -uy * a.x + ux * a.y, key = `${ux.toFixed(6)}:${uy.toFixed(6)}:${offset.toFixed(3)}`;
    if (!groups.has(key)) groups.set(key, { ux, uy, offset, spans: [] });
    const x = ux * a.x + uy * a.y, y = ux * b.x + uy * b.y;
    groups.get(key).spans.push([Math.min(x, y), Math.max(x, y)]);
  }
  const result = [];
  for (const { ux, uy, offset, spans } of groups.values()) {
    const merged = [];
    for (const span of spans.sort((a, b) => a[0] - b[0])) {
      const last = merged.at(-1);
      if (last && span[0] <= last[1] + 0.001) last[1] = Math.max(last[1], span[1]);
      else merged.push([...span]);
    }
    merged.forEach(([start, end]) => result.push([{ x: ux * start - uy * offset, y: uy * start + ux * offset }, { x: ux * end - uy * offset, y: uy * end + ux * offset }]));
  }
  return result;
};

// A staggered run ending just past a seam may leave a strip shorter than
// the minimum. Try the nearest vertex/clearance offsets in panel coordinates.
// A common offset keeps the half-panel stagger and the opposite edge is
// checked by the same clipping and minimum tests as all other parts.
function retryDeckGrid(surface, panelWidth, panelLength, step, staggered, bounds, width, minimum) {
  const vertices = surface.geometry.flat(2);
  const candidates = (axis, pitch, halfPitch) => {
    const offsets = new Set();
    for (const point of vertices) for (const edge of [-minimum, 0, minimum]) {
      const distance = point[axis] - (axis ? bounds.y : bounds.x) + edge;
      const repeat = halfPitch ? pitch / 2 : pitch;
      const shift = distance - Math.round(distance / repeat) * repeat;
      if (Math.abs(shift) > .001) offsets.add(Math.round(shift * 1000) / 1000);
    }
    return [...offsets].sort((a,b) => Math.abs(a) - Math.abs(b)).slice(0, 12);
  };
  const ys = candidates(1, panelLength, staggered && surface.staggered !== false);
  const xs = candidates(0, width, false);
  // Keep the balanced column widths first. Only move transverse joints
  // if no longitudinal shift works (for example beside an opening).
  const trials = [...ys.map(y => [0,y]), ...xs.map(x => [x,0]),
    ...xs.slice(0,4).flatMap(x => ys.slice(0,4).map(y => [x,y]))];
  for (const [dx,dy] of trials) {
    const layout = { ...surface.layout };
    if (dx) layout.originX = bounds.x + dx;
    if (dy) layout.originY = bounds.y + dy;
    try {
      const parts = tileSurface({ ...surface, layout }, panelWidth, panelLength, step, staggered);
      if (parts.length) return parts;
    } catch (error) {
      if (error.code !== 'MIN_PANEL_WIDTH') throw error;
    }
  }
}

// Each connected polygon is a separate labelled part, including concave cuts
// and holes. A stock blank is its bounding rectangle, never its net area.
export function tileSurface(surface, panelWidth, panelLength, step, staggered) {
  const minimum=surface.minPanelWidthMm??MIN_PANEL_WIDTH_MM;
  if (surface.blocked || surface.frameOnly || !surface.geometry.length) return [];
  if(surface.id.startsWith('ФР-')&&surface.layout?.direction==='y'&&!['originX','originY','step'].some(k=>presentNumber(surface.layout[k])))return tileManagedFacade(surface,panelWidth,panelLength,true);
  if(surface.gableColumns?.length&&surface.layout?.direction!=='y'){
    const bounds=polygonBounds(surface.geometry.flat()),result=[];
    for(const [index,column]of surface.gableColumns.entries()){
      const rotated=column.width>panelWidth+.01;
      if(column.width>(rotated?panelLength:panelWidth)+.01||rotated&&!surface.gableAllowRotation)throw narrowPanelError(surface.name+' · ширина между стойками стены не помещается в панель',minimum);
      const height=rotated?panelWidth:panelLength,rows=balancedCells(bounds.y,bounds.y+bounds.height,height,minimum);
      if(!rows)throw narrowPanelError(surface.name,minimum);
      const pieces=[];
      for(const [row,cell]of rows.entries())for(const shape of clipping.intersection(surface.geometry,rect(column.x,cell.x,column.width,cell.width))){
        const box=polygonBounds(shape),area=polygonAreaMm(shape);if(area<1)continue;
        pieces.push({id:`${surface.id}-P${index+1}.${row+1}.${pieces.length+1}`,surfaceId:surface.id,surface:surface.name,floor:surface.floor,thickness:surface.thickness,family:surface.family,shape,...box,area,blankWidth:rotated?box.height:box.width,blankHeight:rotated?box.width:box.height,orientation:rotated?'Горизонтально':'Вертикально',upperCourse:row>0});
      }
      result.push(...mergeNarrowParts(pieces,rotated?panelLength:panelWidth,height,surface.name,minimum));
    }
    return result;
  }
  if((surface.bearingCuts?.length || surface.floorPartitionCuts?.length) && !surface.bearingTiled){
    const bounds=polygonBounds(surface.geometry.flat());
    const xs=[bounds.x,bounds.x+bounds.width],ys=[bounds.y,bounds.y+bounds.height];
    const cuts=fullSpanBearingCuts({...surface,bearingCuts:[...(surface.bearingCuts||[]),...(surface.floorPartitionCuts||[])]});
    for(const e of cuts){if(Math.abs(e.a.x-e.b.x)<.001)xs.push(mm(e.a.x));else if(Math.abs(e.a.y-e.b.y)<.001)ys.push(mm(e.a.y));}
    const clean=(values,min,max)=>[...new Set(values.filter(v=>v>=min&&v<=max))].sort((a,b)=>a-b);
    const xx=clean(xs,bounds.x,bounds.x+bounds.width),yy=clean(ys,bounds.y,bounds.y+bounds.height),parts=[];
    for(let i=0;i<xx.length-1;i++)for(let j=0;j<yy.length-1;j++){
      const geometry=clipping.intersection(surface.geometry,rect(xx[i],yy[j],xx[i+1]-xx[i],yy[j+1]-yy[j]));
      if(!geometry.length)continue;
      const zone={...surface,bearingTiled:true,geometry,lockedGrid:['originX','originY'].some(k=>presentNumber(surface.layout?.[k])),layout:{...surface.layout,originX:undefined,originY:undefined}};
      parts.push(...tileSurface(zone,panelWidth,panelLength,step,staggered).map(p=>({...p,id:`${surface.id}-P${parts.length+1}-${i+1}.${j+1}-${p.id.split('-P')[1]}`})));
    }
    if(parts.some(p=>Math.min(p.width,p.height)<minimum-.01))throw narrowPanelError(surface.name,minimum);
    return parts;
  }
  if(surface.stockWall && !presentNumber(surface.layout?.originX) && !presentNumber(surface.layout?.originY) && !presentNumber(surface.layout?.step))
    return tileStockWall(surface,panelWidth,panelLength);
  if (surface.layout?.direction === 'y' && !surface.horizontal && !surface.id.startsWith('ФР-') && !surface.managedFacade && surface.openings?.length &&
      !presentNumber(surface.layout?.originX) && !presentNumber(surface.layout?.originY))
    return tileHorizontalWall(surface, panelWidth, panelLength);
  if (surface.layout?.direction === 'y' && !surface.transposed) {
    const swap = shape => shape.map(r => r.map(([x,y]) => [y,x]));
    const parts = tileSurface({ ...surface, transposed: true, geometry: surface.geometry.map(swap), layout: { ...surface.layout, originX: surface.layout.originY, originY: surface.layout.originX } }, panelWidth, panelLength, step, staggered);
    return parts.map(part => { const shape = swap(part.shape); return { ...part, blankWidth: part.width, blankHeight: part.height, shape, ...polygonBounds(shape) }; });
  }
  const bounds = polygonBounds(surface.geometry.flat());
  const width = Math.min(panelWidth, surface.layoutWidth || panelWidth, step);
  const cells = Math.ceil(bounds.width / width) * (Math.ceil(bounds.height / panelLength) + 1);
  if (cells > 10000) throw new Error(`${surface.name}: более 10 000 ячеек. Проверьте размеры и шаг.`);
  const parts = [];
  const originX = presentNumber(surface.layout?.originX) ? Number(surface.layout.originX) : bounds.x;
  const originY = presentNumber(surface.layout?.originY) ? Number(surface.layout.originY) : bounds.y;
  const firstColumn = Math.floor((bounds.x - originX) / width);
  const adaptive = !surface.horizontal && surface.openings?.length && !presentNumber(surface.layout?.originX)
    ? wallPanelColumns(bounds, width, surface.openings,minimum) : null;
  const firstX = originX + firstColumn * width;
  const columns = adaptive || (!presentNumber(surface.layout?.originX) ? balancedCells(bounds.x,bounds.x+bounds.width,width,minimum) : null) || Array.from({ length: Math.ceil((bounds.x + bounds.width - firstX) / width) }, (_, index) => ({
    x: originX + (firstColumn + index) * width, width, column: firstColumn + index,
  })).filter(item => item.x < bounds.x + bounds.width - 0.01);
  if (!columns.length) throw narrowPanelError(surface.name,minimum);
  for (let index = 0; index < columns.length; index++) {
    const { x, width: cellWidth } = columns[index];
    const column = columns[index].column ?? index;
    const shift = staggered && surface.horizontal && surface.staggered !== false && column % 2 ? panelLength / 2 : 0;
    const firstRow = Math.floor((bounds.y - originY + shift) / panelLength);
    const rows = !presentNumber(surface.layout?.originY) && !shift && !surface.horizontal
      ? balancedCells(bounds.y,bounds.y+bounds.height,panelLength,minimum)?.map((cell,i)=>({y:cell.x,height:cell.width,row:i}))
      : null;
    if (!rows && !surface.horizontal && !presentNumber(surface.layout?.originY) && !shift) throw narrowPanelError(surface.name,minimum);
    const rowCells = rows || Array.from({ length: Math.ceil((bounds.y+bounds.height-(originY+firstRow*panelLength-shift))/panelLength) }, (_,i)=>({y:originY+(firstRow+i)*panelLength-shift,height:panelLength,row:firstRow+i}));
    for (const {y,height,row} of rowCells) {
      const pieces = clipping.intersection(surface.geometry, rect(x, y, cellWidth, height));
      pieces.forEach((shape, fragment) => {
        const area = polygonAreaMm(shape);
        if (area < 1) return;
        const box = polygonBounds(shape);
        parts.push({ id: `${surface.id}-P${column + 1}.${row + 1}${fragment ? `.${fragment + 1}` : ''}`, surfaceId: surface.id, surface: surface.name, floor: surface.floor, thickness: surface.thickness, family: surface.family, shape, ...box, area, upperCourse: !surface.horizontal && row > 0 });
      });
    }
  }
  try {
    return mergeNarrowParts(parts,panelWidth,panelLength,surface.name,minimum);
  } catch (error) {
    if (error.code !== 'MIN_PANEL_WIDTH' || !surface.horizontal || !/-(ПТ|ПОЛ)$/.test(surface.id)
      || surface.manual || surface.lockedGrid || ['originX','originY','step'].some(k => presentNumber(surface.layout?.[k]))) throw error;
    const shifted = retryDeckGrid(surface, panelWidth, panelLength, step, staggered, bounds, width, minimum);
    if (!shifted) throw error;
    return shifted;
  }
}

// A failed automatic horizontal layout may use the other stock orientation.
// Explicit project grids/directions are never overridden.
export function tileProductionSurface(surface, panelWidth, panelLength, step, staggered) {
  const minimum=surface.minPanelWidthMm??MIN_PANEL_WIDTH_MM;
  try { return tileSurface(surface,panelWidth,panelLength,step,staggered); }
  catch(error) {
    const layout=surface.layout||{};
    if(error.code==='MIN_PANEL_WIDTH'&&surface.gableColumns?.length&&
      !['originX','originY','step'].some(key=>presentNumber(layout[key]))&&(!layout.direction||layout.direction==='auto')){
      // A taper may leave an unusable fragment between otherwise valid wall joints.
      // Keep the gable complete and flag the changed joint pattern for review.
      for(const direction of ['x','y'])try{
        const parts=direction==='y'?tileManagedFacade({...surface,gableColumns:undefined},panelWidth,panelLength,true):tileSurface({...surface,gableColumns:undefined,layout:{...layout,direction}},panelWidth,panelLength,step,staggered);
        surface.gableColumns=undefined;surface.automaticGableDirection=direction;
        return parts;
      }catch(retryError){if(retryError.code!=='MIN_PANEL_WIDTH')throw retryError;}
    }
    if(error.code!=='MIN_PANEL_WIDTH'||!surface.horizontal||(layout.direction&&layout.direction!=='auto')||
      ['originX','originY','step'].some(key=>presentNumber(layout[key])))throw error;
    try {
      const parts=tileSurface({...surface,layout:{...layout,direction:'y'}},panelWidth,panelLength,step,staggered);
      surface.automaticDirection='y';
      return parts;
    } catch(rotatedError) {
      if(rotatedError.code!=='MIN_PANEL_WIDTH'||!surface.roofFaceId)throw rotatedError;
      // A triangular hip can leave a sub-250 mm tip on both default axes.
      // Move only an automatic grid; project-set grids remain untouched.
      const bounds=polygonBounds(surface.geometry.flat()),width=Math.min(panelWidth,surface.layoutWidth||panelWidth,step);
      const offsets=(size)=>[0,minimum,size/4,size/2,3*size/4].filter((value,index,list)=>value<size&&list.indexOf(value)===index);
      let best=null;
      for(const direction of ['x','y'])for(const dx of offsets(width))for(const dy of offsets(panelLength)){
        let parts;
        try { parts=tileSurface({...surface,layout:{...layout,direction,originX:bounds.x+dx,originY:bounds.y+dy}},panelWidth,panelLength,step,staggered); }
        catch{continue;}
        const waste=parts.reduce((sum,part)=>sum+part.width*part.height-part.area,0),score=waste+parts.length;
        if(!best||score<best.score)best={parts,score,direction,originX:bounds.x+dx,originY:bounds.y+dy};
      }
      if(!best)throw rotatedError;
      surface.automaticRoofGrid={direction:best.direction,originX:best.originX,originY:best.originY};
      return best.parts;
    }
  }
}

// Group only truly identical local contours; position and wall name do not
// affect the fabrication shape, while thickness, family and handed cuts do.
export function groupPanels(parts = []) {
  const groups = new Map();
  const ringKey = (ring, x, y) => {
    const points = ring.at(-1)?.[0] === ring[0]?.[0] && ring.at(-1)?.[1] === ring[0]?.[1]
      ? ring.slice(0, -1) : ring;
    const local = points.map(([px, py]) => [round(px - x), round(py - y)]);
    const rotations = sequence => sequence.map((_, index) => JSON.stringify([...sequence.slice(index), ...sequence.slice(0,index)]));
    return [...rotations(local), ...rotations([...local].reverse())].sort()[0];
  };
  for (const part of parts) {
    const key = JSON.stringify([part.family, part.thickness, round(part.width), round(part.height),
      round(part.blankWidth??part.width),round(part.blankHeight??part.height),
      part.processing||'',part.nodeRef||'',
      part.shape.map(ring => ringKey(ring, part.x, part.y)).sort()]);
    const group = groups.get(key);
    if (group) { group.qty++; group.instances.push(part.id); }
    else groups.set(key, { id: part.id, definitionKey: `panel:${key}`, part, qty: 1, instances: [part.id] });
  }
  return [...groups.values()];
}

export const MARK_LEGEND={П:'СИП-панель',У:'Укосина',С:'Стойка',Д:'Доска / обвязка / перемычка',Ш:'Шпонка / соединитель',Б:'Брус / балка',СТ:'Стропило',О:'Обрешётка',К:'Контробрешётка',ПР:'Прогон',Р:'Прочая проектная деталь'};
export function assignProductionMarks(parts,members,savedRegistry) {
  const {registry,allocate}=createMarkAllocator(savedRegistry);
  const byId=new Map(parts.map(p=>[p.id,p]));
  groupPanels(parts).forEach(g=>{const mark=allocate(g.definitionKey,'П');g.instances.forEach(id=>{byId.get(id).displayMark=mark;});});
  for(const g of groupMembers(members)){
    const name=g.member.material||'',prefix=/укосин/i.test(name)?'У':/стойк/i.test(name)?'С':/контробреш/i.test(name)?'К':/обреш/i.test(name)?'О':/стропил/i.test(name)?'СТ':/прогон/i.test(name)?'ПР':/шпонк|соединител|термобрус/i.test(name)?'Ш':/брус|балк/i.test(name)?'Б':/доск|обвяз|перемыч/i.test(name)?'Д':'Р';
    const mark=allocate(g.definitionKey,prefix);
    g.instances.forEach(m=>{m.displayMark=mark;});
  }
  for(const item of [...parts,...members]) if(!item.persistentId)item.identityStatus='derived-position';
  return registry;
}

export function groupMembers(members = []) {
  const groups = new Map();
  for (const member of members) {
    const key = JSON.stringify([member.material,member.profile,round(member.length),round(member.cutLength),
      member.source,member.processing || '',member.nodeRef || '',member.excluded === true,(member.notches||[]).map(n=>[n.type,n.offsetMm,n.lengthMm,n.depthMm])]);
    const group = groups.get(key);
    if (group) { group.qty++; group.instances.push(member); }
    else groups.set(key,{ id:member.id, definitionKey:`member:${key}`, member, qty:1, instances:[member] });
  }
  return [...groups.values()];
}

export function starterBoardPlan(surfaces = [], members = []) {
  return surfaces.filter(surface=>/^Э1-С\d+$/.test(surface.id) && !surface.blocked && surface.planStart && surface.planEnd).map(surface=>{
    const boards=members.filter(member=>member.surfaceId===surface.id && !member.excluded && !member.seam && member.a &&
      Math.abs((member.axisA||member.a)[1])<.01 && Math.abs((member.axisB||member.b)[1])<.01).map(member=>({
        id:member.id,start:Math.min(member.a[0],member.b[0]),end:Math.max(member.a[0],member.b[0]),
        length:round(Math.abs(member.b[0]-member.a[0])),cutLength:member.cutLength,profile:member.profile,
      })).sort((a,b)=>a.start-b.start);
    const openings=(surface.openings||[]).map(opening=>({id:opening.id,name:opening.name,type:opening.type,
      start:opening.x,end:opening.x+opening.width,width:opening.width,sill:Number(opening.sill)||0,
      noBoard:opening.gap || Number(opening.sill)===0})).sort((a,b)=>a.start-b.start);
    return {id:surface.id,name:surface.name,start:surface.planStart,end:surface.planEnd,
      length:surface.width,boards,openings};
  });
}

// Split collinear edges at every endpoint. Shared seams are counted once,
// including T-joints of the staggered layout and edges interrupted by openings.
export function connectionSegments(parts, continuous = false) {
  const lines = new Map();
  for (const part of parts) for (const ring of part.shape) for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 0.01) continue;
    let ux = (b[0] - a[0]) / length, uy = (b[1] - a[1]) / length;
    if (ux < -1e-8 || (Math.abs(ux) < 1e-8 && uy < 0)) { ux = -ux; uy = -uy; }
    const offset = -uy * a[0] + ux * a[1];
    const key = `${ux.toFixed(6)}:${uy.toFixed(6)}:${offset.toFixed(3)}`;
    if (!lines.has(key)) lines.set(key, { ux, uy, offset, spans: [] });
    const start = ux * a[0] + uy * a[1], end = ux * b[0] + uy * b[1];
    lines.get(key).spans.push({ start: Math.min(start, end), end: Math.max(start, end), id: part.id });
  }
  const result = [];
  for (const { ux, uy, offset, spans } of lines.values()) {
    const lineStart = result.length;
    const stops = [...new Set(spans.flatMap(s => [round(s.start), round(s.end)]))].sort((a, b) => a - b);
    for (let i = 0; i < stops.length - 1; i++) {
      const start = stops[i], end = stops[i + 1], mid = (start + end) / 2;
      const adjacent = spans.filter(s => s.start < mid && s.end > mid).map(s => s.id);
      if (!adjacent.length || end - start < 0.01) continue;
      const segment = { a: [round(ux * start - uy * offset), round(uy * start + ux * offset)], b: [round(ux * end - uy * offset), round(uy * end + ux * offset)], length: Math.ceil(end - start - 0.001), seam: adjacent.length > 1, panels: [...new Set(adjacent)] };
      const previous = result.at(-1);
      if (continuous && segment.seam && result.length > lineStart && previous.seam && Math.hypot(previous.b[0]-segment.a[0], previous.b[1]-segment.a[1]) < .01) {
        previous.b = segment.b; previous.length = Math.ceil(Math.hypot(previous.b[0]-previous.a[0],previous.b[1]-previous.a[1])-.001); previous.panels = [...new Set([...previous.panels, ...segment.panels])];
      } else result.push(segment);
    }
  }
  return result;
}

export function packPanelBlanks(parts, stockWidth, stockLength, kerf = 0, allowRotation = false) {
  const sheets = [], unplaced = [];
  const sorted = [...parts].sort((a, b) => b.height - a.height || b.width - a.width || a.id.localeCompare(b.id));
  for (const part of sorted) {
    let width = Math.ceil(round(part.blankWidth ?? part.width)), height = Math.ceil(round(part.blankHeight ?? part.height)), rotated = false;
    if (allowRotation && height <= stockWidth && width <= stockLength && (width > stockWidth || height > stockLength || (width > height && sheets.some(s => s.material === `${part.family}/${part.thickness}` && s.shelves.some(sh => width <= sh.height && sh.used + kerf + height <= stockWidth))))) { [width, height] = [height, width]; rotated = true; }
    const material = `${part.family}/${part.thickness}`;
    if (width > stockWidth || height > stockLength) { unplaced.push(part.id); continue; }
    let placement;
    for (const sheet of sheets.filter(s => s.material === material)) {
      for (const shelf of sheet.shelves) if (height <= shelf.height && shelf.used + kerf + width <= stockWidth) {
        placement = { sheet, shelf, x: shelf.used + kerf }; break;
      }
      if (placement) break;
      const y = sheet.shelves.reduce((sum, s) => sum + s.height + kerf, 0);
      if (y + height <= stockLength) {
        const shelf = { y, height, used: 0 }; sheet.shelves.push(shelf); placement = { sheet, shelf, x: 0 }; break;
      }
    }
    if (!placement) {
      const shelf = { y: 0, height, used: 0 };
      const sheet = { id: `Л-${sheets.length + 1}`, material, thickness: part.thickness, family: part.family, shelves: [shelf], parts: [], width: stockWidth, height: stockLength };
      sheets.push(sheet); placement = { sheet, shelf, x: 0 };
    }
    const { sheet, shelf, x } = placement;
    sheet.parts.push({ id: part.id, displayMark:part.displayMark, x, y: shelf.y, width, height, rotated });
    shelf.used = x + width;
  }
  const remnants = sheets.flatMap(sheet => {
    const right = sheet.shelves.filter(s => stockWidth - s.used - kerf > 0).map(s => ({ sheet: sheet.id, x: s.used + kerf, y: s.y, width: stockWidth - s.used - kerf, height: s.height }));
    const y = sheet.shelves.reduce((sum,s)=>sum+s.height+kerf,0);
    return [...right, ...(y < stockLength ? [{ sheet: sheet.id, x:0, y, width:stockWidth, height:stockLength-y }] : [])];
  });
  const stockArea = sheets.length * stockWidth * stockLength;
  return { sheets, unplaced, remnants, wastePercent: stockArea ? 100 * (1 - parts.filter(p => !unplaced.includes(p.id)).reduce((sum,p)=>sum+(p.area ?? p.width*p.height),0)/stockArea) : 0 };
}

function applyMemberOverrides(members,surfaces,settings,issue,overrideKeys){
  for(const member of members.filter(m=>!m.key&&m.source!=='Ручная деталь'&&m.source!=='Проектная опора')){
    const owner=surfaces.find(s=>s.id===member.surfaceId);
    member.key=`detail:${member.id}:${cuttingRevision([owner?.layoutKey,member.a,member.b,member.profile,member.length,member.source])}`;
    overrideKeys.add(member.key);member.geometricLength=member.length;member.estimateProfile=member.profile;
    const override=settings.memberOverrides[member.key]||{};
    if(override.profile && (typeof override.profile!=='string'||!/^\d+(?:[×хx]\d+)+$/.test(override.profile.trim())||override.profile.trim().split(/[×хx]/).some(v=>Number(v)<=0))){issue('MEMBER_OVERRIDE',`${member.id}: неверное сечение`,member.key);member.excluded=true;continue;}
    const length=presentNumber(override.length)?Number(override.length):member.length;
    if(!(length>0&&length<=100000)){issue('MEMBER_OVERRIDE',`${member.id}: неверная производственная длина`,member.key);member.excluded=true;continue;}
    if((override.exclude||override.profile||presentNumber(override.length))&&!override.nodeRef?.trim())issue('MEMBER_NODE',`${member.id}: для изменения или исключения укажите рабочий узел`,member.key);
    const endCutExtra=member.endCutOutline&&!presentNumber(override.length)?Math.max(...member.endCutOutline.map(p=>p[0]))-Math.min(...member.endCutOutline.map(p=>p[0]))-member.length:0;
    member.length=length;member.cutLength=Math.ceil(length+Math.max(0,endCutExtra))+2*Number(settings.endAllowanceMm||0);
    member.profile=override.profile?.trim()||member.profile;member.nodeRef=override.nodeRef||member.nodeRef||'';member.processing=override.processing||member.processing||'';member.excluded=override.exclude===true;
  }
}

export function priceTails(assembly,settings,prices){
  const members=assembly.members.map(m=>({...m}));
  applyMemberOverrides(members,[],settings,()=>{},new Set());
  const tails=reviewTails(assembly,members,settings,prices);
  if(!tails.applied)return tails;
  const cuts=new Map(tails.pairs.map(t=>[t.id,t.short]));
  const main=members.filter(m=>m.material==='Стропило'&&!m.excluded).map(m=>cuts.get(m.id)||m);
  return {...tails,mainStock:packMembers(main,6000,Number(settings.kerfMm))};
}

export function portalStock(assembly,settings){
  const parts=assembly.members.filter(m=>m.portal).map(m=>({...m}));
  applyMemberOverrides(parts,[],settings,()=>{},new Set());
  return packMembers(parts.filter(m=>!m.excluded),6000,Number(settings.kerfMm)||0);
}

// Price provisional layouts without authorising any saw cut or changing the project.
// Price the same pieces as the shop list, without releasing unfinished joints.
export function roofStockMinimum(project,calculation,existing){
  const settings=normalizeProductionCutting(project.settings.productionCutting);
  const assembly=existing||calculateAssemblyPlan(project,calculation,settings);
  const groups=new Map();
  for(const m of assembly.members){
    if(m.excluded||m.lathPreview)continue;
    const id=m.profile==='25×100'&&m.material==='Обрешётка'?'MAT-025':
      m.profile==='100×150'&&m.material==='Мауэрлат'?'MAT-018':
      m.profile==='50×150'&&m.material==='Мауэрлат'?'MAT-023':
      m.profile==='150×100'&&m.id.startsWith('platform:')&&/мауэрлат/i.test(m.material)?'MAT-020':'';
    if(!id)continue;
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push({...m});
  }
  const minimum=new Map();
  // If a wall plate was split, recheck its actual bearing in the same
  // geometry that will go to the shop. Never price a stale unsupported cut.
  const recheck=Object.entries(settings.memberOverrides).some(([key,o])=>key.startsWith('detail:КР-М')&&o?.stockBreaksMm);
  const plates=recheck?calculateProductionCutting(project,calculation,{wallPlateOnly:true}):[];
  for(const [id,items] of groups){
    applyMemberOverrides(items,[],settings,()=>{},new Set());
    if(recheck)for(const item of items.filter(isWallPlate)){
      const checked=plates.find(m=>m.key===item.key);
      item.plateAxes=checked?.plateAxes||[];
      if(checked){item.a=checked.a;item.b=checked.b;}
    }
    const pieces=stockJointPieces(items,settings,new Map()).pieces.filter(m=>!m.excluded);
    const stock=packMembers(pieces,6000,Number(settings.kerfMm)||0);
    const pending=pieces.filter(m=>m.cutLength>6000);
    const usable=Math.max(1,6000-2*(Number(settings.endAllowanceMm)||0));
    const extra=pending.reduce((n,m)=>n+Math.ceil(m.length/usable),0);
    minimum.set(id,{count:stock.bars.length+extra,pending:pending.length});
  }
  return minimum;
}

export function budgetBinding(project,foundation){
  if(foundation.bindingType!=='boards'||!['screw','reinforcedConcrete'].includes(foundation.foundationType))return;
  const settings=normalizeProductionCutting(project.settings.productionCutting);
  const members=[],issues=[];
  const binding=buildBinding(project,{foundation},settings,members,issues);
  const piles=foundation.points.map(p=>[Math.round(p.x*1000),Math.round(p.y*1000)]);
  const assembly={binding,piles,foundationType:foundation.foundationType};
  applyMemberOverrides(members,[],settings,(_,message)=>issues.push(message),new Set());
  const stations=new Map(binding.map(l=>[l.id,supportStations(l,piles)]));
  const checked=stockJointPieces(members,settings,stations);
  const review=bindingReview(assembly,members,settings,foundation,new Map(checked.issues.map(i=>[i.target,i.message])),stations);
  const proposed=new Map(review.packages.filter(e=>!e.blocked).flatMap(e=>[...e.options,...e.confirmed].map(row=>[row.key,row.lengths])));
  const allowance=Math.max(0,Number(settings.endAllowanceMm)||0)*2;
  const stock=review.stock;
  const pieces=[];let unresolved=0;
  for(const m of members){
    if(m.excluded)continue;
    if(m.profile!==foundation.bindingProfile)issues.push(m.id+' · изменено сечение, проверьте цену');
    const lengths=proposed.get(m.key)||[m.length];
    lengths.forEach((length,i)=>{
      const cutLength=Math.ceil(length)+allowance;
      if(cutLength>stock){unresolved+=Math.ceil(length/Math.max(1,stock-allowance));return;}
      pieces.push({...m,id:m.id+'/'+i,cutLength});
    });
  }
  const bars=packMembers(pieces,stock,Math.max(0,Number(settings.kerfMm)||0)).bars;
  const cut=bars.length+unresolved,axes=foundation.boardCount,count=Math.max(axes,cut);
  const [width,height]=foundation.bindingProfile.split('×').map(Number);
  foundation.axisBoardCount=axes;
  foundation.boardCount=count;
  foundation.boardVolume=Number((count*stock*width*height/1e9).toFixed(9));
  foundation.purchaseBoardLength=count*stock/1000;
  foundation.boardWasteLength=Number((foundation.purchaseBoardLength-foundation.requiredBoardLength).toFixed(3));
  foundation.bindingBudget={axes,cut,count,unresolved,issues,
    preliminary:!!(issues.length||review.conflicts.length||unresolved||settings.kerfMm===''||settings.endAllowanceMm===''||
      review.packages.some(p=>p.options.length||p.requiresReview||p.blocked))};
}

// Compare complete tilings using the same supported & trimmed splines as the cut list.
// The 4 m threshold is a diagnostic, not a declared load-carrying capacity.
function chooseDeckGrid(surface, plan, settings, width, length, step) {
  const config=surface.layout||{};
  if (!surface.supportFloor || !plan || surface.blocked || config.direction&&config.direction!=='auto' ||
      ['originX','originY','step'].some(k=>presentNumber(config[k])) ||
      Object.keys(settings.memberOverrides).some(k=>k.startsWith(surface.layoutKey+':')||
        surface.layoutFallbackKey&&k.startsWith(surface.layoutFallbackKey+':'))) return null;
  const area=surface.geometry.reduce((sum,g)=>sum+polygonAreaMm(g),0);
  const limit=Math.min(Number(settings.ceilingMaxSpanMm)>0?Number(settings.ceilingMaxSpanMm):4000,4000);
  const face=settings.profileMode==='estimate'?45:Number(settings.edgeWidthMm);
  const minimum=surface.minPanelWidthMm??MIN_PANEL_WIDTH_MM;
  function evaluate(direction) {
    let pieces;
    try {pieces=tileSurface({...surface,layout:{...config,direction}},width,length,step,settings.staggered);}
    catch(e){if(e.code==='MIN_PANEL_WIDTH')return null;throw e;}
    if(!pieces.length || pieces.some(p=>Math.min(p.width,p.height)<minimum-.01) ||
      Math.abs(pieces.reduce((sum,p)=>sum+p.area,0)-area)>Math.max(2,area*1e-7))return null;
    const segments=splitConnectorsAtBearing(connectionSegments(pieces,true),surface.bearingCuts);
    const edges=segments.filter(s=>!s.seam).map(s=>({...s,faceWidth:face}));
    const seams=segments.filter(s=>s.seam).map(s=>fitSipSpline(s,edges,face));
    if(!edges.length||!seams.length||seams.some(s=>s.fitInvalid||!(s.length>0)))return null;
    const unsupported=seams.reduce((n,s)=>n+connectorSupportCheck(s,surface,plan,settings).endSupports.filter(v=>!v).length,0);
    const max=Math.max(...seams.map(s=>s.length));
    return {direction,pieces,max,unsupported,over:seams.filter(s=>s.length>limit).length};
  }
  const x=evaluate('x'),y=evaluate('y');
  if(!x&&!y)return null;
  const pick=!x?y:!y?x:x.over>0&&y.max<x.max&&y.over===0&&y.unsupported<=x.unsupported?y:x;
  surface.directionReview={axis:pick.direction,maxMm:pick.max,missingEnds:pick.unsupported,limit,
    xMm:x?.max??null,yMm:y?.max??null,verified:false};
  if(pick.direction==='y')surface.automaticDirection='y';
  return pick.pieces;
}

export function calculateProductionCutting(project, calculation, {envelopeOnly=false,wallEstimate=false,wallPlateOnly=false,sharedStockOnly=false,ceilingAxesOnly=false}={}) {
  const settings = normalizeProductionCutting(project.settings?.productionCutting);
  const minimum=settings.minPanelWidthMm;
  if(!wallEstimate)validateProductionSettings(settings);
  const f = calculation.inputs?.formulas || project.settings?.formulas || {}, sip = project.settings?.sip || {}, services = project.services || {};
  const panelWidth = mm(f.panelWidth || 1.25), panelLength = mm(f.panelLength || 2.5);
  if (!wallEstimate&&!(panelWidth >= 100 && panelWidth <= 10000 && panelLength >= 100 && panelLength <= 20000)) throw new Error('Проверьте формат панели в формулах проекта: ширина 100–10 000 мм, длина 100–20 000 мм.');
  const surfaces = [], issues = [], openings = [], walls = [],gableOpeningTransfers=new Map();
  const issue = (code, message, target = '',details={}) => issues.push({ code, message, target,...details });
  if (settings.kerfMm === '') issue('KERF', 'Укажите ширину пропила оборудования, мм.');
  if (settings.endAllowanceMm === '') issue('ALLOWANCE', 'Укажите припуск на каждый торец соединительного элемента, мм (0 — без припуска).');
  const plans = calculation.metrics?.floorPlans?.map(item => item.plan) || [project.plan];
  const automaticHeaders=calculation.roof?.windowHeaders;
  settings.roofSupports=effectiveRoofSupports(settings.roofSupports,automaticHeaders);
  for(const entry of automaticHeaders?.issues||[]) issue('HEADER_BEARING',entry.message,entry.openingId);
  const assembly=wallEstimate?{}:calculateAssemblyPlan(project,calculation,settings);
  const roofGeometryMatches=settings.roofDesign.enabled||(!settings.roofDesign.manualFaces?.length&&(settings.roofDesign.baseZ===''||settings.roofDesign.baseZ==null));
  if (calculation.metrics?.floorPlans?.some(item => item.plan.floorType === 'attic' && item.metrics.partitionLength > 0) && services.partitions)
    issue('ATTIC_PARTITIONS', 'Мансарда: при однозначной геометрии скатов раскрой перегородок ограничен ими и заданной высотой. Смета сохраняет прямоугольные заготовки; верхние соединения, сечения и опирание требуют рабочего узла.');
  const addSurface = data => {
    const surface = { family: 'pps', minPanelWidthMm:minimum, ...data };
    if(wallEstimate){surfaces.push(surface);return surface;}
    const bounds=polygonBounds(surface.geometry.flat());
    surface.width??=bounds.width;surface.height??=bounds.height;
    surface.layoutKey = `${surface.id}:${cuttingRevision([surface.geometry, surface.planStart, surface.planEnd])}`;
    // An automatic seat changes the cut, not the user's wall grid or jamb edits.
    if (surface.beforeHeaderPockets) {
      const originalKey=`${surface.id}:${cuttingRevision([surface.beforeHeaderPockets,surface.planStart,surface.planEnd])}`;
      if (!settings.layouts[surface.layoutKey] && !Object.keys(settings.memberOverrides).some(k=>k.startsWith(surface.layoutKey+':')))
        surface.layoutKey=originalKey;
      delete surface.beforeHeaderPockets;
    }
    const direction=surface.id.endsWith('-ПТ')?settings.ceilingDirection:surface.id.endsWith('-ПОЛ')?(surface.floor===1?settings.floorDirection:settings.interfloorDirection):surface.sipRoof?settings.roofDirection:'auto';
    surface.layout = {...(direction!=='auto'?{direction}:{}),...(settings.layouts[surface.layoutKey]||settings.layouts[surface.layoutFallbackKey])};
    for (const key of ['originX', 'originY', 'step']) if (presentNumber(surface.layout[key]) && (Math.abs(Number(surface.layout[key])) > 100000 || (key === 'step' && (Number(surface.layout[key]) < 100 || Number(surface.layout[key]) > 2500)))) throw new Error(`${surface.id}: недопустимая сетка раскладки`);
    if (presentNumber(surface.layout.step)) surface.layoutWidth = Number(surface.layout.step);
    surface.stockWall=settings.wallPanelMode==='full' && !!surface.planStart;
    surface.effectiveStep = Math.min(panelWidth, surface.stockWall && !presentNumber(surface.layout.step) ? panelWidth : surface.layoutWidth || settings.frameStepMm);
    surfaces.push(surface); return surface;
  };
  plans.forEach((plan, floorIndex) => {
    const floor = floorIndex + 1, contour = houseContourPoints(plan), shape = polygon(contour);
    if (plan.house?.contourDefined === false) { issue('CONTOUR', `${floor} этаж: задайте контур дома на плане.`); return; }
    const h = mm(exteriorHeight(plan));
    for(const conflict of planIssues(plan))issue('PLAN_GEOMETRY',`${floor} этаж: ${conflict.message}`,`floor-${floor}`);
    if(plan.wallLayoutIssue)issue('PLAN_GEOMETRY',`${floor} этаж: ${plan.wallLayoutIssue}`,`floor-${floor}`);
    const edges = exteriorWallConstruction(plan,sip,project.settings.roof,floorIndex===plans.length-1,services.roof,services.sipCeiling).map(wall=>({ ...wall,a:wall.a,b:wall.b,id:`Э${floor}-С${wall.index+1}`,outer:true }));
    if (services.partitions) {
      const segments = partitionSegments(plan);
      const seen = new Set();
      segments.forEach(([a, b], i) => { const key = [a, b].map(p => `${mm(p.x)},${mm(p.y)}`).sort().join(':'); if (!seen.has(key)) { edges.push({ a, b, id: `Э${floor}-ПГ${i + 1}`, outer: false }); seen.add(key); } });
    }
    const assigned = new Map(edges.map(edge => [edge.id, []]));
    const blockedWalls = new Set();
    let openingNumber=0;
    for (const opening of [...(plan.openings || []), ...(plan.wallGaps || []).map(gap => ({ ...gap, type: 'gap', height: plan.wallHeight }))].filter(o => o.include !== false && o.subtractFromSip !== false)) {
      const outer = typeof opening.outer === 'boolean' ? opening.outer : null;
      if ((outer === true && !services.sipWalls) || (outer === false && !services.partitions)) continue;
      const eligible = edges.filter(edge => (outer == null || edge.outer === outer) && (!edge.outer || services.sipWalls));
      const choices = openingWallCandidates(opening, eligible);
      const nearest = choices[0], key = `${floor}:${opening.id}`;
      // Facade pockets and timber share fractional millimetres; rounding only the opening creates false SIP slivers.
      const openingMm=opening.facadeId?value=>(Number(value)||0)*1000:mm;
      const sillValue = opening.type === 'gap' ? 0 : settings.openingSills[key] ?? (presentNumber(opening.sillHeight) ? openingMm(opening.sillHeight) : opening.type === 'door' ? 0 : settings.windowSillMm);
      const row = { key, id: opening.id, type: opening.type, doorType:opening.doorType,garageDoorType:opening.garageDoorType,garageDrive:opening.garageDrive, facadeId:opening.facadeId,productShape:opening.productShape,windowProduct:project.windowProducts?.find(p=>p.openingId===opening.id),outline:opening.outline,displayOutline:opening.displayOutline, gap: opening.type === 'gap', name: `${floor} этаж · ${opening.type === 'window' ? 'Окно' : opening.type === 'gap' ? 'Разрыв' : 'Дверь'} ${++openingNumber}`, sill: sillValue, width: openingMm(opening.width), height: openingMm(opening.height), wallId: nearest?.edge.id };
      if (!row.gap) openings.push(row);
      if(row.gap){
        const result=gapFragments(opening,eligible);
        if(result.error){issue('OPENING_WALL',`${row.name}: ${result.error}. Проверьте разрыв на плане.`,key);result.fragments.forEach(f=>blockedWalls.add(f.edge.id));continue;}
        for(const fragment of result.fragments)assigned.get(fragment.edge.id).push({...row,wallId:fragment.edge.id,x:mm(fragment.x),width:mm(fragment.width)});
        continue;
      }
      if (!nearest || nearest.distance > Math.max(Number(plan.wallThickness) || 0.174, 0.1) + 0.03 || (choices[1] && Math.abs(choices[1].distance - nearest.distance) < .001)) {
        issue('OPENING_WALL', `${row.name}: стена не найдена или привязка неоднозначна. Раскрой возможных стен заблокирован; уточните положение и ориентацию на плане.`, key);
        choices.filter(choice=>choice.distance<=Math.max(Number(plan.wallThickness)||.174,.1)+.03).forEach(choice=>blockedWalls.add(choice.edge.id)); continue;
      }
      assigned.get(nearest.edge.id).push({ ...row, x: openingMm(nearest.u) - row.width / 2 });
    }
    for (const edge of edges) {
      if ((edge.outer && !services.sipWalls)||(wallEstimate&&!edge.outer)) continue;
      const wallKey = `${edge.id}@${mm(edge.a.x)},${mm(edge.a.y)}:${mm(edge.b.x)},${mm(edge.b.y)}`;
      const addition = Number(settings.wallAdditions[wallKey]) || 0;
      const baseHeight = edge.outer ? h : mm(partitionHeight(plan));
      const heightStart=edge.outer?mm(edge.heightStart)+addition:baseHeight+addition;
      const heightEnd=edge.outer?mm(edge.heightEnd)+addition:baseHeight+addition;
      const width = mm(edge.outer?edge.length:Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y));
      const topProfile=edge.outer&&edge.topProfile?edge.topProfile.map(([x,y])=>[mm(x),mm(y)+addition]):!edge.outer&&roofGeometryMatches?partitionTopFit(project,plan,floor,{model:assembly.roofModel,calculation,bounds:assembly.bounds,floorCount:plans.length},[mm(edge.a.x),mm(edge.a.y)],[mm(edge.b.x),mm(edge.b.y)],baseHeight+addition,addition):null;
      const height = topProfile?Math.max(...topProfile.map(p=>p[1])):Math.max(heightStart,heightEnd);
      const selectedOrigin=edge.outer?mm(edge.trimStart):0;
      if (edge.outer && height === 0 && !assigned.get(edge.id).length) continue;
      // gapFragments validated the whole gap on the outer contour. At a butt
      // corner the return wall owns the trimmed strip, not this SIP panel.
      const holes = [], selectedOpenings = assigned.get(edge.id).flatMap(o=>{
        const x=o.x-selectedOrigin;
        if(!o.gap||!edge.outer)return [{...o,x}];
        const start=Math.max(0,x),end=Math.min(width,x+o.width);
        return end>start?[{...o,x:start,width:end-start}]:[];
      });
      let blocked = blockedWalls.has(edge.id);
      if(edge.needsCornerDetail)issue('WALL_CORNER','Наклонный угол: размеры сопряжения и торцевые подрезки требуется задать по рабочему узлу.',edge.id);
      const wallShape=topProfile?[[[0,0],[width,0],...topProfile.toReversed(),[0,0]]]:[[[0,0],[width,0],[width,heightEnd],[0,heightStart],[0,0]]];
      if(topProfile&&height<baseHeight+addition-1)issue('ATTIC_PARTITION_CUT',`${edge.id}: максимальная заданная высота ${baseHeight+addition} мм; фактический каркас ограничен скатами, максимум ${Math.ceil(height)} мм. Сметная заготовка не уменьшена.`,edge.id);
      const roofAxis=project.settings.roof.ridgeAxis==='x'?0:1;
      const canHaveGable=edge.outer&&!edge.retained&&floorIndex===plans.length-1&&services.roof&&calculation.roof?.mainRoofShape==='gable'&&Number(project.settings.roof.gableCount)>0;
      const localGable=canHaveGable&&!wallEstimate&&hasLocalGablePeak(roofWallClosureProfile(project,calculation,assembly,{planStart:[mm((edge.start||edge.a).x),mm((edge.start||edge.a).y)],planEnd:[mm((edge.end||edge.b).x),mm((edge.end||edge.b).y)],height,baseZMm:productionLevels(project,plans.length).bases[floorIndex]||0}));
      const gableEnd=canHaveGable&&(Math.abs(roofAxis===0?edge.a.x-edge.b.x:edge.a.y-edge.b.y)<.001||localGable);
      walls.push({ id: edge.id, key: wallKey, name: `${edge.outer ? 'Стена' : 'Перегородка'} ${edge.id}`, floor, baseHeight, addition });
      if (height <= 0 || width <= 0 || height > 30000 || width > 100000 || addition < 0) { issue('WALL_SIZE', `${edge.id}: проверьте размеры стены и добавочную высоту.`, edge.id); continue; }
      for (const o of selectedOpenings) {
        if (o.gap) o.height = height;
        const displayRow = openings.find(row => row.key === o.key);
        const localTop=x=>topProfile?profileHeight(topProfile,x):heightStart+(heightEnd-heightStart)*x/width;
        if (displayRow) displayRow.topClearance = Math.min(localTop(o.x),localTop(o.x+o.width)) - Number(o.sill) - o.height;
        if (!presentNumber(o.sill) || Number(o.sill) < 0) { issue('OPENING_SILL', `${o.name}: укажите отметку низа от пола. Развёртка ${edge.id} ожидает данные.`, o.key); blocked = true; continue; }
        if (o.width <= 0 || o.height <= 0 || o.x < -1 || o.x + o.width > width + 1 || (!gableEnd&&Number(o.sill) + o.height > height + 1)) { issue('OPENING_SIZE', `${o.name}: проём выходит за стену или имеет неверный размер.`, o.key); blocked = true; continue; }
        const rawHole = openingPolygon({...o,width:o.width/1000,height:o.height/1000},1000,o.x,Number(o.sill));
        if(!rawHole.length){blocked=true;issue('OPENING_SIZE',`${o.name}: некорректный контур проёма фасада.`,o.key);continue;}
        const crossesGable=gableEnd&&!o.gap&&Number(o.sill)+o.height>height+1;
        if(crossesGable){const transfers=gableOpeningTransfers.get(edge.id)||[];transfers.push(o);gableOpeningTransfers.set(edge.id,transfers);}
        const hole = o.gap||crossesGable?clipping.intersection(rawHole,wallShape):rawHole;
        if(clipping.difference(hole,wallShape).reduce((s,p)=>s+polygonAreaMm(p),0)>1){issue('OPENING_SIZE',`${o.name}: проём пересекает наклонный верх стены.`,o.key);blocked=true;}
        if (holes.some(previous => clipping.intersection(previous, hole).reduce((sum, poly) => sum + polygonAreaMm(poly), 0) > 1)) {
          issue('OPENING_OVERLAP', `${edge.id}: проёмы пересекаются. Исправьте их положение до раскроя.`, edge.id); blocked = true;
        }
        holes.push(hole);
      }
      const headerPockets=[],headerClearances={};
      if(edge.outer&&!edge.coldFrame)for(const o of selectedOpenings){
        const header=settings.roofSupports.find(item=>item.autoWindowHeader&&item.headerOpeningId===o.id&&Number(item.headerFloor)===floor);
        if(!header)continue;
        const bearing=Number(header.headerBearingMm),bottom=Number(o.sill)+o.height;
        const pocket=rect(o.x-bearing,bottom,o.width+2*bearing,150);
        if(o.x-bearing<-.01||o.x+o.width+bearing>width+.01||clipping.difference(pocket,wallShape).reduce((sum,shape)=>sum+polygonAreaMm(shape),0)>1){
          blocked=true;issue('HEADER_BEARING',`${o.name}: пакет 3×50×150 с опиранием по ${bearing} мм не помещается над проёмом. Измените геометрию или задайте рабочий узел.`,edge.id,{blockers:[{kind:'header',name:'Пакет усиления не помещается в стене',shape:pocket}]});
        }else {
          headerPockets.push(pocket);
          const edgeFace=settings.profileMode==='estimate'?45:settings.edgeWidthMm;
          const splineFace=settings.profileMode==='estimate'?(sip.connectorType==='solid'?100:95):settings.splineWidthMm;
          const clearance=Math.ceil(bearing+edgeFace+splineFace/2);
          headerClearances[o.x]=headerClearances[o.x+o.width]=clearance;
        }
      }
      const facadeReserved=edge.outer?facadeReservedShape(plan,edge.id):[];
      if(facadeReserved.length)holes.push(clipping.intersection(facadeReserved,wallShape));
      const beforeHeaderPockets=headerPockets.length ? subtract(wallShape,holes) : undefined;
      const geometry = subtract(wallShape, [...holes,...headerPockets]);
      const bearing=!edge.outer && bearingForSegment(plan,edge.a,edge.b);
      const source=constructionSource(plan,edge,settings.constructionSources,floor);
      const partitionSip=!edge.outer&&partitionMaterial(plan,edge.a,edge.b,sip.partitionType)==='sip';
      if(!edge.outer&&partitionMaterialSettings(plan,edge.a,edge.b).partitionType==='frame')source.thickness=Math.round(partitionDepth(plan,edge.a,edge.b)*1000);
      if(partitionSip){const selected=Math.round(partitionDepth(plan,edge.a,edge.b)*1000);source.thickness=[124,174,224].includes(selected)?selected:Number(sip.partitionThickness);}
      const built=addSurface({ beforeHeaderPockets, headerClearances:headerPockets.length?headerClearances:undefined, id: edge.id, name: `${edge.outer ? 'Стена' : 'Перегородка'} ${edge.id}`, floor, horizontal: false, planStart: [mm((edge.outer?(edge.start||edge.a):edge.a).x), mm((edge.outer?(edge.start||edge.a):edge.a).y)], planEnd: [mm((edge.outer?(edge.end||edge.b):edge.b).x), mm((edge.outer?(edge.end||edge.b):edge.b).y)], externalLength:edge.outer?mm(edge.externalLength):width,heightStart:topProfile?.[0][1]??heightStart,heightEnd:topProfile?.at(-1)[1]??heightEnd,requestedHeight:baseHeight+addition, thickness: Number(edge.outer ? sip.wallThickness : sip.partitionThickness), family: edge.outer ? sip.wallPanelFamily : sip.partitionPanelFamily, geometry, width, height, blocked, openings: selectedOpenings,
        baseZMm:productionLevels(project,plans.length).bases[floorIndex]||0,managedFacade:(plan.facades||[]).some(f=>f.wallId===edge.id),grossShape:clipping.union(wallShape),exterior:!!edge.outer,topProfile,...source,...(!edge.outer?{...partitionBacking(plan,edge.a,edge.b),junctionStuds:partitionJunctionStuds(plan,edge.a,edge.b),roofTrussSupports:floorIndex===plans.length-1?settings.roofSupports.filter(m=>m.bearingTruss&&!m.referenceOnly):[]}:{}),topPlateLayers:Math.max(1,Math.round(Number(f.partitionTopPlateLayers) || 1)),studStep:!edge.outer?localWallSettings(plan,edge.a,edge.b)?.studStep:undefined,frameOnly:!edge.outer&&!partitionSip,partitionFrame:!edge.outer&&!partitionSip,bearing:!!bearing,frameProfile:(partitionProfileForSegment(plan,edge.a,edge.b)||(!edge.outer&&localWallSettings(plan,edge.a,edge.b)?.frameProfile)||sip.partitionFrameSection||'50x100').replace(/[xх]/g,'×') });
      if(edge.retained)Object.assign(built,{retained:true,name:'Общая стена с пристройкой · '+edge.id});
      if(edge.coldFrame){
        Object.assign(built,{name:'Наружная стена '+edge.id+' · каркас + ОСБ',coldFrame:true,
          thickness:COLD_WALL_DEPTH,frameOnly:true,frameProfile:'50×150',topPlateLayers:1,studStep:625});
        built.coldSheets=coldSheets(built);
        built.netAreaM2=geometry.reduce((total,shape)=>total+polygonAreaMm(shape),0)/1e6;
      }
    }
    if(wallEstimate)return;
    const floorScope=floorIndex===0?sipFootprint(plan,'floor'):null;
    if ((floorIndex === 0 && services.sipFloor && (!floorScope||floorScope.shape.length)) || (floorIndex > 0 && services.sipSecondFloor)) {
      const stairs=floorIndex>0?floorOpenings(plan):[];
      const validStairs=stairs.filter(h=>['x','y','width','length'].every(k=>Number.isFinite(Number(h[k])))&&Number(h.width)>0&&Number(h.length)>0);
      const stairHoles=validStairs.map(h=>polygon(stairOpeningPolygon(h).map(([x,y])=>({x,y}))));
      const voidResult=floorIndex>0?interfloorVoids(plans[floorIndex-1],plan):{geometry:[],incomplete:[]};
      const voids=voidResult.geometry;
      const holes=voids.length?[voids.map(poly=>poly.map(ring=>ring.map(([x,y])=>[mm(x),mm(y)])))]:stairHoles;
      const stairBlocked = stairHoles.some(h => clipping.difference(h, shape).reduce((sum, poly) => sum + polygonAreaMm(poly), 0) > 1) || stairs.some(h=>!['x','y','width','length'].every(k=>Number.isFinite(Number(h[k])))||!(Number(h.width)>0&&Number(h.length)>0));
      const blocked=stairBlocked||voidResult.incomplete.length>0;
      for(const name of voidResult.incomplete)issue('INTERFLOOR_OPENING',`${floor} этаж: второй свет «${name}» задан только площадью; задайте его контур в комнате нижнего этажа.`,`Э${floor}-ПОЛ`);
      if (stairBlocked) issue('STAIR_BOUNDS', `${floor} этаж: лестничный проём имеет неполный размер или выходит за контур. Перекрытие заблокировано.`, `Э${floor}-ПОЛ`);
      const deck=addSurface({ id: `Э${floor}-ПОЛ`, name: `${floor} этаж · ${floorIndex ? 'Межэтажное перекрытие' : 'Пол'}`, floor, horizontal: true, thickness: Number(floorIndex ? sip.secondFloorThickness : sip.floorThickness), family: floorIndex ? sip.secondFloorPanelFamily : sip.floorPanelFamily, layoutWidth: mm(floorIndex ? sip.secondFloorPanelWidth : sip.floorPanelWidth), geometry: floorScope?.geometryMm??subtract(shape, holes), blocked,stairOpenings:validStairs });
      if(settings.floorPartitionAlignment){
        const longAxis=deck.layout.direction==='y'?'x':'y';
        const cuts=partitionSegments(plan).map(([a,b])=>({a,b})).filter(edge=>
          longAxis==='y'?Math.abs(edge.a.x-edge.b.x)<.001:Math.abs(edge.a.y-edge.b.y)<.001);
        const manualGrid=['originX','originY','step'].some(key=>presentNumber(deck.layout[key]));
        if(manualGrid && cuts.length) issue('FLOOR_PARTITION_ALIGNMENT',`${deck.name}: ручная сетка сохранена; проверьте совпадение продольных швов с перегородками.`,deck.id);
        else {
          deck.floorPartitionCuts=fullSpanBearingCuts({...deck,bearingCuts:cuts,supportOuterThickness:mm(plan.wallThickness)});
          deck.supportOuterThickness=mm(plan.wallThickness);
          if(cuts.length>deck.floorPartitionCuts.length) issue('FLOOR_PARTITION_ALIGNMENT',`${deck.name}: короткие перегородки не продолжаются автоматически через весь пролёт; для них назначьте соединительную лагу и опоры по рабочему узлу.`,deck.id);
          if(deck.floorPartitionCuts.length) issue('FLOOR_PARTITION_CHECK',`${deck.name}: продольные швы совмещены с перегородками. Сечение соединительной лаги, стыки и опирание проверьте по проекту; сметная сетка не заменена.`,deck.id);
        }
      }
      if(floorIndex>0&&settings.ceilingBearingAlignment){deck.bearingCuts=bearingEdges(plans[floorIndex-1]);deck.supportFloor=floor-1;deck.supportOuterThickness=mm(plans[floorIndex-1].wallThickness);}
    }
    if (floorIndex === plans.length - 1 && services.sipCeiling && hasHorizontalCeiling(plan) && sipFootprint(plan,'ceiling')?.shape.length!==0) {
      const openings=ceilingOpenings(plan,{boundary:settings.ceilingVoidBoundary});
      for(const problem of openings.issues)issue(problem.code,`${floor} этаж: «${problem.room}»: ${problem.message}.`,`Э${floor}-ПТ`);
      const holes=openings.geometry.map(poly=>poly.map(r=>r.map(p=>p.map(mm))));
      const originalVoids=openings.exteriorStripAreaM2>1e-9?ceilingOpenings(plan,{boundary:'room'}):null;
      const originalHoles=originalVoids?.geometry.map(poly=>poly.map(r=>r.map(p=>p.map(mm))));
      const previousGeometry=originalHoles?.length?clipping.difference(shape,originalHoles):null;
      const layoutFallbackKey=previousGeometry?`Э${floor}-ПТ:${cuttingRevision([previousGeometry,undefined,undefined])}`:undefined;
      const ceiling=addSurface({ id: `Э${floor}-ПТ`, name: `${floor} этаж · Потолок`, floor, horizontal: true, thickness: Number(sip.ceilingThickness), family: sip.ceilingPanelFamily, layoutWidth: mm(sip.ceilingPanelWidth), geometry: holes.length?clipping.difference(shape,holes):clipping.union(shape), blocked:openings.issues.length>0,layoutFallbackKey,ceilingVoidBoundary:openings.boundary,exteriorStripAreaM2:openings.exteriorStripAreaM2 });
      if(settings.ceilingBearingAlignment){
        ceiling.bearingCuts=bearingEdges(plan);
        if(ceiling.bearingCuts.some(e=>Math.abs(e.a.x-e.b.x)>.001&&Math.abs(e.a.y-e.b.y)>.001))issue('CEILING_SUPPORT','Наклонная несущая перегородка: стыки потолка требуют индивидуальной раскладки.',ceiling.id);
        ceiling.supportFloor=floor;
        ceiling.supportOuterThickness=mm(plan.wallThickness);
        if(ceiling.bearingCuts.length)issue('CEILING_SUPPORT_CHECK','Сетка выравнивается только по несущим стенам на весь пролёт. Короткие опоры не продлеваются. Концы и стыки соединителей проверяются отдельно; пролёты и узлы — по проекту.',ceiling.id);
      }
    }
    if ((plan.rooms || []).some(room => room.extension && room.include !== false)) issue('COMPLEX_PLAN', `${floor} этаж: пристроенные помещения требуют отдельной карты — внесите детали вручную.`, `floor-${floor}`);
  });
  if(wallEstimate)return {surfaces,settings,issues};
  const roof = calculation.roof || {};
  const wallKeys = new Set(walls.map(wall => wall.key));
  if (Object.entries(settings.wallAdditions).some(([key, value]) => Number(value) && !wallKeys.has(key))) issue('STALE_HEIGHT', 'Контур стен изменился: часть сохранённых добавочных высот больше не привязана к стенам и не применяется. Перепроверьте высоты в исходных данных.');
  const roofSettings = project.settings?.roof || {}, roofGeometry = roof.geometry;
  if (services.roof && roofGeometry && plans.at(-1).house?.contourDefined !== false) {
    const shape = polygon(houseContourPoints(plans.at(-1))), bounds = polygonBounds(shape);
    const rectangular = Math.abs(polygonAreaMm(shape) - bounds.width * bounds.height) < 1;
    const addRoof = (id, name, shape, thickness = roofPanelThickness(project), horizontal = true) => addSurface({ id, name, floor: plans.length, horizontal, sipRoof: horizontal, staggered: false, thickness: Number(thickness), family: horizontal ? sip.ceilingPanelFamily : sip.wallPanelFamily, geometry: clipping.union(shape), layoutWidth: mm(roof.sipFrameStep || f.panelWidth || 1.25) });
    const addGable=(id,name,geometry,type)=>{const surface=addRoof(id,`${name} · ${type==='sip'?'СИП':'каркас'}`,geometry,sip.wallThickness,false);surface.frameOnly=type==='cold';return surface;};
    if(assembly.usesRoofPlanes||assembly.usesPlatformRoofPlanes){
      for(const face of assembly.roofModel.faces.filter(f=>f.warm&&(assembly.usesRoofPlanes||f.group?.startsWith('terrace:')))){
        const placement=face.structureHorizontal?roofFacet(face.id,face.name,face.vertices.map(p=>[p[0],p[1],assembly.roofModel.roofBase])):face;
        const ring=[...placement.polygon,placement.polygon[0]];
        const s=addRoof(face.id,`Кровля · ${face.name}`,[ring],face.thickness);
        s.roofFaceId=face.id;s.roofPlacement=placement;s.staggered=settings.staggered;
      }
    }else if (roof.mainRoofShape === 'tiered' && rectangular && Number(roof.warmSlopeArea) > 0) {
      const settings = roofSettings.tiered || {};
      const warmLevel = settings.warmLevel || 'upper';
      const warmLevels = roofSettings.type === 'sip' || warmLevel === 'both' ? ['upper', 'lower'] : [warmLevel];
      for (const level of warmLevels) {
        const length = mm(roofGeometry.roofLength);
        const slope = mm(roofGeometry[`${level}SlopeLength`]);
        addRoof(`КР-${level === 'upper' ? 'В' : 'Н'}`, `Кровля · ${level === 'upper' ? 'верхний' : 'нижний'} односкатный уровень`, rect(0, 0, length, slope));
      }
      if (Number(roof.warmSlopeArea) < warmLevels.reduce((sum,level)=>sum+Number(roofGeometry[`${level}Area`]||0),0)-0.01)
        issue('ROOF_OPEN', 'На SIP-скатах есть открытые участки. Для вычета из раскроя задайте их точные контуры в рабочем проекте.');
    } else if (roofSettings.type === 'sip' && rectangular) {
      const length = mm(roofGeometry.roofLength), span = mm(roofGeometry.roofSpan), slope = mm(roofGeometry.slopeLength);
      if (roof.mainRoofShape === 'hip') {
        const ridge = mm(roofGeometry.ridgeLength), inset = (length - ridge) / 2;
        for (let i = 1; i <= 2; i++) {
          addRoof(`КР-С${i}`, `Кровля · трапециевидный скат ${i}`, [[[0,0],[length,0],[length-inset,slope],[inset,slope],[0,0]]]);
          addRoof(`КР-В${i}`, `Кровля · вальма ${i}`, [[[0,0],[span,0],[span/2,slope],[0,0]]]);
        }
      } else for (let i = 1; i <= (roof.mainRoofShape === 'flat' ? 1 : 2); i++) addRoof(`КР-С${i}`, `Кровля · скат ${i}`, rect(0, 0, length, slope));
    } else if (roofSettings.type === 'sip' || Number(roof.warmSlopeArea) > 0) issue('ROOF', 'Комбинированная или контурная SIP-кровля: нужны границы тёплых скатов и ендов из рабочего проекта. Автоматический раскрой этих скатов пока не сформирован.');
    if (roof.mainRoofShape === 'tiered' && roof.tieredGables?.zones.some(zone => ['sip','cold'].includes(zone.type))) {
      if (!rectangular) issue('GABLE', 'Г-образный контур: геометрию фронтонов и перепада уровней требуется уточнить в рабочем проекте.');
      else for (const zone of roof.tieredGables.zones.filter(item => ['sip','cold'].includes(item.type))) {
        if (Math.abs(zone.area-zone.calculatedArea)>0.01) { issue('GABLE', `${zone.label}: проектная площадь отличается от геометрической. Автоматическая развёртка не создана.`); continue; }
        const width = mm(zone.internal ? roofGeometry.junctionLength : zone.key.startsWith('upper') ? roofGeometry.upperSpan : roofGeometry.lowerSpan);
        const height = mm(zone.internal ? roofGeometry.stepHeight : zone.key.startsWith('upper') ? roofGeometry.upperRise : roofGeometry.lowerRise);
        if (!width || !height) continue;
        const upper=zone.key.startsWith('upper'),toward=(roofSettings.tiered?.[upper?'upperSlopeDirection':'lowerSlopeDirection']||(upper?'towardJunction':'awayJunction'))==='towardJunction';
        const highRight=(upper?!toward:toward)!==(roofSettings.tiered?.upperSide==='second');
        const geometry = zone.internal ? rect(0,0,width,height) : highRight?[[[0,0],[width,0],[width,height],[0,0]]]:[[[0,0],[width,0],[0,height],[0,0]]];
        addGable(`ФР-${zone.key}`, zone.label, geometry,zone.type);
      }
    } else if (['sip','cold'].includes(roof.mainGableType)) {
      if (rectangular && roof.mainRoofShape === 'gable') {
        const rise = mm(roofSettings.ridgeHeight), span = roof.ridgeAxis === 'y' ? bounds.width : bounds.height;
        // The roof datum follows the centre of the rafter. SIP reaches its upper face.
        const rafterDepth=Number(String(roofSettings.rafterSection||'').split(/[×xх]/)[1])||0;
        const upperFaceOffset = rafterDepth/2*Math.sqrt(1+(2*rise/span)**2);
        const levels=productionLevels(project,plans.length),roofDatum=assembly.roofModel?.roofBase??levels.roofBase;
        const along=roof.ridgeAxis==='y'?1:0;
        const endWalls=surfaces.filter(s=>!s.retained&&s.floor===plans.length&&/^Э\d+-С\d+$/.test(s.id)&&Math.abs(s.planStart[along]-s.planEnd[along])<1).sort((a,b)=>a.planStart[along]-b.planStart[along]);
        const endEdges=exteriorWallConstruction(plans.at(-1),sip,roofSettings,true,services.roof).filter(w=>!w.retained&&Math.abs((along===0?w.a.x-w.b.x:w.a.y-w.b.y))<.001).sort((a,b)=>(along===0?a.a.x-b.a.x:a.a.y-b.a.y));
        for (let i = 1; i <= Math.min(2, Number(roofSettings.gableCount) || 0); i++) {
          const wall=endWalls[i-1],trim=wall?Math.max(0,(span-wall.width)/2):0;
          // The end panel starts at the wall top, while rafters may bear above the ceiling/plate.
          const datumRise=roofDatum-(levels.bases[plans.length-1]+(wall?.height??exteriorHeight(plans.at(-1))*1000)),topOffset=upperFaceOffset+datumRise,topHeight=rise+topOffset;
          const clipped=clipping.intersection([[[0,0],[span,0],[span,topOffset],[span/2,topHeight],[0,topOffset],[0,0]]],rect(trim,0,span-2*trim,Math.max(0,topHeight)));
          // Keep the same per-end material resolution as the estimate engine.
          const selected=roofSettings.type==='combo'?roofSettings.gableSideTypes?.[i===1?'first':'second']:null;
          const type=selected==='sip'?'sip':selected==='frame'?'cold':roof.mainGableType;
          const gableShape=clipped.map(p=>p.map(r=>r.map(([x,y])=>[x-trim,y]))),transfers=wall?gableOpeningTransfers.get(wall.id)||[]:[],holes=[];
          let blocked=false;
          for(const o of transfers){
            const localY=Number(o.sill)-wall.height,rawHole=openingPolygon({...o,width:o.width/1000,height:o.height/1000},1000,o.x,localY),upperHole=clipping.intersection(rawHole,gableShape);
            const fullShape=clipping.union(gableShape,rect(0,-wall.height,wall.width,wall.height));
            const excess=clipping.difference(rawHole,fullShape).reduce((sum,p)=>sum+polygonAreaMm(p),0);
            const cap=Math.min(...[o.x,o.x+o.width].map(x=>wall.height+topOffset+rise*(1-Math.abs(2*(x+trim)/span-1)))),clearance=cap-Number(o.sill)-o.height;
            if(excess>1||type!=='sip'&&!o.facadeId){
              issue('GABLE_OPENING',`${o.name}: проём пересекает стену и фронтон${type!=='sip'?' с каркасом, требуется рабочая схема обрамления':` и выходит за наклонный верх фронтона на ${Math.max(0,Math.ceil(-clearance))} мм. При прежней ширине и высоте отметка низа должна быть не выше ${Math.floor(cap-o.height)} мм`}. Проверьте высоту, отметку низа и положение на плане.`,o.key);
              blocked=true;wall.blocked=true;
            }
            if(holes.some(previous=>clipping.intersection(previous,upperHole).reduce((sum,p)=>sum+polygonAreaMm(p),0)>1)){issue('OPENING_OVERLAP',`${o.name}: проёмы пересекаются во фронтоне.`,o.key);blocked=true;wall.blocked=true;}
            if(upperHole.length)holes.push(upperHole);
            const row=openings.find(row=>row.key===o.key);if(row){row.gableId=`ФР-${i}`;row.topClearance=clearance;}
          }
          const reserved=wall?facadeReservedShape(plans.at(-1),wall.id).map(p=>p.map(r=>r.map(([x,y])=>[x,y-wall.height]))):[];
          if(reserved.length)holes.push(clipping.intersection(reserved,gableShape));
          const gableSurface=addGable(`ФР-${i}`, `Фронтон ${i}`,subtract(gableShape,holes),type);
          gableSurface.grossShape=gableShape;
          const legacyOffset=Math.round(upperFaceOffset),legacyHeight=rise+legacyOffset;
          gableSurface.legacyRoofDatumShape=clipping.intersection([[[0,0],[span,0],[span,legacyOffset],[span/2,legacyHeight],[0,legacyOffset],[0,0]]],rect(trim,0,span-2*trim,legacyHeight)).map(p=>p.map(r=>r.map(([x,y])=>[x-trim,y])));
          if(type==='sip')gableSurface.topExtensionAreaMm2=Math.max(0,topOffset)*gableSurface.width;
          gableSurface.blocked=blocked;gableSurface.openings=transfers.map(o=>({...o,sill:Number(o.sill)-(wall?.height||0)}));
          if(wall)gableSurface.parentWallId=wall.id;
          // With a zero knee wall, use the actual top-floor contour and datum,
          // not an arbitrary wall on the floor below. No fictitious wall stock.
          else if(endEdges[i-1]&&exteriorHeight(plans.at(-1))===0){
            const edge=endEdges[i-1];
            gableSurface.gableAnchor={planStart:[mm(edge.a.x),mm(edge.a.y)],planEnd:[mm(edge.b.x),mm(edge.b.y)],thickness:gableSurface.thickness,exterior:true,floor:plans.length,elevation:productionLevels(project,plans.length).roofBase};
          }
        }
      } else if(roof.mainRoofShape==='gable'&&roof.footprint?.included.length){
        for(const wall of surfaces.filter(s=>s.floor===plans.length&&/^Э\d+-С\d+$/.test(s.id))){
          const profile=sharedGableProfile(roof,{x:wall.planStart[0]/1000,y:wall.planStart[1]/1000},{x:wall.planEnd[0]/1000,y:wall.planEnd[1]/1000},mm(roofSettings.ridgeHeight));
          if(!profile||profile.side>=Math.min(2,Number(roofSettings.gableCount)||0))continue;
          const selected=roofSettings.type==='combo'?roofSettings.gableSideTypes?.[profile.side?'second':'first']:null,type=selected==='sip'?'sip':selected==='frame'?'cold':roof.mainGableType;
          const transfers=gableOpeningTransfers.get(wall.id)||[],holes=transfers.map(o=>openingPolygon({...o,width:o.width/1000,height:o.height/1000},1000,o.x,Number(o.sill)-wall.height));
          const reserved=facadeReservedShape(plans.at(-1),wall.id).map(p=>p.map(r=>r.map(([x,y])=>[x,y-wall.height])));if(reserved.length)holes.push(reserved);
          const surface=addGable(`ФР-${wall.id}`,`Фронтон общей кровли · ${wall.name}`,subtract([profile.polygon],holes),type);
          surface.grossShape=[[profile.polygon]];
          surface.parentWallId=wall.id;surface.openings=transfers.map(o=>({...o,sill:Number(o.sill)-wall.height}));
        }
      } else if(rectangular && roof.mainRoofShape==='flat' && roof.mainGableType==='cold' && roof.flatSlopeMode!=='structural'){
        const construction=exteriorWallConstruction(plans.at(-1),sip,roofSettings,true,services.roof);
        let sideCount=0;
        for(const w of construction){
          if(w.retained)continue;
          const left=mm(w.heightStart-w.baseHeight),right=mm(w.heightEnd-w.baseHeight),width=mm(w.length);
          if(Math.max(left,right)<=0)continue;
          if(Math.abs(left-right)>1&&sideCount++>=Math.min(2,Number(roofSettings.gableCount)||0))continue;
          const wallId=`Э${plans.length}-С${w.index+1}`;
          const s=addRoof(`ФР-${wallId}`,`Перепад над стеной ${wallId} · каркас`,[[[0,0],[width,0],[width,right],[0,left],[0,0]]],sip.wallThickness,false);
          s.frameOnly=true;s.parentWallId=wallId;
        }
      } else if(roof.mainRoofShape==='flat' && roof.flatSlopeMode==='structural') {
        // The height difference is already cut into the exterior SIP panels.
      } else issue('GABLE', 'Фронтоны сложной или односкатной кровли: требуются отдельные развёртки и проёмы.');
    }
  }
  for(const extra of supplementalGables(project,calculation,assembly,surfaces)){
    const wall=surfaces.find(s=>s.id===extra.parentWallId),plan=plans[extra.floor-1],transfers=gableOpeningTransfers.get(wall.id)||[],holes=[];
    for(const o of transfers){
      const rawHole=openingPolygon({...o,width:o.width/1000,height:o.height/1000},1000,o.x,Number(o.sill)-wall.height),upperHole=clipping.intersection(rawHole,extra.grossShape);
      const fullShape=clipping.union(extra.grossShape,wall.grossShape.map(p=>p.map(r=>r.map(([x,y])=>[x,y-wall.height]))));
      if(clipping.difference(rawHole,fullShape).reduce((sum,p)=>sum+polygonAreaMm(p),0)>1||extra.frameOnly&&!o.facadeId){
        issue('GABLE_OPENING',`${o.name}: проём выходит за фактический скат фронтона или требует рабочей схемы обрамления каркаса.`,o.key);extra.blocked=true;wall.blocked=true;
      }
      if(holes.some(previous=>clipping.intersection(previous,upperHole).reduce((sum,p)=>sum+polygonAreaMm(p),0)>1)){issue('OPENING_OVERLAP',`${o.name}: проёмы пересекаются во фронтоне.`,o.key);extra.blocked=true;wall.blocked=true;}
      if(upperHole.length)holes.push(upperHole);
      const row=openings.find(row=>row.key===o.key);if(row)row.gableId=extra.id;
    }
    const reserved=facadeReservedShape(plan,wall.id).map(p=>p.map(r=>r.map(([x,y])=>[x,y-wall.height])));
    if(reserved.length)holes.push(clipping.intersection(reserved,extra.grossShape));
    extra.geometry=subtract(extra.grossShape,holes);extra.openings=transfers.map(o=>({...o,sill:Number(o.sill)-wall.height}));
    addSurface(extra);
  }
  const gableOptions=surfaces.filter(s=>s.id.startsWith('ФР-')).map(s=>({id:s.id,name:s.name,parentWallId:s.parentWallId,excluded:settings.excludedGables.includes(s.id)}));
  for(let i=surfaces.length-1;i>=0;i--)if(settings.excludedGables.includes(surfaces[i].id))surfaces.splice(i,1);
  // Exterior estimating needs the net outlines, without tiling or stock allocation.
  if(envelopeOnly)return {surfaces,assembly,settings};
  for(const plan of plans)for(const facade of plan.facades||[]){
    const envelope=facadeEnvelope({surfaces},facade.wallId);
    const errors=envelope?facadeLayout(facade,envelope).errors:['Стена фасада удалена или не построена.'];
    for(const message of errors)issue('FACADE_STALE',`${facade.name||'Фасад'}: ${message}`,facade.wallId);
    if(errors.length&&envelope)envelope.wall.blocked=true;
    if(!facade.nodeRef?.trim())issue('FACADE_NODE',`${facade.name||'Фасад'}: сечения пакетов, крепёж и рабочие узлы требуют проектной проверки.`,facade.wallId);
  }
  for(const [wallId,transfers]of gableOpeningTransfers){
    if(!surfaces.some(s=>s.parentWallId===wallId&&s.id.startsWith('ФР-'))){
      const wall=surfaces.find(s=>s.id===wallId);if(wall)wall.blocked=true;
      for(const o of transfers)issue('GABLE_OPENING',`${o.name}: продолжение проёма выше стены не имеет назначенного фронтона. Уточните состав кровли и узел проёма.`,o.key);
    }
  }
  if ((project.plan.platforms || []).some(p => p.include !== false)) issue('PLATFORMS',settings.roofDesign?.enabled?'Кровля пристроек включена в единую модель. Основание, настил, стойки террасы и узлы примыкания требуют отдельной производственной схемы.':'Пристройки: задайте их производственные детали вручную по конструктивному проекту.');
  const parts = [];
  if(settings.partitionSipAlignment)for(const surface of surfaces.filter(s=>s.exterior&&!s.coldFrame&&s.planStart)){
    const [a,b]=[surface.planStart,surface.planEnd],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy),positions=[];
    for(const endpoints of partitionSegments(plans[surface.floor-1]))for(const p of endpoints){
      const x=mm(p.x)-a[0],y=mm(p.y)-a[1],along=(x*dx+y*dy)/(L||1),distance=Math.abs(dx*y-dy*x)/(L||1);
      if(along>1&&along<L-1&&distance<=surface.thickness+15){
        // The existing joint is already at the end of a split wall. Never
        // require another, unbuildable SIP strip at the same junction.
        if(plans[surface.floor-1].coldDividers?.length&&Math.min(along,L-along)<minimum){
          issue('PARTITION_SIP_ALIGNMENT',surface.name+' · примыкание перегородки рядом со стыком пристройки. Уточните крепление по узлу.',surface.id);
        }else positions.push(Math.round(along));
      }
    }
    surface.partitionSeams=[...new Set(positions)].sort((a,b)=>a-b);
    if(surface.partitionSeams.length&&(['originX','originY','step'].some(k=>presentNumber(surface.layout[k]))||settings.wallPanelMode!=='full'))issue('PARTITION_SIP_ALIGNMENT',`${surface.name}: ручная сетка сохранена; примыкания перегородок требуют проверки соединителей.`,surface.id);
  }
  const wallBearingSupports=assembly.supports.filter(s=>!s.referenceOnly && !s.autoWindowHeader &&
    (s.autoLayout===LAYERED_FRAME_SOURCE && s.role==='purlin' ||
      settings.roofSupportSipAlignment && ['purlin','beam','post'].includes(s.type)));
  if(wallBearingSupports.length)for(const surface of surfaces.filter(s=>s.exterior&&s.planStart)){
    surface.requiredRoofSupportSeams=roofSupportWallPositions(surface,wallBearingSupports);
    if(surface.coldFrame){
      if(surface.requiredRoofSupportSeams.length)issue('ROOF_WALL_SUPPORT_CHECK',surface.name+' · проверьте опирание прогона на каркас и усиление стоек.',surface.id);
      continue;
    }
    const manualGrid=['originX','originY','step'].some(k=>presentNumber(surface.layout[k]))||surface.layout.direction&&surface.layout.direction!=='auto'||settings.wallPanelMode!=='full';
    const closeOpening=x=>(surface.openings||[]).find(o=>!o.gap&&['window','door'].includes(o.type)&&
      x>o.x-minimum+.01&&x<o.x+o.width+minimum-.01);
    surface.roofOpeningHeaders=[...new Map(surface.requiredRoofSupportSeams.filter(x=>closeOpening(x)).map(x=>{
      const opening=closeOpening(x);return [opening.key,{opening,supportPositions:surface.requiredRoofSupportSeams.filter(position=>closeOpening(position)?.key===opening.key)}];
    })).values()];
    surface.roofSupportSeams=manualGrid?[]:surface.requiredRoofSupportSeams.filter(x=>!closeOpening(x));
    for (const {opening} of surface.roofOpeningHeaders) {
      const header=settings.roofSupports.find(item=>item.autoWindowHeader&&item.headerOpeningId===opening.id&&Number(item.headerFloor)===surface.floor);
      const note=header
        ? `Предварительно добавлены 3 доски 50×150 мм с опиранием по ${header.headerBearingMm} мм. Проверьте цену в смете.`
        : 'Автоматическое усиление не добавлено. Проверьте положение прогона и перемычку проёма.';
      issue('ROOF_OPENING_HEADER_CHECK',`${surface.name} · проём «${opening.name}». ${note} Прочность, узлы и путь нагрузки до фундамента требуют расчёта.`,surface.id);
    }
    if(surface.requiredRoofSupportSeams.length&&manualGrid)issue('ROOF_WALL_ALIGNMENT',`${surface.name}: ручная сетка сохранена; совместите соединители под опорами кровли.`,surface.id);
    if(surface.roofSupportSeams.length)issue('ROOF_WALL_SUPPORT_CHECK',`${surface.name}: шов SIP и соединительный брус совмещены с прогоном. Сечение, стык по высоте и путь нагрузки до фундамента требуют проверки конструктора.`,surface.id);
  }
  for (const surface of surfaces) {
    if(surface.id.startsWith('ФР-')){
      const saved=settings.gableLinks?.[surface.layoutKey];
      const wall=saved?.wallKey?surfaces.find(s=>s.layoutKey===saved.wallKey):surfaces.find(s=>s.id===surface.parentWallId);
      const box=polygonBounds(surface.geometry.flat());
      const offset=Number(saved?.offset)||0;
      surface.gableSupportColumns=(wall?.roofSupportSeams||[]).map(x=>saved?.reverse
        ? box.x+box.width-(x-offset-box.x) : x-offset);
      surface.roofSupportSeams=surface.gableSupportColumns;
    }
    if(surface.id.startsWith('ФР-')&&!surface.frameOnly){
      const saved=settings.gableLinks?.[surface.layoutKey],wall=saved?surfaces.find(s=>s.layoutKey===saved.wallKey):surfaces.find(s=>s.id===surface.parentWallId);
      const wallParts=wall?parts.filter(p=>p.surfaceId===wall.id):[],box=polygonBounds(surface.geometry.flat());
      const top=wall?.height,offset=Number(saved?.offset)||0;
      const toLocal=x=>saved?.reverse?box.x+box.width-(x-offset-box.x):x-offset;
      const positions=[...new Set(wallParts.flatMap(p=>p.shape.flat().filter(v=>Math.abs(v[1]-top)<1).map(v=>Math.round(toLocal(v[0])*1000)/1000)))].filter(x=>x>=box.x-.01&&x<=box.x+box.width+.01).sort((a,b)=>a-b);
      const manualGrid=['originX','originY','step'].some(k=>presentNumber(surface.layout?.[k]))||surface.layout?.direction&&surface.layout.direction!=='auto';
      if(manualGrid)issue('GABLE_ALIGNMENT',`${surface.name}: ручная сетка сохранена; совпадение стоек со стеной требует проверки.`,surface.id);
      else if(positions.length>=2&&Math.abs(positions[0]-box.x)<1&&Math.abs(positions.at(-1)-box.x-box.width)<1){
        surface.gableColumns=positions.slice(0,-1).map((x,i)=>({x,width:positions[i+1]-x}));surface.gableAllowRotation=settings.allowRotation;surface.alignedWallId=wall.id;
      }else issue('GABLE_ALIGNMENT',`${surface.name}: нет однозначной сетки стоек верхнего ряда стены. Назначьте стену и проверьте опирание.`,surface.id);
    }
    try {
      const step=surface.layoutWidth||settings.frameStepMm;
      const selected=chooseDeckGrid(surface,plans[surface.supportFloor-1],settings,panelWidth,panelLength,step);
      parts.push(...(selected||tileProductionSurface(surface,panelWidth,panelLength,step,settings.staggered)));
    }
    catch (error) {
      if (error.code !== 'MIN_PANEL_WIDTH') throw error;
      surface.blocked = true;
      surface.panelLayoutIncomplete = true;
      const seamConflict=(surface.roofSupportSeams||[]).flatMap(seam=>(surface.openings||[]).flatMap(opening=>{
        const edges=[opening.x,opening.x+opening.width],distance=Math.min(...edges.map(edge=>Math.abs(seam-edge)));
        return distance>0&&distance<minimum?[{seam,opening,distance}]:[];
      })).sort((a,b)=>a.distance-b.distance)[0];
      const detail=seamConflict?` Шов под прогоном на ${seamConflict.seam} мм расположен в ${Math.round(seamConflict.distance)} мм от края проёма ${seamConflict.opening.name}; требуется изменить положение шва, проёма или согласовать отдельный узел.`:'';
      const blockers=[];
      if(error.blocker)blockers.push(error.blocker);
      if(seamConflict){
        blockers.push({kind:'seam',name:`Шов под прогоном · ${Math.round(seamConflict.seam)} мм`,shape:rect(seamConflict.seam-15,0,30,surface.height||surface.width)});
        const o=seamConflict.opening;
        blockers.push({kind:'opening',elementId:o.key,name:o.name||'Проём',shape:rect(o.x,Number(o.sill),o.width,o.height)});
      }
      issue(error.code,`${error.message}${detail}`,surface.id,{blockers});
    }
    if(surface.automaticGableDirection)issue('GABLE_ALIGNMENT',`${surface.name}: для полного раскроя стыки SIP-фронтона смещены относительно стены. Соединители и опирание подтвердите в рабочем узле.`,surface.id);
  }
  const manualIds = new Set();
  for (const item of settings.manualPanels) {
    try {
      if (!item?.id || manualIds.has(item.id)) throw new Error('Нет уникальной марки');
      manualIds.add(item.id);
      const shape = parseManualPanel(item), quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Error('Количество: целое от 1 до 100');
      const outer = [shape[0]], holes = shape.slice(1).map(r => [r]);
      if (holes.some(h => clipping.difference(h, outer).length)) throw new Error('Вырез выходит за внешний контур');
      for(let i=0;i<holes.length;i++) for(let j=i+1;j<holes.length;j++) if(clipping.intersection(holes[i],holes[j]).length) throw new Error('Вырезы пересекаются');
      const geometry = subtract(outer, holes);
      if (geometry.length !== 1 || polygonAreaMm(geometry[0]) < 1) throw new Error('Панель должна быть одной связной деталью ненулевой площади');
      const manualBounds=polygonBounds(geometry[0]);
      if(Math.min(manualBounds.width,manualBounds.height)<minimum-.001)throw narrowPanelError(item.name,minimum);
      for (let i=0;i<quantity;i++) {
        const id = `РП-${settings.manualPanels.indexOf(item)+1}-${i+1}`;
        addSurface({ id, name: item.name, thickness: Number(item.thickness), family: item.family, geometry, horizontal: true, manual: true });
        parts.push({ id: `${id}-P1`, ...(item.hasStableSourceId===false?{}:sourceIdentity('manual-panel',item.id,i+1)), surfaceId: id, surface: item.name, thickness: Number(item.thickness), family: item.family, shape: geometry[0], ...polygonBounds(geometry[0]), area: polygonAreaMm(geometry[0]), upperCourse: false });
      }
    } catch (error) { issue('MANUAL_PANEL', `Ручная панель ${item?.name || ''}: ${error.message}`); }
  }
  const activeLayouts = new Set(surfaces.map(s=>s.layoutKey));
  if (Object.keys(settings.layouts).some(key=>!activeLayouts.has(key))) issue('STALE_LAYOUT', 'Геометрия изменилась: часть индивидуальных сеток не применяется. Проверьте и сбросьте устаревшие настройки.');
  const members = [];
  const overrideKeys = new Set(), profileMismatches = new Set();
  for (const surface of surfaces) {
    if(surface.frameOnly){
      const frame=surface.coldFrame?coldFrameMembers(surface,settings):surface.partitionFrame?partitionFrameMembers(surface,settings):gableFrameMembers(surface,settings);
      for(const id of surface.trussSupportConflicts||[])issue('TRUSS_PARTITION_OPENING',`${surface.id}: двойная стойка под фермой ${id} попадает в проём. Требуется рабочий узел опирания.`,surface.id);
      if(surface.partitionFrame&&(surface.junctionStuds||[]).some(x=>(surface.openings||[]).some(o=>x>o.x+.01&&x<o.x+o.width-.01)))issue('PARTITION_JUNCTION',`${surface.id}: примыкание попадает в проём. Стойку нельзя поставить без изменения рабочего узла.`,surface.id);
      if(surface.partitionFrame&&!surface.blocked){
        const studWidth=Number(surface.frameProfile.split(/[×xх]/)[0]);
        for(const o of surface.openings||[]){
          if(o.gap||o.type!=='door')continue;
          const space=Math.min(o.x,surface.width-o.x-o.width);
          if(space<studWidth-.01)issue('PARTITION_JAMB',`${surface.id} · ${o.name}: до края перегородки ${Math.round(space)} мм. Для стойки ${studWidth} мм не хватает ${Math.ceil(studWidth-space)} мм. Проверьте положение двери или узел примыкания.`,surface.id);
        }
        const brace=frame.find(m=>m.role==='brace');
        if((surface.bearing||surface.startExterior||surface.endExterior)&&settings.partitionBracing&&!brace){
          const reason=settings.partitionBraceDirection==='auto'?'нет подходящего простенка между целыми стойками. Проверьте длину заготовки и опирание':'выбранное направление не подходит. Проверьте режим «Автоматически»';
          issue('PARTITION_BRACE',`${surface.id}: укосина не построена, ${reason}.`,surface.id);
        }
        if(brace?.autoBay&&Math.abs(brace.b[0]-brace.a[0])*2<Math.abs(brace.b[1]-brace.a[1]))
          issue('PARTITION_BRACE_REVIEW',`${surface.id}: узкий простенок ${Math.round(brace.autoBay[1]-brace.autoBay[0])} мм. Укосина ${brace.angleDeg}° к горизонту учтена предварительно. Согласуйте схему связей до изготовления.`,surface.id);
        const beam=frame.find(m=>m.material==='Опорная доска на ребре');
        if(beam&&(surface.openings||[]).some(o=>!o.gap&&Number(o.sill)+o.height>beam.a[1]-Number(beam.faceWidth)/2))issue('PARTITION_HEADER',`${surface.id}: проём пересекает доску на ребре. Высоту проёма / верхний узел требуется согласовать.`,surface.id);
      }
      members.push(...frame);continue;
    }
    if(!surface.exterior&&!surface.horizontal&&surface.roofTrussSupports?.length){
      const supportSurface={...surface,frameProfile:`45×${sipTimberProfile(surface.thickness).thermalDepth}`};
      const supports=partitionFrameMembers(supportSurface,settings).filter(m=>m.bearingTrussId);
      for(const id of supportSurface.trussSupportConflicts||[])issue('TRUSS_PARTITION_OPENING',`${surface.id}: двойная стойка под фермой ${id} попадает в проём. Требуется рабочий узел опирания.`,surface.id);
      members.push(...supports);
    }
    const segments = splitConnectorsAtBearing(connectionSegments(parts.filter(part => part.surfaceId === surface.id), settings.continuousMembers || !!surface.supportFloor),surface.bearingCuts);
    const profile = sipTimberProfile(surface.thickness);
    const jambs = !surface.blocked && !surface.horizontal && surface.openings?.length ? surface.openings.filter(opening => !opening.facadeId && !opening.gap && ['window','door'].includes(opening.type))
      .flatMap(opening => [{opening,side:'left',x:opening.x},{opening,side:'right',x:opening.x+opening.width}]) : [];
    const boundaryProfile=settings.profileMode==='estimate'?45:Number(settings.edgeWidthMm);
    const boundarySegments=segments.filter(s=>!s.seam).map(s=>{const key=`${surface.layoutKey}:${cuttingRevision([s.a,s.b,s.seam,surface.thickness,sip.connectorType])}`;const value=settings.memberOverrides[key]?.profile;return {...s,faceWidth:value?Number(value.split(/[×xх]/)[1])||boundaryProfile:boundaryProfile};});
    segments.forEach((rawSegment, i) => {
      const boundary=boundarySegments.find(s=>s.a===rawSegment.a&&s.b===rawSegment.b);
      const segment=rawSegment.seam?fitSipSpline(rawSegment,boundarySegments,boundaryProfile):fitSipEndBoard(rawSegment,surface.geometry,boundary?.faceWidth||boundaryProfile,boundarySegments);
      if(segment.fitInvalid){issue('MEMBER_FIT',`${surface.id}: соединитель не помещается между торцевыми досками.`,surface.id);return;}
      const id = `${surface.id}-${segment.seam ? 'Ш' : 'Т'}${i + 1}`;
      const key = `${surface.layoutKey}:${cuttingRevision([rawSegment.a, rawSegment.b, rawSegment.seam, surface.thickness, sip.connectorType])}`;
      overrideKeys.add(key);
      const override = settings.memberOverrides[key] || {};
      const estimateProfile = segment.seam ? sip.connectorType === 'solid' ? `${profile.core}×100` : `${profile.thermalDepth}×95` : `${profile.endBoardDepth}×45`;
      const savedProfile = `${profile.thermalDepth}×${segment.seam ? settings.splineWidthMm : settings.edgeWidthMm}`;
      const selectedProfile = override.profile?.trim() || (settings.profileMode === 'estimate' ? estimateProfile : savedProfile);
      if (selectedProfile !== estimateProfile) profileMismatches.add(`${selectedProfile} ↔ ${estimateProfile}`);
      const length = presentNumber(override.length) ? Number(override.length) : segment.length;
      if (!(length > 0 && length <= 100000)) { issue('MEMBER_OVERRIDE', `${id}: неверная длина`, key); return; }
      if ((override.exclude || override.profile || presentNumber(override.length)) && !override.nodeRef?.trim()) issue('MEMBER_NODE', `${id}: для изменения или исключения укажите рабочий узел`, key);
      const replacedByJamb = jambs.some(jamb => Math.abs(rawSegment.a[0]-jamb.x)<.01 && Math.abs(rawSegment.b[0]-jamb.x)<.01);
      const floorPartitionSeam=!!rawSegment.seam && (surface.floorPartitionCuts||[]).some(edge=>{
        const a=[mm(edge.a.x),mm(edge.a.y)],b=[mm(edge.b.x),mm(edge.b.y)];
        return Math.abs(a[0]-b[0])<1
          ? Math.abs(rawSegment.a[0]-a[0])<1&&Math.abs(rawSegment.b[0]-a[0])<1
          : Math.abs(rawSegment.a[1]-a[1])<1&&Math.abs(rawSegment.b[1]-a[1])<1;
      });
      const roofBearingSeam=!!rawSegment.seam && (surface.roofSupportSeams||[]).some(x=>
        Math.abs(rawSegment.a[0]-x)<1 && Math.abs(rawSegment.b[0]-x)<1);
      // SIP profiles are core depth × face width, unlike partition studs.
      // Carry both dimensions explicitly to the shared 2D/3D drawing adapters.
      members.push({ ...segment, id, key, faceWidth:Number(selectedProfile.split(/[×xх]/)[1]),normalDepthMm:Number(selectedProfile.split(/[×xх]/)[0]), excluded: override.exclude === true || replacedByJamb, replacedByJamb, floorPartitionSeam, roofBearingSeam, nodeRef: override.nodeRef || '', processing: override.processing || '', geometricLength: segment.length, length, surface: surface.name, surfaceId: surface.id, material: segment.seam ? ({ thermal: 'Термобрус', 'board-pack': 'Клеёный пакет', 'board-kit': 'Комплект пакета досок', solid: 'Брус' }[sip.connectorType] || 'Соединительная шпонка') : 'Торцевая / обрамляющая доска', profile: selectedProfile, estimateProfile, cutLength: length + 2 * Number(settings.endAllowanceMm || 0), source: replacedByJamb ? 'Заменено полной стойкой проёма' : roofBearingSeam ? 'Соединительный брус SIP-стены под прогоном · несущая способность по проекту' : floorPartitionSeam ? 'Продольный шов SIP-пола под перегородкой · соединительная лага по проекту' : segment.seam ? 'Шов панелей' : 'Открытая кромка / проём' });
    });
    for (const [jambIndex,jamb] of jambs.entries()) {
      const baseId=`${surface.id}-С${jambIndex+1}-${jamb.side}-${round(jamb.x)}`;
      const baseKey=`${surface.layoutKey}:jamb:${jamb.opening.key}:${jamb.side}:${round(jamb.x)}`;
      const fullHeight=surface.topProfile?Math.floor(profileHeight(surface.topProfile,jamb.x)):surface.heightStart!=null?Math.round(surface.heightStart+(surface.heightEnd-surface.heightStart)*jamb.x/surface.width):surface.height;
      const fitted=fitSipSpline({a:[round(jamb.x),0],b:[round(jamb.x),fullHeight],length:fullHeight},boundarySegments,boundaryProfile);
      if(fitted.fitInvalid){issue('MEMBER_FIT',`${baseId}: стойка не помещается между обвязками.`,baseKey);continue;}
      const header=settings.roofSupports.find(item=>item.autoWindowHeader && item.headerOpeningId===jamb.opening.id && Number(item.headerFloor)===surface.floor);
      const head=Number(jamb.opening.sill)+jamb.opening.height;
      // Leave the horizontal pocket edge boards intact on both bearing seats.
      const spans=header ? [[0,head],[head+150,fullHeight]] : [[0,fullHeight]];
      for (const [low,high] of spans) {
        const id=low ? baseId+'-верх' : baseId;
        const key=low ? baseKey+':above-header' : baseKey;
        const from=low ? low+boundaryProfile : fitted.a[1];
        const to=high===fullHeight ? fitted.b[1] : high-boundaryProfile;
        if(to<=from)continue;
        overrideKeys.add(key);
        const override=settings.memberOverrides[key] || {};
        const estimateProfile=`${profile.endBoardDepth}×45`;
        const savedProfile=`${profile.thermalDepth}×${settings.edgeWidthMm}`;
        const selectedProfile=override.profile?.trim() || (settings.profileMode==='estimate' ? estimateProfile : savedProfile);
        if (selectedProfile!==estimateProfile) profileMismatches.add(`${selectedProfile} ↔ ${estimateProfile}`);
        const geometricLength=to-from;
        const length=presentNumber(override.length) ? Number(override.length) : geometricLength;
        if (!(length>0 && length<=100000)) { issue('MEMBER_OVERRIDE',`${id}: неверная длина`,key); continue; }
        if ((override.exclude || override.profile || presentNumber(override.length)) && !override.nodeRef?.trim()) issue('MEMBER_NODE',`${id}: для изменения или исключения укажите рабочий узел`,key);
        const a=[fitted.a[0],from],b=[fitted.b[0],to];
        const jambFace=Number(selectedProfile.split(/[×xх]/)[1])||boundaryProfile;
        a[0]+=jamb.side==='left'?-jambFace/2:jambFace/2;b[0]=a[0];
        members.push({id,key,a,b,axisA:[jamb.x,low],axisB:[jamb.x,high],length,geometricLength,cutLength:length+2*Number(settings.endAllowanceMm||0),
          material:'Стойка проёма',source:'Стойка проёма',openingRef:`${jamb.opening.name} · ${jamb.side==='left'?'левая':'правая'}`,
          role:'jamb',profile:selectedProfile,estimateProfile,excluded:override.exclude===true,
          faceWidth:jambFace,normalDepthMm:Number(selectedProfile.split(/[×xх]/)[0]),
          nodeRef:override.nodeRef||'',processing:override.processing||'',surface:surface.name,surfaceId:surface.id,
          panels:parts.filter(part=>part.surfaceId===surface.id && (Math.abs(part.x-jamb.x)<.01 || Math.abs(part.x+part.width-jamb.x)<.01)).map(part=>part.id)});
      }
    }
  }
  for(const surface of surfaces.filter(s=>!s.frameOnly&&!s.horizontal))for(const key of completeSipOpeningBoards(surface,members,settings,issue))overrideKeys.add(key);
  for(const surface of surfaces.filter(s=>s.exterior&&!s.frameOnly&&!s.horizontal))for(const member of sipOpeningInserts(surface,settings,issue)){members.push(member);overrideKeys.add(member.key);}
  for(const surface of surfaces.filter(s=>s.exterior&&!s.frameOnly&&!s.horizontal&&!s.blocked))for(const {opening,supportPositions} of surface.roofOpeningHeaders||[]){
    if(opening.facadeId)continue;
    if(settings.roofSupports.some(item=>item.autoWindowHeader&&item.headerOpeningId===opening.id&&Number(item.headerFloor)===surface.floor))continue;
    const bottom=Number(opening.sill)+opening.height;
    if(bottom+150>surface.height+.01){issue('ROOF_OPENING_HEADER_CHECK',`${surface.name}: над «${opening.name}» нет 150 мм для пакета; требуется рабочий узел усиления.`,surface.id);continue;}
    const length=opening.width,key=`roof-opening-header:${surface.layoutKey}:${opening.key}`,override=settings.memberOverrides[key]||{};
    if (!settings.memberOverrides[key] && (settings.windowSupportHeaders?.underPurlins===false || automaticHeaders?.issues?.some(entry=>entry.openingId===opening.id))) continue;
    const selectedProfile=override.profile?.trim()||'145×150',dimensions=selectedProfile.split(/[×xх]/).map(Number);
    const actualLength=presentNumber(override.length)?Number(override.length):length;
    if(!(actualLength>0&&actualLength<=100000&&dimensions.length===2&&dimensions.every(value=>value>0))){issue('MEMBER_OVERRIDE',`${opening.name}: неверная длина или сечение пакета`,key);continue;}
    if((override.exclude||override.profile||presentNumber(override.length))&&!override.nodeRef?.trim())issue('MEMBER_NODE',`${opening.name}: для изменения перемычки укажите рабочий узел`,key);
    overrideKeys.add(key);
    members.push({id:`${surface.id}-УП-${opening.id}`,key,a:[opening.x,bottom+75],b:[opening.x+opening.width,bottom+75],
      length:actualLength,geometricLength:length,cutLength:actualLength+2*Number(settings.endAllowanceMm||0),
      material:selectedProfile==='145×150'?'Пакет клеёных досок 3×50×150 мм (145×150 мм)':'Проектная перемычка проёма',profile:selectedProfile,estimateProfile:'145×150',
      faceWidth:dimensions[1],normalDepthMm:dimensions[0],role:'roof-opening-header',openingRef:opening.name,supportPositions,
      surface:surface.name,surfaceId:surface.id,source:'Усиление проёма под опорой кровли',panels:[],excluded:override.exclude===true,
      nodeRef:override.nodeRef||'',processing:override.processing||'Пакет на ребро; зоны опирания, крепление и несущая способность по проекту'});
  }
  fitSipTJunctions(members,settings,surfaces);
  const sipJunctionConflicts=sipMemberIntersections(members);
  for(const s of surfaces){const conflicts=sipJunctionConflicts.filter(c=>c.surfaceId===s.id);if(conflicts.length)issue('SIP_JUNCTION',`${s.name}: ${conflicts.some(c=>c.geometryError)?'неподтверждённые проверки геометрии / пересечения':'пересечения деревянных деталей'} ×${conflicts.length} (${conflicts.slice(0,5).map(c=>c.memberIds.join(' / ')).join('; ')}). Откройте развёртку и согласуйте стык/врубку по рабочему узлу; пересечение не считается готовым соединением.`,s.id);}
  const notices = [...profileMismatches].map(value => `Сечение раскроя / сметы: ${value} мм. Смета не изменена; подтвердите проектный профиль.`);
  for(const g of surfaces.filter(s=>s.supplementalGable))notices.push(`${g.name}: добавлен участок над существующей стеной; включён в раскрой. Сверьте закупку и смету: автоматические нормы нижних стен не заменены.`);
  for(const [key,value]of Object.entries(settings.memberOverrides))if(Number(value.packageCount)>1)notices.push(`Пакет ${members.find(m=>m.key===key)?.id||'элемента'}: ${value.packageCount} доски включены в раскрой. Нормы коммерческой сметы не заменены; сверяйте ведомость и закупку.`);
  for(const surface of surfaces.filter(s=>s.topExtensionAreaMm2>10000))notices.push(`${surface.name}: до верхней грани стропил добавлена полоса SIP около ${round(surface.topExtensionAreaMm2/1e6)} м². Проверьте закупку: коммерческая смета не пересчитана по этой полосе.`);
  const mainSipArea=surfaces.filter(surface=>assembly.roofModel.faces.some(face=>face.id===surface.roofFaceId&&face.group==='main'&&face.warm)).reduce((sum,surface)=>sum+surface.geometry.reduce((area,poly)=>area+polygonAreaMm(poly),0)/1e6,0);
  const estimateSipArea=Number(roof.mainWarmSlopeArea??roof.warmSlopeArea??0);
  if(assembly.usesRoofPlanes&&!settings.roofDesign.enabled&&Math.abs(mainSipArea-estimateSipArea)>.01)issue('ROOF_LAYOUT_ESTIMATE',`SIP-кровля: площадь основной кровли по геометрии раскроя ${round(mainSipArea)} м², сметная площадь ${estimateSipArea} м². Проверьте свесы и формат раскладки; действующая смета не изменена, закупку нужно согласовать.`, 'Кровля');
  const ids = new Set(); let manualCount = 0;
  for (const item of settings.manualParts) {
    if (ids.has(item.id)) { issue('MANUAL_ID', `Повторная марка ручной детали: ${item.id}`); continue; } ids.add(item.id);
    if (!item.name?.trim() || !item.profile?.trim() || !(Number(item.length) > 0) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 1000) { issue('MANUAL', 'Ручная деталь: заполните название, сечение, длину и целое количество от 1 до 1000.', item.id); continue; }
    const quantity = Math.min(1000, Math.floor(Number(item.quantity)));
    manualCount += quantity;
    if (manualCount > 10000) { issue('MANUAL_LIMIT', 'Более 10 000 ручных деталей: разделите комплект на партии.'); break; }
    for (let i = 0; i < quantity; i++) members.push({ id: `Р-${settings.manualParts.indexOf(item)+1}-${i + 1}`, ...(item.hasStableSourceId===false?{}:sourceIdentity('manual-timber',item.id,i+1)), material: item.name.trim(), profile: item.profile.trim(), length: Number(item.length), cutLength: Number(item.length) + 2 * Number(settings.endAllowanceMm || 0), source: 'Ручная деталь', surface: 'Спецузлы', panels: [] });
  }
  if(services.roof&&roofGeometryMatches){
    const levels=productionLevels(project,plans.length);
    const ceiling=surfaces.find(s=>s.id.endsWith('-ПТ')&&s.floor===plans.length);
    if(ceiling)for(const support of assembly.supports.filter(s=>s.type==='tie'&&!s.referenceOnly)){
      const depth=Number(String(support.profile).split(/[×хx]/)[1]);
      if(depth>0&&Math.min(support.a[2],support.b[2])-depth/2<levels.roofBase+Number(ceiling.thickness)/2-.1&&Math.max(support.a[2],support.b[2])+depth/2>levels.roofBase-Number(ceiling.thickness)/2+.1)issue('TIE_CEILING_INTERSECTION',`${support.mark}: затяжка пересекает SIP-потолок. Проверьте ось Z и рабочий узел; ручная отметка сохранена.`,support.id);
    }
    for(const surface of surfaces.filter(s=>s.planStart&&!s.exterior&&s.floor===plans.length)){
      const excess=Math.max(0,...surface.geometry.flat(2).map(([x,y])=>{
        const t=x/surface.width,px=surface.planStart[0]+(surface.planEnd[0]-surface.planStart[0])*t,py=surface.planStart[1]+(surface.planEnd[1]-surface.planStart[1])*t;
        const hits=roofAt(assembly.roofModel,px,py).filter(h=>h.face.group==='main');
        return hits.length?levels.bases[surface.floor-1]+y-Math.max(...hits.map(h=>h.z)):0;
      }));
      if(excess>1)issue('PARTITION_ROOF_INTERSECTION',`${surface.name}: верх выступает над скатом на ${Math.ceil(excess)} мм. Откройте развёртку и задайте согласованную подрезку/высоту; прямоугольная заготовка сохранена, выпуск требует исправления.`,surface.id);
    }
    for(const support of assembly.supports.filter(s=>s.type==='post'&&!s.referenceOnly)){
      const hits=roofAt(assembly.roofModel,support.b[0],support.b[1]).filter(h=>h.face.group==='main');
      const excess=hits.length?support.b[2]-Math.max(...hits.map(h=>h.z)):0;
      if(excess>1)issue('SUPPORT_ROOF_INTERSECTION',`${support.mark}: стойка выступает над скатом на ${Math.ceil(excess)} мм. Проверьте абсолютные отметки в «Элементы»; ручная опора не изменена.`,support.id);
    }
  }
  const roofCover=calculation.roof.slate || roofCoverLayout(assembly,settings.roofSheets);
  roofCover.issues.forEach(message=>issue('ROOF_SHEETS',message));
  for(const [key,link] of Object.entries(settings.gableLinks)) {
    const gable=surfaces.find(s=>s.layoutKey===key),wall=surfaces.find(s=>s.layoutKey===link?.wallKey);
    if(!gable||(link?.wallKey&&!wall))issue('GABLE_LINK','Привязка фронтона устарела после изменения геометрии. Уточните связь стены и фронтона.',gable?.id||'');
    if(link&&['offset','elevation'].some(k=>link[k]!=null&&(!Number.isFinite(Number(link[k]))||Math.abs(Number(link[k]))>100000)))issue('GABLE_LINK','Привязка фронтона содержит неверное смещение или высоту.',gable?.id||'');
  }
  if(Math.abs(assembly.roofDrawing?.estimateDifference||0)>1)notices.push(`Стропила: раскрой ${assembly.rafters[0].length} мм, сметная модель ${assembly.roofDrawing.estimateLength} мм. Уклон раскроя непрерывный через свес; закупка и итог сметы не заменены автоматически.`);
  assembly.panelLayers=parts.filter(p=>p.surfaceId.endsWith('-ПТ'));
  assembly.floorPanelLayers=parts.filter(p=>p.surfaceId.endsWith('-ПОЛ'));
  assembly.panelConnectors=members.filter(m=>m.a&&m.b&&(m.surfaceId?.endsWith('-ПТ')||m.surfaceId?.endsWith('-ПОЛ'))&&!m.excluded);
  assembly.nodes=settings.assemblyNodes;
  members.push(...assembly.members);
  for(const b of calculation.internal?.layers?.boards||[])members.push({...b,stockLengthMm:6000,panels:[],source:'Обрешётка перегородок',processing:'По стороне перегородки'});
  for(const message of calculation.internal?.layers?.warnings||[])issue('PARTITION_LAYERS',message);
  // Extend the existing production override mechanism to frame/roof/binding pieces.
  // Coordinates are retained: a manufacturing length override is not a moved support.
  applyMemberOverrides(members,surfaces,settings,issue,overrideKeys);
  applyStructuralOffsets(members,surfaces,settings,issue);
  applyManualWallFrames(members,surfaces,settings,issue);
  members.splice(0,members.length,...expandMemberPackages(members,settings));
  refreshPartitionNotches(members);
  if(settings.roofDesign.enabled)for(const m of members){const face=assembly.roofModel.faces.find(f=>f.id===m.surfaceId);if(face&&!m.nodeRef)m.nodeRef=face.nodeRef||'';}
  if (Object.keys(settings.memberOverrides).some(key=>!overrideKeys.has(key))) issue('STALE_MEMBER', 'Часть правок соединителей устарела после изменения геометрии/типа соединителя и не применяется.');
  assembly.issues.forEach(message=>issue('ASSEMBLY',message));
  if(services.roof && (roof.warmSlopeArea>0 || roof.rafterStructure?.system==='layered') && !assembly.supports.some(s=>s.type==='purlin'))
    issue('ROOF_SUPPORTS','Опоры кровли: задайте проектные прогоны, стойки и путь нагрузки до фундамента на вкладке «Крыша и опоры».');
  const tails=reviewTails(assembly,members,settings,project.priceMat||[]);
  if(tails.error)issue('RAFTER_EXTENSION',tails.error);
  for(const check of tails.checks){
    const m=members.find(m=>m.id===check.id);
    m.tailCheck=check;
  }
  if(tails.applied){
    for(const {id,short,part} of tails.pairs){
      const idx=members.findIndex(m=>m.id===id);
      members[idx]=short;
      members.push(part);
    }
    assembly.rafterExtensions=tails.pairs;
  }
  planSpliceSupports(assembly,surfaces,members,settings,project);
  // Derive the ceiling bearing lines before the wall take-off. No recursive
  // estimate, no changes to the saved supports and no dependence on marks.
  if(ceilingAxesOnly){
    return members.filter(m=>m.designedSplice&&m.surfaceId==='Э1-ПТ'&&m.frameAxes?.[0]?.ends?.length)
      .map(m=>({id:m.id,type:'beam',ceilingConnector:true,x1:m.a[0],y1:m.a[1],x2:m.b[0],y2:m.b[1]}));
  }
  if(assembly.supportLayout){
    for(const message of assembly.supportLayout.warnings)issue('SPLICE_LAYOUT',message);
    if(assembly.supportLayout.parts.length)notices.push('Опоры стыков А и Б · предварительный подбор. Проверьте соединения, площадки опирания и путь нагрузки до свай.');
  }
  const markRegistry=assignProductionMarks(parts,members,settings.markRegistry);
  const marked=new Map(members.map(m=>[m.id,m.displayMark]));
  for(const list of [assembly.rafters,assembly.roofTimbers,assembly.laths,assembly.counterLaths])for(const m of list||[]){m.displayMark=marked.get(m.id)||m.id;const member=members.find(x=>x.id===m.id);if(member){m.profile=member.profile;m.excluded=member.excluded;if(assembly.usesRoofPlanes&&Math.abs(member.length-m.length)>1)issue('ROOF_MEMBER_OVERRIDE',`${m.displayMark}: ручная длина ${member.length} мм отличается от геометрии ${m.length} мм; согласуйте рабочий контур.`);}}
  attachPlateAxes(assembly,surfaces,members);
  if(assembly.supportLayout)for(const m of members.filter(x=>x.designedSplice&&isWallPlate(x))){
    for(const s of m.plateAxes)assembly.supportLayout.axes.push({id:m.id,stop:s.d,length:m.length,axis:s.axis,stud:s.stud});
  }
  if(wallPlateOnly)return members.filter(isWallPlate);
  attachFrameAxes(assembly,surfaces,members,settings,project);
  const activeMauerlats=new Set(assembly.roofTimbers.filter(item=>item.name==='Мауэрлат'&&!item.excluded).map(item=>item.id));
  const missingBearings=new Map();
  for(const item of [...assembly.rafters,...assembly.roofTimbers.filter(member=>member.roofMemberKind==='hip')])if(item.bearingMauerlatId&&!activeMauerlats.has(item.bearingMauerlatId)){
    item.bearingStatus='unresolved';
    const member=members.find(member=>member.id===item.id);if(member)member.bearingStatus='unresolved';
    missingBearings.set(item.bearingMauerlatId,(missingBearings.get(item.bearingMauerlatId)||0)+1);
  }
  for(const [mauerlatId,count]of missingBearings)issue('ROOF_BEARING',`${mauerlatId}: участок мауэрлата исключён из производства; опирание ${count} стропильных элементов не подтверждено.`,mauerlatId);
  if(settings.roofSupports.some(s=>s.autoLayout===FRAME_LAYOUT)&&settings.roofFrameConfig?.sourceKey&&settings.roofFrameConfig.sourceKey!==roofFrameSource(project,assembly,settings))issue('STALE_ROOF_FRAME','Геометрия крыши или заготовка изменена после размещения каркаса. Откройте «Элементы» и повторно примените опорный каркас; ручные и закреплённые детали сохранятся.');
  for(const support of assembly.supports)support.displayMark=marked.get(support.mark)||support.mark;
  const panelStock = sip.panelStockMode==='mixed'?mixedPanelStock(parts,panelWidth,Number(settings.kerfMm||0),settings.allowRotation,packPanelBlanks,project.priceMat||[]):packPanelBlanks(parts, panelWidth, panelLength, Number(settings.kerfMm || 0), settings.allowRotation);
  const supportsByPackage=new Map();
  if(usesPileBoards(assembly,calculation.foundation)){
    for(const line of assembly.binding)supportsByPackage.set(line.id,supportStations(line,assembly.piles));
  }
  const priced=new Map((calculation.lines||[]).filter(l=>l.kind==='material'&&!l.materialVolumeM3).map(l=>[l.id,l.catalogId]));
  for(const m of members){
    // Do not charge reference supports, manual drawings without a price or
    // equivalent-volume products as if they were extra structural boards.
    if(m.supportId)m.stockCatalog=priced.get('production-support-'+m.supportId)||null;
    if(m.source==='Ручная деталь'){
      const item=settings.manualParts[Number(m.id.split('-')[1])-1];
      m.stockCatalog=priced.get('production-manual-'+item?.id)||null;
    }
    if(!settings.memberOverrides[m.key]?.stockBreaksMm||m.source==='Ручная деталь'||
        m.frameAxes||m.plateAxes||supportsByPackage.has(m.bindingId))continue;
    // A node label alone does not prove bearing. The same vertical studs
    // used by the route editor must still reach the selected board.
    m.supportStops=[];
    if(m.surfaceId?.includes('-ПГ')&&m.a&&m.b&&m.a[1]===m.b[1]){
      for(const s of members){
        if(s.excluded||s.surfaceId!==m.surfaceId||!s.a||!s.b||s.a[0]!==s.b[0]||
          !/стойк/i.test(s.material)||/проём|проем/i.test(s.material))continue;
        if(Math.min(s.a[1],s.b[1])<=m.a[1]+25&&Math.max(s.a[1],s.b[1])>=m.a[1]-25)
          m.supportStops.push(Math.round((s.a[0]-m.a[0])*Math.sign(m.b[0]-m.a[0])));
      }
    }
  }
  const fabrication=stockJointPieces(members,settings,supportsByPackage);
  const review=bindingReview(assembly,members,settings,calculation.foundation,
    new Map(fabrication.issues.map(i=>[i.target,i.message])),supportsByPackage);
  const held=new Set();
  for(const entry of review.packages){
    if(!entry.pendingManual&&!entry.blocked)continue;
    const message=entry.pendingManual?'подтвердите рабочий узел совпадающих стыков в «Обвязке»':entry.issues.join(' · ');
    if(entry.confirmed.length){
      issue('BINDING_NODE',entry.id+' · '+message,entry.confirmed[0].key);
      held.add(entry.id);
    }
  }
  if(held.size){
    fabrication.pieces=fabrication.pieces.filter(m=>!held.has(m.bindingId));
    fabrication.pieces.push(...members.filter(m=>!m.excluded&&held.has(m.bindingId)));
  }
  const bindingIds=new Set();
  fabrication.pieces=fabrication.pieces.map(piece=>{
    if(!supportsByPackage.has(piece.bindingId))return piece;
    bindingIds.add(piece.id);
    return {...piece,stockLengthMm:BINDING_STOCK_MM};
  });
  issues.push(...fabrication.issues);
  if(sharedStockOnly){
    const unplacedMembers=fabrication.pieces.filter(m=>m.cutLength>Number(m.stockLengthMm||settings.stockLengthMm));
    const plan=sharedTimberBudget({settings,assembly,members,surfaces,unplacedMembers,
      fabricationMembers:fabrication.pieces,bindingReview:review},calculation.lines);
    plan.ridgeAudit=ridgeAudit(project,assembly,calculation.roof);
    if(plan.ridgeAudit)plan.ridgeEndsConfirmed=confirmedRidgeEnds(assembly,plan.ridgeAudit,settings);
    if(assembly.supportLayout){
      plan.supportLayout=assembly.supportLayout;
      plan.warnings.push(...assembly.supportLayout.warnings);
    }
    if(surfaces.some(s=>s.blocked))plan.warnings.push('Есть заблокированные поверхности. Проверьте комплектность раскроя.');
    return plan;
  }
  // Keep draft supports in the assembly and procurement, never on shop
  // cutting cards until the associated long members have validated nodes.
  const layout=assembly.supportLayout;
  const heldLayout=new Set();
  if(layout){
    const unsplit=new Set(fabrication.pieces.map(p=>p.id));
    for(const joint of layout.axes){
      if(!unsplit.has(joint.id))continue;
      for(const h of layout.headers)if(h.member===joint.id)for(const mark of h.marks)heldLayout.add(mark);
      const group=layout.parts.find(p=>p.id===joint.stud)?.group;
      if(group)for(const p of layout.parts.filter(p=>p.group===group))heldLayout.add(p.id);
      else heldLayout.add(joint.stud);
    }
    if(heldLayout.size)issue('SPLICE_DRAFT','До подтверждения стыков в закупке, без карты распила · '+[...heldLayout].join(', '));
  }
  const timberStock = shopTimberStock(fabrication.pieces.filter(m=>!heldLayout.has(m.id)),settings);
  if(heldLayout.size)timberStock.heldSupports=[...heldLayout];
  if(bindingIds.size&&!held.size&&!review.packages.some(p=>p.blocked||p.options.length)&&
      !timberStock.unplaced.some(id=>bindingIds.has(id))){
    const bars=timberStock.bars.filter(bar=>bar.parts.some(part=>bindingIds.has(part.id)));
    review.purchase={cut:bars.length,axes:calculation.foundation.axisBoardCount??calculation.foundation.boardCount,
      preliminary:settings.kerfMm===''||settings.endAllowanceMm===''};
  }
  if (panelStock.unplaced.length) issue('PANEL_SIZE', `Не помещаются в заготовку: ${panelStock.unplaced.join(', ')}`);
  if(timberStock.unplaced.length){
    const unplaced=new Set(timberStock.unplaced);
    const binding= new Set(fabrication.pieces.filter(m=>supportsByPackage.has(m.bindingId)&&unplaced.has(m.id)).map(m=>m.id));
    if(binding.size)issue('MEMBER_SIZE','Обвязка · доски 6 м. Проверьте и подтвердите стыки над сваями в «Раскрой → Обвязка» — '+[...binding].join(', '));
    const ridgeDraft=new Set(layout?.axes.filter(j=>j.stud==='ОП-КН-5'&&unplaced.has(j.id)).map(j=>j.id));
    if(ridgeDraft.size)issue('SPLICE_DRAFT','Конёк Б · '+[...ridgeDraft].join(', ')+' · стыки вразбежку на ОП-КН-5. Подтвердите рабочие узлы в разделе «Доски и стыки» до распила.');
    const other=timberStock.unplaced.filter(id=>!binding.has(id)&&!ridgeDraft.has(id));
    if(other.length)issue('MEMBER_SIZE',`Длиннее хлыста: ${other.join(', ')}. Нужен проект стыковки или другая длина заготовки.`);
  }
  if (!surfaces.length && !members.length) issue('EMPTY', 'Нет включённых SIP-конструкций. Задайте план и состав домокомплекта.');
  const { approval, ...revisionSettings } = settings;
  delete revisionSettings.markRegistry; // Derived metadata does not change geometry approval.
  delete revisionSettings.constructionSources;
  delete revisionSettings.sourceBaseline; // An explicit comparison checkpoint is not geometry approval.
  delete revisionSettings.showPlatforms; // Presentation only, not an exclusion from procurement.
  // A new, unset diagnostic parameter must not invalidate old approvals.
  if (revisionSettings.bindingJointToleranceMm === '') delete revisionSettings.bindingJointToleranceMm;
  if (revisionSettings.ceilingMaxSpanMm === '') delete revisionSettings.ceilingMaxSpanMm;
  const revision = cuttingRevision({ fabricationModel:227, ...(assembly.binding.length?{bindingModel:2,bindingAxes:assembly.binding.map(m=>[m.a,m.b])}:{}), building:project.documentation?.building||{}, plans, sip, services, formulas: f, roof: roofSettings, settings: revisionSettings, nodes: project.nodes, construction: project.construction, estimate: calculation.lines, reviewer: approval.reviewer || '', nodeRef: approval.nodeRef || '' });
  const report = { settings, revision, panelWidth, panelLength, surfaces, gableOptions, parts, panelGroups: groupPanels(parts), members, memberGroups:groupMembers(members), starterBoards:starterBoardPlan(surfaces,members), openings, walls, issues, notices, panelStock, timberStock, assembly, netArea: parts.reduce((sum, part) => sum + part.area, 0) / 1e6, upperCourseCount: parts.filter(part => part.upperCourse).length };
  const firstFloorGeometry = buildFirstFloorWallGeometry({ plan: plans[0], sip, roof: roofSettings, services, productionSettings: settings, topFloor: plans.length === 1 });
  report.geometryDiagnostics = { model: firstFloorGeometry, comparison: compareWallGeometry(firstFloorGeometry, surfaces) };
  report.constructionRuleChecks = { bindingStraightSupport: evaluateBindingStraightSupport({
    enabled: services.foundation, foundationType: assembly.foundationType,
    bindingType: calculation.foundation?.bindingType, lines: assembly.binding,
    supports: assembly.piles, toleranceMm: settings.bindingJointToleranceMm,
  }) };
  report.cutting=calculateCutOperations(report);
  report.sipJunctionConflicts=sipJunctionConflicts;
  report.markRegistry=markRegistry;
  report.constructionSourceRequests=[...new Map(surfaces.filter(s=>s.sourceIdentityStatus==='needs-registration').map(s=>[`${s.floor}:${s.sourceRole}`,s.floor===1?s.sourceRole:{floor:s.floor,role:s.sourceRole}])).values()];
  // Read-only visual links use final estimate rows, including project exclusions/prices.
  report.visualEstimate={lines:calculation.lines,exterior:calculation.exterior,internal:calculation.internal};
  report.roofCover=roofCover;
  report.roofChecks=roofChecks(project,assembly);
  if(settings.roofDesign.enabled)for(const check of report.roofChecks.filter(c=>c.status==='open'||c.status==='fail'))issue(`ROOF_CHECK:${check.code}`,`${check.message}. Где исправить: ${check.path}`);
  report.ceilingSupportChecks=surfaces.filter(s=>s.horizontal&&s.supportFloor).flatMap(s=>members.filter(m=>m.surfaceId===s.id&&m.seam&&!m.excluded).map(m=>connectorSupportCheck(m,s,plans[s.supportFloor-1],settings)));
  for(const check of report.ceilingSupportChecks){
    const axis=members.find(m=>m.id===check.memberId&&m.designedSplice)?.frameAxes?.[0];
    if(axis?.ends?.some(e=>e.header)){
      check.draftHeaders=check.endSupports.map((_,i)=>axis.ends.find(e=>e.index===i&&e.header)?.name||null);
    }
  }
  report.partitionFasteners=(calculation.lines||[]).filter(l=>/^(?:sip-)?partitions(?:SecondFloor)?$/.test(l.source)&&/саморез|крепёж|скоб/i.test(l.name)&&l.kind!=='labor').map(l=>({id:l.id,name:l.name,unit:l.unit,qty:l.qty,catalogId:l.catalogId}));
  report.rafterExtensions=tails;
  report.fabricationMembers=fabrication.pieces;
  review.budget=calculation.foundation?.bindingBudget;
  report.bindingReview=review;
  for(const entry of review.packages){
    if(held.has(entry.id))continue;
    const line=assembly.binding.find(m=>m.id===entry.id);
    for(const joint of entry.confirmed){
      const row=line?.fabricationRows?.find(r=>line.id+'-'+(r.row+1)===joint.id);
      if(row)row.joints=joint.stops.filter(d=>d>0&&d<row.length);
    }
  }
  report.partitionStock=packMembers(fabrication.pieces.filter(m=>m.surfaceId?.includes('-ПГ')),settings.stockLengthMm,Number(settings.kerfMm||0));
  report.partitionCatalog=(project.priceMat||[]).filter(c=>settings.partitionFasteners.some(r=>r.catalogId===c.id)).map(c=>({id:c.id,name:c.name,unit:c.unit}));
  report.reconciliation = reconcileCutting(report, calculation);
  report.incompleteSurfaces=surfaces.filter(s=>s.blocked).map(s=>({id:s.id,name:s.name,area: s.geometry.reduce((sum,p)=>sum+polygonAreaMm(p),0)/1e6}));
  const unplacedIds=new Set(fabrication.pieces.filter(m=>timberStock.unplaced.includes(m.id)).map(m=>m.assemblyMemberId||m.id));
  report.unplacedMembers=members.filter(m=>!m.excluded&&unplacedIds.has(m.id));
  report.approvalStatus = approval.revision === revision && !issues.length && approval.reviewer?.trim() && approval.nodeRef?.trim() && ['geometry','nodes','released'].includes(approval.status) ? approval.status : 'draft';
  return report;
}
