import {houseContourPoints, houseInnerCorners, pointInPolygon, partitionDepth} from './geometry.js';
import {convertToWallLayout, rebuildWallRooms} from './wall-layout.js';
import {partitionTargets,resolvePartitionPoint} from './partition-snapping.js';
import {clearanceGuides,sectionSpans} from './partition-editing.js';
import {roleProfile} from './partition-boards.js';
import {wallAxis} from '../calculations/partition-layers.js';
import {partitionProfileForSegment} from '../calculations/bearing-walls.js';
import {uid} from '../utils/format.js';

const eps=.001;
const round=n=>Math.round(n*1000)/1000;
const dot=(a,b)=>a.ux*b.ux+a.uy*b.uy;
const at=(w,t)=>{const {ux,uy}=wallAxis(w);return {x:w.x1+t*ux,y:w.y1+t*uy}};
const start=w=>({x:w.x1,y:w.y1}), end=w=>({x:w.x2,y:w.y2});
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<eps;
const length=w=>Math.hypot(w.x2-w.x1,w.y2-w.y1);
const part=(w,a,b)=>({...w,x1:a.x,y1:a.y,x2:b.x,y2:b.y});
const project=(w,p)=>{
  const {ux,uy,len}=wallAxis(w),x=p.x-w.x1,y=p.y-w.y1;
  return {t:x*ux+y*uy,d:y*ux-x*uy,len};
};
export function lineDistance(w,p){
  const {t,d,len}=project(w,p);
  return Math.hypot(d,Math.max(0,-t,t-len));
}
const parallel=(a,b)=>Math.abs(dot(wallAxis(a),wallAxis(b)))>.999999;

const openings=p=>[...(p.openings||[]),...(p.wallGaps||[])].filter(o=>!o.outer);
function apertureWall(walls,o){
  const matching=walls.filter(w=>lineDistance(w,o)<.015);
  return matching.find(w=>o.wallRef==='wall:'+w.id)||matching.find(w=>o.orientation===(Math.abs(w.x1-w.x2)>Math.abs(w.y1-w.y2)?'h':'v'))||matching[0];
}

// Some older room plans stop just short of the inside face (e.g. at
// 200 mm for a 174 mm wall). Only repair a failed conversion on a copy.
// Extend along the original axis, never bridge a doorway or move a room.
function recoverAxes(copy,before){
  const ring=houseInnerCorners(before);
  const faces=ring.map((a,i)=>part({},a,ring[(i+1)%ring.length]));
  const explicit=before.walls.filter(w=>w.include!==false);
  copy.walls=copy.walls.flatMap(w=>{
    const len=length(w),cuts=[0,len];
    for(const old of explicit){
      if(!parallel(old,w))continue;
      for(const q of [start(old),end(old)]){
        const {t,d}=project(w,q);
        if(Math.abs(d)<eps&&t>eps&&t<len-eps&&!cuts.some(v=>Math.abs(v-t)<eps))cuts.push(t);
      }
    }
    cuts.sort((a,b)=>a-b);
    return cuts.slice(1).map((b,j)=>{
      const piece=part(w,at(w,cuts[j]),at(w,b));
      const old=explicit.find(v=>parallel(piece,v)&&lineDistance(v,at(piece,length(piece)/2))<eps);
      if(old){
        // Keep the side A/B finish attached to the original direction.
        const reversed=dot(wallAxis(piece),wallAxis(old))<0;
        Object.assign(piece,reversed?part(old,end(piece),start(piece)):part(old,start(piece),end(piece)));
      }
      else if(cuts.length>2)piece.id=uid('wall');
      return piece;
    });
  });
  const repairs=[];
  for(const w of copy.walls)for(const i of [1,2]){
    const p=i===1?start(w):end(w);
    if(copy.walls.some(v=>v!==w&&lineDistance(v,p)<eps))continue;
    let gap=.0301,hit;
    for(const v of faces){
      const a=project(w,start(v)),b=project(w,end(v));
      if(Math.abs(b.d-a.d)<eps)continue;
      const t=a.t+(b.t-a.t)*a.d/(a.d-b.d);
      const q=at(w,t),d=i===1?-t:t-a.len;
      if(d>=eps&&d<gap&&lineDistance(v,q)<eps){gap=d;hit=q}
    }
    if(!hit)continue;
    repairs.push(Math.round(gap*1000));
    w['x'+i]=round(hit.x);w['y'+i]=round(hit.y);
  }
  if(repairs.length)copy.roomLayoutBackup.closedGapsMm=repairs;
}
export function partitionRepairNote(plan){
  const closed=plan.roomLayoutBackup?.closedGapsMm;
  return closed?.length?'Восстановлены примыкания к стенам ('+closed.length+' шт., до '+Math.max(...closed)+' мм).':'';
}
export function preparePartitions(plan){
  if(plan.layoutMode==='walls')return plan;
  let copy=structuredClone(plan);
  convertToWallLayout(copy,()=>uid('wall'));
  const missingRooms=()=>plan.rooms.filter(r=>r.include!==false&&!copy.rooms.some(t=>t.id===r.id));
  if(copy.wallLayoutIssue||missingRooms().length||plan.walls.some(w=>w.include!==false&&!copy.walls.some(t=>t.id===w.id))){
    copy=structuredClone(plan);
    convertToWallLayout(copy,()=>uid('wall'),recoverAxes);
  }
  const missing=missingRooms();
  if(copy.wallLayoutIssue||missing.length)throw Error(copy.wallLayoutIssue||'Не замкнут контур комнат · '+missing.map(r=>r.name).join(', '));
  const used=new Set();
  for(const w of copy.walls){
    if(used.has(w.id))w.id=uid('wall');
    used.add(w.id);
    const profile=partitionProfileForSegment(plan,start(w),end(w));
    if(profile&&!w.frameProfile&&!w.bearing)Object.assign(w,{frameProfile:profile,partitionType:w.partitionType||'frame'});
  }
  for(const w of plan.walls||[])if(!used.has(w.id)){
    if(w.include!==false)throw Error('Не удалось перенести отдельную стену. Проверьте наложения и внешние границы.');
    copy.walls.push(structuredClone(w));
  }
  return copy;
}

// A tap selects the stretch between junctions. Splitting for hit testing must
// never introduce extra studs, cut marks or material rows in the saved plan.
export function partitionSections(plan){
  const lines=plan.walls.filter(w=>w.include!==false&&length(w)>eps);
  const items=openings(plan).map(o=>[o,apertureWall(lines,o)]);
  const result=lines.flatMap(w=>{
    const {ux,uy,len}=wallAxis(w);
    const holes=items.filter(([,host])=>host===w).map(([o])=>({...o,t:project(w,o).t})).sort((a,b)=>a.t-b.t);
    const cuts=[0,len];
    for(const v of lines){
      if(v===w||parallel(w,v))continue;
      const a=project(w,start(v)),b=project(w,end(v));
      const t=a.t+(b.t-a.t)*a.d/(a.d-b.d);
      if(Math.min(a.d,b.d)>eps||Math.max(a.d,b.d)<-eps||cuts.some(c=>Math.abs(c-t)<eps)||t<=eps||t>=len-eps)continue;
      if(!holes.some(o=>Math.abs(t-o.t)<o.width/2+eps))cuts.push(t);
    }
    cuts.sort((a,b)=>a-b);
    return cuts.slice(1).map((b,j)=>{
      const a=cuts[j],line=part(w,at(w,a),at(w,b)),spans=[];
      const inside=holes.filter(o=>o.t>=a&&o.t<=b);
      let from=a;
      for(const o of inside){
        if(o.t-o.width/2>from)spans.push([at(w,from),at(w,o.t-o.width/2)]);
        from=Math.max(from,o.t+o.width/2);
      }
      if(b>from)spans.push([at(w,from),at(w,b)]);
      return {id:w.id+'#'+j,host:w,line,ux,uy,holes:inside,spans,a,b,
        group:w.partitionRunId||w.id};
    });
  });
  const groups=new Map();
  for(const s of result){
    if(!groups.has(s.group))groups.set(s.group,[]);
    groups.get(s.group).push(s);
  }
  let number=0;
  for(const run of groups.values()){
    number++;
    run.forEach((s,j)=>{s.name='ПГ-'+number+(run.length>1?(j<32?String.fromCharCode(1072+j):'-'+(j+1)):'')});
  }
  return result;
}

function interval(w,v){
  const a=project(w,start(v)),b=project(w,end(v));
  return Math.min(a.len,Math.max(a.t,b.t))-Math.max(0,Math.min(a.t,b.t));
}
export function axisMatch(section,axes){
  const w=section.line;
  const hits=axes.filter(v=>parallel(w,v)&&interval(w,v)>eps)
    .map(v=>({...v,delta:Math.round(1000*project(w,start(v)).d)}))
    .sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta));
  if(!hits.length)return null;
  const names=[...new Set(hits.filter(v=>v.delta===hits[0].delta).map(v=>v.name))];
  return {...hits[0],name:names.join(' / ')};
}
export function junctions(axes){
  const out=[];
  for(const w of axes)for(const p of [start(w),end(w)]){
    if(out.some(q=>near(q,p)))continue;
    const crossing=axes.filter(v=>lineDistance(v,p)<eps);
    if(crossing.some(v=>!parallel(w,v))&&crossing.reduce((n,v)=>n+(near(start(v),p)||near(end(v),p)?1:2),0)>=3)out.push(p);
  }
  return out;
}
export function junctionSection(node,sections){
  return sections.filter(s=>project(s.line,node).t>=0&&project(s.line,node).t<=length(s.line))
    .sort((a,b)=>lineDistance(a.line,node)-lineDistance(b.line,node))[0];
}
export function holeAt(s,node){
  const t=project(s.host,node).t;
  return s.holes.find(o=>Math.abs(t-o.t)<=o.width/2);
}

function checkWalls(before,plan,allowUnconnected=false){
  const contour=houseContourPoints(plan);
  const walls=plan.walls.filter(w=>w.include!==false);
  for(const w of walls){
    const old=before.walls.find(v=>v.id===w.id);
    if(old&&JSON.stringify(w)===JSON.stringify(old))continue;
    if(length(w)<.05||old&&dot(wallAxis(old),wallAxis(w))<=0)throw Error('Слишком короткий участок или пересечение с соседней стеной');
    for(const p of [start(w),end(w),at(w,length(w)/2)])
      if(!pointInPolygon(p,contour)&&!contour.some((a,i)=>lineDistance(part({},a,contour[(i+1)%contour.length]),p)<eps))throw Error('Выход за наружный контур');
    const half=partitionDepth(plan,start(w),end(w))/2;
    for(const v of walls){
      if(v===w||!parallel(w,v)||interval(w,v)<eps)continue;
      if(Math.abs(project(w,start(v)).d)<half+partitionDepth(plan,start(v),end(v))/2-eps)throw Error('Перегородки накладываются друг на друга');
    }
    for(const o of [...(plan.openings||[]),...(plan.wallGaps||[])]){
      if(o.outer){
        const across=o.orientation==='v'?Math.abs(w.y2-w.y1)<eps:Math.abs(w.x2-w.x1)<eps;
        if(!across)continue;
        const {t,d,len}=project(w,o);
        if(Math.min(Math.abs(t),Math.abs(t-len))<=(plan.wallThickness||.174)+eps&&Math.abs(d)<o.width/2+half-eps)throw Error('Участок заходит в наружный проём');
      }else{
        const host=apertureWall(walls,o);
        if(!host)continue;
        if(host===w){
          const {t,len}=project(host,o);
          if(Math.min(t,len-t)+eps<o.width/2)throw Error('Проём выходит за край перегородки');
        }else if(!parallel(w,host)){
          const {t,d,len}=project(w,o);
          if(t>=-eps&&t<=len+eps&&Math.abs(d)<o.width/2+half-eps){
            const name=partitionSections(plan).find(s=>s.host===host&&s.holes.some(h=>h.id===o.id))?.name;
            throw Error('Участок попадает в проём '+Math.round(o.width*1000)+' мм'+(name?' на '+name:' другой перегородки')+'. Измените сдвиг или положение проёма.');
          }
        }
      }
    }
  }
  rebuildWallRooms(plan,()=>uid('room'));
  if(plan.wallLayoutIssue&&!allowUnconnected)throw Error(plan.wallLayoutIssue);
  const lost=before.rooms.find(r=>r.include!==false&&!plan.rooms.some(v=>v.id===r.id));
  if(lost)throw Error('Разомкнётся помещение «'+lost.name+'». Выберите соседние участки вместе.');
}

// A shared vertex follows the intersection of the translated axis and the
// original support line. Translating both coordinates loses oblique T joints.
function slideJoint(p,axis,dx,dy,support){
  const u=wallAxis(axis),v=wallAxis(support);
  const det=u.ux*v.uy-u.uy*v.ux;
  if(Math.abs(det)<.001)return {x:p.x+dx,y:p.y+dy};
  const travel=(u.ux*dy-u.uy*dx)/det;
  return {x:p.x+travel*v.ux,y:p.y+travel*v.uy};
}

function setClearance(before,sections,first,selected,change){
  const {side,mm}=change.gap;
  if(![0,1].includes(side)||!Number.isSafeInteger(mm)||mm<=0)throw Error('Введите целое число миллиметров больше нуля.');
  const spans=sectionSpans(first,clearanceGuides(before,sections));
  const gap=spans[side],opposite=spans[1-side];
  if(!gap)throw Error('Соседняя стена не найдена.');
  if(mm===gap.mm)return {plan:before,ids:selected};
  if(selected.includes(gap.hit))throw Error('Обе перегородки выбраны. Снимите выделение с соседней.');
  if(opposite&&!selected.includes(opposite.hit)&&mm-gap.mm>=opposite.mm)
    throw Error('Недостаточно места до противоположной стены.');
  // A diagonal support can slide the midpoint along the run. Check the
  // actual rebuilt faces before accepting an edit, correcting if needed.
  let previous=gap.mm,last=0,shift=(mm-gap.mm)*(side?-1:1);
  for(let i=0;i<4;i++){
    const result=editPartitions(before,selected,{mm:shift,allowUnconnected:change.allowUnconnected});
    const updated=partitionSections(result.plan),target=updated.find(s=>s.id===result.ids[0]);
    if(!target)break;
    const value=sectionSpans(target,clearanceGuides(result.plan,updated))[side]?.mm;
    if(value===mm)return result;
    if(value==null||value===previous)break;
    const correction=Math.round((mm-value)*(shift-last)/(value-previous));
    if(!correction||Math.abs(correction)>Math.abs(shift)*2)break;
    previous=value;last=shift;shift+=correction;
  }
  throw Error('Этот размер недоступен. Проверьте примыкания и соседние стены.');
}

export function editPartitions(before,selected,change){
  const next=structuredClone(before);
  const sections=partitionSections(before),targets=sections.filter(s=>selected.includes(s.id));
  const first=sections.find(s=>s.id===selected[0]);
  if(change.add||change.sketch){
    const lines=change.sketch||[change.add];
    if(!lines.length)throw Error('Нарисуйте перегородку.');
    const ids=[];
    for(const line of lines){
      const w={...line,id:uid('wall'),include:true};
      if(![w.x1,w.x2,w.y1,w.y2].every(Number.isFinite))throw Error('Не удалось определить концы перегородки.');
      w.partitionRunId=w.id;
      next.walls.push(w);ids.push(w.id+'#0');
    }
    checkWalls(before,next,change.allowUnconnected);
    return {plan:next,ids};
  }
  if(!first)throw Error('Выберите участок перегородки');
  if(change.gap)return setClearance(before,sections,first,selected,change);
  if(change.endpoint){
    const {index,point}=change.endpoint;
    if(![1,2].includes(index)||![point?.x,point?.y].every(Number.isFinite))throw Error('Укажите конец перегородки');
    const original=first.host, wall=next.walls.find(w=>w.id===original.id);
    const old=index===1?start(wall):end(wall);
    if(!near(old,index===1?start(first.line):end(first.line))||
      next.walls.some(w=>w!==wall&&w.include!==false&&lineDistance(w,old)<eps))
      throw Error('Этот узел связан с другой перегородкой. Сдвиньте участок целиком.');
    wall['x'+index]=round(point.x);
    wall['y'+index]=round(point.y);
    // Keep every existing connection and its openings on the original line.
    for(const s of sections.filter(s=>s.host===original)){
      for(const p of [start(s.line),end(s.line)]){
        if(!near(p,old)&&lineDistance(wall,p)>=eps)throw Error('Конец связан с узлом. Перемещайте его вдоль перегородки.');
      }
      if(s.holes.length&&!parallel(original,wall))throw Error('У перегородки есть проём. Перемещайте конец вдоль её оси.');
    }
    checkWalls(before,next,change.allowUnconnected);
    const selectedPart=partitionSections(next).find(s=>s.host===wall&&
      (index===1?near(start(s.line),start(wall)):near(end(s.line),end(wall))));
    return {plan:next,ids:selectedPart?[selectedPart.id]:[]};
  }
  const remove=!!change.remove;
  const move=!remove&&change.mm!==undefined;
  if(move&&!Number.isFinite(change.mm))throw Error('Укажите целое число миллиметров');
  const dx=move?-first.uy*change.mm/1000:0,dy=move?first.ux*change.mm/1000:0;
  const affected=new Set(targets.filter(s=>!move||parallel(s.line,first.line)).map(s=>s.id));
  const parts=[],owners=new Map();
  for(const w of before.walls){
    const pieces=sections.filter(s=>s.host===w);
    if(!pieces.length){parts.push(structuredClone(w));continue}
    const split=pieces.some(s=>affected.has(s.id))&&pieces.some(s=>!affected.has(s.id));
    let group;
    for(const s of pieces){
      const on=affected.has(s.id);
      if(!group||group.on!==on){
        const id=group?uid('wall'):w.id;
        const wall={...structuredClone(w),id};
        if(split)wall.partitionRunId=w.partitionRunId||w.id;
        group={on,wall,from:s.a,to:s.b};
        parts.push(wall);
      }
      group.to=s.b;
      const a=group.from?at(w,group.from):start(w),b=s.b<length(w)-eps?at(w,s.b):end(w);
      Object.assign(group.wall,{x1:a.x,y1:a.y,x2:b.x,y2:b.y});
      for(const o of s.holes)owners.set(o.id,group);
      s.group=group;
    }
  }
  if(remove){
    // Split only at real junctions, just as for a local move. The first
    // retained piece keeps the original ID even if the first piece was cut.
    const removed=new Set(targets.map(s=>s.group.wall)),kept=new Set();
    for(const s of sections){
      if(removed.has(s.group.wall)||kept.has(s.host))continue;
      s.group.wall.id=s.host.id;
      kept.add(s.host);
    }
    next.walls=parts.filter(w=>!removed.has(w));
    let holes=0;
    for(const key of ['openings','wallGaps']){
      if(!next[key])continue;
      next[key]=next[key].filter(o=>{
        const owner=!o.outer&&owners.get(o.id);
        if(!owner)return true;
        if(removed.has(owner.wall)){holes++;return false}
        o.wallRef='wall:'+owner.wall.id;
        return true;
      });
    }
    // A removal can deliberately merge rooms. Rebuild them by overlap and
    // allow unfinished junctions only in the reversible preview.
    rebuildWallRooms(next,()=>uid('room'));
    if(next.wallLayoutIssue&&!change.allowUnconnected)throw Error(next.wallLayoutIssue);
    const merged=before.rooms.filter(r=>r.include!==false&&!next.rooms.some(t=>t.id===r.id)).map(r=>r.name);
    return {plan:next,ids:[],removed:{count:targets.length,holes,merged,bearing:targets.some(s=>s.host.bearing)}};
  }
  next.walls=parts;
  // Keep the existing room-based takeoff reference while the axes are
  // identical. Dividing a line for a profile edit is not a geometry edit.
  const saved=before.roomLayoutBackup?.axes;
  if(!move&&saved?.length===before.walls.length&&before.walls.every((w,i)=>
    [w.x1,w.y1,w.x2,w.y2].every((v,k)=>saved[i][k]===v))){
    next.roomLayoutBackup.axes=parts.map(w=>[w.x1,w.y1,w.x2,w.y2]);
  }
  const moving=new Set(sections.filter(s=>affected.has(s.id)).map(s=>s.group.wall));
  if(move){
    // Solve both ends from the original node positions, once per joint. A
    // collinear neighbour stays straight when only half a T is displaced.
    const stationary=parts.filter(w=>w.include!==false&&!moving.has(w));
    const changes=[];
    const ring=houseInnerCorners(before);
    const guides=[...stationary,...ring.map((a,i)=>part({},a,ring[(i+1)%ring.length]))]
      .filter(v=>!parallel(first.line,v));
    for(const v of stationary){
      if(parallel(first.line,v))continue;
      for(const i of [1,2]){
        const p=i===1?start(v):end(v);
        if(![...moving].some(w=>lineDistance(w,p)<eps))continue;
        const vx=i===1?v.x2-p.x:v.x1-p.x,vy=i===1?v.y2-p.y:v.y1-p.y;
        const shared=stationary.some(w=>w!==v&&parallel(w,first.line)&&lineDistance(w,p)<eps);
        if(shared&&dx*vx+dy*vy>=0)continue;
        changes.push([v,i,slideJoint(p,first.line,dx,dy,v)]);
      }
    }
    for(const w of moving)for(const i of [1,2]){
      const p=i===1?start(w):end(w);
      const supports=guides.filter(v=>lineDistance(v,p)<eps);
      const q=supports.length ? slideJoint(p,w,dx,dy,supports[0]) : {x:p.x+dx,y:p.y+dy};
      for(const v of supports){
        if(!near(q,slideJoint(p,w,dx,dy,v)))throw Error('В узле сходятся разные оси. Выберите связанные участки вместе.');
        const touchesEnd=near(p,start(v))||near(p,end(v));
        if(lineDistance(v,q)>eps){
          if(!stationary.includes(v))throw Error('Сдвиг выходит за внутренний контур дома.');
          if(!touchesEnd)throw Error('Сдвиг выходит за конец примыкающей стены.');
        }
      }
      changes.push([w,i,q]);
    }
    for(const [v,i,p] of changes){v['x'+i]=round(p.x);v['y'+i]=round(p.y)}
  }else{
    for(const w of moving){
      w.partitionRunId ||= w.id;
      const sip=(w.partitionType||before.partitionDefaultType||change.defaultType)==='sip';
      if(sip&&!w.partitionType)w.partitionType='sip';
      if(change.bearing!=null)w.bearing=change.bearing;
      const profile=change.profile||(!sip&&change.bearing!=null&&roleProfile(w.frameProfile||w.bearingProfile||change.defaultProfile,change.bearing));
      if(profile)Object.assign(w,{partitionType:'frame',frameProfile:profile,bearingProfile:profile});
      if(change.sip)Object.assign(w,{partitionType:'sip',sipThickness:change.sip});
    }
  }
  for(const o of openings(next)){
    const owner=owners.get(o.id);
    if(!owner)continue;
    o.wallRef='wall:'+owner.wall.id;
    if(move&&owner.on){o.x=round(o.x+dx);o.y=round(o.y+dy)}
  }
  checkWalls(before,next,change.allowUnconnected);
  // The cut-out follows the saved construction axes. A change of section
  // only adjusts the clear room faces, including returns at T-junctions.
  if(!move){
    for(const room of next.rooms){
      const savedOpening=before.rooms.find(r=>r.id===room.id)?.ceilingBoundaryPoints;
      if(savedOpening?.length>=3)room.ceilingBoundaryPoints=structuredClone(savedOpening);
    }
  }
  const result=partitionSections(next);
  const ids=[first,...targets.filter(t=>t!==first)].map(s=>{
    const mid=at(s.line,length(s.line)/2);
    if(move&&s.group.on){mid.x+=dx;mid.y+=dy}
    return result.find(r=>r.host===s.group.wall&&lineDistance(r.line,mid)<eps)?.id;
  }).filter(Boolean);
  return {plan:next,ids:[...new Set(ids)]};
}

export function snapPoint(p,plan,axes,threshold){
  return resolvePartitionPoint(p,partitionTargets(plan,{purlins:axes}),threshold).point;
}
