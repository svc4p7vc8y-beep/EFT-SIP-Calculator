import clipping from 'polygon-clipping';
import {openingPolygon,shapeArea} from '../../calculations/opening-shape.js';
import {exteriorWallConstruction} from './wall-construction.js';
import {openingWallCandidates} from './wall-geometry-adapter.js';
import {facadeExclusionShape} from './facade-area.js';

export const FACADE_MATERIALS=['none','siding','wood','metal','metal-st15','brick','bitumen'];
const mm=v=>Math.round((Number(v)||0)*1000);
const validRing=ring=>Array.isArray(ring)&&ring.length>=3&&ring.length<=100&&ring.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(Number(v))&&Math.abs(Number(v))<=200000));
export function normalizeWallFinishes(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 return Object.fromEntries(Object.entries(raw).slice(0,400).map(([key,value])=>[key,{material:FACADE_MATERIALS.includes(value?.material)?value.material:'none',regions:(Array.isArray(value?.regions)?value.regions:[]).slice(0,300).filter(r=>validRing(r.polygon)&&FACADE_MATERIALS.includes(r.material)).map((r,i)=>({id:String(r.id||`region-${i}`),name:String(r.name||`Участок ${i+1}`).slice(0,100),material:r.material,polygon:r.polygon.map(p=>p.map(Number))}))}]));
}
// Same construction datum and opening-wall binding as the production model; mm in wall coordinates.
// This adapter never changes the wall or the opening. It is independent of the estimate/stock engine.
export function facadeWallSurfaces(project,plansOverride){
 const count=Math.max(1,Math.min(2,Number(project.meta?.floors)||1)),plans=plansOverride||[project.plan,...(project.upperFloors||[]).slice(0,count-1)],sip=project.settings.sip||{},production=project.settings.productionCutting||{};
 return plans.flatMap((plan,fi)=>{
  if(plan.house?.contourDefined===false)return [];
  const edges=exteriorWallConstruction(plan,sip,project.settings.roof,fi===plans.length-1,project.services.roof,project.services.sipCeiling).map(w=>({...w,id:`Э${fi+1}-С${w.index+1}`,outer:true}));
  const holes=new Map(edges.map(w=>[w.id,[]]));
  for(const opening of [...(plan.openings||[]),...(plan.wallGaps||[]).map(g=>({...g,type:'gap'}))]){
   if(opening.outer===false||opening.include===false||opening.subtractFromSip===false)continue;
   const near=openingWallCandidates(opening,edges)[0];if(!near||near.distance>Math.max(Number(plan.wallThickness)||.174,.1)+.03)continue;
   const sill=opening.type==='gap'?0:production.openingSills?.[`${fi+1}:${opening.id}`]??(opening.sillHeight!=null?mm(opening.sillHeight):opening.type==='door'?0:production.windowSillMm??850);
   const x=mm(near.u)-mm(opening.width)/2,height=opening.type==='gap'?50000:mm(opening.height);
   const shape=openingPolygon({...opening,height:height/1000},1000,x,Number(sill));if(shape.length)holes.get(near.edge.id).push(shape);
  }
  return edges.flatMap(edge=>{
   const width=mm(edge.externalLength),key=`${edge.id}@${mm(edge.a.x)},${mm(edge.a.y)}:${mm(edge.b.x)},${mm(edge.b.y)}`,addition=Number(production.wallAdditions?.[key])||0;
   const local=edge.topProfile?edge.topProfile.map(([x,y])=>[mm(x)+mm(edge.trimStart),mm(y)+addition]):[[mm(edge.trimStart),mm(edge.heightStart)+addition],[width-mm(edge.trimEnd),mm(edge.heightEnd)+addition]];
   const at=x=>{const pair=x<=local[0][0]?local.slice(0,2):x>=local.at(-1)[0]?local.slice(-2):local.slice(local.findIndex((p,i)=>i<local.length-1&&x>=p[0]&&x<=local[i+1][0]),local.findIndex((p,i)=>i<local.length-1&&x>=p[0]&&x<=local[i+1][0])+2);return pair[0][1]+(pair[1][1]-pair[0][1])*(x-pair[0][0])/(pair[1][0]-pair[0][0]||1);};
   const profile=[[0,at(0)],...local.filter(p=>p[0]>0&&p[0]<width),[width,at(width)]];
   const height=Math.max(...profile.map(p=>p[1]));if(width<=0||height<=0)return [];
   const grossShape=[[[0,0],[width,0],...profile.toReversed()]],reserved=facadeExclusionShape(plan,edge.id,grossShape),cuts=[...holes.get(edge.id),...(reserved.length?[reserved]:[])];
   const geometry=cuts.length?clipping.difference(grossShape,clipping.union(...cuts)):clipping.union(grossShape);
   return [{id:edge.id,name:`${fi+1} этаж · Стена С${edge.index+1}`,floor:fi+1,width,height,planStart:[mm(edge.a.x),mm(edge.a.y)],planEnd:[mm(edge.b.x),mm(edge.b.y)],grossShape,geometry,areaM2:shapeArea(geometry)/1e6}];
  });
 });
}
export function resolveWallFinish(wall,assignment={}){
 const pieces=[];let available=wall.geometry;
 for(const region of [...(assignment.regions||[])].reverse()){
  const shape=clipping.intersection(available,[region.polygon]);if(!shape.length)continue;
  pieces.push({id:region.id,name:region.name,material:region.material,geometry:shape,areaM2:shapeArea(shape)/1e6});
  available=clipping.difference(available,shape);
 }
 if(available.length)pieces.push({id:'base',name:'Основная отделка стены',material:assignment.material||'none',geometry:available,areaM2:shapeArea(available)/1e6});
 return pieces;
}
export function facadeFinishLayout(project,plans){
 const assignments=normalizeWallFinishes(project.settings.external?.wallFinishes),walls=facadeWallSurfaces(project,plans).map(w=>({...w,pieces:resolveWallFinish(w,assignments[w.id])}));
 const areas=Object.fromEntries(FACADE_MATERIALS.filter(k=>k!=='none').map(k=>[k,0]));let unassignedArea=0;
 for(const wall of walls)for(const p of wall.pieces){if(p.material==='none')unassignedArea+=p.areaM2;else areas[p.material]+=p.areaM2;}
 return {walls,areas,area:Object.values(areas).reduce((s,a)=>s+a,0),unassignedArea,staleWallIds:Object.keys(assignments).filter(id=>!walls.some(w=>w.id===id))};
}
