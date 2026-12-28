import clipping from 'polygon-clipping';
import {partitionReinforcements,partitionSegments} from './partition-construction.js';
import {autoInsulate,fullDepthLayers,insulationCuts} from './insulation-cutting.js';
import {boardFootprint} from './partition-geometry.js';
import {partitionDepth,roomPoints} from '../planner/geometry.js';

export const sideNames=['left','right'];
export const defaultFace={finish:'drywall',layers:1,film:'none',batten:'none',direction:'vertical',spacing:600};
export const frameDepth=profile=>Number(String(profile).split(/[хx×]/)[1])||100;
export const battenDepth=f=>f?.batten==='metal'?27:Number(f?.batten?.split('x')[0])||0;
export const liningDepth=f=>!f?0:f.finish==='timber'?16:f.finish==='none'?0:12.5*(Number(f.layers)||1)+(f.finish==='tile'?Number(f.tileDepth??12):0);
export const faceDepth=f=>battenDepth(f)*(f?.direction==='cross'&&f.batten!=='metal'?2:1)+liningDepth(f);
const ringArea=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-p[1]*q[0]},0))/2;
export const shapeAreaM2=multi=>multi.reduce((s,p)=>s+p.reduce((m,r,i)=>m+(i?-1:1)*ringArea(r),0),0)/1e6;
const box=(x,y,w,h)=>[[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||min));

export function wallAxis(w){
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy)||1;
  return {ux:dx/len,uy:dy/len,len};
}
export function sideRooms(plan,w,side,depth){
  const {ux,uy,len}=wallAxis(w),sign=side==='left'?-1:1,result=[];
  for(const room of plan.rooms||[]){
    if(room.include===false)continue;
    const points=roomPoints(room);
    const along=p=>(p.x-w.x1)*ux+(p.y-w.y1)*uy;
    const distance=p=>((p.y-w.y1)*ux-(p.x-w.x1)*uy)*sign;
    const winding=Math.sign(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y},0));
    points.forEach((p,i)=>{
      const q=points[(i+1)%points.length],u=along(p),v=along(q);
      if(Math.abs(distance(p)-distance(q))>.002||Math.abs(distance(p)-depth/2000)>.003&&Math.abs(distance(p))>.003||Math.sign(v-u)*winding!==sign)return;
      const lo=Math.max(0,Math.min(u,v)),hi=Math.min(len,Math.max(u,v));
      if(hi-lo>.001)result.push({room,lo,hi});
    });
  }
  return result;
}

// Clip only the selected side of a partition. Room IDs and the structural footprint never change.
export function finishedRoom(plan,room){
  const base=[roomPoints(room).map(p=>[p.x,p.y])],bands=[];
  for(const w of plan.walls||[]){
    if(!w.faces||w.include===false)continue;
    const {ux,uy,len}=wallAxis(w),depth=partitionDepth(plan,{x:w.x1,y:w.y1},{x:w.x2,y:w.y2})*1000;
    for(const side of sideNames){
      const extra=faceDepth(w.faces[side]);
      if(!extra||!sideRooms(plan,w,side,depth).some(x=>x.room.id===room.id))continue;
      const sign=side==='left'?-1:1;
      const pt=(d,t)=>[w.x1+ux*d-sign*uy*t,w.y1+uy*d+sign*ux*t],width=(depth/2+extra)/1000;
      bands.push([[pt(0,0),pt(len,0),pt(len,width),pt(0,width)]]);
    }
  }
  const shape=bands.length?clipping.difference(base,...bands):[base];
  return {area:shapeAreaM2(shape)*1e6,shape};
}

function battens(width,height,holes,f){
  if(!battenDepth(f)||f.batten==='metal')return [];
  const step=clamp(f.spacing||600,100,2000),items=[],face=Number(f.batten.split('x')[1]);
  for(const vertical of f.direction==='cross'?[true,false]:[f.direction!=='horizontal']){
    const span=vertical?width:height,run=vertical?height:width,count=Math.max(1,Math.ceil((span-face)/step));
    for(let i=0;i<=count;i++){
      const d=face/2+i*(span-face)/count;
      let ranges=[[0,run]];
      for(const h of holes){
        const x=vertical?h.x:Number(h.sill),y=vertical?Number(h.sill):h.x;
        const end=y+(vertical?h.height:h.width);
        if(d<=x||d>=x+(vertical?h.width:h.height))continue;
        ranges=ranges.flatMap(([l,r])=>y>=r||end<=l?[[l,r]]:[[l,y],[end,r]].filter(([a,b])=>b>a));
      }
      for(const [a,b] of ranges)items.push({vertical,shape:vertical?box(d-face/2,a,face,b-a):box(a,d-face/2,b-a,face),length:Math.ceil(b-a)});
    }
  }
  return items;
}

export function partitionLayers(project,metrics){
  const panels=[],lines=[],warnings=[],boards=[],work=[];
  const reserve=Math.max(1,Number(project.settings.internal.reserve)||1.1);
  const finish=project.services.internalFinish&&project.settings.internal.mode!=='legacy'&&project.settings.internal.assemblyVersion!==0;
  if(!project.services.partitions)return {panels,lines,warnings,boards,work,insulation:[]};
  const full=autoInsulate(project);
  for(const {plan,floor} of metrics.floorPlans){
    const configured=(plan.walls||[]).filter(w=>w.include!==false&&(w.faces||w.fill?.length||w.studStep));
    if(!configured.length&&!full)continue;
    const seen=new Set();
    partitionReinforcements(project,plan,floor,true,metrics.partitionFitContext,({local,s,frame,isSip,geometry,a,b})=>{
      seen.add(s.id);
      const auto=!isSip&&autoInsulate(project,local);
      if(!auto&&(!local||!configured.includes(local)))return;
      const w=local||{id:s.id,x1:a.x,y1:a.y,x2:b.x,y2:b.y};
      const depth=auto?frameDepth(s.frameProfile):Math.round(partitionDepth(plan,a,b)*1000);
      const outline=s.topProfile?.length?clipping.intersection(geometry,[[[0,0],[s.width,0],...s.topProfile.slice().reverse()]]):geometry;
      const area=shapeAreaM2(outline),key='layer-'+floor+'-'+w.id+'-'+s.id;
      const panel={id:s.id,wallId:w.id,floor,key,depth,area,width:s.width,height:s.height,openings:s.openings,faces:[],core:[],start:s.start,end:s.end};
      panels.push(panel);
      const reverse=(w.x2-w.x1)*(b.x-a.x)+(w.y2-w.y1)*(b.y-a.y)<0;
      const add=(catalogId,suffix,qty,group,name)=>{if(qty>0)lines.push({catalogId,key:key+'-'+suffix,qty,group:s.id+' · '+group,description:name,name,section:group==='Заполнение'?'sip':'internal'});};
      const fill=auto?fullDepthLayers(depth):w.fill;
      if(!isSip&&fill?.length){
        const cuts=frame.map(m=>boardFootprint(m)).filter(r=>r?.length>=3).map(r=>[r]);
        const free=cuts.length?clipping.difference(outline,...cuts):outline;
        const available=shapeAreaM2(free);
        const total=fill.reduce((n,l)=>n+Number(l.mm),0);
        if(total>depth)warnings.push(s.id+' · заполнение '+total+' мм при каркасе '+depth+' мм');
        let offset=-total/2;
        for(const [i,l] of fill.entries()){
          const mm=clamp(l.mm,1,500);
          const suffix='fill-'+i;
          const material=project.priceMat.find(m=>m.id===l.id);
          if(!material?.price)warnings.push(s.id+' · проверьте цену заполнения');
          const stockMm=auto?l.stockMm:mm;
          add(l.id,suffix,available*stockMm/1000*reserve,'Заполнение',(material?.name||'Заполнение')+' · слой '+(i+1)+' · '+mm+' мм');
          add('LAB-127',suffix+'-work',available,'Заполнение','Монтаж изоляции · слой '+(i+1));
          panel.core.push({shape:free,mm,offset:offset+mm/2,suffix,auto,stockMm,catalogId:l.id,area:available,index:i+1});offset+=mm;
        }
      }
      if(!finish)return;
      for(const side of sideNames){
        const f=w.faces?.[side];if(!f)continue;
        const sign=(side==='left'?-1:1)*(reverse?-1:1);
        const adjacent=sideRooms(plan,w,side,depth);
        const label=side==='left'?'А':'Б';
        const group='Сторона '+label+' · '+[...new Set(adjacent.map(x=>x.room.name))].join(', ');
        const prefix=key+'-'+side;
        const face={...f,sign,side,group,prefix,rooms:adjacent.map(x=>({id:x.room.id,length:x.hi-x.lo})),rails:battens(s.width,s.height,s.openings,f)};
        panel.faces.push(face);
        if(f.film&&f.film!=='none'){
          const foil=f.film==='foil',wind=f.film==='wind';
          add(foil?'MAT-SAUNA-FOIL':wind?'MAT-048':'MAT-112',side+'-film',foil?area*reserve:Math.ceil(area*reserve/70),group);
          add(wind?'LAB-026':'LAB-064',side+'-film-work',area,group);
          add('MAT-119',side+'-fix',Math.ceil(area/70),group);
          add(foil?'MAT-SAUNA-TAPE':'MAT-054',side+'-tape',Number(f.tape),group);
        }
        if(face.rails.length){
          const catalog=f.batten==='25x50'?'MAT-213':'MAT-102';
          for(const [i,item] of face.rails.entries())boards.push({id:prefix+'-'+i,material:'Обрешётка перегородок',profile:f.batten.replace('x','×'),length:item.length,cutLength:item.length+2*Number(project.settings.productionCutting.endAllowanceMm||0),surface:group,surfaceId:s.id,catalog});
          add(f.batten==='25x50'?'LAB-060':'LAB-128',side+'-rails-work',area*(f.direction==='cross'?2:1),group);
        }
        if(f.extra&&battenDepth(f)&&f.batten!=='metal'){
          add('MAT-100',side+'-extra',area*battenDepth(f)/1000*reserve,group,'Изоляция в обрешётке · '+battenDepth(f)+' мм');
          add('LAB-127',side+'-extra-work',area,group);
        }
        work.push({floor,id:prefix,group,wallArea:area,settings:{
          wallsFinish:f.finish==='timber'?'timber':f.finish==='none'?'none':'drywall',
          wallFrame:f.batten==='metal'?'metal':'direct',wallFinal:f.finish,
          drywallType:f.finish==='tile'?'moisture':f.board||'standard',drywallLayers:f.layers||1,
          wetZone:f.finish==='tile',tileCompletion:f.finish==='tile',waterproofWallShare:1,
          timberPaintCoats:0
        }});
      }
    });
    if(full)partitionSegments(plan).forEach((_,i)=>{
      const id='Э'+floor+'-ПГ'+(i+1);
      if(!seen.has(id))warnings.push(id+' · проверьте проёмы и границы. Автоматическое заполнение не рассчитано.');
    });
    for(const w of configured)if(!panels.some(panel=>panel.floor===floor&&panel.wallId===w.id))warnings.push('Этаж '+floor+' · '+w.id+' · проверьте границы перегородки и проёмы. Слои не рассчитаны.');
  }
  const insulation=insulationCuts(panels,project.settings.internal,reserve);
  const byKey=new Map(lines.map(l=>[l.key,l]));
  for(const stock of insulation){
    let billed=0;
    for(const panel of panels)for(const layer of panel.core){
      if(!layer.auto||layer.catalogId!==stock.catalogId||layer.stockMm!==stock.stockMm)continue;
      const line=byKey.get(panel.key+'-'+layer.suffix);
      if(line)billed+=Math.round(line.qty*1e6)/1e6;
    }
    // Only charge the remaining fraction, after the reserve already included per wall.
    const qty=Math.round((stock.volume-billed)*1e6)/1e6;
    if(qty>0)lines.push({catalogId:stock.catalogId,section:'sip',key:'insulation-stock-'+stock.stockMm,
      group:'Заполнение перегородок',name:'Утеплитель '+stock.stockMm+' мм · остаток до '+stock.ordered+' целых плит по раскрою',qty,stock:true});
    if(!stock.sheets.length&&stock.area>0)warnings.push('Проверьте раскрой утеплителя '+stock.stockMm+' мм. В смете только объём с запасом.');
  }
  return {panels,lines,warnings,boards,work,insulation};
}
