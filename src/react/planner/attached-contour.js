import clipping from 'polygon-clipping';
import {boundsOf,houseContourPoints,retainedWalls,roundCoord,roomPoints} from './geometry.js';

const area=points=>Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y;},0))/2;

function onEdge(point,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  if(length<.1)return false;
  const t=((point.x-a.x)*dx+(point.y-a.y)*dy)/(length*length);
  const distance=Math.abs(dx*(point.y-a.y)-dy*(point.x-a.x))/length;
  return t>=-.001&&t<=1.001&&distance<=.12?{x:roundCoord(a.x+t*dx),y:roundCoord(a.y+t*dy)}:null;
}

// Prefer the actual wall face to nearby room corners, studs or pile axes.
// Pointer tolerance is supplied by the editor in world metres.
export function snapAdditionPoint(plan,raw,snapped,tolerance,first,previous){
  const points=plan.existingBuilding?.points||houseContourPoints(plan);
  let best=null;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y;
    if(!plan.existingBuilding&&first&&!onEdge(first,a,b))continue;
    const length=Math.hypot(dx,dy);
    if(!length)continue;
    const project=p=>Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(length*length)));
    const t=project(raw),distance=Math.hypot(raw.x-a.x-dx*t,raw.y-a.y-dy*t);
    if(distance>tolerance||best&&distance>=best.distance)continue;
    let u=Math.abs(project(snapped)-t)*length<=tolerance?project(snapped):t;
    // A perpendicular return should meet the face level with the last
    // corner even when a pile or a room corner is a few pixels nearer.
    if(previous&&Math.abs(t-project(previous))*length<=tolerance&&
      (Math.abs(dx)<.001||Math.abs(dy)<.001))u=project(previous);
    best={distance,point:{x:roundCoord(a.x+dx*u),y:roundCoord(a.y+dy*u)}};
  }
  return best?.point||snapped;
}

// The user draws only the new outside walls; the existing house edge closes
// the addition. The result is a single exterior footprint for calculations.
export function attachedHouseContour(plan,openPoints,{cold=false}={}){
  if(!Array.isArray(openPoints)||openPoints.length<4)return {error:'Поставьте начало и конец на стене дома и хотя бы два наружных угла пристройки.'};
  const base=houseContourPoints(plan),first=openPoints[0],last=openPoints.at(-1);
  const edge=base.findIndex((a,i)=>onEdge(first,a,base[(i+1)%base.length])&&onEdge(last,a,base[(i+1)%base.length]));
  if(edge<0)return {error:'Оба конца пристройки должны попасть на одну наружную стену дома.'};
  const path=[onEdge(first,base[edge],base[(edge+1)%base.length]),...openPoints.slice(1,-1),onEdge(last,base[edge],base[(edge+1)%base.length])];
  if(Math.hypot(path.at(-1).x-path[0].x,path.at(-1).y-path[0].y)<.1)return {error:'Разнесите точки примыкания минимум на 100 мм.'};
  if(area(path)<.25)return {error:'Площадь пристройки должна быть не менее 0,25 м².'};
  const ring=points=>[...points.map(p=>[p.x,p.y]),[points[0].x,points[0].y]];
  let union;
  try{union=clipping.union([ring(base)],[ring(path)]);}catch{return {error:'Контур пристройки пересекает сам себя или стену дома.'};}
  if(union.length!==1||union[0].length!==1)return {error:'Пристройка должна образовать один контур без внутренних разрывов.'};
  let points=union[0][0].slice(0,-1).map(([x,y])=>({x:roundCoord(x),y:roundCoord(y)}));
  if(area(points)-area(base)<.25)return {error:'Наружная цепочка должна выходить за пределы дома минимум на 0,25 м².'};
  const metadata={};
  if(cold||plan.coldWallIndices?.length||plan.coldDividers?.length){
    // Clipping merges straight sides. Keep material boundaries at both
    // junctions, even for an extension spanning the full side of a house.
    const ends=[path[0],path.at(-1)];
    const vertices=[...base,...ends];
    const onLine=(p,a,b)=>{
      const hit=onEdge(p,a,b);
      return hit&&Math.hypot(p.x-hit.x,p.y-hit.y)<.001;
    };
    const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.001;
    points=points.flatMap((a,i)=>{
      const b=points[(i+1)%points.length],inside=vertices.filter((p,j)=>onLine(p,a,b)&&!same(p,a)&&!same(p,b)&&vertices.findIndex(v=>same(v,p))===j);
      return [a,...inside.sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))];
    });
    const previous=new Set(plan.coldWallIndices||[]);
    metadata.coldWallIndices=points.flatMap((p,i)=>{
      const q=points[(i+1)%points.length];
      const original=base.findIndex((a,j)=>onLine(p,a,base[(j+1)%base.length])&&onLine(q,a,base[(j+1)%base.length]));
      return (original<0?cold:previous.has(original))?[i]:[];
    });
    const index=p=>points.findIndex(v=>same(v,p));
    metadata.coldDividers=retainedWalls(plan).map(({a,b,from,to})=>({...plan.coldDividers.find(d=>d.from===from&&d.to===to),from:index(a),to:index(b)}));
    if(cold){
      if(previous.has(edge))return {error:'Для холодной пристройки выберите примыкание к СИП-стене дома.'};
      const a=base[edge],b=base[(edge+1)%base.length];
      const distance=p=>Math.hypot(p.x-a.x,p.y-a.y);
      ends.sort((p,q)=>distance(p)-distance(q));
      const sign=base.reduce((s,u,j)=>s+u.x*base[(j+1)%base.length].y-u.y*base[(j+1)%base.length].x,0);
      for(const o of [...(plan.openings||[]),...(plan.wallGaps||[])]){
        if(o.outer===false||o.include===false)continue;
        const L=distance(b),u=((o.x-a.x)*(b.x-a.x)+(o.y-a.y)*(b.y-a.y))/L;
        const side=Math.abs((o.x-a.x)*(b.y-a.y)-(o.y-a.y)*(b.x-a.x))/L;
        if(side<=(plan.wallThickness||.174)+.001&&ends.some(p=>Math.abs(distance(p)-u)<o.width/2-.001))
          return {error:'Примыкание пересекает проём. Переместите начало или конец пристройки.'};
      }
      if(sign<0)ends.reverse();
      metadata.coldDividers.push({from:index(ends[0]),to:index(ends[1])});
    }
    if(metadata.coldDividers.some(d=>d.from<0||d.to<0))return {error:'Пристройка пересекает существующее примыкание. Уточните контур.'};
  }
  const bounds=boundsOf(points),shift={x:roundCoord(-bounds.x),y:roundCoord(-bounds.y)};
  return {...metadata,points:points.map(p=>({x:roundCoord(p.x+shift.x),y:roundCoord(p.y+shift.y)})),shift,addedArea:roundCoord(area(points)-area(base))};
}

export function shiftPlanContents(plan,{x=0,y=0}){
  if(!x&&!y)return;
  const point=p=>{p.x=roundCoord(Number(p.x||0)+x);p.y=roundCoord(Number(p.y||0)+y);};
  for(const room of plan.rooms||[]){room.points=roomPoints(room).map(p=>({x:roundCoord(p.x+x),y:roundCoord(p.y+y)}));Object.assign(room,boundsOf(room.points));if(room.labelX!=null)room.labelX=roundCoord(room.labelX+x);if(room.labelY!=null)room.labelY=roundCoord(room.labelY+y);}
  for(const row of ['platforms','piles','excludedPiles','openings','wallGaps','floorOpenings'])for(const item of plan[row]||[])point(item);
  if(plan.floorOpening)point(plan.floorOpening);
  for(const row of ['walls','pileRows','bindingLines','dimensions'])for(const item of plan[row]||[]){item.x1=roundCoord(Number(item.x1||0)+x);item.y1=roundCoord(Number(item.y1||0)+y);item.x2=roundCoord(Number(item.x2||0)+x);item.y2=roundCoord(Number(item.y2||0)+y);}
  for(const item of plan.annotations||[]){point(item);if(item.targetX!=null)item.targetX=roundCoord(item.targetX+x);if(item.targetY!=null)item.targetY=roundCoord(item.targetY+y);}
}
