import {COLD_WALL_DEPTH} from './cold-walls.js';
import { boundsOf, houseContourPoints, retainedWalls } from '../planner/geometry.js';
import { exteriorHeight } from '../../calculations/floor-height.js';
import { existingWallEdge } from '../planner/existing-building.js';
import {highFlatWall} from './flat-wall-height.js';
import {secondLightWallProfile} from './second-light-wall.js';

// External house contour is never edited. Assembly lengths use a consistent
// clockwise butt corner: horizontal runs through, vertical runs between them.
// Non-orthogonal junctions must be detailed, not shortened by a guessed thickness.
export function exteriorWallConstruction(plan, sip={}, roof={}, topFloor=true, enabled=true, fitSecondLight=true) {
  const points=houseContourPoints(plan),bounds=boundsOf(points),thickness=Number(sip.wallThickness)/1000||Number(plan.wallThickness)||.174;
  const cold=new Set(plan.coldWallIndices||[]);
  const depth=i=>cold.has((i+points.length)%points.length) ? COLD_WALL_DEPTH/1000 : thickness;
  const structural=enabled&&topFloor&&roof.shape==='flat'&&roof.flatSlopeMode==='structural';
  const slope=structural?Math.min(100,Math.max(0,Number(roof.flatSlopePercent)||0))/100:0;
  const direction=roof.flatSlopeDirection||'back',base=exteriorHeight(plan);
  const drop=slope*(['left','right'].includes(direction)?bounds.w:bounds.h);
  const riseAt=p=>slope*(direction==='left'?p.x-bounds.x:direction==='right'?bounds.x+bounds.w-p.x:direction==='front'?p.y-bounds.y:bounds.y+bounds.h-p.y)-(highFlatWall(roof)?drop:0);
  const dividers=retainedWalls(plan);
  const junctions=new Set(dividers.flatMap(d=>[d.from,d.to]));
  const perimeter=points.map((a,i)=>{
    const b=points[(i+1)%points.length],prev=points[(i+points.length-1)%points.length],next=points[(i+2)%points.length];
    if(existingWallEdge(plan,a,b))return null;
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),vertical=Math.abs(dx)<.001,horizontal=Math.abs(dy)<.001;
    const cross1=(a.x-prev.x)*dy-(a.y-prev.y)*dx,cross2=dx*(next.y-b.y)-dy*(next.x-b.x);
    const signedArea=points.reduce((s,p,j)=>s+p.x*points[(j+1)%points.length].y-p.y*points[(j+1)%points.length].x,0);
    // At a re-entrant corner the butting wall extends into the inner band.
    // Positive trim is a convex butt; negative trim is the concave extension.
    const trimStart=junctions.has(i)?0:!existingWallEdge(plan,prev,a)&&vertical&&Math.abs(prev.y-a.y)<.001&&Math.abs(cross1)>1e-8?Math.sign(cross1*signedArea)*depth(i-1):0;
    const trimEnd=junctions.has((i+1)%points.length)?0:!existingWallEdge(plan,b,next)&&vertical&&Math.abs(next.y-b.y)<.001&&Math.abs(cross2)>1e-8?Math.sign(cross2*signedArea)*depth(i+1):0;
    const start={x:a.x+dx*(trimStart/(length||1)),y:a.y+dy*(trimStart/(length||1))};
    const end={x:b.x-dx*(trimEnd/(length||1)),y:b.y-dy*(trimEnd/(length||1))};
    const wall={index:i,a,b,start,end,externalLength:length,length:length-trimStart-trimEnd,trimStart,trimEnd,
      heightStart:base+riseAt(start),heightEnd:base+riseAt(end),baseHeight:base,
      needsCornerDetail:!vertical&&!horizontal,thickness:depth(i),...(cold.has(i)?{coldFrame:true}:{})};
    const topProfile=secondLightWallProfile(plan,wall,sip,roof,topFloor&&enabled&&fitSecondLight);
    return topProfile?{...wall,topProfile,heightStart:topProfile[0][1],heightEnd:topProfile.at(-1)[1]}:wall;
  }).filter(Boolean);
  // Retain the original SIP span on the warm side of the joint. It still
  // carries the original openings, but no exterior finish or new gable.
  return perimeter.concat(dividers.map(({a,b,from,to},i)=>{
    const length=Math.hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
    const offset=(p,n)=>({x:p.x+dx*n,y:p.y+dy*n});
    const collinear=j=>{const u=points[(j+points.length-1)%points.length],v=points[(j+1)%points.length];
      return Math.abs(u.y-v.y)<.001;};
    const trimStart=Math.abs(dx)<.001&&collinear(from)?depth(from-1):0;
    const trimEnd=Math.abs(dx)<.001&&collinear(to)?depth(to):0;
    const start=offset(a,trimStart),end=offset(b,-trimEnd);
    return {index:points.length+i,a,b,start,end,externalLength:length,length:length-trimStart-trimEnd,
      trimStart,trimEnd,thickness,retained:true,baseHeight:base,heightStart:base+riseAt(start),heightEnd:base+riseAt(end)};
  }));
}

export function wallTrimLength(walls,panelWidth=1.25,panelLength=2.5) {
  const onGrid=(n,step)=>Math.abs(n/step-Math.round(n/step))<1e-6;
  return walls.reduce((sum,w)=>{
    const delta=w.heightEnd-w.heightStart;
    const end=onGrid(w.length,panelWidth)?0:w.heightEnd;
    const top=Math.abs(delta)>.0001?Math.hypot(w.length,delta):onGrid(w.heightStart,panelLength)?0:w.length;
    return sum+end+top;
  },0);
}
