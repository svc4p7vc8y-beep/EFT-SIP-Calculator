import {fieldAxis,moveFoundationPile,moveFoundationRow} from './foundation-editing.js';
import {calculateFoundation} from '../calculations/foundation-model.js';

const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const rounded=n=>Math.round(n*1000)/1000;
export const pointId=p=>rounded(p.x)+':'+rounded(p.y);
export function selectedSupport(plan,selection){
 if(selection?.type==='pile')return plan.piles.find(p=>p.id===selection.id);
 if(selection?.type==='derivedPile'){
   const [x,y]=selection.id.split(':').map(Number);
   return {x,y};
 }
}

export function foundationDistances(plan,foundation,selection){
 const row=selection?.type==='pileRow'&&plan.pileRows.find(r=>r.id===selection.id);
 const origin=selectedSupport(plan,selection);
 if(!row&&!origin)return [];
 const directions=new Map();
 const take=(side,from,to,score,unit)=>{
   if(directions.has(side)&&directions.get(side).score<=score)return;
   const meters=length(from,to);
   directions.set(side,{side,from,to,score,meters,unit:unit||{x:(from.x-to.x)/meters,y:(from.y-to.y)/meters}});
 };
 if(row){
   const dx=row.x2-row.x1,dy=row.y2-row.y1,L=Math.hypot(dx,dy);
   if(L<.001)return [];
   const u=dx/L,v=dy/L;
   const axis=fieldAxis(plan,row);
   const spans=axis?plan.pileRows.filter(r=>fieldAxis(plan,r)===axis):[row];
   const along=p=>(p.x-row.x1)*u+(p.y-row.y1)*v;
   const across=p=>(p.y-row.y1)*u-(p.x-row.x1)*v;
   const ends=spans.flatMap(r=>[along({x:r.x1,y:r.y1}),along({x:r.x2,y:r.y2})]);
   const min=Math.min(...ends)-.002,max=Math.max(...ends)+.002;
   for(const p of foundation.points){
     const offset=across(p),x=along(p);
     if(Math.abs(offset)<.015||x<min||x>max)continue;
     const projected={x:p.x+v*offset,y:p.y-u*offset};
     const sign=Math.sign(offset);
     take(sign>0?'positive':'negative',projected,p,Math.abs(offset)+Math.abs(x-L/2)*.00001,{x:v*sign,y:-u*sign});
   }
 }else{
   if(!foundation.points.some(p=>length(p,origin)<.015))return [];
   for(const p of foundation.points){
     const dx=p.x-origin.x,dy=p.y-origin.y,d=length(origin,p);
     if(d<.015)continue;
     const horizontal=Math.abs(dx)>=Math.abs(dy);
     const side=horizontal?(dx>0?'right':'left'):(dy>0?'down':'up');
     take(side,origin,p,d+Math.min(Math.abs(dx),Math.abs(dy)),null);
   }
 }
 return [...directions.values()];
}

export function changeDistance(plan,settings,selection,measure,mm){
 if(!Number.isFinite(mm)||mm<100)throw Error('Введите расстояние от 100 мм.');
 const next=structuredClone(plan), delta=mm/1000-measure.meters;
 const dx=delta*measure.unit.x,dy=delta*measure.unit.y;
 const target={x:rounded(measure.from.x+dx),y:rounded(measure.from.y+dy)};
 if(Math.abs(delta)<.0005)return {plan,selection};
 const before=calculateFoundation(plan,settings);
 if(selection.type==='pileRow'){
   const row=next.pileRows.find(r=>r.id===selection.id);
   const start={x:row.x1,y:row.y1};
   moveFoundationRow(next,row.id,dx,dy,'pileRows',settings);
   if(Math.hypot(row.x1-start.x-dx,row.y1-start.y-dy)>.001)
     throw Error('Соседний ряд или край контура ограничивает перемещение.');
 }else{
   const id=moveFoundationPile(next,measure.from,target,settings);
   if(!id)throw Error('Нельзя поставить опору вплотную к соседней.');
   selection={type:'pile',id};
 }
 const after=calculateFoundation(next,settings);
 if(after.totalPiles!==before.totalPiles || !after.points.some(p=>length(p,measure.to)<.002))
   throw Error('Опоры совпадут или изменится их количество. Укажите другой размер.');
 if(selection.type!=='pileRow'&&!after.points.some(p=>length(p,target)<.002))
   throw Error('Положение занято общей опорой. Укажите другой размер.');
 return {plan:next,selection};
}
