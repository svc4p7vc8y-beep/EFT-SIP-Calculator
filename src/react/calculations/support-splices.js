import {attachPlateAxes,isWallPlate} from './wall-plate-stock.js';
import {connectorSupportCheck} from './ceiling-supports.js';
import {exteriorHeight} from '../../calculations/floor-height.js';
import {layeredRidgeTop,positionRidgeRow} from './rafter-end-cuts.js';

const near=(x,y)=>Math.abs(x-y)<1;
const within=(x,a,b)=>x>=Math.min(a,b)&&x<=Math.max(a,b);
const free=(m,settings)=>m&&!m.excluded&&!m.notches?.length&&!m.nodeRef&&!m.processingOverride&&
  m.length===m.geometricLength&&!settings.memberOverrides?.[m.key];
const supportEditable=(settings,group)=>!Object.keys(settings.memberOverrides||{}).some(key=>key.startsWith('support-layout:ОП-'+group+'-'));
const idFor=(group,n)=>'ОП-'+group+'-'+n;

export function ridgeAudit(project,assembly,roof){
  if(!assembly||assembly.roofShape!=='gable'||assembly.usesRoofPlanes||assembly.floors.length!==1||
     assembly.floors[0].contour.length!==4||!project.settings.links.roofRidgeFromPlan)return null;
  const axis=assembly.axis==='x'?0:1;
  const runs=assembly.rafters.filter(m=>m.ridgeMate&&!m.excluded&&m.worldB).map(m=>m.worldB[axis]);
  const lengths=assembly.roofTimbers.filter(t=>/^КР-КН[12]-1$/.test(t.id)&&!t.excluded);
  // Replacing both timber rows by a central frame leaves the same roof
  // covering. Compare its planned length against the very same end pairs.
  const frameOnly=roof?.ridgeReplacedByFrame&&!lengths.length&&assembly.ridge?.length===2;
  if(!runs.length||!frameOnly&&(lengths.length!==2||lengths[0].length!==lengths[1].length))return null;
  const measured=Math.round(Math.max(...runs)-Math.min(...runs));
  const extra=Math.round(project.settings.formulas.roofRidgeExtra*1000);
  const planned=frameOnly?Math.round(roof.ridgeBeamLength*1000):lengths[0].length;
  const delta=planned-measured;
  return {measured,planned,delta,extra,...(frameOnly?{frameOverhangMm:roof.gableOverhang*1000}:{}),
    correctable:delta===1000&&delta===extra&&!Object.keys(project.settings.productionCutting.memberOverrides||{}).some(k=>k.startsWith('detail:КР-КН'))};
}

export function setSupportLayout(project,options,removeExtra=false){
  const s=project.settings.productionCutting;
  if(removeExtra&&project.settings.links.roofRidgeFromPlan&&Number(project.settings.formulas.roofRidgeExtra)===1){
    project.settings.formulas.roofRidgeExtra=0;
    delete project.settings.roof?.keepRidgeExtra;
  }
  if(options.ceiling||options.ridge||options.plates)s.supportLayout={...options};
  else delete s.supportLayout;
  return project;
}

// Require both physical endpoints, including the two gable overhangs.
// Matching a total length alone could hide a shifted or incomplete row.
export function confirmedRidgeEnds(assembly,audit,settings){
  if(!audit||assembly.ridgeChecks?.missing?.length||assembly.rafterSystem!=='layered')return false;
  if(Object.keys(settings.memberOverrides||{}).some(k=>/^detail:КР-(КН|СТ)/.test(k)))return false;
  const axis=assembly.axis==='x'?0:1;
  const main=assembly.rafters.filter(r=>/^КР-СТ\d+$/.test(r.id));
  const pairs=main.filter(r=>r.ridgeMate&&!r.excluded&&r.worldB);
  if(pairs.length<4||pairs.length!==main.length)return false;
  const xs=pairs.map(r=>r.worldB[axis]),lo=Math.min(...xs),hi=Math.max(...xs);
  const rows=assembly.roofTimbers.filter(t=>/^КР-КН/.test(t.id));
  if(!rows.length&&Number.isFinite(audit.frameOverhangMm)){
    const [a,b]=assembly.ridge;
    return near(a[axis]-audit.frameOverhangMm,lo)&&near(b[axis]+audit.frameOverhangMm,hi)&&
      pairs.every(r=>near(r.worldB[1-axis],a[1-axis]));
  }
  return rows.length===2&&rows.every(t=>!t.excluded&&t.worldA&&t.worldB&&
    near(t.worldA[axis],lo-audit.delta/2)&&near(t.worldB[axis],hi+audit.delta/2)&&
    pairs.every(r=>near(r.worldB[1-axis],t.worldA[1-axis])));
}

// Consolidation is possible only along an uninterrupted line through the
// entire SIP seam. Test the proposed member with the regular wall checker.
function continuousSplines(ctx){
  const {assembly,surfaces,members,settings,info,capacity}=ctx;
  const walls=surfaces.filter(s=>s.floor===assembly.floors.length&&s.exterior&&!s.blocked&&!s.frameOnly&&s.planStart);
  attachPlateAxes(assembly,surfaces,members);
  for(const m of members.filter(isWallPlate)){
    if(!m.a||!m.b||(m.excluded||m.geometricLength!==m.length||!free(m,settings)&&!settings.memberOverrides[m.key]?.plateReference)||m.length<=capacity||m.length>2*capacity||m.plateAxes.length)continue;
    const i=Math.abs(m.b[0]-m.a[0])>Math.abs(m.b[1]-m.a[1])?0:1;
    const candidates=[];
    for(const wall of walls){
      if(!near(wall.planStart[1-i],wall.planEnd[1-i])||Math.abs(wall.planStart[1-i]-m.a[1-i])>wall.thickness)continue;
      const rows=members.filter(t=>t.surfaceId===wall.id&&t.seam&&t.a&&t.b);
      for(const first of rows){
        if(!near(first.a[0],first.b[0])||!(first.a[1]<first.b[1])||!free(first,settings))continue;
        const second=rows.find(t=>t!==first&&near(t.a[0],first.a[0])&&near(t.b[0],first.a[0])&&t.a[1]===first.b[1]&&t.b[1]>t.a[1]);
        if(!free(second,settings)||second.profile!==first.profile||first.material!==second.material||
            first.replacedByJamb||second.replacedByJamb||first.length+second.length>capacity)continue;
        if(rows.some(t=>!t.excluded&&t.a[1]===t.b[1]&&near(t.a[1],first.b[1])&&
          Math.min(t.a[0],t.b[0])<first.a[0]-1+first.faceWidth/2&&Math.max(t.a[0],t.b[0])>first.a[0]+1-first.faceWidth/2))continue;
        const y=wall.planStart[i]+Math.sign(wall.planEnd[i]-wall.planStart[i])*first.a[0];
        const d=Math.abs(y-m.a[i]);
        if(d>capacity||m.length-d>capacity)continue;
        const dist=Math.min(Infinity,...assembly.supports.filter(s=>s.role==='post'&&!s.referenceOnly).map(s=>Math.abs(s.a[i]-y)));
        candidates.push({first,second,score:dist<=1?d:1e5+Math.abs(d-m.length/2)});
      }
    }
    for(const {first,second} of candidates.sort((a,b)=>a.score-b.score)){
      const length=first.length+second.length;
      const merged={...first,b:[...second.b],length,geometricLength:length,axisLength:first.axisLength+second.axisLength,endBoardTrimMm:[first.endBoardTrimMm?.[0]||0,second.endBoardTrimMm?.[1]||0],
        cutLength:length+2*ctx.allowance,panels:[...new Set([...first.panels,...second.panels])],
        processing:'Цельный соединитель под стыком мауэрлата · проверить рабочий узел',joinedFrom:[first.id,second.id]};
      const plate={...m};
      attachPlateAxes(assembly,surfaces,[plate,merged,...members.filter(t=>!isWallPlate(t)&&t!==first&&t!==second&&t.surfaceId===first.surfaceId)]);
      const stop=plate.plateAxes.find(s=>s.stud===first.id&&s.d<=capacity&&m.length-s.d<=capacity);
      if(!stop)continue;
      Object.assign(first,merged);
      members.splice(members.indexOf(second),1);
      info.splines.push({plate:m.id,from:merged.joinedFrom,length,axis:stop.axis});
      m.designedSplice=true;
      break;
    }
  }
}

function addSupport(ctx,group,role,name,a,b){
  const {assembly,members,info,allowance}=ctx;
  const length=Math.round(Math.hypot(...a.map((v,i)=>b[i]-v)));
  const id=idFor(group,info.parts.filter(p=>p.group===group).length+1);
  const profile='100×150';
  const part={id,mark:id,name,profile,a,b,length,role,type:role==='post'?'post':'beam',
    flat:false,normal:role==='post'?[0,1,0]:[0,0,1],supportLayout:true,referenceOnly:false,
    loadPath:{complete:false,text:'Предварительная опора. Проверить основание и рабочий узел.'}};
  assembly.supports.push(part);
  info.parts.push({id,group,name,length,a,b,profile});
  const member={id,material:name,profile,length,geometricLength:length,estimateProfile:profile,
    cutLength:length+2*allowance,stockLengthMm:6000,source:'Опоры стыков',surface:group==='ПТ'?'Потолок':'Кровля',
    a,b,worldA:a,worldB:b,panels:[],key:'support-layout:'+id,processing:'Предварительно · по проекту',catalog:'MAT-018',
    proposedSupport:true};
  members.push(member);assembly.members.push(member);
  return id;
}
function connect(ctx,m,stop,axis,group,stud,basis){
  const signature=ctx.info.parts.filter(p=>p.group===group).map(p=>[p.id,p.a,p.b,p.profile]);
  m.frameAxes=[{d:stop,axis,wall:basis,stud,mark:stud,signature}];
  m.designedSplice=true;
  m.axisBasis=basis;
  ctx.info.axes.push({id:m.id,axis,stop,length:m.length,stud});
}

// The landing beam spans two longitudinal bindings. No pile is moved
// and the beam's posts do not certify the capacity of the intervening bays.
function ceilingHeader(ctx,member,x,y,name){
  const boards=ctx.assembly.supports.filter(t=>t.ceilingOwners?.includes(member.id)&&
    Math.abs(t.a[1]-y)<Number(ctx.project.plan.wallThickness)*1000+1&&within(x,t.a[0],t.b[0]));
  if(boards.length!==3||boards.some(t=>t.headerOpeningId!==boards[0].headerOpeningId||
    !ctx.members.some(b=>b.supportId===t.id&&!b.excluded&&b.length===t.length&&
      b.profile===t.profile&&!b.notches?.length&&!ctx.settings.memberOverrides[b.key])))return null;
  const first=boards[0];
  const signature=boards.map(t=>[t.id,t.a,t.b,t.profile]);
  ctx.info.headers.push({member:member.id,openingId:first.headerOpeningId,name,
    length:first.length,bearing:first.headerBearingMm,marks:boards.map(t=>t.mark),
    estimated:boards.every(t=>t.estimateEnabled!==false&&t.estimateCatalogId)});
  return signature;
}

function ceilingA(ctx){
  const {assembly:a,members,surfaces,settings,capacity,project}=ctx;
  if(!supportEditable(settings,'ПТ'))return false;
  const deck=surfaces.find(s=>s.id==='Э1-ПТ'&&!s.blocked);
  if(!deck||deck.geometry?.[0]?.[0]?.length!==5||deck.geometry.length!==1||deck.geometry[0].length!==1)return false;
  const corners=deck.geometry[0][0].slice(0,4);
  if(!corners.every(([x,y])=>a.floors[0].contour.some(p=>near(p[0],x)&&near(p[1],y))))return false;
  const seams=members.filter(m=>m.surfaceId===deck.id&&m.seam&&!m.excluded&&m.length>capacity&&
    m.a&&m.b&&near(m.a[0],m.b[0])&&m.length===m.geometricLength&&!m.notches?.length&&
    !m.processingOverride);
  const f=a.floors[0];
  if(!seams.length||!a.piles.length)return false;
  const bottom=Math.round(exteriorHeight(project.plan)*1000);
  const maxSpan=Math.min(4000,capacity,Number(settings.ceilingMaxSpanMm)>0?Number(settings.ceilingMaxSpanMm):4000);
  const xs=seams.map(m=>m.a[0]),left=Math.min(...xs),right=Math.max(...xs);
  for(const wall of f.bearing){
    if(!near(wall.a[1],wall.b[1])||Math.max(wall.a[0],wall.b[0])>left-50)continue;
    const y=wall.a[1];
    const runs=a.binding.filter(b=>b.group==='house'&&near(b.a[0],b.b[0])&&within(y,b.a[1],b.b[1])&&
      [b.a,b.b].every(q=>a.piles.some(p=>near(p[0],q[0])&&near(p[1],q[1])))&&
      members.filter(m=>m.bindingId===b.id&&free(m,settings)).length===b.layers);
    const l=Math.max(...runs.map(b=>b.a[0]).filter(x=>x<=left-75));
    const h=Math.min(...runs.map(b=>b.a[0]).filter(x=>x>=right+75));
    if(!Number.isFinite(l+h)||!within(l,Math.min(wall.a[0],wall.b[0])+50,Math.max(wall.a[0],wall.b[0])-50)||h-l+100>capacity||
       bottom<=150||bottom-150>capacity||!seams.every(m=>within(y,m.a[1],m.b[1])&&
       Math.max(Math.abs(m.a[1]-y),Math.abs(m.b[1]-y))<=maxSpan))continue;
    const hits=f.openings.some(o=>o.orientation==='h'?Math.abs(o.y-y)<160&&o.x+o.width/2>=l-50&&o.x-o.width/2<=h+50:
      within(o.x,l-120,h+120)&&Math.abs(o.y-y)<o.width/2+75);
    if(hits)continue;
    for(const x of [l,h])addSupport(ctx,'ПТ','post','Потолок А · стойка',[x,y,0],[x,y,bottom-150]);
    const beam=addSupport(ctx,'ПТ','beam','Потолок А · балка',[l-50,y,bottom-75],[h+50,y,bottom-75]);
    for(const m of seams){
      const check=connectorSupportCheck(m,deck,project.plan,settings);
      const ends=[m.a,m.b].flatMap(([x,y],i)=>{
        if(check.endSupports[i])return [];
        const opening=f.openings.find(o=>o.orientation==='h'&&Math.abs(o.y-y)<175&&Math.abs(o.x-x)<=o.width/2);
        const name=opening?opening.name+' · '+opening.width+' мм':'нет опоры';
        const header=opening&&ceilingHeader(ctx,m,x,y,name);
        return [{name,x,y,index:i,...(header?{header}:{})}];
      });
      if(ends.length){
        m.endCaution='Согласовать опирание концов · '+ends.map(e=>e.name+(e.header?' (усиление в модели)':' (нет проверенной перемычки)')).join(', ');
        ctx.info.warnings.push(m.id+' · '+m.endCaution);
      }
      connect(ctx,m,Math.round(Math.abs(y-m.a[1])),[m.a[0],y,bottom+deck.thickness/2],'ПТ',beam,'Потолок А · балка между стойками');
      m.frameAxes[0].ends=ends;
    }
    return true;
  }
  return false;
}

// Two opposite rows of existing roof posts. Locate the spreader beneath
// both seams, using separate paired rafters for the two joint stations.
function ridgeB(ctx){
  const {assembly:a,members,capacity,settings}=ctx;
  if(!supportEditable(settings,'КН'))return false;
  const audit=ridgeAudit(ctx.project,a);
  if(!audit||audit.delta||a.axis!=='x'||a.rafterSystem!=='layered')return false;
  const rows=['КР-КН1-1','КР-КН2-1'].map(id=>members.find(m=>m.id===id));
  const wood=rows.map(m=>a.roofTimbers.find(t=>t.id===m?.id));
  if(rows.some((m,i)=>!m||m.excluded||m.length!==m.geometricLength||m.profile!=='100×50'||
    !wood[i]?.a||!wood[i].b||!near(wood[i].b[0]-wood[i].a[0],m.length)))return false;
  const [start,y]=wood[0].a,end=wood[0].b[0],center=(start+end)/2;
  if(wood.some(t=>!near(t.a[0],start)||!near(t.b[0],end)||!near(t.a[1],y)||!near(t.b[1],y)))return false;
  if(a.rafters.some(t=>t.ridgeMate&&members.some(m=>m.id===t.id&&(m.excluded||m.length!==m.geometricLength))))return false;
  const rafters=a.rafters.filter(t=>t.ridgeMate&&!t.excluded&&t.worldB&&t.worldA&&near(t.worldB[1],y)&&t.worldA[1]<y&&
    a.rafters.some(o=>o.id===t.ridgeMate&&!o.excluded&&o.worldB&&o.worldB.every((v,i)=>near(v,t.worldB[i]))));
  if(!rafters.length||!rafters.every(t=>near(t.worldB[2],rafters[0].worldB[2])))return false;
  const top=layeredRidgeTop(rafters,1);
  if(!Number.isFinite(top))return false;
  function placeRows(){
    for(const [i,m] of rows.entries()){
      positionRidgeRow(wood[i],m,top,i);
      Object.assign(m,{a:wood[i].worldA,b:wood[i].worldB,worldA:wood[i].worldA,worldB:wood[i].worldB});
    }
  }
  if(end-start<=capacity)return false;
  const stations=rafters.map(t=>t.worldB[0]).filter(x=>Math.max(end-x,x-start)<=capacity);
  const cuts=[Math.max(...stations.filter(x=>x<center)),Math.min(...stations.filter(x=>x>center))];
  if(!Number.isFinite(cuts[0]+cuts[1])||cuts[1]-cuts[0]<100)return false;
  const posts=a.supports.filter(s=>s.role==='post'&&!s.referenceOnly&&s.autoLayout==='layered-frame'&&
    free(members.find(m=>m.id===s.mark),settings)&&near(s.a[0],s.b[0])&&near(s.a[1],s.b[1]));
  const pairs=posts.filter(s=>s.b[1]<y).map(s=>[s,posts.find(t=>t.b[1]>y&&near(t.b[0],s.b[0])&&near(t.b[2],s.b[2]))])
    .filter(pair=>pair[1]&&pair.every(s=>['purlin','sleeper'].every(role=>a.supports.some(t=>
      t.role===role&&t.group===s.group&&within(s.a[0],t.a[0],t.b[0])&&near(t.a[1],s.a[1])&&
      near(role==='purlin'?s.b[2]:s.a[2],t.a[2]+(role==='purlin'?-1:1)*t.heightMm/2)&&
      free(members.find(m=>m.id===t.mark),settings)))));
  const left=pairs.filter(([s])=>s.a[0]<cuts[0]-50).sort(([a],[b])=>b.a[0]-a.a[0])[0];
  const right=pairs.filter(([s])=>s.a[0]>cuts[1]+50).sort(([a],[b])=>a.a[0]-b.a[0])[0];
  if(!left||!right||right[0].a[0]-left[0].a[0]+100>capacity)return false;
  const bridges=[left,right].map(([l,h])=>{
    const face=p=>Number(p.profile.split(/[×xх]/)[1])/2;
    return {x:l.b[0],lo:l.b[1]+face(l),hi:h.b[1]-face(h),z:l.b[2]};
  });
  if(!bridges.every(v=>v.lo+75<y&&v.hi-75>y&&v.hi-v.lo<=capacity&&v.z<top-250&&top-250-v.z<=capacity))return false;
  placeRows();
  for(const {x,lo,hi,z} of bridges){
    addSupport(ctx,'КН','beam','Конёк Б · поперечина между стойками',[x,lo,z-75],[x,hi,z-75]);
    addSupport(ctx,'КН','post','Конёк Б · короткая стойка',[x,y,z],[x,y,top-250]);
  }
  const beam=addSupport(ctx,'КН','beam','Конёк Б · продольная балка',[bridges[0].x-50,y,top-175],[bridges[1].x+50,y,top-175]);
  for(const [i,m] of rows.entries())connect(ctx,m,Math.round(cuts[i]-start),[cuts[i],y,m.a[2]],'КН',beam,'Конёк Б · продольная балка');
  return true;
}

export function planSpliceSupports(assembly,surfaces,members,settings,project){
  const mode=settings.supportLayout;
  if(!mode)return;
  const allowance=Number(settings.endAllowanceMm||0),capacity=6000-2*allowance;
  const info=assembly.supportLayout={parts:[],axes:[],splines:[],headers:[],warnings:[]};
  const ctx={assembly,surfaces,members,settings,project,info,capacity,allowance};
  if(settings.stockLengthMm!==6000||capacity<=0||assembly.floors.length!==1||
     assembly.floors[0].contour.length!==4||assembly.floors[0].contour.some(([x,y],i,arr)=>{const next=arr[(i+1)%4];return x!==next[0]&&y!==next[1]})||assembly.usesRoofPlanes||assembly.roofShape!=='gable'){
    info.warnings.push('Для автоматических схем А и Б нужен один прямоугольный этаж, обычная двускатная крыша и хлысты 6 м.');
    return;
  }
  if(mode.plates){
    continuousSplines(ctx);
    for(const m of members.filter(isWallPlate)){
      if(!m.excluded&&m.length>capacity&&!m.plateAxes?.length&&!m.designedSplice){
        info.warnings.push(m.id+' · цельный соединитель без проёма и вырезов не найден. Проверьте опирание мауэрлата.');
      }
    }
  }
  if(mode.ceiling&&!ceilingA(ctx))info.warnings.push('Потолок А · не найдена свободная пара опор на обвязке или превышен пролёт. Проверить вручную.');
  if(mode.ridge&&!ridgeB(ctx))info.warnings.push('Конёк Б · проверьте длину конька, парные стропила, стойки и прогоны. Автоматический стык не назначен.');
}
