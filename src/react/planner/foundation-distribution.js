import {calculateFoundation,connectedBinding,pileRowPoints} from '../calculations/foundation-model.js';
import {clipAxisCandidate,foundationAxisContour,bindingPackageWidthMm} from '../calculations/foundation-reference.js';
import {houseContourPoints} from './geometry.js';
import {diagnoseField} from './foundation-layout.js';
import {fieldAxis} from './foundation-editing.js';

const round=n=>Math.round(n*1000)/1000;
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const same=(a,b)=>dist(a,b)<.00075;
const point=(row,i)=>({x:row['x'+i],y:row['y'+i]});
const segment=(a,b)=>({x1:round(a.x),y1:round(a.y),x2:round(b.x),y2:round(b.y)});
const lerp=(a,b,t)=>({x:round(a.x+(b.x-a.x)*t),y:round(a.y+(b.y-a.y)*t)});
const sub=(p,q)=>({x:p.x-q.x,y:p.y-q.y});
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
function frame(a,b){
 const length=dist(a,b);
 if(length<.01)throw Error('Выберите две разные границы.');
 const unit={x:(b.x-a.x)/length,y:(b.y-a.y)/length};
 const along=p=>dot(unit,sub(p,a)),side=p=>cross(unit,sub(p,a));
 return {along,side,length,on:p=>Math.abs(side(p))<.002&&along(p)>-.002&&along(p)<length+.002};
}
function division(distance,n){
 if(!Number.isInteger(n)||n<0||n>60)throw Error('Введите целое число от 0 до 60.');
 const step=distance/(n+1);
 if(step<.1-1e-8)throw Error('Шаг меньше 100 мм. Уменьшите количество.');
 return {step,fractions:Array.from({length:n},(_,i)=>(i+1)/(n+1))};
}
function result(project,plan,details){
 const settings=project.settings.piles;
 const foundation=calculateFoundation(plan,settings);
 return {plan,settings,foundation,checks:diagnoseField(foundation),...details};
}
function sync(plan,s){
 if(s.autoSyncBinding===false)return;
 plan.bindingLines=connectedBinding(plan,plan.pileRows);
}

export function distributePiles(project,a,b,count){
 const settings=project.settings.piles,plan=structuredClone(project.plan);
 const before=calculateFoundation(plan,settings);
 if(![a,b].every(p=>before.points.some(q=>same(p,q))))throw Error('Выберите две опоры на плане.');
 const {length,on,along}=frame(a,b),{step,fractions}=division(length,count);
 const old=before.points.filter(p=>on(p)&&!same(p,a)&&!same(p,b));
 // Keep existing centres when they are already at the ideal coordinates
 // to the nearest millimetre, including half-mm ties on an existing axis.
 const anchors=[...old,...plan.excludedPiles.filter(p=>p.distribution&&on(p))];
 const targets=fractions.map(t=>{
   const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
   const exact=anchors.find(p=>Math.abs(p.x-x)<=.00050001&&Math.abs(p.y-y)<=.00050001);
   return exact?{x:exact.x,y:exact.y}:lerp(a,b,t);
 });
 const retained=before.points.filter(p=>!old.includes(p));
 if(targets.some(p=>retained.some(q=>dist(p,q)<.0995)))throw Error('Новая точка слишком близко к опоре за пределами участка.');
 // Remove only the points inside the open interval. At a grid intersection
 // both generating rows must stay intact, so suppress the old node once.
 const removed=old.filter(p=>!targets.some(q=>same(p,q)));
 plan.piles=plan.piles.filter(p=>!removed.some(q=>same(p,q)));
 const generated=calculateFoundation(plan,settings).points;
 for(const p of removed){
   if(generated.some(q=>same(p,q)))plan.excludedPiles.push({x:p.x,y:p.y,distribution:true});
 }
 const requested=targets.filter(p=>!old.some(q=>same(p,q)));
 const sign=(a.x===b.x?a.y>b.y:a.x>b.x)?-1:1;
 if(sign<0)requested.reverse();
 plan.excludedPiles=plan.excludedPiles.filter(p=>!requested.some(q=>same(p,q)));
 // Match moving nodes in order along the run. Transverse automatic beams
 // then follow the displaced support just as they do during a manual move.
 const links=new Map();
 // A previous distribution may have removed every intermediate support.
 // Reconnect those original beam ends even after applying zero first.
 const sorted=removed.slice();
 for(const p of plan.excludedPiles){
   if(p.distribution&&on(p)&&!sorted.some(q=>same(q.bindingOrigin||q,p))&&
      !retained.some(q=>same(q.bindingOrigin||q,p))&&!targets.some(q=>same(q,p)))sorted.push(p);
 }
 sorted.sort((p,q)=>sign*(along(p.bindingOrigin||p)-along(q.bindingOrigin||q)));
 const small=sorted.length<=requested.length?sorted:requested;
 const large=small===sorted?requested:sorted;
 small.forEach((p,i)=>{
   const q=large[Math.round((i+1)*(large.length+1)/(small.length+1))-1];
   if(small===sorted)links.set(q,p);else links.set(p,q);
 });
 const restored=calculateFoundation(plan,settings).points;
 for(const p of requested){
   if(restored.some(q=>same(p,q)))continue;
   const linked=links.get(p),origin=linked?.bindingOrigin||linked;
   const owner=plan.pileRows.find(r=>dist(point(r,1),point(r,2))>.01&&frame(point(r,1),point(r,2)).on(origin||p));
   plan.piles.push({...p,id:linked?.id||crypto.randomUUID(),source:'manual',foundationSource:a.source==='platform'&&b.source==='platform'?'platform':'house',
     ...(origin?{bindingOrigin:{x:origin.x,y:origin.y}}:{}),
     ...(owner?{detachedFromRowId:owner.id}:{})});
 }
 const out=result(project,plan,{step,length,previous:old.length,targets});
 const actual=out.foundation.points;
 if(actual.length!==retained.length+count||![...retained,...targets].every(p=>actual.some(q=>same(p,q)))){
   throw Error('Часть точек совпадает с опорами дома или террасы. Выберите другие границы или количество.');
 }
 return out;
}

// One axis may consist of many spans between intersections.
export function distributionRows(plan){
 const groups=new Map();
 for(const r of plan.pileRows){
   if(r.group==='platform'||dist(point(r,1),point(r,2))<.01)continue;
   const axis=fieldAxis(plan,r),key=axis||r.id;
   if(!groups.has(key))groups.set(key,{key,axis,items:[],name:r.name||'Ряд'});
   groups.get(key).items.push(r);
 }
 return [...groups.values()].map(group=>{
   const first=group.items[0],{along}=frame(point(first,1),point(first,2));
   const points=group.items.flatMap(pileRowPoints).sort((p,q)=>along(p)-along(q));
   return {...group,a:points[0],b:points.at(-1),points:points.filter((p,i)=>!i||!same(p,points[i-1]))};
 });
}
const edge=g=>g.axis&&!g.axis.startsWith('auto-grid-');
function outline(plan,settings,sip){
 if(settings.layoutReference==='floorEdges')return foundationAxisContour(plan,bindingPackageWidthMm(settings));
 if(settings.layoutReference==='wallAxes')return foundationAxisContour(plan,sip.wallThickness);
 return houseContourPoints(plan);
}
function align(first,last){
 return dot(sub(first.b,first.a),sub(last.b,last.a))<0?{...last,a:last.b,b:last.a}:last;
}
function intersection(a,b,c,d){
 const u=sub(b,a),v=sub(d,c),den=cross(u,v);
 if(Math.abs(den)<1e-9)return null;
 const t=cross(sub(c,a),v)/den,s=cross(sub(c,a),u)/den;
 return t>=-1e-6&&t<=1.000001&&s>=-1e-6&&s<=1.000001?lerp(a,b,t):null;
}
function split(row,points){
 const a=point(row,1),b=point(row,2);
 const inner=points.filter(p=>!same(p,a)&&!same(p,b)).sort((p,q)=>dist(a,p)-dist(a,q));
 const nodes=[a,...inner.filter((p,i)=>!i||!same(p,inner[i-1])),b];
 return nodes.slice(1).map((end,i)=>({...row,id:i?row.id+'-span-'+crypto.randomUUID():row.id,...segment(nodes[i],end)}));
}

// Keep transverse beams continuous when a former intersection disappears.
// Only join automatic two-end spans belonging to the very same axis.
function joinSpans(group,removed){
 const {along}=frame(group.a,group.b);
 const ordered=group.items.map(r=>along(point(r,1))<along(point(r,2))?{...r}:{...r,...segment(point(r,2),point(r,1))})
   .sort((a,b)=>along(point(a,1))-along(point(b,1)));
 const out=[];
 for(const r of ordered){
   const last=out.at(-1),start=point(r,1);
   if(last&&last.count===2&&r.count===2&&same(start,point(last,2))&&removed.some(s=>s.on(start))){
     last.x2=r.x2;last.y2=r.y2;
   }else out.push(r);
 }
 return out;
}

export function distributeRows(project,firstId,lastId,count){
 const plan=structuredClone(project.plan),{piles:settings,sip}=project.settings;
 const groups=distributionRows(plan);
 const first=groups.find(g=>g.key===firstId),other=groups.find(g=>g.key===lastId);
 if(!first||!other||first===other)throw Error('Выберите два разных ряда.');
 const last=align(first,other),{side,along,length:width}=frame(first.a,first.b);
 const gap=side(last.a);
 if(Math.abs(gap-side(last.b))>.002)throw Error('Для равного шага нужны два параллельных ряда.');
 if(Math.abs(gap)<.1)throw Error('Выберите ряды на разных осях.');
 const length=Math.abs(gap),{step,fractions}=division(length,count);
 const grid=!!(first.axis&&last.axis&&(plan.foundationGrid?.automatic||groups.some(g=>g.axis?.startsWith('auto-grid-'))));
 const ring=outline(plan,settings,sip);
 const horizontal=Math.abs(first.a.y-first.b.y)<.002;
 // On an indented footprint an axis can cross two detached wings.
 // Modify only runs overlapping the band picked by the user.
 const overlaps=(a,b,t)=>{
   const lo=along(last.a)*t,hi=width*(1-t)+along(last.b)*t;
   return Math.min(along(a),along(b))<hi-.002&&Math.max(along(a),along(b))>lo+.002;
 };
 const removed=[],crossing=[];
 for(const g of groups){
   if(g===first||g===other)continue;
   if(Math.abs(side(g.a)-side(g.b))>.002){
     if(grid&&g.axis)crossing.push(g);
     continue;
   }
   const t=side(g.a)/gap;
   if(t<=.00001||t>=.99999||edge(g))continue;
   // Keep a separate wing and isolated manual runs outside the chosen band.
   const lo=along(last.a)*t,hi=width*(1-t)+along(last.b)*t;
   if(!overlaps(g.a,g.b,t))continue;
   if(grid&&!g.axis)continue;
   if(!grid&&(Math.min(along(g.a),along(g.b))<lo-.002||Math.max(along(g.a),along(g.b))>hi+.002))continue;
   removed.push(g);
 }
 const deleted=removed.flatMap(g=>g.items.map(r=>frame(point(r,1),point(r,2))));
 const replace=new Set([...removed,...crossing].flatMap(g=>g.items.map(r=>r.id)));
 const retained=plan.pileRows.filter(r=>!replace.has(r.id));
 const transverse=crossing.flatMap(g=>joinSpans(g,deleted));
 const inserted=[],targets=[];
 const direction=horizontal?'h':'v';
 let index=Math.max(0,...groups.map(g=>Number(g.axis?.match(/^auto-grid-[hv]-(\d+)/)?.[1])||0));
 for(const [i,t] of fractions.entries()){
   let a=lerp(first.a,last.a,t),b=lerp(first.b,last.b,t);
   if(grid){
     const extent=ring.map(p=>horizontal?p.x:p.y);
     const min=Math.min(...extent),max=Math.max(...extent);
     if(horizontal){a.x=min;b.x=max;}else{a.y=min;b.y=max;}
   }
   const parts=clipAxisCandidate({a,b},ring).filter(part=>overlaps(part.a,part.b,t));
   if(!parts.length)throw Error('Один из рядов оказался за контуром основания.');
   index++;
   for(const [j,part] of parts.entries()){
     if(dist(part.a,part.b)<.1)throw Error('У края контура остаётся участок короче 100 мм.');
     const row={id:grid?'auto-grid-'+direction+'-'+index+'-'+(j+1)+'-equal':crypto.randomUUID(),
       name:'Равный шаг · ряд '+(i+1),group:'house',auto:grid,...segment(part.a,part.b),
       count:grid?2:Math.max(2,Math.round(first.points.length*(1-t)+last.points.length*t))};
     const nodes=transverse.map(r=>intersection(part.a,part.b,point(r,1),point(r,2))).filter(Boolean);
     inserted.push(...split(row,nodes));
     targets.push(row);
   }
 }
 const linked=transverse.flatMap(r=>r.count!==2?[r]:split(r,targets.map(t=>intersection(point(r,1),point(r,2),point(t,1),point(t,2))).filter(Boolean)));
 plan.pileRows=[...retained,...linked,...inserted];
 if(plan.pileRows.length>3000)throw Error('Слишком много участков. Уменьшите количество рядов.');
 if(plan.foundationGrid?.automatic)plan.foundationGrid.enabled=false;
 sync(plan,settings);
 const out=result(project,plan,{step,length,previous:removed.length,targets});
 const before=calculateFoundation(project.plan,settings);
 for(const g of [first,last]){
   const {on}=frame(g.a,g.b);
   const changed=before.points.some(p=>on(p)&&!out.foundation.points.some(q=>same(p,q)));
   if(changed)throw Error('Сместится опора крайнего ряда. Выберите другие границы.');
 }
 for(const r of inserted){
   const points=pileRowPoints(r);
   if(points.some((p,i)=>i&&dist(p,points[i-1])<.0995))throw Error('Слишком близко к соседнему узлу. Измените число рядов.');
   if(points.some(p=>!out.foundation.points.some(q=>same(p,q))))throw Error('Новая опора совпала с исключением или другой сваей. Измените число рядов.');
 }
 return out;
}
