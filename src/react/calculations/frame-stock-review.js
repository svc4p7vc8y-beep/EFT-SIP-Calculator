import {choosePlateLayouts} from './plate-layout.js';
import {bindingPlanRows} from './binding-rows.js';
import {supportStations} from './binding-review.js';
import {stockJointPieces} from './member-stock-joints.js';

const xyDistance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const pointAt=(a,b,d)=>a.map((v,k)=>v+(b[k]-v)*d/(xyDistance(a,b)||1));
export function projection(p,a,b){
  const length=xyDistance(a,b)||1;
  const d=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/length;
  return {d,offset:xyDistance(p,pointAt(a,b,Math.max(0,Math.min(length,d))))};
}

export function boardStation(line,d){
  const row=bindingPlanRows(line)[0],startOffset=projection(row.a,line.a,line.b).d;
  return pointAt(line.a,line.b,d+startOffset).map(Math.round);
}

// What-if only. Along a straight uniform package the oldest uncut ply can
// always take the next station (exchange the two remaining suffixes).
// Track three last joints. Prefer fewer NEW axes, then fewer cuts.
export function distinctJointPreview(entry,line,piles,capacity){
  if(!line||entry.blocked||entry.confirmed.length||entry.options.length!==3||!entry.shared.length||!(capacity>0))return null;
  const length=entry.options[0].lengths.reduce((a,b)=>a+b,0);
  const old=supportStations(line,piles).filter(d=>d>0&&d<length);
  if(old.length>16)return null;
  const offset=projection(line.a,bindingPlanRows(line)[0].a,bindingPlanRows(line)[0].b).d;
  const bounds=[Math.max(0,offset),...old,Math.min(length,offset+xyDistance(line.a,line.b))];
  const mids=bounds.slice(1).map((d,i)=>Math.round((d+bounds[i])/2))
    .filter(d=>d>0&&d<length&&!old.includes(d));
  const candidates=[...new Set([...old,...mids])].sort((a,b)=>a-b);
  let states=[{last:[0,0,0],cuts:[],added:[]}];
  const better=(a,b)=>!b||a.added.length<b.added.length||a.added.length===b.added.length&&a.cuts.length<b.cuts.length;
  for(const d of candidates){
    const map=new Map();
    for(const s of states){
      if(d-s.last[0]>capacity)continue;
      map.set(s.last.join(','),s);
      const next={last:[s.last[1],s.last[2],d],cuts:[...s.cuts,d],added:old.includes(d)?s.added:[...s.added,d]};
      if(better(next,map.get(next.last.join(','))))map.set(next.last.join(','),next);
    }
    states=[...map.values()];
  }
  let best;
  for(const s of states)if(length-s.last[0]<=capacity&&better(s,best))best=s;
  return best?{added:best.added.map(d=>({d,axis:boardStation(line,d)})),rows:[0,1,2].map(i=>best.cuts.filter((_,k)=>k%3===i))}:null;
}

// A proposed cut is always on an identified axis. Minimise pieces, then
// balance offcuts. No silent splitting and no modification of manual nodes.
export function stockRoute(length,capacity,stations){
  if(!(capacity>0&&length>capacity))return null;
  const points=[0,...[...new Set(stations)].filter(n=>Number.isInteger(n)&&n>0&&n<length).sort((a,b)=>a-b),length];
  const best=[{cuts:[],score:0}];
  for(let i=1;i<points.length;i++){
    for(let j=i-1;j>=0&&points[i]-points[j]<=capacity;j--){
      const prev=best[j];
      if(!prev||prev.cuts.length>100)continue;
      const score=prev.score+(points[i]-points[j])**2,current=best[i];
      if(!current||prev.cuts.length+1<current.cuts.length||prev.cuts.length+1===current.cuts.length&&score<current.score)
        best[i]={cuts:[...prev.cuts,points[i]],score};
    }
  }
  const route=best.at(-1)?.cuts;
  if(route?.at(-1)!==length)return null;
  return {stops:route.slice(0,-1),lengths:route.map((v,i)=>v-(route[i-1]||0))};
}

function wallOpenings(assembly){
  return assembly.floors.flatMap(f=>f.openings||[]);
}
function overOpening([x,y],opening){
  const h=opening.orientation==='h';
  return Math.abs(h?y-opening.y:x-opening.x)<=100&&Math.abs(h?x-opening.x:y-opening.y)<=opening.width/2;
}

export function longMemberPlans(report){
  const {assembly,settings,members}=report;
  const pending=new Set(report.unplacedMembers.map(m=>m.id));
  const plans=[];
  // Keep the edge board and the two plates on distinct stud axes. Respect
  // previous choices even if an earlier proposal is no longer pending.
  const taken=new Map();
  function reserve(item,stops){
    if(!item.a||!item.b||!item.surfaceId?.includes('-ПГ'))return;
    if(!taken.has(item.surfaceId))taken.set(item.surfaceId,new Set());
    for(const d of stops)taken.get(item.surfaceId).add(item.a[0]+Math.sign(item.b[0]-item.a[0])*Number(d));
  }
  for(const item of members){
    const raw=settings.memberOverrides?.[item.key]?.stockBreaksMm;
    if(raw&&!item.excluded)reserve(item,Array.isArray(raw)?raw:String(raw).split(/[;\s]+/));
  }
  for(const item of members){
    const stock=Number(item.stockLengthMm||settings.stockLengthMm),capacity=stock-2*Number(settings.endAllowanceMm||0);
    if(item.excluded||item.bindingId||(item.cutLength??item.length+stock-capacity)<=stock||!pending.has(item.id))continue;
    const manual=settings.memberOverrides?.[item.key];
    let basis='',stations=[],reason='',group=item.surface;
    if(manual?.stockBreaksMm||manual?.nodeRef?.trim()||item.geometricLength!==item.length)reason='Есть ручная правка. Проверьте её в карточке детали.';
    else if(item.tailCheck){
      const c=item.tailCheck;
      reason=c.reason||('От опоры до конька '+Math.round(c.core)+' мм, свес по скату '+Math.round(c.eave)+' мм. Требуется согласованный узел кобылки.');
    }
    else if(item.plateAxes||item.frameAxes){
      if(item.axisProblem)reason=item.axisProblem;
      basis=item.axisBasis||'Полноразмерные стойки и соединители наружных СИП-стен верхнего этажа';
      stations=(item.plateAxes||item.frameAxes).map(s=>s.d);
    }else if(item.surfaceId?.includes('-ПГ')&&item.a&&item.b&&item.a[1]===item.b[1]){
      basis='Стойки перегородки';
      const studs=members.filter(m=>m.surfaceId===item.surfaceId&&!m.excluded&&m.a&&m.b&&m.a[0]===m.b[0]&&
        /стойк/i.test(m.material)&&!/проём|проем/i.test(m.material)&&!taken.get(item.surfaceId)?.has(m.a[0])&&
        Math.min(m.a[1],m.b[1])<=item.a[1]+25&&Math.max(m.a[1],m.b[1])>=item.a[1]-25);
      stations=studs.map(m=>Math.round((m.a[0]-item.a[0])*Math.sign(item.b[0]-item.a[0])));
    }else if(item.kind==='rim'||item.name==='Мауэрлат'&&!report.surfaces&&item.a?.length===2&&item.b?.length===2){
      const plate=item.name==='Мауэрлат';
      const openings=plate?wallOpenings(assembly):[];
      basis=plate?'Проекция свай на стену вне проёмов':'Проекция опор под краем настила';
      const width=Number(String(item.profile).split(/[×хx]/)[plate?1:0]);
      const binding=assembly.binding.filter(line=>Math.abs((line.a[0]-line.b[0])*(item.a[1]-item.b[1])-(line.a[1]-line.b[1])*(item.a[0]-item.b[0]))<1);
      for(const pile of assembly.piles){
        const {d,offset}=projection(pile,item.a,item.b);
        const point=pointAt(item.a,item.b,d);
        const overlaps=binding.some(line=>projection(pile,line.a,line.b).offset<1&&offset<(Number(line.profile.split(/[×хx]/)[0])*line.layers+width)/2);
        if(overlaps&&!openings.some(o=>overOpening(point,o)))stations.push(Math.round(d));
      }
    }
    stations=stations.filter(d=>!(item.notches||[]).some(n=>d>n.offsetMm&&d<n.offsetMm+n.lengthMm));
    const route=reason?null:stockRoute(item.length,capacity,stations);
    if(route&&item.role!=='brace')reserve(item,route.stops);
    if(!route&&!reason){
      const positions=[0,...stations.filter(d=>d>0&&d<item.length).sort((a,b)=>a-b),item.length];
      const gap=positions.findIndex((d,i)=>i>0&&d-positions[i-1]>capacity);
      const between=gap>0?'Между отметками '+positions[gap-1]+' и '+positions[gap]+' мм нет подходящей оси для стыка. ':'';
      reason=between+(item.name==='Мауэрлат'?'Сверьте опоры на стене вне окон и дверей.':
        item.kind==='rim'?'Проверьте примыкание внутренней доски к дому и опору под стыком.':
        'Уточните опирание и рабочий узел вручную.');
    }
    plans.push({item,group,stock,capacity,basis,reason,route});
  }
  return choosePlateLayouts(report,plans);
}

export function applyStockRoute(settings,plan,node,checked){
  const {item,route,capacity}=plan;
  const old=settings.memberOverrides?.[item.key]||{};
  if(!route||!checked||!node.trim()||old.stockBreaksMm||old.nodeRef?.trim()||old.exclude)return null;
  const axisRef=route.axes?{plateReference:JSON.stringify([item.a,item.b,item.profile,route.axes])}:{};
  const overrides={...settings.memberOverrides,[item.key]:{...old,...axisRef,nodeRef:node.trim(),stockBreaksMm:route.stops.join(' ')}};
  const {issues,pieces}=stockJointPieces([item],{...settings,memberOverrides:overrides});
  if(issues.length||!pieces.length||pieces.some(m=>m.length>capacity||m.cutLength>plan.stock))return null;
  return overrides;
}
