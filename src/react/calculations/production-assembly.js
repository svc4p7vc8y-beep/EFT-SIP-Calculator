import { foundationBlock } from './foundation-block.js';
import {addPortalToAssembly} from './opening-portal.js';
import {repeatedWarmBattenIds} from './roof-batten-source.js';
import {applyLathOverhang} from './roof-lath-overhang.js';
import {bindingRuns,bindingPlanRows,fitRectangularBindingRows} from './binding-rows.js';
import {foundationAxisContour} from './foundation-reference.js';
import {bindingWallAlignment,bindingFloorAlignment,bindingPackageWidthMm} from './foundation-reference.js';
import {applyBearingTrusses} from './bearing-truss.js';
import {platformRafterBearings} from './platform-rafter-bearings.js';
import { hasSeparateOverhangs } from './roof-overhangs.js';
import { planSupportMaterials, supportBoardCount, supportBoardProfile } from './plan-support-materials.js';
import { houseContourPoints, roomPoints } from '../planner/geometry.js';
import { bearingEdges } from './bearing-walls.js';
import { roofDrawingData } from './roof-drawings.js';
import {roofGeometrySignature} from './roof-detailing.js';
import { sourceIdentity } from '../state/production-identities.js';
import { rafterEndOutline,fitGableEnds,placeLayeredRidges } from './rafter-end-cuts.js';
import { roofAxonometricLines } from './roof-drawings.js';
import { isAxisAlignedRectangleContour } from './roof-contour.js';
import {roofProject,roofAt} from './roof-project.js';
import {roofFabrication,planIntersection} from './roof-fabrication.js';
import {additionDecks} from './addition-floors.js';
import {platformAssembly} from './platform-assembly.js';
import { mauerlatProfile, mauerlatWallRuns, ceilingTopElevation, structuralFlatRoofRise } from './roof-wall-plate.js';
import { gluedRidgeLayout } from './roof-glued-ridge.js';
import { roofSupportMatchesSystem } from '../state/auto-roof-supports.js';
import { hangingRiegelEnabled, hangingRiegelMembers } from './hanging-riegel.js';
import { layeredFrameLayout } from './layered-frame.js';
import { roofLathRows } from './roof-lathing.js';
import { flatRoofFrame } from './flat-roof-frame.js';

export const ASSEMBLY_TYPES={purlin:'Прогон',post:'Стойка опоры',beam:'Несущая балка',rafter:'Дополнительное стропило',brace:'Подкос',tie:'Затяжка',sleeper:'Лежень',sprengel:'Шпренгель',foundation:'Опора фундамента'};
export const productionMark=id=>id&&typeof id==='object'?(id.displayMark||productionMark(id.id)):String(id).replace(/-P(\d+)/g,'-П$1').replace(/-upperFirst/g,'-ВЕРХ-1').replace(/-upperSecond/g,'-ВЕРХ-2').replace(/-lowerFirst/g,'-НИЗ-1').replace(/-lowerSecond/g,'-НИЗ-2').replace(/-inner/g,'-ВНУТР').replace(/-С(\d+)-(left|right)-[\d.]+$/,(_,index,side)=>`-СТП${index}-${side==='left'?'Л':'П'}`);
export const productionFamily=family=>({'pps':'ППС','mineral-wool':'Минвата','csp-pps':'ЦСП / ППС'}[family]||family);
const mm=value=>Math.round(Number(value)*1000);
export function buildBinding(project,calculation,settings,members,issues){
  const axes=[];
  issues.push(...(calculation.foundation?.bindingIssues||[]));
  if(project.services.foundation){for(const [index,line] of [...(calculation.foundation?.bindingLines||project.plan.bindingLines||[]),...(calculation.foundation?.platformBindingLines||[])].filter(l=>l.include!==false).entries()){
    const a=[mm(line.x1),mm(line.y1)],b=[mm(line.x2),mm(line.y2)],length=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1]));
    if(!length)continue;const profile=calculation.foundation?.bindingProfile||'50×150',layers=calculation.foundation?.bindingLayers||3;
    axes.push({id:`ОБ-${index+1}`,a,b,length,profile,layers,group:line.group||'house',platformId:line.platformId,auto:line.auto});

  }}
  let axisContour=[];
  if(['wallAxes','floorEdges'].includes(project.settings.piles.layoutReference))try{axisContour=foundationAxisContour(project.plan,project.settings.piles.layoutReference==='floorEdges'?bindingPackageWidthMm(project.settings.piles):project.settings.sip.wallThickness).map(p=>[mm(p.x),mm(p.y)]);}catch(error){issues.push(error.message);}
  const packages=calculation.foundation?.bindingType==='boards'&&['screw','reinforcedConcrete'].includes(calculation.foundation?.foundationType);
  const binding=packages?bindingRuns(axes,{fitAxes:axisContour.length>0}):axes;
  for(const [i,line] of binding.entries()){
    if(!packages&&axisContour.length&&line.group!=='platform')line.fabricationRows=fitRectangularBindingRows(binding,i,axisContour);
    if(line.shortNode)issues.push(line.id+' · между узлами нет места для пакета, проверьте опоры.');
    for(const [j,row]of bindingPlanRows(line).entries()){const length=line.fabricationRows?Math.ceil(Math.hypot(row.b[0]-row.a[0],row.b[1]-row.a[1])):line.length;members.push({id:`${line.id}-${j+1}`,bindingId:line.id,ply:j,a:row.a,b:row.b,material:line.layers===1?'Брус обвязки':'Доска пакета обвязки',profile:line.profile,length,cutLength:length+2*Number(settings.endAllowanceMm||0),surface:'Обвязка',source:line.fabricationRows?'Обвязка: геометрия торцевого стыка пакетов':'Линии обвязки плана',panels:[],processing:'Стыки на опорах и соединения по рабочему проекту'});}
  }
  return binding;
}
const finite=value=>value!=='' && value!=null && Number.isFinite(Number(value));
const pointDistance=(p,a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
};

export function gableFrameMembers(surface,settings) {
  const ring=surface.geometry[0]?.[0]||[],members=[];
  const add=(a,b,name)=>{const length=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));if(length<1)return;
    members.push({id:`${surface.id}-К${members.length+1}`,a,b,material:name,profile:settings.gableFrameProfile,
      length,cutLength:length+2*Number(settings.endAllowanceMm||0),source:name==='Стойка фронтона под прогоном'?'Совмещено с прогоном; опирание и несущая способность по проекту':'Каркас фронтона',surface:surface.name,surfaceId:surface.id,panels:[],role:'frame',processing:'Углы торцов и узлы по проекту'});};
  for(let i=0;i<ring.length-1;i++)add(ring[i],ring[i+1],'Обвязка фронтона');
  const anchors=[...new Set(ring.map(p=>p[0]))].sort((a,b)=>a-b),positions=new Set([...anchors,...(surface.gableSupportColumns||[])]);
  for(let i=0;i<anchors.length-1;i++){const count=Math.ceil((anchors[i+1]-anchors[i])/settings.frameStepMm);for(let j=1;j<count;j++)positions.add(anchors[i]+(anchors[i+1]-anchors[i])*j/count);}
  for(const x of [...positions].sort((a,b)=>a-b)){
    if(ring.some((a,i)=>i<ring.length-1&&Math.abs(a[0]-x)<.01&&Math.abs(ring[i+1][0]-x)<.01))continue;
    const levels=[];
    for(let i=0;i<ring.length-1;i++){const a=ring[i],b=ring[i+1];if(Math.abs(a[0]-b[0])>.001 && x>=Math.min(a[0],b[0])-.001&&x<=Math.max(a[0],b[0])+.001)levels.push({y:a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]),slope:(b[1]-a[1])/(b[0]-a[0])});}
    if(levels.length){levels.sort((a,b)=>a.y-b.y);const boardThickness=Number(settings.gableFrameProfile.split('×')[0]),top=levels.at(-1);
      const a=[x,levels[0].y+boardThickness],b=[x,top.y-boardThickness*Math.hypot(1,top.slope)];
      if(b[1]>a[1])add(a,b,(surface.gableSupportColumns||[]).some(position=>Math.abs(position-x)<1)?'Стойка фронтона под прогоном':'Стойка фронтона');}
  }
  return members;
}

// Project positions only. No loads, member capacity or foundation bearing are inferred.
export function calculateAssemblyPlan(project,calculation,settings) {
  const roof=calculation.roof||{},g=roof.geometry||{};
  const plans=calculation.metrics?.floorPlans?.map(item=>item.plan)||[project.plan];
  const floors=plans.map((plan,index)=>({floor:index+1,contour:houseContourPoints(plan).map(p=>[mm(p.x),mm(p.y)]),bearing:bearingEdges(plan).map(e=>({a:[mm(e.a.x),mm(e.a.y)],b:[mm(e.b.x),mm(e.b.y)],profile:e.profile})),
    openings:(plan.openings||[]).filter(o=>o.include!==false).map((o,i)=>({name:`${o.type==='window'?'Окно':'Дверь'} ${i+1}`,x:mm(o.x),y:mm(o.y),width:mm(o.width),orientation:o.orientation,type:o.type})),
    rooms:(plan.rooms||[]).filter(r=>r.include!==false).map((r,i)=>({name:r.name||`Комната ${i+1}`,bearing:r.bearing===true,points:roomPoints(r).map(p=>[mm(p.x),mm(p.y)])}))}));
  const contour=floors.at(-1).contour,axis=roof.ridgeAxis||'x';
  const xs=contour.map(p=>p[0]),ys=contour.map(p=>p[1]);
  const bounds={x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
  const axisLength=axis==='x'?bounds.width:bounds.height,span=axis==='x'?bounds.height:bounds.width;
  const eave=Math.max(0,mm(g.roofSpan||span/1000)-span)/2,gable=Math.max(0,mm(g.roofLength||axisLength/1000)-axisLength)/2;
  const at=(along,across)=>axis==='x'?[bounds.x+along,bounds.y+across]:[bounds.x+across,bounds.y+along];
  const rafters=[],members=[],issues=[];
  const binding=buildBinding(project,calculation,settings,members,issues);
  const simple=['gable','flat','tiered'].includes(roof.mainRoofShape);
  const rectangular=!roof.footprint?.included.length&&isAxisAlignedRectangleContour(contour);
  const frame=roof.rafterStructure||{};
  const mainColdArea=roof.mainColdSlopeArea??roof.coldSlopeArea;
  const count=Number(frame.pairCount)||0;
  if(project.services.roof && mainColdArea>0 && simple && rectangular && frame.system!=='truss' && count<=500){
    const runs=roof.mainRoofShape==='flat'?[{a:-eave,b:span+eave,length:g.slopeLength,name:'Односкатная'}]:roof.mainRoofShape==='tiered'?
      [{a:-eave,b:mm(g.upperSpan)+mm(g.jointOverhang||0),length:g.upperSlopeLength,name:'Верхний уровень',level:'upper'}, {a:mm(g.upperSpan),b:span+eave,length:g.lowerSlopeLength,name:'Нижний уровень',level:'lower'}]:
      [{a:-eave,b:span/2,length:g.slopeLength,name:'Первый скат'},{a:span+eave,b:span/2,length:g.slopeLength,name:'Второй скат'}];
    const upperFirst=project.settings.roof?.tiered?.upperSide!=='second';
    const warmLevel=project.settings.roof?.tiered?.warmLevel||'upper';
    let index=0;
    for(let i=0;i<count;i++)for(const run of runs){
      if(roof.mainRoofShape==='tiered' && roof.warmSlopeArea>0 && (warmLevel==='both'||warmLevel===run.level))continue;
      const a=roof.mainRoofShape==='tiered'&&!upperFirst?span-run.a:run.a,b=roof.mainRoofShape==='tiered'&&!upperFirst?span-run.b:run.b;
      const along=frame.positions?.[i]??(count>1?axisLength*i/(count-1):axisLength/2);
      const id=`КР-СТ${++index}`,length=roof.mainRoofShape==='gable'&&settings.rafterGeometry!=='estimate'
        ?Math.ceil(Math.hypot(span/2,mm(project.settings.roof.ridgeHeight))*(span/2+eave)/(span/2||1)):mm(run.length);
      const item={id,a:at(along,a),b:at(along,b),length,name:run.name,profile:String(frame.section||'').replace('x','×')};
      rafters.push(item);
      members.push({id,material:'Стропило',profile:item.profile,length,cutLength:length+2*Number(settings.endAllowanceMm||0),source:'Геометрия кровли',surface:'Кровля',panels:[],processing:'Углы и опорные врубки по рабочему узлу'});
    }
  } else if(project.services.roof && mainColdArea>0)issues.push('Стропила сложной кровли или фермы: внесите детали по рабочему проекту.');
  const roofTimbers=[];
  const addRoofMember=(id,material,profile,length,a,b)=>{members.push({id,material,profile,length,cutLength:length+2*Number(settings.endAllowanceMm||0),source:'Геометрия кровли',surface:'Кровля',panels:[],processing:'Соединение длинных элементов и опорные узлы по проекту'});if(a&&b)roofTimbers.push({id,material,profile,length,a,b});};
  if(project.services.roof && roof.mauerlatLength>0){
    const plate=mauerlatProfile(project.settings.roof),layout=mauerlatWallRuns(project,{...project.settings.roof,shape:roof.mainRoofShape},axis,roof.terraceRoofs);
    const elevation=ceilingTopElevation(project,calculation,floors.length);
    if(layout.issue)issues.push(layout.issue);
    if(!elevation.hasCeiling)issues.push('Мауэрлат: верх потолка отсутствует в расчёте; показана опора на верх стены. Проверьте рабочий узел.');
    layout.runs.forEach(([a,b],i)=>{
      const id=`КР-М${i+1}`,length=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));
      addRoofMember(id,'Мауэрлат',plate.profile,length,a,b);
      const riseA=structuralFlatRoofRise(project,calculation,bounds,a),riseB=structuralFlatRoofRise(project,calculation,bounds,b);
      const slope=riseB-riseA,run=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
      Object.assign(roofTimbers.at(-1),{name:'Мауэрлат',flat:true,normal:[0,0,1],worldA:[...a,elevation.topZ+riseA+plate.heightMm/2],worldB:[...b,elevation.topZ+riseB+plate.heightMm/2],plateTopZ:elevation.topZ+riseA+plate.heightMm,plateTopA:elevation.topZ+riseA+plate.heightMm,plateTopB:elevation.topZ+riseB+plate.heightMm,slope:slope/run});
    });
  }
  const gluedRidge=gluedRidgeLayout(project,false,calculation.roof.terraceRoofs);
  if(project.services.roof && roof.layeredRidgeLength>0 && (roof.mainRoofShape!=='gable'||!rectangular))for(let i=1;i<=2;i++)addRoofMember(`КР-КН${i}`,'Коньковая доска · ряд','100×50',mm(roof.layeredRidgeLength));
  else if(project.services.roof && roof.layeredRidgeLength>0){
    const cuts=roof.mainRoofShape==='gable'&&rectangular?gluedRidge.main.map(([a,b])=>[mm(a),mm(b)]):[];
    const remaining=[];let cursor=-gable;
    for(const [a,b] of cuts){if(a-cursor>1)remaining.push([cursor,a]);cursor=Math.max(cursor,b);}
    if(axisLength+gable-cursor>1)remaining.push([cursor,axisLength+gable]);
    for(let i=1;i<=2;i++)for(const [index,[a,b]] of remaining.entries())addRoofMember(`КР-КН${i}-${index+1}`,'Коньковая доска · ряд','100×50',b-a,...(roof.mainRoofShape==='gable'&&rectangular?[at(a,span/2),at(b,span/2)]:[]));
  }
  const laths=[],counterLaths=[];
  if(project.services.roof&&roof.includeCovering&&rafters.length){
    for(const name of [...new Set(rafters.map(r=>r.name))]){
      const run=rafters.filter(r=>r.name===name),sample=run[0];
      const alongIndex=axis==='x'?0:1,acrossIndex=1-alongIndex;
      const anchors=[...new Set(run.map(r=>r.a[alongIndex]-(axis==='x'?bounds.x:bounds.y)))].sort((a,b)=>a-b);
      const sideOverhang=['gable','flat'].includes(roof.mainRoofShape)?Math.max(0,mm(roof.gableOverhang||0)):0;
      const spans=[],finish=Math.max(anchors.at(-1),axisLength+sideOverhang),maxStock=settings.stockLengthMm-2*Number(settings.endAllowanceMm||0);let start=Math.min(anchors[0],-sideOverhang);
      while(start<finish-.1){
        if(finish-start<=maxStock&&anchors.some(x=>x>=start-.1&&x<=finish+.1)){spans.push([start,finish]);break;}
        const choices=anchors.filter(x=>x>start+.1&&x-start<=maxStock),end=choices.at(-1);
        if(end==null){issues.push(`${name}: нет стропильной опоры для стыка обрешётки в пределах заготовки ${settings.stockLengthMm} мм.`);break;}
        spans.push([start,end]);start=end;
      }
      for(const slopeY of roofLathRows(sample.length,mm(roof.lathStep||.35),100,project.settings.roof.covering))for(const [from,to]of spans){const t=slopeY/sample.length,across=sample.a[acrossIndex]+(sample.b[acrossIndex]-sample.a[acrossIndex])*t-(axis==='x'?bounds.y:bounds.x),a=at(from,across),b=at(to,across),id=`КР-ОБ${laths.length+1}`,length=Math.round(to-from);
        const item={id,a,b,length,profile:'25×100',name,slopeY:Math.round(slopeY)};laths.push(item);members.push({...item,material:'Обрешётка',cutLength:length+2*Number(settings.endAllowanceMm||0),source:project.settings.roof.covering==='slate'?'Шифер · сплошной участок у карниза 700 мм, далее проектный шаг':'Три сплошные доски у каждого края ската; остальные с проектным шагом',surface:'Кровля',panels:[],processing:'Стыки на стропилах; крепление по рабочему узлу'});
      }
    }
    if(/^\d+×\d+$/.test(settings.counterLathProfile)&&settings.counterLathProfile.split('×').every(v=>Number(v)>0))for(const r of rafters){const item={...r,id:`КР-КО${counterLaths.length+1}`,profile:settings.counterLathProfile};counterLaths.push(item);members.push({...item,material:'Контробрешётка',cutLength:r.length+2*Number(settings.endAllowanceMm||0),source:'Проектное сечение',surface:'Кровля',panels:[],processing:'Вентиляционный зазор и крепление по проекту'});}
    else issues.push('Контробрешётка: укажите проектное сечение в исходных данных раскроя. Материалы не добавлены автоматически.');
  }
  const supports=[],ids=new Set();
  const supportItems=planSupportMaterials(project,settings.roofSupports);
  for(const truss of settings.roofSupports.filter(m=>m.bearingTruss))if(!supportItems.some(m=>m.bearingTrussId===truss.id))issues.push(`${truss.name||'Ферма-прогон'}: проверьте положительное сечение, высоту между поясами и длину заготовки; детали фермы не сформированы.`);
  for(const [i,item] of supportItems.entries()){
    if(!roofSupportMatchesSystem(item,frame.system))continue;
    const mark=`ОП-${i+1}`;
    if(ids.has(item.id)){issues.push(`${mark}: повторяется идентификатор опоры.`);continue;}ids.add(item.id);
    if(!['x1','y1','z1','x2','y2','z2'].every(key=>finite(item[key])&&Math.abs(Number(item[key]))<=100000)){
      issues.push(`${mark}: заполните координаты и отметки высоты в мм.`);continue;
    }
    const a=[Number(item.x1),Number(item.y1),Number(item.z1)],b=[Number(item.x2),Number(item.y2),Number(item.z2)];
    const length=Math.ceil(Math.hypot(...a.map((value,j)=>b[j]-value)));
    if(item.type!=='foundation' && (!length || !/^\d+(?:[×хx]\d+)+$/.test(item.profile) || item.profile.split(/[×хx]/).some(value=>!(Number(value)>0)))){issues.push(`${mark}: задайте длину геометрией и положительное сечение в формате 100×150.`);continue;}
    if(item.type==='post' && (Math.hypot(a[0]-b[0],a[1]-b[1])>.01 || b[2]<=a[2])){issues.push(`${mark}: вертикальная стойка должна иметь одинаковые X/Y сверху и снизу, отметка верха — выше низа.`);continue;}
    const support={...item,...(item.autoWindowHeader?{estimateIds:[`production-support-${item.id}`],visualName:item.name,visualNote:'Предварительное усиление. Несущая способность не проверена.'}:{}),...(item.hasStableSourceId===false?{}:sourceIdentity('roof-support',item.id)),mark,a,b,length,name:item.name||`${ASSEMBLY_TYPES[item.type]} ${i+1}`};
    supports.push(support);
    if(item.type!=='foundation'&&!item.referenceOnly){
      if(!item.nodeRef.trim())issues.push(`${mark}: укажите рабочий узел.`);
      const count=supportBoardCount(item);
      for(let board=0;board<count;board++)members.push({supportId:item.id,id:count>1?`${mark}-Д${board+1}`:mark,...(item.hasStableSourceId===false?{}:sourceIdentity('roof-support',count>1?`${item.id}:board:${board+1}`:item.id)),material:item.houseFrameMaterial?`${item.houseFrameMaterial.familyLabel} · материал основного каркаса`:ASSEMBLY_TYPES[item.type],profile:supportBoardProfile(item).replace(/[xх]/g,'×'),length,cutLength:length+2*Number(settings.endAllowanceMm||0),source:item.houseFrameMaterial?'Фасад · материал основного каркаса, проектное сечение':item.facadeId?(item.packagePricing==='package'?'Фасад · готовый пакет':`Фасад · доска ${board+1} из ${count}`):'Проектная опора',surface:support.name,panels:[],nodeRef:item.nodeRef,processing:'По рабочему узлу'});
    }
  }
  const byId=new Map(supports.map(s=>[s.id,s]));
  for(const post of supports.filter(s=>s.type==='post'&&s.upperSupport)){
    const upper=byId.get(post.upperSupport);
    if(!upper||upper.referenceOnly||!['purlin','beam'].includes(upper.type)){issues.push(`${post.mark}: верхний прогон не найден или не является несущим элементом.`);continue;}
    const dx=upper.b[0]-upper.a[0],dy=upper.b[1]-upper.a[1],t=Math.max(0,Math.min(1,((post.b[0]-upper.a[0])*dx+(post.b[1]-upper.a[1])*dy)/(dx*dx+dy*dy||1)));
    const offset=post.upperBearing==='underside'?(Number(upper.profile.split(/[×xх]/)[1])||0)/2:0,a=upper.a.map((v,i)=>i===2?v-offset:v),b=upper.b.map((v,i)=>i===2?v-offset:v),z=a[2]+t*(b[2]-a[2]);
    const allowance=post.upperBearing==='underside'?Math.max(50,((Number(upper.profile.split(/[×xх]/)[0])||0)+Math.max(...post.profile.split(/[×xх]/).map(Number)))/2+5):50;
    if(pointDistance(post.b,a,b)>allowance||Math.abs(post.b[2]-z)>(post.upperBearing==='underside'?5:50)){issues.push(`${post.mark}: верх стойки не совпадает с ${upper.mark}.`);upper.connectionValid=false;}
  }
  const pathCache=new Map();
  const trace=(id,visited=new Set())=>{
    const item=byId.get(id);
    if(!item)return {complete:false,text:'опора не задана'};
    if(item.referenceOnly)return {complete:false,text:`${item.mark}: справочная линия, не несущая опора`};
    if(visited.has(id))return {complete:false,text:`${item.mark}: цикл опор`};
    if(pathCache.has(id))return pathCache.get(id);
    if(item.type==='foundation')return {complete:!!item.foundationRef.trim(),text:`${item.mark} ${item.foundationRef||'фундамент не указан'}`};
    const next=new Set([...visited,id]);
    const refs=item.type==='post'?[item.startSupport]:[item.startSupport,item.endSupport,...supports.filter(s=>s.type==='post'&&s.upperSupport===item.id&&!s.referenceOnly).map(s=>s.id)];
    const paths=refs.map(ref=>trace(ref,next));
    const path={complete:item.connectionValid!==false && paths.every(p=>p.complete),text:`${item.mark} → ${paths.map(p=>p.text.slice(0,1000)).join(' / ')}`.slice(0,2200)};
    pathCache.set(id,path);return path;
  };
  for(const item of supports){
    const refs=item.type==='foundation'?[]:item.type==='post'?[[item.startSupport,item.a]]:[[item.startSupport,item.a],[item.endSupport,item.b]];
    for(const [id,p] of refs){const target=byId.get(id);if(target){
      const dx=target.b[0]-target.a[0],dy=target.b[1]-target.a[1];
      const t=Math.max(0,Math.min(1,((p[0]-target.a[0])*dx+(p[1]-target.a[1])*dy)/(dx*dx+dy*dy||1)));
      const z=target.type==='post'?Math.max(target.a[2],target.b[2]):target.a[2]+t*(target.b[2]-target.a[2]);
      const facadeJoint=item.facadeId&&item.facadeId===target.facadeId&&item.nodeRef?.trim();
      if(pointDistance(p,target.a,target.b)>50 || !facadeJoint&&Math.abs(p[2]-z)>50){item.connectionValid=false;issues.push(`${item.mark}: опирание на ${target.mark} не совпадает в плане или по высоте (расстояние более 50 мм).`);}
    }}
  }
  const checkedHeaders=new Set();
  for(const item of supports){
    item.loadPath=trace(item.id);
    if(item.referenceOnly||item.loadPath.complete)continue;
    if(item.ceilingOwners?.length){
      item.loadPath.text='Предварительная перемычка · опирание и передача нагрузки до фундамента не подтверждены';
      if(checkedHeaders.has(item.headerOpeningId))continue;
      checkedHeaders.add(item.headerOpeningId);
      issues.push(item.name.split(' · доска')[0]+' · '+item.ceilingOwners.join(', ')+'. Согласуйте сечение, крепёж, опирание на стойки и передачу нагрузки до фундамента.');
    }else issues.push(`${item.mark}: путь нагрузки до фундамента не заполнен, содержит цикл или несовпадающее опирание.`);
  }
  const roofOutline=rectangular?[at(-gable,-eave),at(axisLength+gable,-eave),at(axisLength+gable,span+eave),at(-gable,span+eave)]:contour;
  const assembly={insideSlab:calculation.foundation?.insideSlab,slab:calculation.foundation?.slab,floors,bounds,axis,roofOutline,ridge:roof.mainRoofShape==='gable'?[at(0,span/2),at(axisLength,span/2)]:[],rafters,roofTimbers,laths,counterLaths,supports,members,issues,binding,foundationType:project.settings.piles?.pileType||'screw',blockDimensions:project.settings.piles?.blockDimensions,blocksPerSupport:foundationBlock(project.settings.piles).rows,housePileAxes:(calculation.foundation?.points||[]).filter(p=>p.source!=='platform').map(p=>[mm(p.x),mm(p.y)]),piles:(calculation.foundation?.points||[]).map(p=>[mm(p.x),mm(p.y)])};
  assembly.roofDrawing=roofDrawingData(assembly,roof,project.settings.roof,settings.rafterGeometry);
  if(settings.rafterEndCuts)for(const line of roofAxonometricLines(assembly)){
    const cut=rafterEndOutline(line.a,line.b,Number(line.profile.split(/[×xх]/)[1])),member=members.find(m=>m.id===line.id);
    if(cut&&member){member.cutLength=cut.blankLength+2*Number(settings.endAllowanceMm||0);member.processing='Верхний торец вертикальный; нижний перпендикулярен стропилу. Опорные врубки и крепёж по рабочему узлу.';member.endCutOutline=cut.outline;}
  }
  issues.push(...assembly.roofDrawing.warnings);
  assembly.roofShape=roof.mainRoofShape;
  assembly.roofGeometry=g;
  assembly.roofModel=roofProject(project,calculation,assembly);
  if(!settings.roofDesign?.enabled && roof.mainRoofShape!=='hip'){
    const plates=assembly.roofTimbers.filter(item=>item.name==='Мауэрлат');
    let unresolved=0;
    for(const rafter of assembly.rafters){
      const face=assembly.roofModel.faces.find(face=>face.group==='main'&&face.name===rafter.name)||assembly.roofModel.faces.find(face=>face.group==='main'&&roofAt({faces:[face]},...rafter.a).length);
      if(!face){rafter.bearingStatus='unresolved';unresolved++;continue;}
      const taperedFrame=roof.mainRoofShape==='flat'&&roof.flatSlopeMode==='tapered'&&project.settings.roof.type==='cold';
      rafter.worldA=[...rafter.a,roofAt({faces:[face]},...rafter.a)[0]?.z??assembly.roofModel.roofBase];
      rafter.worldB=[...rafter.b,roofAt({faces:[face]},...rafter.b)[0]?.z??assembly.roofModel.roofBase];
      rafter.normal=face.normal;
      if(taperedFrame){
        const run=Math.hypot(rafter.worldB[0]-rafter.worldA[0],rafter.worldB[1]-rafter.worldA[1]);
        rafter.bearingStatus='upper-chord';
        rafter.lowerChordJoinAngleDeg=Math.atan2(Math.abs(rafter.worldB[2]-rafter.worldA[2]),run)*180/Math.PI;
        rafter.lowerChordJoinEnd=rafter.worldA[2]<=rafter.worldB[2]?'A':'B';
        const member=members.find(item=>item.id===rafter.id);
        if(member)member.processing=`Нижний конец ${rafter.lowerChordJoinEnd}: косой запил к нижнему поясу, угол ${rafter.lowerChordJoinAngleDeg.toFixed(2)}°. Узел и крепёж — по рабочему проекту.`;
        continue;
      }
      const depth=Number(rafter.profile.split(/[×xх]/)[1])||0;
      const candidates=plates.flatMap(plate=>{
        const hit=planIntersection(rafter.worldA,rafter.worldB,plate.worldA,plate.worldB);
        if(!hit)return [];
        const centerZ=rafter.worldA[2]+(rafter.worldB[2]-rafter.worldA[2])*hit.t;
        const normalZ=rafter.normal[2];
        const plateTop=plate.plateTopA+(plate.plateTopB-plate.plateTopA)*hit.u;
        const notchMm=plateTop-centerZ+depth*normalZ/2;
        return notchMm>=-5&&notchMm/normalZ<=50?[{plate,point:[rafter.worldA[0]+(rafter.worldB[0]-rafter.worldA[0])*hit.t,rafter.worldA[1]+(rafter.worldB[1]-rafter.worldA[1])*hit.t,plateTop],notchMm:Math.max(0,notchMm/normalZ)}]:[];
      });
      if(candidates.length){const bearing=candidates[0];Object.assign(rafter,{bearingStatus:'geometry-only',bearingMauerlatId:bearing.plate.id,bearingPoint:bearing.point,bearingNotchMm:bearing.notchMm});}
      else {rafter.bearingStatus='unresolved';unresolved++;}
    }
    if(unresolved)issues.push(`Опирание на мауэрлат не подтверждено для ${unresolved} стропил: нет пересечения, есть зазор или врезка превышает 50 мм.`);
  }
  const roofSourceKey=roofGeometrySignature(assembly.roofModel);
  for(const item of supports)if(item.roofJunctionSketch)item.staleRoofSketch=item.roofSourceKey!==roofSourceKey||project.settings.roof.type!=='cold';
  for(const item of settings.roofSupports)if(item.roofSourceKey&&item.roofSourceKey!==roofSourceKey)issues.push(`${item.name||item.id}: кровля изменилась после авторасстановки. Проверьте координаты, опирание и повторите расстановку; ручная правка сохранена.`);
  const fullyWarmMain=project.settings.roof.type==='sip'||project.settings.roof.type==='combo'&&Number(project.settings.roof.warmPercent)>=100;
  const plainSipGable=project.services.roof&&fullyWarmMain&&roof.mainRoofShape==='gable'&&rectangular&&!settings.roofDesign.manualFaces?.length&&(settings.roofDesign.baseZ===''||settings.roofDesign.baseZ==null);
  const automaticColdHip=project.services.roof&&roof.mainRoofShape==='hip'&&project.settings.roof.type==='cold'&&!settings.roofDesign.enabled&&!settings.roofDesign.manualFaces?.length;
  const automaticSipHip=project.services.roof&&roof.mainRoofShape==='hip'&&fullyWarmMain&&!settings.roofDesign.enabled&&!settings.roofDesign.manualFaces?.length;
  const automaticSipFlat=project.services.roof&&roof.mainRoofShape==='flat'&&fullyWarmMain&&!settings.roofDesign.enabled&&!settings.roofDesign.manualFaces?.length;
  const automaticColdContour=project.services.roof&&(!rectangular||hasSeparateOverhangs(project.settings.roof))&&['flat','tiered','gable'].includes(roof.mainRoofShape)&&project.settings.roof.type==='cold'&&!settings.roofDesign.enabled&&!settings.roofDesign.manualFaces?.length&&assembly.roofModel.faces.some(face=>face.group==='main');
  const automaticSipContour=project.services.roof&&(!rectangular||hasSeparateOverhangs(project.settings.roof))&&['flat','tiered','gable'].includes(roof.mainRoofShape)&&fullyWarmMain&&!settings.roofDesign.enabled&&!settings.roofDesign.manualFaces?.length&&assembly.roofModel.faces.some(face=>face.group==='main');
  const warmPlatform=assembly.roofModel.faces.some(face=>face.group?.startsWith('terrace:')&&face.warm);
  assembly.usesRoofPlanes=settings.roofDesign.enabled||plainSipGable||automaticSipHip||automaticSipFlat||automaticColdHip||automaticColdContour||automaticSipContour;
  assembly.usesPlatformRoofPlanes=warmPlatform;
  if((plainSipGable||automaticSipHip||automaticSipFlat||automaticSipContour)&&!settings.roofDesign.enabled){
    assembly.roofDrawing.model=assembly.roofModel;
    const outline=assembly.roofModel.projection[0]?.[0];if(outline)assembly.roofOutline=outline.slice(0,-1);
  }
  if(settings.roofDesign?.enabled||automaticColdHip||automaticColdContour){
    const fresh=roofFabrication(assembly.roofModel,project,calculation,settings);
    assembly.members=members.filter(m=>m.surface!=='Кровля').concat(fresh.members);
    Object.assign(assembly,{rafters:fresh.rafters,laths:fresh.laths,counterLaths:fresh.counterLaths,roofTimbers:fresh.roofTimbers});
    assembly.issues=issues.filter(m=>!m.startsWith('Стропила сложной кровли')).concat(fresh.issues,assembly.roofModel.issues.map(i=>i.message));
    assembly.roofDrawing.model=assembly.roofModel;
    assembly.roofDrawing.sections=assembly.roofModel.faces.map(f=>{const list=assembly.rafters.filter(r=>r.faceId===f.id);return {name:f.name,profile:String(frame.section||'').replace('x','×'),ids:list.map(r=>r.id),faceId:f.id,angle:f.angle,length:Math.max(0,...list.map(r=>r.length)),qty:list.length};});
    if(settings.rafterEndCuts)for(const r of assembly.rafters){
      const cut=rafterEndOutline(r.worldA,r.worldB,Number(r.profile.split(/[×xх]/)[1])),m=assembly.members.find(m=>m.id===r.id);
      if(cut&&m){m.cutLength=cut.blankLength+2*Number(settings.endAllowanceMm||0);m.endCutOutline=cut.outline;m.processing='Верхний торец вертикальный; нижний перпендикулярен стропилу. Опорные врубки и крепёж по рабочему узлу.';}
    }
    assembly.roofDrawing.estimateDifference=roof.mainRoofShape==='gable'&&assembly.rafters.length?assembly.rafters[0].length-assembly.roofDrawing.estimateLength:0;
  }
  if(!settings.roofDesign?.enabled&&!automaticColdHip){
    const faces=assembly.roofModel.faces.filter(face=>face.group?.startsWith('terrace:')&&!face.warm);
    if(faces.length){
      const ids=new Set(faces.map(face=>face.id));
      const platformModel={...assembly.roofModel,faces,edges:assembly.roofModel.edges.filter(edge=>edge.faces.every(id=>ids.has(id)))};
      const platform=roofFabrication(platformModel,project,calculation,settings,{includeWallPlate:false});
      assembly.members.push(...platform.members);
      assembly.rafters.push(...platform.rafters);
      assembly.laths.push(...platform.laths);
      assembly.counterLaths.push(...platform.counterLaths);
      assembly.roofTimbers.push(...platform.roofTimbers);
      assembly.issues.push(...platform.issues);
    }
  }
  if(!settings.roofDesign?.enabled&&!automaticColdHip&&!automaticColdContour){
    const faces=assembly.roofModel.faces.filter(face=>face.warm);
    if(faces.length){
      const warm=roofFabrication({...assembly.roofModel,faces,edges:[]},project,calculation,settings,{includeWallPlate:false});
      const repeated=repeatedWarmBattenIds(assembly,warm,faces);
      assembly.laths.push(...warm.laths.filter(m=>!repeated.has(m.id)));assembly.counterLaths.push(...warm.counterLaths.filter(m=>!repeated.has(m.id)));assembly.members.push(...warm.members.filter(m=>!repeated.has(m.id)));
      assembly.issues.push(...warm.issues);
    }
  }
  if (rectangular && project.settings.roof.type === 'cold'
    && !settings.roofDesign?.manualFaces?.length
    && hangingRiegelEnabled(project.settings.roof, roof)) {
    const rigels = hangingRiegelMembers(assembly, project.settings.roof, settings);
    assembly.roofTimbers.push(...rigels.items);
    assembly.members.push(...rigels.members);
    assembly.issues.push(...rigels.issues);
    if (rigels.items.length !== roof.hangingRiegel?.count)
      assembly.issues.push(`Ригели: смета учитывает ${roof.hangingRiegel?.count || 0} шт, геометрия построила ${rigels.items.length} шт. Сверьте раскладку до выпуска.`);
  }
  // A shared roof uses the facet rafter model even on a rectangular house.
  // Its support axes still come from the same layout as the estimate.
  if (roof.layeredFrame?.members || rectangular) {
    const layout = roof.layeredFrame?.members
      ? { ...roof.layeredFrame, items: roof.layeredFrame.members }
      : layeredFrameLayout(project, calculation, bounds, axis, settings.stockLengthMm);
    const sharedRoof = roof.footprint?.included?.length > 0;
    const overDeck = point => point[0] < bounds.x - 1 || point[0] > bounds.x + bounds.width + 1
      || point[1] < bounds.y - 1 || point[1] > bounds.y + bounds.height + 1;
    const unsupported = sharedRoof ? layout.items.filter(m => m.role === 'post' && overDeck(m.a)) : [];
    if (unsupported.length) {
      assembly.issues.push(`Опорные рамы над площадкой вне контура стен. Стойки без подтверждённого основания (${unsupported.length} шт.) требуют проверки до выпуска в производство.`);
    }
    for (const item of layout.items) {
      const type = item.role === 'purlin' ? 'purlin' : item.role === 'post' ? 'post' : 'sleeper';
      assembly.supports.push({ ...item, type, mark: item.id, a: item.a, b: item.b,
        estimateIds: [`roof:layered-frame-${item.role}`], visualName: item.name,
        visualNote: unsupported.includes(item) ? 'Стойка над площадкой вне контура стен. Проверьте основание.' : '',
        flat: item.flat, normal: item.role === 'post' ? [0, 1, 0] : [0, 0, 1], referenceOnly: false,
        loadPath: { complete: false, text: 'Опирание на несущие стены и фундамент не подтверждено' } });
      assembly.members.push({ id: item.id, material: item.name, profile: item.profile,
        length: item.length, cutLength: item.length + 2 * Number(settings.endAllowanceMm || 0),
        source: 'Автоматическая проектная схема наслонных опор', surface: 'Кровля',
        panels: [], role: item.role, processing: 'Узлы и несущая способность по проекту' });
    }
    for (const item of layout.bridgeItems || []) {
      assembly.supports.push({ ...item, type: 'beam', mark: item.id, normal: [0, 0, 1], referenceOnly: false,
        estimateIds: [`roof:layered-bridge-${item.scope}`], visualName: item.name,
        loadPath: { complete: false, text: 'Опирание пакетной балки и путь нагрузки до фундамента не подтверждены' } });
      assembly.members.push({ id: item.id, material: 'Пакет клеёных досок 3×50×150 мм (145×150 мм)', profile: item.profile,
        length: item.length, cutLength: item.length + 2 * Number(settings.endAllowanceMm || 0),
        source: 'Оси наслонных прогонов основной крыши', surface: item.scope === 'terrace' ? 'Терраса · кровля' : 'Кровля · второй свет',
        panels: [], role: 'beam', processing: 'Пакет из трёх досок; пролёт, опирание, клей и несущая способность по проекту' });
    }
    assembly.issues.push(...layout.issues);
    if (roof.layeredFrame && layout.items.length !== roof.layeredFrame.items)
      assembly.issues.push(`Наслонные опоры: чертёж содержит ${layout.items.length} деталей, смета учитывает ${roof.layeredFrame?.items || 0}. Сверьте параметры.`);
  }
  if (project.services.roof && roof.mainRoofShape === 'flat' && project.settings.roof.type === 'cold' && roof.flatSlopeMode !== 'structural') {
    const frameLayout = flatRoofFrame(assembly, project.settings.roof, settings);
    assembly.roofTimbers.push(...frameLayout.items);
    assembly.members.push(...frameLayout.members);
    assembly.issues.push(...frameLayout.issues);
    assembly.flatFrame = { rafterCount: frameLayout.rafterCount, chordCount: frameLayout.chordCount,
      postCount: frameLayout.postCount, depthMm: Number(project.settings.roof.flatFrameDepthMm) || 300 };
  }
  assembly.rafterSystem=frame.system;
  assembly.pileSources=(calculation.foundation?.points||[]).map(p=>p.source);
  assembly.additionDecks=additionDecks(project);
  for(const deck of assembly.additionDecks){
    for(const item of deck.layout.members)assembly.members.push({
      ...item,material:'Доска ест. влажн. сосна 50х150мм',surface:deck.name+' · пол',
      surfaceId:deck.id+'-floor',panels:[],role:item.kind==='joist'?'joist':'frame',
      cutLength:item.length+2*Number(settings.endAllowanceMm||0),stockLengthMm:6000,
      source:item.name,processing:'Стыки досок, опирание и крепёж по рабочему узлу',
    });
    if(!deck.layout.members.length)assembly.issues.push(deck.name+' · проверьте размеры для размещения лаг.');
  }
  assembly.platforms=platformAssembly(project,calculation,assembly.roofModel);
  for(const platform of assembly.platforms){
    for(const item of [...platform.posts,...platform.ties]){
      const length=Math.ceil(Math.hypot(...item.a.map((v,i)=>item.b[i]-v)));
      assembly.members.push({...item,worldA:item.a,worldB:item.b,length,cutLength:length+2*Number(settings.endAllowanceMm||0),
        material:item.material||(item.profile==='100×100'?'Брус ест.влажн. сосна 100×100 мм':'Брус мауэрлата ест.влажн. сосна 150×100 мм'),
        surface:platform.name,surfaceId:`platform:${platform.id}`,panels:[],role:'frame',
        source:item.name||'Опорный столб кровли террасы',processing:'Опирание и крепёж по рабочему узлу'});
    }
    for(const item of [...platform.frameMembers,...platform.stringers,...(platform.railing?.members||[])])assembly.members.push({
      ...item,material:item.material||'Доска ест. влажн. сосна 50х150мм',profile:item.materialProfile||item.profile,surface:platform.name,
      surfaceId:`platform:${platform.id}`,panels:[],role:item.kind==='joist'?'joist':'frame',
      cutLength:item.length+2*Number(settings.endAllowanceMm||0),
      source:item.name,processing:'Стыки досок, опирание и крепёж по рабочему узлу',
    });
    assembly.issues.push(...[...platform.frameIssues,...(platform.railing?.issues||[])].map(issue=>`${platform.name}: ${issue}`));
  }
  const packageSegments=[...gluedRidge.main.map(([start,end],index)=>({id:`КР-КЛ-С${index+1}`,group:'main',a:at(mm(start),span/2),b:at(mm(end),span/2)})),
    ...gluedRidge.terraces.map((item,index)=>({id:`КР-КЛ-Т${index+1}`,group:`terrace:${item.id}`,a:item.a.map(mm),b:item.b.map(mm)}))];
  if(packageSegments.length)assembly.issues.push('Клеёный коньковый прогон 3×50×150 мм: схема и смета заданы, но несущая способность, клеевой пакет, опирание и крепления требуют расчёта конструктора.');
  const terracePackageGroups=new Set(packageSegments.filter(item=>item.group.startsWith('terrace:')).map(item=>item.group));
  const replaced=new Set(assembly.roofTimbers.filter(item=>item.roofMemberKind==='ridge'&&terracePackageGroups.has(assembly.roofModel.faces.find(face=>face.id===item.faceId)?.group)).map(item=>item.id));
  if(replaced.size){assembly.roofTimbers=assembly.roofTimbers.filter(item=>!replaced.has(item.id));assembly.members=assembly.members.filter(item=>!replaced.has(item.id));}
  for(const segment of packageSegments){
    const hitAt=point=>roofAt(assembly.roofModel,...point).find(hit=>hit.face.group===segment.group);
    const startHit=hitAt(segment.a),endHit=hitAt(segment.b),za=startHit?.z,zb=endHit?.z;
    if(!Number.isFinite(za)||!Number.isFinite(zb)){assembly.issues.push(`${segment.id}: плоскость для клеёного прогона не найдена; проверьте примыкание и отметки.`);continue;}
    const length=Math.ceil(Math.hypot(segment.b[0]-segment.a[0],segment.b[1]-segment.a[1]));
    const item={id:segment.id,name:'Клеёный коньковый прогон 3×50×150',material:'Пакет клеёных досок 3×50×150 мм (145×150 мм)',profile:'145×150',length,a:segment.a,b:segment.b,worldA:[...segment.a,za-75],worldB:[...segment.b,zb-75],normal:[0,0,1],roofMemberKind:'ridge-package',group:segment.group,faceId:startHit.face.id};
    assembly.roofTimbers.push(item);
    assembly.members.push({...item,cutLength:length+2*Number(settings.endAllowanceMm||0),source:'Геометрия второго света или кровли террасы',surface:'Кровля',panels:[],processing:'Пакет из трёх досок; опоры, клей и несущая способность по проекту'});
  }
  applyLathOverhang(assembly,project,settings);
  platformRafterBearings(assembly);
  applyBearingTrusses(assembly,settings);
  fitGableEnds(assembly,settings);
  placeLayeredRidges(assembly);
  addPortalToAssembly(assembly,project,settings);
  assembly.bindingFloorAlignment=bindingFloorAlignment(assembly);
  assembly.bindingAlignment=bindingWallAlignment(assembly,Number(project.settings.sip.wallThickness)||174);
  assembly.showPlatforms=settings.showPlatforms!==false;
  return assembly;
}

// Unique straight cuts on each blank map plus shaped cuts; not a CNC/toolpath forecast.
export function calculateCutOperations(report) {
  const lines=[];
  const halfKerf=Number(report.settings.kerfMm||0)/2;
  const add=(scope,a,b)=>{if(Math.hypot(a[0]-b[0],a[1]-b[1])>.01)lines.push({scope,a,b});};
  for(const sheet of report.panelStock.sheets)for(const p of sheet.parts){
    const x=p.x,y=p.y,right=x+p.width,top=y+p.height;
    if(x>.01)add(sheet.id,[x-halfKerf,y],[x-halfKerf,top]);if(y>.01)add(sheet.id,[x,y-halfKerf],[right,y-halfKerf]);
    if(right<sheet.width-.01)add(sheet.id,[right+halfKerf,y],[right+halfKerf,top]);if(top<sheet.height-.01)add(sheet.id,[x,top+halfKerf],[right,top+halfKerf]);
  }
  const groups=new Map();
  for(const line of lines){const vertical=Math.abs(line.a[0]-line.b[0])<.01,key=`${line.scope}:${vertical?'В':'Г'}:${(vertical?line.a[0]:line.a[1]).toFixed(3)}`;
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(vertical?[line.a[1],line.b[1]]:[line.a[0],line.b[0]]);}
  let panelCuts=0,panelLength=0;
  for(const spans of groups.values()){spans.forEach(s=>s.sort((a,b)=>a-b));spans.sort((a,b)=>a[0]-b[0]);let start=null,end=null;
    for(const [a,b]of spans){if(start==null){start=a;end=b;}else if(a<=end+.01)end=Math.max(end,b);else{panelCuts++;panelLength+=end-start;start=a;end=b;}}
    if(start!=null){panelCuts++;panelLength+=end-start;}}
  let shapedCuts=0,shapedLength=0;
  for(const p of report.parts)for(const ring of p.shape)for(let i=0;i<ring.length-1;i++){
    const a=ring[i],b=ring[i+1];
    const border=(Math.abs(a[0]-p.x)<.01&&Math.abs(b[0]-p.x)<.01)||(Math.abs(a[0]-p.x-p.width)<.01&&Math.abs(b[0]-p.x-p.width)<.01)||(Math.abs(a[1]-p.y)<.01&&Math.abs(b[1]-p.y)<.01)||(Math.abs(a[1]-p.y-p.height)<.01&&Math.abs(b[1]-p.y-p.height)<.01);
    if(!border){shapedCuts++;shapedLength+=Math.hypot(a[0]-b[0],a[1]-b[1]);}
  }
  let timberCuts=0;
  for(const bar of report.timberStock.bars){const cuts=new Set();if(bar.parts[0]?.start>.01)cuts.add(0);for(const p of bar.parts){if(p.start+p.length<report.settings.stockLengthMm-.01)cuts.add((p.start+p.length).toFixed(3));}timberCuts+=cuts.size;}
  return {panelCuts:panelCuts+shapedCuts,panelCutLengthM:(panelLength+shapedLength)/1000,shapedCuts,timberCuts,
    fullPanels:report.parts.filter(p=>Math.abs((p.blankWidth??p.width)-report.panelWidth)<.01&&Math.abs((p.blankHeight??p.height)-report.panelLength)<.01&&Math.abs(p.area-report.panelWidth*report.panelLength)<1).length};
}
