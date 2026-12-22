import {houseContourPoints,boundsOf,roomPoints,pointInPolygon,preservePlanAttachments} from './geometry.js';
import {rebuildWallRooms} from './wall-layout.js';
import {followPlatformLinks} from './platform-anchors.js';
import {rebuildField} from './foundation-layout.js';
import {pileRowPoints,calculateFoundation} from '../calculations/foundation-model.js';
import {uid} from '../utils/format.js';

const mm=n=>Math.round(n*1000)/1000;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const plus=(p,n,d)=>({x:mm(p.x+n.x*d),y:mm(p.y+n.y*d)});
const offset=(l,p)=>dot(sub(p,l.a),l.n);
const along=(l,p)=>dot(sub(p,l.a),l.u);
export function faces(points){
  return points.map((a,i)=>{
    const b=points[(i+1)%points.length],v=sub(b,a),len=Math.hypot(v.x,v.y);
    const u={x:v.x/len,y:v.y/len},n={x:-u.y,y:u.x};
    if(Math.abs(n.x)>Math.abs(n.y)?n.x<0:n.y<0){n.x*=-1;n.y*=-1}
    return {i,a,b,len,u,n};
  });
}
export function faceDistance(l,p){
  const t=along(l,p);
  return Math.hypot(offset(l,p),Math.max(-t,t-l.len,0));
}
function validate(out,old){
  const lines=faces(out);
  for(const a of lines){
    if(!Number.isFinite(a.len)||a.len<.05||dot(a.u,old[a.i].u)<.001)throw Error('Соседняя стена исчезнет или изменит направление.');
    for(const b of lines.slice(a.i+1)){
      if(b.i===a.i+1||!a.i&&b.i===lines.length-1)continue;
      const d=cross(a.u,b.u),v=sub(b.a,a.a);
      if(Math.abs(d)<1e-8){
        if(Math.min(faceDistance(a,b.a),faceDistance(a,b.b),faceDistance(b,a.a),faceDistance(b,a.b))>.001)continue;
      }else{
        const t=cross(v,b.u)/d,s=cross(v,a.u)/d;
        if(t<-.001||t>a.len+.001||s<-.001||s>b.len+.001)continue;
      }
      throw Error('Наружный контур пересекает сам себя.');
    }
  }
  return lines;
}
function openingHost(o,lines,thickness){
  return lines.find(l=>faceDistance(l,o)<(o.outer?thickness+.002:.003)&&
    (o.orientation==='v'?Math.abs(l.u.x)<.001:o.orientation==='h'?Math.abs(l.u.y)<.001:true));
}
function rowChanges(before,next,settings){
  const current=calculateFoundation(next,settings).points;
  const changes=[];
  for(const row of before.pileRows){
    const paired=next.pileRows.find(r=>r.id===row.id);
    const points=pileRowPoints(row);
    const moved=paired&&pileRowPoints(paired);
    for(const [i,p] of points.entries()){
      if(current.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<.001))continue;
      if(!before.platforms.some(t=>t.cornerLinks?.some(l=>l.kind==='pile'&&Math.hypot(l.x-p.x,l.y-p.y)<.001)))continue;
      if(!moved||points.length!==moved.length)throw Error('Сетка свай изменилась. Уточните привязку площадки к свае.');
      changes.push({from:p,to:moved[i]});
    }
  }
  return changes;
}
export function shiftExterior(before,index,distanceMm,settings){
  if(before.attachment)throw Error('Контур пристройки связан с существующим зданием.');
  const ring=houseContourPoints(before),lines=faces(ring),l=lines[index],n=lines.length;
  if(!l||!Number.isFinite(distanceMm)||!Number.isInteger(distanceMm))throw Error('Укажите сдвиг в целых миллиметрах.');
  if(!distanceMm)return before;
  const d=distanceMm/1000,next=structuredClone(before),thickness=Number(before.wallThickness)||.174;
  const join=(p,v)=>{
    const factor=dot(v.u,l.n);
    if(Math.abs(factor)<.00001)throw Error('Два соседних участка лежат на одной прямой. Сначала объедините их.');
    return plus(p,v.u,d/factor);
  };
  const out=ring.map(p=>({...p}));
  out[index]=join(l.a,lines[(index+n-1)%n]);
  out[(index+1)%n]=join(l.b,lines[(index+1)%n]);
  const moved=validate(out,lines);
  const box=boundsOf(out);
  if(Math.min(box.w,box.h)<=2*thickness)throw Error('Недостаточная ширина дома.');
  Object.assign(next.house,{points:out,w:mm(box.w),h:mm(box.h)});
  const mapPoint=p=>{
    const t=along(l,p),s=Math.abs(offset(l,p));
    if(t< -thickness-.001||t>l.len+thickness+.001||Math.min(s,Math.abs(s-thickness))>.002)return p;
    const q=t<thickness+.002?join(p,lines[(index+n-1)%n]):t>l.len-thickness-.002?join(p,lines[(index+1)%n]):plus(p,l.n,d);
    return {...p,...q};
  };
  const inside=p=>pointInPolygon(p,out)||moved.some(edge=>faceDistance(edge,p)<.002);
  for(const r of next.rooms){
    if(r.ceilingBoundaryPoints)r.ceilingBoundaryPoints=r.ceilingBoundaryPoints.map(mapPoint);
    if(before.layoutMode==='walls')continue;
    const points=roomPoints(r),updated=points.map(mapPoint);
    if(updated.some((v,i)=>!inside(v)||dot(sub(v,updated[(i+1)%updated.length]),sub(points[i],points[(i+1)%points.length]))<=0))
      throw Error('Сдвиг пересекает комнату «'+r.name+'».');
    if(updated.some((v,i)=>v!==points[i]))Object.assign(r,{points:updated},boundsOf(updated));
  }
  for(const wall of next.walls){
    for(const i of [1,2]){
      const p=mapPoint({x:wall['x'+i],y:wall['y'+i]});
      if(!inside(p))throw Error('Конец перегородки выйдет за контур.');
      wall['x'+i]=p.x;wall['y'+i]=p.y;
    }
  }
  for(const o of [...next.openings,...next.wallGaps]){
    if(o.outer===false)continue;
    const host=openingHost(o,lines,thickness);
    if(!host)continue;
    if(host.i===index)Object.assign(o,plus(o,l.n,d));
    const edge=moved[host.i],t=along(edge,o);
    if(Math.min(t,edge.len-t)<o.width/2-.001)throw Error('На соседней стене не помещается проём '+Math.round(o.width*1000)+' мм.');
  }
  for(const facade of next.facades||[]){
    if(!Array.isArray(facade.anchor)||facade.anchor.length!==2)continue;
    const edge=lines.find(e=>facade.anchor.every(([x,y])=>faceDistance(e,{x:x/1000,y:y/1000})<.002));
    if(!edge)continue;
    if(moved[edge.i].len*1000<facade.widthMm-1)throw Error('На стене не помещается витраж. Измените его в конструкторе.');
    if(edge.i===index)facade.anchor=facade.anchor.map(([x,y])=>[x+Math.round(l.n.x*distanceMm),y+Math.round(l.n.y*distanceMm)]);
  }
  preservePlanAttachments(next,before);
  rebuildWallRooms(next,()=>uid('room'));
  if(next.wallLayoutIssue||before.rooms.some(r=>r.include!==false&&!next.rooms.some(s=>s.id===r.id)))throw Error('Сдвиг разомкнёт комнату или пересечёт перегородку.');
  let moves=[];
  if(settings&&next.pileRows?.some(row=>row.auto)){
    if(next.pileRows.some(row=>row.auto&&Object.keys(row.pileOffsets||{}).length)||next.excludedPiles?.length)
      throw Error('В автоматическом поле есть вручную смещённые сваи. Проверьте поле перед сменой контура.');
    rebuildField(next,settings,Math.round(thickness*1000));
    if(before.platforms.some(t=>t.cornerLinks?.some(link=>link.kind==='pile')))moves=rowChanges(before,next,settings);
  }
  followPlatformLinks(next,ring,out,moves);
  return next;
}
