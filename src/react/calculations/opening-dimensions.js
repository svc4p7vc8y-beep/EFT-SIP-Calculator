import {houseContourPoints} from '../planner/geometry.js';
import {exteriorWallConstruction} from './wall-construction.js';
import {partitionSegments} from './partition-construction.js';
import {openingWallCandidates} from './wall-geometry-adapter.js';
import {productionLevels} from './production-levels.js';
import {normalizeProductionCutting} from '../state/production-cutting.js';
import {openingPolygon} from '../../calculations/opening-shape.js';
import {facadePoint} from './house-elevations.js';
const finite=v=>v!==null&&v!==''&&Number.isFinite(Number(v));
const mm=v=>Number(v)*1000;
// Measured references only: the plan, openings, production stock and prices are never edited.
export function projectOpeningDimensions(project){
 const count=Math.max(1,Number(project.meta?.floors)||1),{plans,bases}=productionLevels(project,count),settings=normalizeProductionCutting(project.settings.productionCutting),walls=[],openings=[],issues=[];
 plans.forEach((plan,fi)=>{
  const floor=fi+1,contour=houseContourPoints(plan),area=contour.reduce((v,p,i)=>{const q=contour[(i+1)%contour.length];return v+p.x*q.y-q.x*p.y;},0),sign=area<0?-1:1;
  const edges=[...exteriorWallConstruction(plan,project.settings.sip,project.settings.roof,fi===plans.length-1,project.services.roof,project.services.sipCeiling).map(w=>({...w,id:`Э${floor}-С${w.index+1}`,outer:true})),...partitionSegments(plan).map(([a,b],i)=>({a,b,id:`Э${floor}-ПГ${i+1}`,outer:false}))];
  for(const edge of edges){const a=edge.start||edge.a,b=edge.end||edge.b,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);if(length<=0)continue;
   const normal=edge.outer?[sign*dy/length,-sign*dx/length]:[dy/length,-dx/length];
   walls.push({id:edge.id,floor,exterior:edge.outer,a:[mm(a.x),mm(a.y)],b:[mm(b.x),mm(b.y)],length:mm(length),normal,base:bases[fi]||0});
  }
  let window=0,door=0;
  for(const opening of (plan.openings||[]).filter(o=>o.include!==false&&['window','door'].includes(o.type))){
   const tag=`${opening.type==='window'?'О'+ ++window:'Д'+ ++door}`,key=`${floor}:${opening.id}`,width=mm(opening.width),height=mm(opening.height);
   const name=`${floor} этаж, ${tag}`;
   const candidates=openingWallCandidates(opening,edges.filter(e=>typeof opening.outer!=='boolean'||e.outer===opening.outer)),nearest=candidates[0];
   if(![width,height].every(v=>Number.isFinite(v)&&v>0)||!nearest||nearest.distance>Math.max(Number(plan.wallThickness)||.174,.1)+.03||(candidates[1]&&Math.abs(candidates[1].distance-nearest.distance)<.001)){issues.push(`${name}: размер или привязку к стене нужно уточнить на плане.`);continue;}
   const wall=walls.find(w=>w.id===nearest.edge.id),u=nearest.u*1000-(Number(nearest.edge.trimStart)||0)*1000;
   if(!wall)continue;
   const start=u-width/2,end=u+width/2;
   const sill=Number(settings.openingSills[key]??(finite(opening.sillHeight)?mm(opening.sillHeight):opening.type==='door'?0:settings.windowSillMm));
   const at=station=>wall.a.map((v,i)=>v+(wall.b[i]-v)*station/wall.length);
   const a=at(start),b=at(end),base=wall.base;
   const outline=(openingPolygon({...opening},1000,0,sill)[0]||[]).map(([x,z])=>[...at(start+x),base+z]);
   const outside=start<-.5||end>wall.length+.5;
   if(outside)issues.push(`${name}: проём выходит за торец стены; размеры показаны без изменения проекта.`);
   openings.push({id:opening.id,key,tag,label:floor===1?tag:`${floor}-${tag}`,floor,wallId:wall.id,type:opening.type,width,height,sill,start,end,left:start,right:wall.length-end,base,a,b,outline,outside});
  }
 });
 return {walls,openings,issues};
}
export function planOpeningBatches(data,floor){
 const groups={top:[],bottom:[],left:[],right:[]};
 for(const o of data.openings.filter(o=>o.floor===floor)){const wall=data.walls.find(w=>w.id===o.wallId);if(!wall)continue;const n=wall.normal;
  const side=Math.abs(n[0])>Math.abs(n[1])?(n[0]<0?'left':'right'):(n[1]<0?'top':'bottom');groups[side].push({...o,side});}
 const pages=Math.max(1,...Object.values(groups).map(g=>Math.ceil(g.length/3)));
 return Array.from({length:pages},(_,i)=>Object.values(groups).flatMap(g=>g.slice(i*3,i*3+3).map((o,lane)=>({...o,lane}))));
}
export function facadeOpeningDimensions(data,side){
 const faces=data.walls.filter(w=>w.exterior&&({front:-w.normal[1],back:w.normal[1],left:-w.normal[0],right:w.normal[0]}[side]||0)>.05);
 const projected=faces.map(w=>{const a=facadePoint([...w.a,w.base],side),b=facadePoint([...w.b,w.base],side);return {wall:w,a,b,min:Math.min(a[0],b[0]),max:Math.max(a[0],b[0])};});
 return data.openings.flatMap(o=>{
  const target=projected.find(w=>w.wall.id===o.wallId);if(!target)return [];
  const points=[o.a,o.b,o.a.map((v,i)=>(v+o.b[i])/2)].map(p=>facadePoint([...p,o.base],side));
  // Recessed walls behind another wall are not labelled through that wall.
  if(points.some(p=>projected.some(w=>w.wall.floor===o.floor&&w.wall.id!==o.wallId&&p[0]>w.min+.5&&p[0]<w.max-.5&&Math.max(w.a[2],w.b[2])>p[2]+1)))return [];
  const a=points[0],b=points[1],forward=target.a[0]<=target.b[0];
  return [{...o,left:forward?o.left:o.right,right:forward?o.right:o.left,wallLeft:forward?target.a:target.b,wallRight:forward?target.b:target.a,startPoint:a[0]<b[0]?a:b,endPoint:a[0]<b[0]?b:a,outline:o.outline.map(p=>facadePoint(p,side).slice(0,2))}];
 });
}
