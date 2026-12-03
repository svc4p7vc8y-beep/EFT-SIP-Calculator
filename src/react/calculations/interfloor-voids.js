import clipping from 'polygon-clipping';
import {houseContourPoints,roomPoints} from '../planner/geometry.js';
import {floorOpeningSummary} from '../planner/floor-openings.js';

const ring=points=>[points.map(p=>[p.x,p.y])];
export function polygonSummary(geometry){
 let area=0,perimeter=0;
 for(const poly of geometry)poly.forEach((points,i)=>{let sum=0;for(let j=0;j<points.length-1;j++){const a=points[j],b=points[j+1];sum+=a[0]*b[1]-b[0]*a[1];perimeter+=Math.hypot(b[0]-a[0],b[1]-a[1]);}area+=(i?-1:1)*Math.abs(sum)/2;});
 return {geometry,area,perimeter};
}
// The void belongs to the lower room, independent of room/wall alignment upstairs.
// Clip to the actual upper footprint; union also avoids counting overlapping stairs twice.
export function interfloorVoids(lower,upper){
 if(!upper)return {geometry:[],area:0,perimeter:0,secondLightArea:0};
 const contour=houseContourPoints(upper),stairs=floorOpeningSummary(upper,contour);
 const incomplete=[];
 const holes=(lower?.rooms||[]).filter(r=>r.include!==false&&['open-rafter','open','second-light'].includes(r.ceilingMode)&&!(r.openCeilingArea!=null&&Number(r.openCeilingArea)===0)).map(r=>{const poly=ring(roomPoints(r));if(poly[0].length<3||!poly[0].every(p=>p.every(Number.isFinite)))return [];if(r.openCeilingArea!=null&&Math.abs(Number(r.openCeilingArea)-polygonSummary(clipping.union(poly)).area)>.001){incomplete.push(r.name||r.id);return [];}return poly;}).filter(poly=>poly[0]?.length>=3&&poly[0].every(p=>p.every(Number.isFinite)));
 const clipped=holes.length?clipping.intersection(clipping.union(...holes),ring(contour)):[];
 const geometry=clipped.length&&stairs.geometry.length?clipping.union(clipped,stairs.geometry):clipped.length?clipped:stairs.geometry;
 const result=polygonSummary(geometry);
 return {...result,incomplete,secondLightArea:Math.max(0,result.area-stairs.area)};
}
