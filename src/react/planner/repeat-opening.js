import {allOpeningSegments,nearestSegment,projectOpeningToWall} from './geometry.js';
import {synchronizeWindowOpening,replaceWindowForOpening} from '../state/window-opening-link.js';
import {uid} from '../utils/format.js';

export function stampSource(opening,product){
 const source=structuredClone(opening||{type:'window',width:1.2,height:1.2,sillHeight:.9,windowType:'standard',outer:true});
 const copy=product?structuredClone(product):null;
 if(copy){
   delete copy.facadeId;delete copy.facadeWindowKey;
   copy.quantity=1;copy.openingId=source.id||'sample';source.id=copy.openingId;
   synchronizeWindowOpening({plan:{openings:[source]},windowProducts:[copy]},copy);
 }
 return {source,product:copy};
}
export function placeSample(plan,sample,p,minimum=250,tolerance=.45){
 const {source}=sample;
 const garage=source.doorType==='garage';
 const target=nearestSegment(p,allOpeningSegments(plan,{includeDiagonal:source.type==='door'&&!garage})
   .filter(s=>!!s.outer===!!source.outer));
 if(!target||target.distance>tolerance)throw Error(source.outer?'Укажите наружную стену':'Укажите перегородку');
 const deficit=source.width-(target.end-target.start);
 if(deficit>.0001)throw Error('Не хватает '+Math.ceil(deficit*1000)+' мм длины стены');
 const o=projectOpeningToWall({...source,id:uid('opening')},p,plan,{lockDoorType:true,endInset:(plan.wallThickness||.174)+minimum/1000});
 if(o.wallRef!==(target.ref||'')||!!o.outer!==!!source.outer)throw Error('Уточните место на стене');
 const a=(o.orientation==='v'?90:o.angle||0)*Math.PI/180;
 for(const other of [...plan.openings,...(plan.wallGaps||[])]){
   if(other.include===false||other.orientation!==o.orientation)continue;
   const dx=other.x-o.x,dy=other.y-o.y;
   const along=Math.abs(dx*Math.cos(a)+dy*Math.sin(a)),across=Math.abs(dx*Math.sin(a)-dy*Math.cos(a));
   if(across<.05&&along<(o.width+other.width)/2-.0001)throw Error('Здесь уже есть проём. Сместите образец вдоль стены.');
 }
 return o;
}
export function insertSample(project,plan,opening,sample){
 plan.openings.push(opening);
 if(sample.product)replaceWindowForOpening(project,{...structuredClone(sample.product),openingId:opening.id,id:uid('window'),quantity:1});
 if(opening.type==='window')project.settings.lastPlacedWindowId=opening.id;
}
