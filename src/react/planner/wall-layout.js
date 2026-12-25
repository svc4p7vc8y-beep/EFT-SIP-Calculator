import {partitionMaterialSettings} from './partition-material.js';
import clipping from 'polygon-clipping';
import { houseContourPoints, pointInPolygon, retainedWalls, partitionRuns, partitionDepth, roomPoints, roomWallSegments, lineEndpoints, boundsOf } from './geometry.js';
import { bearingForSegment } from '../calculations/bearing-walls.js';

const shape=points=>[points.map(p=>[p.x,p.y])];
const area=multi=>multi.reduce((s,poly)=>s+poly.reduce((v,ring,i)=>v+(i?-1:1)*Math.abs(ring.reduce((n,p,k)=>{const q=ring[(k+1)%ring.length];return n+p[0]*q[1]-q[0]*p[1];},0))/2,0),0);
function band(a,b,half){const l=Math.hypot(b.x-a.x,b.y-a.y);if(!l)return null;const dx=-(b.y-a.y)/l*half,dy=(b.x-a.x)/l*half;return shape([{x:a.x+dx,y:a.y+dy},{x:b.x+dx,y:b.y+dy},{x:b.x-dx,y:b.y-dy},{x:a.x-dx,y:a.y-dy}]);}

export function localWallSettings(plan,a,b){
  const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2},dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
  return (plan.walls||[]).filter(w=>w.include!==false).filter(w=>{
    const x=w.x2-w.x1,y=w.y2-w.y1,l=Math.hypot(x,y),t=((mid.x-w.x1)*x+(mid.y-w.y1)*y)/(l*l||1);
    return l>0&&t>=0&&t<=1&&Math.abs(x*(mid.y-w.y1)-y*(mid.x-w.x1))/l<.001&&Math.abs(x*dy-y*dx)/(l*L||1)<.001;
  }).sort((x,y)=>String(x.id).localeCompare(String(y.id)))[0];
}
export const wallDepth=partitionDepth;

export function addRoomWalls(plan,room,idFactory){
  for(const segment of roomWallSegments({...plan,layoutMode:'rooms',rooms:[room]})){
    const [a,b]=lineEndpoints(segment),dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);if(!L)continue;
    let intervals=[[0,L]];
    for(const w of plan.walls||[]){
      if(w.include===false)continue;
      const points=[{x:w.x1,y:w.y1},{x:w.x2,y:w.y2}];
      if(points.some(p=>Math.abs(dx*(p.y-a.y)-dy*(p.x-a.x))/L>.001))continue;
      const coords=points.map(p=>((p.x-a.x)*dx+(p.y-a.y)*dy)/L),lo=Math.min(...coords),hi=Math.max(...coords);
      intervals=intervals.flatMap(([start,end])=>hi<=start+.001||lo>=end-.001?[[start,end]]:[[start,Math.min(end,lo)],[Math.max(start,hi),end]].filter(([x,y])=>y-x>.001));
    }
    for(const [start,end] of intervals)(plan.walls||=[]).push({id:idFactory(),x1:a.x+dx*start/L,y1:a.y+dy*start/L,x2:a.x+dx*end/L,y2:a.y+dy*end/L,include:true});
  }
}

// Explicit, undoable conversion only. Never invoked by legacy normalization.
export function convertToWallLayout(plan,idFactory,prepareAxes){
  if((plan.rooms||[]).some(r=>r.extension))throw new Error('Сначала выделите пристройки в отдельный контур. Автоматическое преобразование отменено.');
  const before=structuredClone(plan),runs=partitionRuns(plan,true);
  plan.roomLayoutBackup={rooms:before.rooms,walls:before.walls};
  plan.walls=runs.map(([a,b])=>{const local=localWallSettings(before,a,b),bearing=bearingForSegment(before,a,b);const inherited=partitionMaterialSettings(before,a,b);return {...(inherited.partitionType?{partitionType:inherited.partitionType,sipThickness:inherited.sipThickness}:{}),...local,id:local?.id||idFactory(),x1:a.x,y1:a.y,x2:b.x,y2:b.y,include:true,bearing:!!bearing,bearingProfile:bearing?.profile||'',frameProfile:local?.frameProfile||''};});
  plan.roomLayoutBackup.axes=plan.walls.map(({x1,y1,x2,y2})=>[x1,y1,x2,y2]);
  prepareAxes?.(plan,before);
  plan.layoutMode='walls';
  plan.partitionJunctions='butt';
  for(const key of ['openings','wallGaps'])for(const o of plan[key]||[]){
    if(o.outer===true)continue;
    const matches=plan.walls.filter(w=>{const dx=w.x2-w.x1,dy=w.y2-w.y1,l=Math.hypot(dx,dy),t=((o.x-w.x1)*dx+(o.y-w.y1)*dy)/(l*l||1);return l>0&&t>=0&&t<=1&&Math.abs(dx*(o.y-w.y1)-dy*(o.x-w.x1))/l<.015;});
    if(matches.length===1)o.wallRef=`wall:${matches[0].id}`;
  }
  rebuildWallRooms(plan,idFactory);
  for(const room of plan.rooms){
    const original=before.rooms.find(r=>r.id===room.id);
    // Keep the construction opening measured to the original axes, separate from room clear area.
    if(original&&['open-rafter','second-light','open'].includes(original.ceilingMode))
      room.ceilingBoundaryPoints=roomPoints(original).map(({x,y})=>({x,y}));
  }
}

export function clearFloorGeometry(plan,excluded=[]) {
  const contour=houseContourPoints(plan),t=Number(plan.wallThickness)||.174;
  const depth=i=>plan.coldWallIndices?.includes((i+contour.length)%contour.length) ? .162 : t;
  const bands=[...contour.map((a,i)=>band(a,contour[(i+1)%contour.length],depth(i))),...partitionRuns(plan).map(([a,b])=>band(a,b,wallDepth(plan,a,b)/2))].filter(Boolean);
  // Close the inside return at a re-entrant corner. Two rectangular bands
  // otherwise leave a wall-thickness square connecting unrelated rooms.
  const winding=Math.sign(contour.reduce((sum,p,i)=>{const q=contour[(i+1)%contour.length];return sum+p.x*q.y-p.y*q.x;},0));
  const shared=retainedWalls(plan);
  for(const {a,b} of shared){
    const L=Math.hypot(b.x-a.x,b.y-a.y);
    if(!L)continue;
    const x=winding*(a.y-b.y)*t/L,y=winding*(b.x-a.x)*t/L;
    bands.push(shape([a,b,{x:b.x+x,y:b.y+y},{x:a.x+x,y:a.y+y}]));
  }
  for(let i=0;i<contour.length;i++){
    if(shared.some(d=>d.from===i||d.to===i))continue;
    const a=contour[(i+contour.length-1)%contour.length],b=contour[i],c=contour[(i+1)%contour.length];
    const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-b.x,vy=c.y-b.y;
    const cross=ux*vy-uy*vx;
    if(winding*cross>=-1e-8)continue;
    const offset=(x,y,d)=>({x:b.x-winding*d*y/Math.hypot(x,y),y:b.y+winding*d*x/Math.hypot(x,y)});
    const p=offset(ux,uy,depth(i-1)),q=offset(vx,vy,depth(i));
    const d=((q.x-p.x)*vy-(q.y-p.y)*vx)/cross;
    const join={x:p.x+d*ux,y:p.y+d*uy};
    bands.push(shape(Math.hypot(join.x-b.x,join.y-b.y)<4*t?[b,p,join,q]:[b,p,q]));
  }
  return clipping.difference(shape(contour),clipping.union(...bands,...excluded));
}

// Legacy projects store room polygons rather than editable partition axes.
// Label only the new clear space on the outside of the retained SIP wall.
export function addColdRoom(plan,idFactory){
  if(plan.layoutMode==='walls')return;
  const edge=retainedWalls(plan).at(-1);
  if(!edge)return;
  const {a,b}=edge,L=Math.hypot(b.x-a.x,b.y-a.y);
  const sample={x:(a.x+b.x)/2+(b.y-a.y)*.01/L,y:(a.y+b.y)/2-(b.x-a.x)*.01/L};
  for(const poly of clearFloorGeometry(plan)){
    const points=poly[0].slice(0,-1).map(([x,y])=>({x,y}));
    if(poly.length!==1||!pointInPolygon(sample,points))continue;
    plan.rooms.push({id:idFactory(),name:'Холодная пристройка',points,...boundsOf(points),
      include:true,bearing:false,ceilingMode:'flat'});
    return;
  }
}

export function rebuildWallRooms(plan,idFactory){
  if(plan.layoutMode!=='walls')return;
  // Determine connectivity from the axes. Rounded manufacturing ends can
  // leave a fictitious 0.5 mm slit at a T with a 95 or 145 mm partition.
  const free=clearFloorGeometry({...plan,partitionJunctions:'axes'});
  if(free.some(poly=>poly.length!==1)){plan.wallLayoutIssue='Есть незамкнутые перегородки или внутренние острова. Замкните стены для автоматического определения комнат.';return;}
  delete plan.wallLayoutIssue;
  const old=plan.rooms||[],used=new Set();
  plan.rooms=free.filter(poly=>area([poly])>.001).map(poly=>{
    const points=poly[0].slice(0,-1).map(([x,y])=>({x,y}));
    const candidates=old.filter(r=>!used.has(r.id)).map(r=>({r,overlap:area(clipping.intersection(shape(roomPoints(r)),[poly]))})).sort((a,b)=>b.overlap-a.overlap||String(a.r.id).localeCompare(String(b.r.id)));
    const match=candidates[0]?.overlap>.001?candidates[0].r:null;if(match)used.add(match.id);
    const unchanged=match?.ceilingBoundaryPoints&&Math.abs(area([poly])-candidates[0].overlap)<1e-6&&Math.abs(area([shape(roomPoints(match))])-candidates[0].overlap)<1e-6;
    return {...match,...(match?.ceilingBoundaryPoints&&!unchanged?{ceilingBoundaryPoints:undefined}:{}),id:match?.id||idFactory(),name:match?.name||'Комната',points,...boundsOf(points),bearing:false,bearingWalls:{}};
  });
}
