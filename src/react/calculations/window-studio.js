import {createFacade,facadeLayout,applyFacade,fullHeightFacade} from './facade-design.js';
import {wallPoint} from './structural-frame.js';
import {elevationOpenings,wallFacade} from './elevation-workbench.js';
import {suggestWindowForOpening,fitWindowChoice} from '../state/window-choice.js';
import {updateLinkedWindowDimensions} from '../state/window-opening-link.js';
import {createWindowFromDesign,WINDOW_DESIGN_LIBRARY,WINDOW_REFERENCE,validateWindow,windowGeometry,sectionWidths} from '../state/window-products.js';
import {explicitWindowInstallation} from './window-installation.js';

export const floorOf=(p,n)=>n===1?p.plan:p.upperFloors[n-2];
export const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export const postGap=c=>Number(c.boardWidthMm)*Number(c.plies)+2*Number(c.clearanceMm)+151;
export const peakOf=e=>e.shape.flat(2).reduce((a,b)=>a[1]>b[1]?a:b);
export const splitAxes=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
export function redistribute(c,posts){
  const refs=posts.map((_,i)=>i===posts.length-1?c.postRefs.at(-1):i<c.posts.length-1?c.postRefs[i]:'post-'+crypto.randomUUID());
  return {...c,posts,postRefs:refs};
}
export function movePost(c,i,x,width,mirror){
  const p=[...c.posts],last=p.length-1,edge=c.plies*c.boardWidthMm/2,gap=postGap(c);
  const mid=(p[0]+p[last])/2;
  let lo=i?p[i-1]+gap:edge,hi=i===last?width-edge:p[i+1]-gap;
  if(mirror){
    if(i*2===last)return c;
    if(i*2===last-1)hi=mid-gap/2;
    if(i*2===last+1)lo=mid+gap/2;
    if(!i)lo=Math.max(lo,2*mid-width+edge);
    if(i===last)hi=Math.min(hi,2*mid-edge);
  }
  if(hi<lo)return c;
  p[i]=clamp(x,lo,hi);
  if(mirror)p[last-i]=2*mid-p[i];
  return {...c,posts:p};
}
export function ridgeDoor(c,env){
  const [x,h]=peakOf(env),edge=c.plies*c.boardWidthMm/2;
  const half=Math.min((c.posts.at(-1)-c.posts[0])/2,x-edge,env.wall.width-x-edge);
  if(h<=env.wall.height+1)throw Error('Выберите стену с коньком.');
  const side=(1300+c.plies*c.boardWidthMm+2*c.clearanceMm)/2;
  if(half<side+postGap(c))throw Error('Увеличьте ширину витража для дверного блока.');
  return {...redistribute(c,[x-half,x-side,x+side,x+half]),sillMm:Number(c.clearanceMm),fullHeight:false,lower:true,upper:true,autoClip:true,transomOverrides:{}};
}
export function sash(mode,i){
  return {id:'section-'+(i+1),ratio:1,openingMode:mode,hardwareSystem:mode==='fixed'?null:WINDOW_REFERENCE.items[0].hardware,
    handleSide:mode==='fixed'?null:mode.endsWith('_left')?'right':'left'};
}
export function changeSplit(product,i,value){
  const widths=sectionWidths(product),sum=widths[i]+widths[i+1];
  if(!(sum>0))return product.sections;
  widths[i]=clamp(value,.05,.95)*sum;widths[i+1]=sum-widths[i];
  return product.sections.map((s,j)=>({...s,widthMm:null,ratio:widths[j]}));
}
export function freeRange(wall,openings){
  let end=0,best=[0,0];
  for(const o of [...openings,{x:wall.width,width:0}].sort((a,b)=>a.x-b.x)){
    if(o.x-end>best[1]-best[0])best=[end,o.x];
    end=Math.max(end,o.x+o.width);
  }
  return best;
}
export function studioDraft(project,env,mode,id,partitions=[]){
  const wall=env.wall,plan=floorOf(project,wall.floor),all=elevationOpenings(project,wall);
  const existing=wallFacade(project,wall),raw=plan.openings.find(o=>o.id===id&&o.type==='window');
  const reserved=mode==='window'?partitions.map(p=>({x:p.x-p.thickness/2,width:p.thickness})):[];
  const [a,b]=freeRange(wall,[...all,...reserved]),mid=(a+b)/2;
  if(mode==='window'){
    const o=raw&&!raw.facadeId&&all.find(i=>i.id===raw.id);
    const width=Math.min(1500,Math.max(300,b-a-500));
    const box=o?{id:o.id,x:o.x,sill:Number(o.sill),width:o.width,height:o.height}:
      {id:crypto.randomUUID(),x:Math.round(mid-width/2),width,height:Math.min(1400,Math.max(300,wall.height-1000)),sill:800};
    return {box,mode,product:project.windowProducts.find(p=>p.openingId===box.id)||null};
  }
  let config=existing?structuredClone(existing):createFacade(env,wall.floor);
  if(existing)config.postRefs=config.posts.map((_,i)=>config.postRefs?.[i]||'post-'+i);
  if(!existing){
    const span=Math.min(mode==='facade'?5400:3600,Math.max(400,b-a-700));
    const at=peakOf(env)[0];
    const center=mode==='facade'&&at>a+span/2+150&&at<b-span/2-150?at:mid;
    config=redistribute(config,splitAxes(center-span/2,center+span/2,mode==='facade'?4:3));
    config.sillMm=config.clearanceMm;
    config.transomMm=Math.min(2150,Math.max(450,Math.round(wall.height-350)));
    config.name=mode==='facade'?'Витражный фасад':'Панорама';
  }
  if(mode==='panorama'&&!config.fullHeight)config={...fullHeightFacade(config),horizontalHeadMm:Math.round(wall.height)};
  if(mode==='facade'&&config.fullHeight)config={...config,fullHeight:false,lower:true,upper:true,horizontalHeadMm:null,transomMm:Math.min(config.transomMm,wall.height-500)};
  return {mode,config,mirror:false};
}

function placeWindow(next,wall,all,box,draft){
  const plan=floorOf(next,wall.floor),old=plan.openings.find(o=>o.id===box.id),previous=all.find(o=>o.id===box.id);
  const [x,y]=wallPoint(wall,box.x+box.width/2);
  const dx=wall.planEnd[0]-wall.planStart[0],dy=wall.planEnd[1]-wall.planStart[1];
  const opening=old||{id:box.id,type:'window',outer:true,x:x/1000,y:y/1000,
    angle:Math.atan2(dy,dx)*180/Math.PI,orientation:Math.abs(dx)>=Math.abs(dy)?'h':'v',
    include:true,includeInEstimate:true,subtractFromSip:true};
  if(old&&previous){
    const center=wallPoint(wall,previous.x+previous.width/2);
    opening.x+=(x-center[0])/1000;opening.y+=(y-center[1])/1000;
  }else{plan.openings.push(opening);next.settings.lastPlacedWindowId=box.id;}
  Object.assign(opening,{width:box.width/1000,height:box.height/1000,sillHeight:box.sill/1000});
  const product=draft.product?structuredClone(draft.product):suggestWindowForOpening(next,box.id)||fitWindowChoice(next,createWindowFromDesign(WINDOW_DESIGN_LIBRARY[0],{openingId:box.id}));
  if(!draft.product){product.id='studio-'+box.id;product.quantity=1;}
  next.windowProducts=[...next.windowProducts.filter(p=>p.openingId!==box.id),product];
  updateLinkedWindowDimensions(next,opening,box.width,box.height);
  const g=product.installationGaps||{};
  return {key:'single',id:box.id,x:box.x+Number(g.leftMm||0),y:box.sill+Number(g.bottomMm||0),width:product.widthMm||product.baseWidthMm,height:product.heightMm,product};
}
const overlaps=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>.5;
export function studioPreview(project,env,draft){
  const {config,box}=draft,wall=env.wall,all=elevationOpenings(project,wall);
  let layout=null,panes=[],next,conflicts=[],errors=[],warnings=[];
  try{
    if(config){
      layout=facadeLayout(config,env);
      warnings=layout.warnings;
      if(layout.errors.length)throw Error(layout.errors.join(' '));
      if(!layout.windows.length)throw Error('Нет остекления. Проверьте высоту и отступы.');
      const edge=config.boardWidthMm*config.plies/2;
      const span={x:Math.min(...config.posts)-edge,width:Math.max(...config.posts)-Math.min(...config.posts)+2*edge};
      conflicts=all.filter(o=>o.facadeId!==config.id&&overlaps(span,o));
      next=applyFacade(project,config,env);
      const plan=floorOf(next,wall.floor),source=floorOf(project,wall.floor);
      panes=layout.windows.map(w=>{
        const id='facade:'+config.id+':'+w.key,product=next.windowProducts.find(p=>p.openingId===id);
        const old=source.openings.find(o=>o.id===id),opening=plan.openings.find(o=>o.id===id);
        if(old)for(const k of ['include','includeInEstimate','subtractFromSip'])if(k in old)opening[k]=old[k];
        return {...w,id,product};
      });
      const memberIds=new Set(layout.members.map(m=>m.key));
      if(config.links?.some(l=>l.memberKey&&!memberIds.has(l.memberKey)))throw Error('Проверьте привязку опор кровли к изменённым стойкам.');
    }else{
      next=structuredClone(project);
      panes=[placeWindow(next,wall,all,box,draft)];
      if(box.x<-.5||box.sill<0||box.width<100||box.height<100||box.x+box.width>wall.width+.5||box.sill+box.height>wall.height+.5)errors.push('Проём выходит за границы стены.');
      conflicts=all.filter(o=>o.id!==box.id&&overlaps(box,o)&&Math.min(o.sill+o.height,box.sill+box.height)>Math.max(o.sill,box.sill)+.5);
    }
    if(conflicts.length)errors.push('Пересечение с проёмами ('+conflicts.length+'). Сместите или уменьшите остекление.');
    for(const pane of panes){
      if(pane.product.sections?.some(s=>s.openingMode?.startsWith('door_'))&&pane.y>100)warnings=[...warnings,'Дверная створка выше пола. Проверьте отметку низа.'];
      const error=validateWindow(pane.product)[0];
      if(error)throw Error(error);
      if(sectionWidths(pane.product).some(x=>!(x>0)))throw Error('Проверьте ширину секций.');
    }
    if(next&&draft.presets)next.windowPresets=draft.presets;
  }catch(e){errors.push(e.message);}
  return {next,layout,panes,errors,warnings,conflicts};
}
export function studioCost(lines,panes,config,project){
  const frame=new Set(project.settings.productionCutting.roofSupports.filter(m=>config&&m.facadeId===config.id).map(m=>'production-support-'+m.id));
  const install=new Set(),materials=new Set(),extras=new Set();
  for(const {product:p} of panes){
    materials.add('openings:window-product-'+p.id);
    install.add('openings:window-installation-'+p.id);
    for(const extra of p.extraLines||[])(extra===explicitWindowInstallation(p)?install:extras).add('openings:window-'+p.id+'-'+extra.id);
  }
  for(const l of lines)if(config&&l.id.includes('facade:'+config.id+':extra-'))extras.add(l.id);
  const amount=group=>lines.filter(l=>group.has(l.id)).reduce((sum,l)=>sum+l.qty*l.price,0);
  return {area:panes.reduce((s,w)=>s+windowGeometry(w.product).areaM2,0),count:panes.length,
    windows:amount(materials),installation:amount(install),frame:amount(frame),extras:amount(extras),
    included:lines.filter(l=>materials.has(l.id)).length,pending:lines.some(l=>(materials.has(l.id)||frame.has(l.id))&&l.pricePending)};
}
