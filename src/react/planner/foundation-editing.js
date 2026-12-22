import {followPiles} from './platform-anchors.js';
import {boundsOf,houseContourPoints,pointInPolygon} from './geometry.js';
import {pileRowPoints,calculateFoundation} from '../calculations/foundation-model.js';
const rounded=n=>Math.round(n*1000)/1000;
export function foundationGrid(plan,value=plan.foundationGrid||{}){
 const limit=value.automatic?60:30;
 const bounds=boundsOf(houseContourPoints(plan)),finite=(n,f)=>Number.isFinite(Number(n))?Number(n):f;
 return {enabled:value.enabled===true,x:finite(value.x,bounds.x),y:finite(value.y,bounds.y),width:Math.max(.1,finite(value.width,bounds.w)),height:Math.max(.1,finite(value.height,bounds.h)),columns:Math.max(1,Math.min(limit,Math.round(finite(value.columns,4)))),rows:Math.max(1,Math.min(limit,Math.round(finite(value.rows,3))))};
}
function inside(plan,p){const ring=houseContourPoints(plan);return pointInPolygon(p,ring)||ring.some((a,i)=>{const b=ring[(i+1)%ring.length],L=Math.hypot(b.x-a.x,b.y-a.y);return L&&Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/L<.002&&p.x>=Math.min(a.x,b.x)-.002&&p.x<=Math.max(a.x,b.x)+.002&&p.y>=Math.min(a.y,b.y)-.002&&p.y<=Math.max(a.y,b.y)+.002;});}
export function createFoundationGrid(plan,kind='piles',replace=false){
 const grid=foundationGrid(plan),key=kind==='binding'?'bindingLines':'pileRows',newRows=[],extras=[];
 const point=(i,j)=>({x:rounded(grid.x+i*grid.width/grid.columns),y:rounded(grid.y+j*grid.height/grid.rows)});
 const push=points=>{if(points.length<2){if(points.length&&kind==='piles')extras.push({...points[0],id:crypto.randomUUID(),source:'manual'});return;}newRows.push({id:`grid-${crypto.randomUUID()}`,name:`Сетка · ряд ${newRows.length+1}`,x1:points[0].x,y1:points[0].y,x2:points.at(-1).x,y2:points.at(-1).y,count:points.length,group:'house',include:true,auto:false});};
 for(const vertical of kind==='binding'?[false,true]:[false])for(let j=0;j<=(vertical?grid.columns:grid.rows);j++){
  let run=[];for(let i=0;i<=(vertical?grid.rows:grid.columns);i++){const p=vertical?point(j,i):point(i,j);if(inside(plan,p)&&(run.length===0||inside(plan,{x:(p.x+run.at(-1).x)/2,y:(p.y+run.at(-1).y)/2}))){run.push(p);}else{push(run);run=inside(plan,p)?[p]:[];}}push(run);
 }
 const same=(a,b)=>Math.hypot(a.x1-b.x1,a.y1-b.y1,a.x2-b.x2,a.y2-b.y2)<.003;
 const retained=replace?[]:plan[key]||[];plan[key]=[...retained,...newRows.filter(r=>!retained.some(old=>same(r,old)))];
 plan.piles=[...(plan.piles||[]),...extras.filter(p=>!(plan.piles||[]).some(q=>Math.hypot(p.x-q.x,p.y-q.y)<.01))];
 plan.foundationGrid={...grid,enabled:true};return plan;
}
// Each grid span has two endpoints so it can be cut separately. Drag the
// connected spans of one axis and keep their crossing nodes coincident.
export function fieldAxis(plan,row){
 if(!row?.auto || !(row.x1===row.x2||row.y1===row.y2))return null;
 return row.id?.match(/^auto-(?:grid-[hv]-\d+-\d+|contour-\d+|top|right|bottom|left)(?=-|$)/)?.[0]||null;
}
function moveGridAxis(plan,row,axis,dx,dy,settings){
 const key=row.y1===row.y2?'y':'x',other=key==='x'?'y':'x';
 const members=plan.pileRows.filter(r=>fieldAxis(plan,r)===axis);
 const nodes=new Set(members.flatMap(pileRowPoints).map(p=>rounded(p[other])));
 const at=row[key+'1'];
 const touches=(r,i)=>r[key+i]===at&&nodes.has(r[other+i]);
 const connected=plan.pileRows.filter(r=>r.auto&&(touches(r,1)||touches(r,2)));
 let target=rounded(at+(key==='x'?dx:dy));
 for(const r of connected){
   if(touches(r,1)&&touches(r,2))continue;
   // Do not pull a corner off a sloping or stepped outline.
   if(r[other+'1']!==r[other+'2'])return plan;
   const limit=r[key+(touches(r,1)?'2':'1')];
   target=limit>at?Math.min(target,limit-.1):Math.max(target,limit+.1);
 }
 target=rounded(target);
 if(at===target)return plan;
 const ids=new Set(connected.map(r=>'binding-'+r.id));
 const lines=(plan.bindingLines||[]).filter(l=>l.auto&&(settings.autoSyncBinding!==false||l.id.startsWith('binding-centres-'))&&(ids.has(l.id.split('-part-')[0])||l.id.startsWith('binding-centres-')));
 for(const item of [...connected,...lines]){
   for(const i of [1,2])if(touches(item,i))item[key+i]=target;
 }
 for(const p of [...(plan.piles||[]),...(plan.excludedPiles||[])]){
   const base=p.bindingOrigin||p;
   if(rounded(base[key])===at&&nodes.has(rounded(base[other]))){
     p[key]=rounded(p[key]+target-at);
     if(p.bindingOrigin)p.bindingOrigin[key]=target;
   }
 }
 return plan;
}
export function moveFoundationRow(plan,id,dx,dy,key='pileRows',settings={}){
 if(key!=='pileRows'||!plan.platforms?.some(t=>t.cornerLinks?.some(l=>l.kind==='pile')))
   return moveRowGeometry(plan,id,dx,dy,key,settings);
 const trial=structuredClone(plan);
 moveRowGeometry(trial,id,dx,dy,key,settings);
 const moves=[];
 for(const [i,row] of plan.pileRows.entries()){
   const points=pileRowPoints(trial.pileRows[i]);
   pileRowPoints(row).forEach((from,k)=>{
     const to=points[k];
     if(to&&Math.hypot(to.x-from.x,to.y-from.y)>.0005)moves.push({from,to});
   });
 }
 for(const [i,from] of plan.piles.entries())moves.push({from,to:trial.piles[i]});
 if(followPiles(trial,moves))Object.assign(plan,trial);
 return plan;
}
function moveRowGeometry(plan,id,dx,dy,key,settings){
 const row=(plan[key]||[]).find(r=>r.id===id);if(!row||![dx,dy].every(Number.isFinite))return plan;
 const axis=key==='pileRows'&&fieldAxis(plan,row);
 if(axis)return moveGridAxis(plan,row,axis,dx,dy,settings);
 const shift=(item,i)=>{
   item['x'+i]=rounded(item['x'+i]+dx);
   item['y'+i]=rounded(item['y'+i]+dy);
 };
 if(key==='pileRows'){
   const points=pileRowPoints(row);
   for(const line of plan.bindingLines||[]){
     if(!line.auto||(settings.autoSyncBinding===false&&!line.id.startsWith('binding-centres-')))continue;
     for(const i of [1,2]){
       if(line.id==='binding-'+id||points.some(p=>Math.hypot(p.x-line['x'+i],p.y-line['y'+i])<.002))shift(line,i);
     }
   }
 }
 shift(row,1);shift(row,2);
 for(const p of [...(plan.piles||[]),...(plan.excludedPiles||[])].filter(p=>p.detachedFromRowId===id)){p.x=rounded(p.x+dx);p.y=rounded(p.y+dy);if(p.bindingOrigin){p.bindingOrigin.x=rounded(p.bindingOrigin.x+dx);p.bindingOrigin.y=rounded(p.bindingOrigin.y+dy);}}return plan;
}
export function moveFoundationPile(plan,from,to,settings={}){
 if(![to.x,to.y,from.x,from.y].every(Number.isFinite)||Math.hypot(to.x-from.x,to.y-from.y)<.0005)return null;
 const points=calculateFoundation(plan,settings).points;if(points.some(p=>Math.hypot(p.x-from.x,p.y-from.y)>.02&&Math.hypot(p.x-to.x,p.y-to.y)<.1))return null;
 if((plan.excludedPiles||[]).some(p=>Math.hypot(p.x-to.x,p.y-to.y)<.015&&
    !points.some(q=>Math.hypot(q.x-from.x,q.y-from.y)<.002&&q.bindingOrigin&&Math.hypot(q.bindingOrigin.x-p.x,q.bindingOrigin.y-p.y)<.002)))return null;
 if(!followPiles(plan,[{from,to}]))return null;
 const manual=plan.piles?.find(p=>Math.hypot(p.x-from.x,p.y-from.y)<.002);
 if(manual){
   manual.bindingOrigin??={x:manual.x,y:manual.y};
   manual.x=rounded(to.x);manual.y=rounded(to.y);
   return manual.id;
 }
 const origin=points.find(p=>Math.hypot(p.x-from.x,p.y-from.y)<.02),row=(plan.pileRows||[]).find(r=>pileRowPoints(r).some(p=>Math.hypot(p.x-from.x,p.y-from.y)<.02));
 const id=`moved-pile-${rounded(from.x)}:${rounded(from.y)}`;
 plan.excludedPiles=[...(plan.excludedPiles||[]),{...from,...(row?{detachedFromRowId:row.id}:{})}];
 plan.piles=[...(plan.piles||[]),{id,bindingOrigin:{x:from.x,y:from.y},x:rounded(to.x),y:rounded(to.y),source:'manual',foundationSource:origin?.source==='platform'?'platform':'house',...(row?{detachedFromRowId:row.id}:{})}];return id;
}
