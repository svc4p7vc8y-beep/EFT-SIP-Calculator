import {boundsOf,houseContourPoints,pointInPolygon,roomPoints} from '../planner/geometry.js';
import {platformStairPlacement} from '../../calculations/platform-stairs.js';
import clipping from 'polygon-clipping';

function openingsIntersect(a,b,wall){
 if(a.start>=b.end-.5||b.start>=a.end-.5)return false;
 if(!a.outline?.length||!b.outline?.length)return true;
 const [x,y]=wall.a;
 const dx=(wall.b[0]-x)/wall.length,dy=(wall.b[1]-y)/wall.length;
 const outline=o=>[o.outline.map(([px,py,z])=>[(px-x)*dx+(py-y)*dy,z])];
 const intersections=clipping.intersection(outline(a),outline(b));
 return intersections.some(([ring])=>Math.abs(ring.slice(1).reduce((area,[u,v],i)=>area+ring[i][0]*v-ring[i][1]*u,0))>.5);
}

export function mountingPlanStairs(plan){
 return (plan.platforms||[]).filter(t=>t.include!==false&&Number(t.steps)>0&&t.stairSide!=='none').map(t=>{
  const s=platformStairPlacement(t),steps=Math.max(0,Math.round(Number(t.steps))),depth=steps*(Number(t.tread)||.3);
  const x=s.side==='left'?t.x-depth:s.side==='right'?t.x+t.w:s.x-s.width/2;
  const y=s.side==='top'?t.y-depth:s.side==='bottom'?t.y+t.h:s.y-s.width/2;
  return {id:t.id,x,y,w:s.vertical?depth:s.width,h:s.vertical?s.width:depth,vertical:s.vertical,steps};
 });
}

// Display-only chains: stations refer to the actual wall ends, never to the page box.
export function mountingOpeningProblems(data,floor){
 const problems=new Map();
 for(const wall of data.walls.filter(w=>w.floor===floor)){
  const openings=data.openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.start-b.start);
  for(const [index,opening] of openings.entries()){
   if(opening.outside||opening.start<-.5||opening.end>wall.length+.5)
    problems.set(opening.key,'Выходит за торец стены');
   for(const other of openings.slice(index+1)){
    if(other.start>=opening.end-.5)break;
    if(!openingsIntersect(opening,other,wall))continue;
    if(!problems.has(opening.key))problems.set(opening.key,'Пересекает соседний проём');
    if(!problems.has(other.key))problems.set(other.key,'Пересекает соседний проём');
   }
  }
 }
 return problems;
}

export function mountingOpeningChains(data,floor){
 const problems=mountingOpeningProblems(data,floor);
 return data.walls.filter(w=>w.exterior&&w.floor===floor).flatMap(wall=>{
  const openings=data.openings.filter(o=>o.wallId===wall.id);
  if(!openings.length)return [];
  const side=Math.abs(wall.normal[0])>Math.abs(wall.normal[1])?(wall.normal[0]<0?'left':'right'):(wall.normal[1]<0?'top':'bottom');
  if(openings.some(o=>problems.has(o.key)))return [{wall,openings,side,points:[],values:[]}];
  const staggered=openings.some((a,i)=>openings.slice(i+1).some(b=>a.start<b.end-.5&&b.start<a.end-.5&&(Math.abs(a.start-b.start)>.5||Math.abs(a.end-b.end)>.5)));
  if(staggered)return [{wall,openings,side,points:[],values:[],staggered:true}];
  const stations=[0,...openings.flatMap(o=>[o.start,o.end]).filter(s=>s>.5&&s<wall.length-.5),wall.length].sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>.5);
  return [{wall,openings,side,stations,points:stations.map(s=>wall.a.map((v,i)=>v+(wall.b[i]-v)*s/wall.length)),values:stations.slice(1).map((s,i)=>s-stations[i])}];
 });
}
export function mountingChainPages(chains){
 const sides=['top','right','bottom','left'].map(side=>chains.filter(c=>c.side===side));
 return Array.from({length:Math.max(1,...sides.map(s=>s.length))},(_,i)=>sides.flatMap(s=>s[i]?[s[i]]:[]));
}
export function mountingPlanBounds(plan,platforms=true){
 const points=[...houseContourPoints(plan)];
 if(platforms)for(const p of plan.platforms||[])if(p.include!==false)points.push({x:p.x,y:p.y},{x:p.x+p.w,y:p.y+p.h});
 return boundsOf(points);
}
// The bounding-box centre of an L-shaped corridor can sit in another room.
// Choose a label location inside the remaining room area without editing the plan.
export function mountingRoomLabels(plan){
 const rooms=(plan.rooms||[]).filter(r=>r.include!==false).map(room=>({room,points:roomPoints(room),bounds:boundsOf(roomPoints(room))}));
 const distance=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
 return rooms.map(({room,points,bounds})=>{
  if(Number.isFinite(room.labelX)&&Number.isFinite(room.labelY)){
   const width=2*Math.min(room.labelX-bounds.x,bounds.x2-room.labelX);
   if(width>0)return {room,x:room.labelX,y:room.labelY,width};
  }
  const others=rooms.filter(r=>r.room!==room&&r.bounds.w*r.bounds.h<bounds.w*bounds.h);
  const edges=[points,...others.map(r=>r.points)].flatMap(r=>r.map((a,i)=>[a,r[(i+1)%r.length]]));
  let best=null,score=-1;
  for(let y=1;y<22;y++)for(let x=1;x<22;x++){
   const p={x:bounds.x+bounds.w*x/22,y:bounds.y+bounds.h*y/22};
   if(!pointInPolygon(p,points)||others.some(r=>pointInPolygon(p,r.points)))continue;
   const clearance=Math.min(...edges.map(([a,b])=>distance(p,a,b)));
   const value=clearance-Math.hypot(p.x-bounds.x-bounds.w/2,p.y-bounds.y-bounds.h/2)*.01;
   if(value>score){score=value;best=p;}
  }
  return {room,...(best||{x:bounds.x+bounds.w/2,y:bounds.y+bounds.h/2}),width:Math.min(bounds.w,Math.max(.7,score*2))};
 });
}
