import {coldAdditions} from './addition-floors.js';
import clipping from 'polygon-clipping';
import {houseContourPoints,roomPoints} from '../planner/geometry.js';
import {polygonSummary} from './interfloor-voids.js';
const ring=points=>points.map(p=>[p.x,p.y]);
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>a.map((v,i)=>v-b[i]);
// Extend only room edges on the inner face of a known exterior wall. The room
// itself remains unchanged. Intermediate/diagonal partition edges are retained.
export function exteriorCeilingOpening(points,contour,thickness){
 const shifted=points.map((a,i)=>{const b=points[(i+1)%points.length],ab=sub(b,a),len=Math.hypot(...ab);if(!len||!(thickness>0))return [a,b];
  for(let j=0;j<contour.length;j++){const c=contour[j],d=contour[(j+1)%contour.length],v=sub(d,c),l=Math.hypot(...v);if(!l||Math.abs(cross(ab,v))/(len*l)>1e-7)continue;
   const project=p=>{const t=sub(p,c).reduce((s,n,k)=>s+n*v[k],0)/(l*l);return {t,p:c.map((n,k)=>n+t*v[k])};},pa=project(a),pb=project(b),distance=Math.hypot(...sub(pa.p,a));
   if(Math.abs(distance-thickness)>.002||Math.min(pa.t,pb.t)<-thickness/l-.002||Math.max(pa.t,pb.t)>1+thickness/l+.002)continue;
   return [pa.p,pb.p];
  }return [a,b];});
 return points.map((p,i)=>{const prev=shifted[(i+points.length-1)%points.length],next=shifted[i],u=sub(prev[1],prev[0]),v=sub(next[1],next[0]),det=cross(u,v);if(Math.abs(det)<1e-10)return next[0];const t=cross(sub(next[0],prev[0]),v)/det;return prev[0].map((n,k)=>n+t*u[k]);});
}
export function ceilingOpenings(plan,{boundary='outer-wall'}={}){
 const contour=ring(houseContourPoints(plan)),footprint=clipping.union([contour]),holes=[],original=[],issues=[];
 for(const room of plan.rooms||[]){if(room.include===false||room.extension||!['open','open-rafter','second-light'].includes(room.ceilingMode)||room.openCeilingArea!=null&&Number(room.openCeilingArea)===0)continue;
  const points=ring(plan.layoutMode==='walls'&&room.ceilingBoundaryPoints?.length>=3?room.ceilingBoundaryPoints:roomPoints(room));if(points.length<3||!points.every(p=>p.every(Number.isFinite))){issues.push({code:'CEILING_OPENING',room:room.name||room.id,message:'не задан корректный контур открытого потолка'});continue;}
  const shape=clipping.union([points]),area=polygonSummary(shape).area,configured=room.openCeilingArea==null?area:Number(room.openCeilingArea);
  if(!Number.isFinite(configured)||configured<area-.001){issues.push({code:'CEILING_OPENING',room:room.name||room.id,message:'задана только площадь открытого потолка; нужен его контур'});continue;}
  if(polygonSummary(clipping.difference(shape,footprint)).area>1e-6||configured>area+.001){issues.push({code:'CEILING_BOUNDS',room:room.name||room.id,message:'контур или площадь открытого потолка выходит за границы комнаты / дома'});continue;}
  original.push(shape);const extended=boundary==='room'?shape:clipping.union([exteriorCeilingOpening(points,contour,Number(plan.wallThickness)||0)]);holes.push(clipping.intersection(extended,footprint));
 }
 const geometry=holes.length?clipping.union(...holes):[],result=polygonSummary(geometry),roomAreaM2=original.length?polygonSummary(clipping.union(...original)).area:0;
 const removed=coldAdditions(plan).filter(zone=>zone.ceilingMode==='none').map(zone=>zone.shape);
 const union=removed.length?polygonSummary(clipping.union(...removed,...holes)):result;
 return {...union,issues,roomAreaM2,exteriorStripAreaM2:Math.max(0,result.area-roomAreaM2),boundary};
}
