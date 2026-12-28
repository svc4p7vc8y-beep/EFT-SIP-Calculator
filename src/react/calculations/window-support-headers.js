import {houseContourPoints} from '../planner/geometry.js';
import {roofSupportMatchesSystem} from '../state/auto-roof-supports.js';
import {productionLevels} from './production-levels.js';

export const DEFAULT_WINDOW_SUPPORT_HEADER={enabled:true,bearingMm:150,profile:'50×150',boards:3};
// A locked board makes its entire three-board package a manual assembly.
function retainedSupports(items) {
  const identity=item=>`${item.headerFloor}:${item.headerOpeningId}`;
  const locked=new Set(items.filter(item=>item.autoWindowHeader && item.autoLocked).map(identity));
  return items.filter(item=>!item.autoWindowHeader || locked.has(identity(item)));
}

export function windowSupportHeaders(project,items=project.settings.productionCutting.roofSupports, calculatedAxes=null) {
  const config={...DEFAULT_WINDOW_SUPPORT_HEADER,...project.settings.productionCutting.windowSupportHeaders};
  const kept=retainedSupports(items);
  const ceiling=calculatedAxes?.some(m=>m.ceilingConnector);
  if((config.underPurlins===false&&!ceiling) || (!config.enabled && !calculatedAxes))return {items:kept,headers:[],issues:[]};
  const floor=Math.max(1,Number(project.meta.floors)||1),plan=floor>1?project.upperFloors?.[floor-2]:project.plan;
  if(!plan)return {items:kept,headers:[],issues:[]};
  const contour=houseContourPoints(plan),base=productionLevels(project,floor).bases[floor-1]||0;
  const material=project.priceMat.find(row=>{const dims=row.name.match(/(\d+)\s*[×xх*]\s*(\d+)/)?.slice(1).map(Number);return ['м3','м³'].includes(row.unit)&&dims&&((dims[0]===50&&dims[1]===150)||(dims[0]===150&&dims[1]===50));});
  const axes=project.settings.productionCutting.roofPlanLines;
  const axis=project.settings.roof.ridgeAxis||axes?.axis||'x';
  const virtual=calculatedAxes ?? (axes?.enabled?(axes.lines||[]).map(line=>({id:line.id,type:'purlin',x1:(axis==='y'?line.offset:line.start)*1000,y1:(axis==='y'?line.start:line.offset)*1000,x2:(axis==='y'?line.offset:line.end)*1000,y2:(axis==='y'?line.end:line.offset)*1000})):[]);
  const headers=[],issues=[];
  for(const [index,opening] of (plan.openings||[]).entries()){
    if(opening.subtractFromSip===false||opening.facadeId||(opening.type!=='window'&&!(ceiling&&opening.type==='door'))||opening.include===false||opening.outer===false)continue;
    if(kept.some(item=>item.autoWindowHeader&&item.headerOpeningId===opening.id&&Number(item.headerFloor)===floor))continue;
    const vertical=opening.orientation==='v',center=[Number(opening.x)*1000,Number(opening.y)*1000],width=Number(opening.width)*1000;
    const axis=vertical?1:0,fixed=1-axis,axisKey=axis?'y':'x',fixedKey=fixed?'y':'x';
    const boundary=contour.map((p,i)=>[p,contour[(i+1)%contour.length]]).find(([p,q])=>Math.abs(p[fixedKey]-q[fixedKey])<.001&&Math.abs(p[fixedKey]*1000-center[fixed])<=Number(plan.wallThickness)*1000+20&&center[axis]>=Math.min(p[axisKey],q[axisKey])*1000&&center[axis]<=Math.max(p[axisKey],q[axisKey])*1000);
    if(!boundary && (calculatedAxes || opening.outer!==true))continue;
    const label=opening.name || `${opening.type==='door'?'Дверь':'Окно'} ${index+1}`;
    const memberOverrides=project.settings.productionCutting.memberOverrides || {};
    if (calculatedAxes && Object.keys(memberOverrides).some(key =>
      key.startsWith('roof-opening-header:') && key.endsWith(`:${floor}:${opening.id}`))) continue;
    const candidates = calculatedAxes || [...kept,...virtual];
    const owners = candidates.filter(item => {
      if (!item.ceilingConnector && (opening.type==='door'||config.underPurlins===false))return false;
      if (item.autoWindowHeader || item.referenceOnly || !['purlin','beam'].includes(item.type) && item.trussRole!=='lowerChord') return false;
      const a=[Number(item.x1),Number(item.y1)], b=[Number(item.x2),Number(item.y2)];
      if (!calculatedAxes) return [a,b].some(point=>Math.abs(point[fixed]-center[fixed])<=Number(plan.wallThickness)*1000+15 && Math.abs(point[axis]-center[axis])<=width/2+25);
      // A shared roof can continue past the wall. Intersect the actual
      // segment with the wall instead of looking at its endpoints alone.
      const delta=b[fixed]-a[fixed];
      if (Math.abs(delta)<.01) return false;
      const t=(boundary[0][fixedKey]*1000-a[fixed])/delta;
      const clamped=Math.max(0,Math.min(1,t));
      const setback=Math.abs((t-clamped)*delta);
      const x=a[axis]+clamped*(b[axis]-a[axis]);
      return setback<=Number(plan.wallThickness)*1000+.01 && Math.abs(x-center[axis])<=width/2;
    });
    if(!owners.length)continue;
    const bearing=Number(config.bearingMm);
    if(!Number.isFinite(bearing)||bearing<=0){issues.push({openingId:opening.id,message:'Укажите длину опирания усиления над окном.'});continue;}
    const length=width+2*bearing,sill=Number(project.settings.productionCutting.openingSills?.[`${floor}:${opening.id}`]??(opening.sillHeight!=null&&opening.sillHeight!==''?Number(opening.sillHeight)*1000:opening.type==='door'?0:project.settings.productionCutting.windowSillMm??850)),height=Number(opening.height)*1000;
    if(!(width>0&&height>0&&Number.isFinite(sill)))continue;
    const ceilingOwners=owners.filter(item=>item.ceilingConnector).map(item=>item.id);
    if(ceilingOwners.length&&sill+height+150>Number(plan.wallHeight)*1000+.01){
      issues.push({openingId:opening.id,message:label+' — над проёмом не помещается перемычка высотой 150 мм. Согласуйте узел опирания.'});
      continue;
    }
    if (calculatedAxes) {
      const lo=center[axis]-length/2, hi=center[axis]+length/2;
      const endPoints=boundary.map(point=>point[axisKey]*1000);
      const conflict=(plan.openings||[]).some(other=>{
        if(other===opening || other.include===false || other.outer===false || other.subtractFromSip===false || other.orientation!==opening.orientation) return false;
        const x=Number(other[axisKey])*1000, half=Number(other.width)*500;
        return Math.abs(Number(other[fixedKey])*1000-center[fixed])<Number(plan.wallThickness)*1000+1 && x+half>lo+.01 && x-half<hi-.01;
      });
      if (conflict || lo<Math.min(...endPoints)-.01 || hi>Math.max(...endPoints)+.01 || Number(plan.wallThickness)*1000<150) {
        issues.push({openingId:opening.id,message:`${label} — пакет 3×50×150 мм с опиранием по ${bearing} мм не помещается. Проверьте соседние проёмы, расстояние до угла и толщину стены.`});
        continue;
      }
    }
    // SIP opening axes are laid out in whole millimetres.
    if (calculatedAxes) center[axis]=Math.round(center[axis]);
    let wallCenter=center[fixed];
    if(boundary){const [p,q]=boundary,sign=contour.reduce((sum,p,i)=>{const q=contour[(i+1)%contour.length];return sum+p.x*q.y-q.x*p.y;},0)<0?-1:1;const dx=q.x-p.x,dy=q.y-p.y,L=Math.hypot(dx,dy);const inward=[-dy/L*sign,dx/L*sign];wallCenter=(fixed===0?p.x:p.y)*1000+inward[fixed]*Number(plan.wallThickness)*500;}
    for(let board=0;board<3;board++){
      const a=[...center],b=[...center];a[axis]-=length/2;b[axis]+=length/2;a[fixed]=wallCenter+(board-1)*50;b[fixed]=wallCenter+(board-1)*50;
      const id=`window-support-header:${floor}:${opening.id}:${board+1}`;
      const saved=items.find(item=>item.autoWindowHeader && item.id===id);
      headers.push({id,type:'beam',name:`Усиление над проёмом «${label}» · доска ${board+1}/3`,profile:'50×150',x1:a[0],y1:a[1],z1:base+sill+height+75,x2:b[0],y2:b[1],z2:base+sill+height+75,autoWindowHeader:true,...(ceilingOwners.length?{ceilingOwners}:{}),headerFloor:floor,headerOpeningId:opening.id,headerBearingMm:bearing,headerOwners:[...new Set(owners.map(item=>item.id))],nodeRef:`Пакет 3 × 50×150; опирание по ${bearing} мм — данные EFT; прочность и соединения проверить по рабочему проекту`,estimateEnabled:saved?.estimateEnabled!==false,estimateCatalogId:saved?.estimateCatalogId||material?.id||'',startSupport:'',endSupport:'',foundationRef:''});
    }
    if(!material)issues.push({openingId:opening.id,message:'Для усиления 3 × 50×150 не найдена доска соответствующего сечения в прайсе.'});
    if(Number(plan.wallThickness)*1000<150)issues.push({openingId:opening.id,message:'Пакет усиления имеет толщину 150 мм: согласуйте его размещение в более тонкой стене.'});
  }
  if(!calculatedAxes && kept.length+headers.length>200)issues.push({message:'Превышен лимит 200 деталей опор. Удалите лишние опоры и обновите усиления.'});
  return {items:[...kept,...headers],headers,issues};
}

// Derived for each calculation, never appended to the saved plan. A stored
// header (including a locked edit) owns its opening and must not be billed twice.
export function calculatedWindowHeaders(project, roof, ceilingAxes=[]) {
  const settings=project.settings.productionCutting;
  const saved=settings.roofSupports || [];
  const keep=retainedSupports(saved);
  const empty={headers:[],issues:[]};
  if (!project.services.roof || !project.services.sipWalls || (settings.windowSupportHeaders?.underPurlins===false&&!ceilingAxes.length))
    return empty;
  const frame=roof.layeredFrame;
  const axes=[...(frame?.members||[]), ...(frame?.bridgeItems||[])]
    .filter(m=>m.role==='purlin')
    .map(m=>({id:m.planLineId||m.id,type:'purlin',x1:m.a[0],y1:m.a[1],x2:m.b[0],y2:m.b[1]}));
  for (const m of keep) {
    if (m.autoWindowHeader || m.referenceOnly || m.facadeId || m.frameWallId || !roofSupportMatchesSystem(m,roof.rafterStructure?.system)) continue;
    if (m.type==='purlin' || m.trussRole==='lowerChord' || (settings.windowSupportHeaders?.enabled && m.type==='beam')) axes.push(m);
  }
  axes.push(...ceilingAxes);
  if (!axes.length) return empty;
  const {headers,issues}=windowSupportHeaders(project,saved,axes);
  return {headers,issues};
}

export function effectiveRoofSupports(saved, windowHeaders) {
  if (!windowHeaders) return saved;
  return [...retainedSupports(saved), ...windowHeaders.headers];
}
