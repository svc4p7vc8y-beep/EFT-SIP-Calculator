import {bindingPlanRows,BINDING_STOCK_MM} from './binding-rows.js';

// Board packages on piles use the same six-metre stock as foundation procurement.
export const usesPileBoards=(assembly,foundation)=>foundation?.bindingType==='boards'&&['screw','reinforcedConcrete'].includes(assembly.foundationType);

// All distances are measured from the actual board end, not the pile axis.
// This is a layout proposal. Only the user's confirmed node goes to stockJointPieces.
export function supportStations(line,piles) {
  const {a,b}=line,dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  const start=bindingPlanRows(line)[0].a;
  const stations=[];
  for(const [x,y] of piles){
    if(Math.abs((x-a[0])*dy-(y-a[1])*dx)>length)continue;
    const d=Math.round(((x-start[0])*dx+(y-start[1])*dy)/length);
    const offset=((x-a[0])*dx+(y-a[1])*dy)/length;
    if(offset>1&&offset<length-1&&d>0)stations.push(d);
  }
  return [...new Set(stations)].sort((a,b)=>a-b);
}

function occupiedBox(line){
  const [x,y]=line.a,axis=y===line.b[1]?0:x===line.b[0]?1:-1;
  if(axis<0)return null;
  const half=Number(line.profile.split(/[×xх]/)[0])*line.layers/2;
  const board=bindingPlanRows(line)[0];
  const box=[0,1].map(i=>axis===i?[Math.min(board.a[i],board.b[i]),Math.max(board.a[i],board.b[i])]:[line.a[i]-half,line.a[i]+half]);
  return {id:line.id,group:line.group,box};
}

export function bindingOverlaps(lines){
  const boxes=lines.map(occupiedBox).filter(Boolean).sort((a,b)=>a.box[0][0]-b.box[0][0]);
  const conflicts=[];
  for(let i=0;i<boxes.length;i++){
    const a=boxes[i];
    for(let j=i+1;j<boxes.length&&boxes[j].box[0][0]<a.box[0][1]-.01;j++){
      const b=boxes[j];
      const sizes=a.box.map(([lo,hi],k)=>Math.min(hi,b.box[k][1])-Math.max(lo,b.box[k][0]));
      if(sizes.every(n=>n>.01))conflicts.push({ids:[a.id,b.id],sizes,platform:a.group==='platform'||b.group==='platform'});
    }
  }
  return conflicts;
}

function suggest(length,capacity,available){
  const cuts=[];
  let start=0;
  while(length-start>capacity){
    let next;
    for(const d of available){
      if(d>start+capacity)break;
      if(d>start)next=d;
    }
    if(!next||cuts.length>=100)return null;
    cuts.push(next);start=next;
  }
  return cuts;
}

// Try all usable support assignments for three plies. Prefer distinct piles,
// then fewer cuts. Only the two outer rows may form a review-only double joint.
function threePlies(stations,length,capacity,locked){
  if(capacity<=0||stations.length>32)return null;
  let states=[{rows:[[],[],[]],last:[0,0,0],shared:0,cuts:0,shortest:length}];
  const better=(a,b)=>!b||a.shared<b.shared||a.shared===b.shared&&
    (a.cuts<b.cuts||a.cuts===b.cuts&&a.shortest>b.shortest);
  for(const d of stations){
    const choices=[0,1,2,4,5].filter(mask=>locked.every((stops,i)=>!stops||stops.includes(d)===!!(mask&(1<<i))));
    const next=new Map();
    for(const state of states){
      if(state.last.some(start=>d-start>capacity))continue;
      for(const mask of choices){
        const last=state.last.slice(),rows=state.rows.slice();
        let {shortest,cuts}=state;
        for(let i=0;i<3;i++)if(mask&(1<<i)){
          shortest=Math.min(shortest,d-last[i]);
          last[i]=d;rows[i]=[...rows[i],d];cuts++;
        }
        const key=last.join(','),item={last,rows,cuts,shortest,shared:state.shared+Number(mask===5)};
        if(better(item,next.get(key)))next.set(key,item);
      }
    }
    states=[...next.values()];
  }
  let best;
  for(const state of states){
    const rest=state.last.map(start=>length-start);
    if(rest.some(d=>d>capacity))continue;
    state.shortest=Math.min(state.shortest,...rest);
    if(better(state,best))best=state;
  }
  return best?.rows;
}

export function bindingJointOverrides(overrides,entry,node,checked){
  const ref=node.trim();
  if(!ref||entry.blocked||entry.requiresReview&&!checked)return null;
  const result={...overrides};
  for(const row of [...entry.confirmed,...entry.options]){
    const old=result[row.key]||{};
    if(entry.options.includes(row)){
      if(old.stockBreaksMm)return null;
      result[row.key]={...old,stockBreaksMm:row.stops.join(' '),nodeRef:old.nodeRef?.trim()||ref};
    }
    if(entry.requiresReview){
      result[row.key]={...result[row.key],bindingJointApproval:{signature:entry.signature,ref,nodeRef:result[row.key].nodeRef}};
    }
  }
  return result;
}

export function bindingReview(assembly,members,settings,foundation,invalidJoints=new Map(),supportsByPackage){
  const boards=members.filter(m=>m.bindingId&&!m.excluded);
  const groups=new Map();
  for(const board of boards){
    if(!groups.has(board.bindingId))groups.set(board.bindingId,[]);
    groups.get(board.bindingId).push(board);
  }
  const total=boards.reduce((s,m)=>s+m.length,0);
  const axis=Math.round((foundation?.requiredBoardLength||0)*1000);
  const stock=usesPileBoards(assembly,foundation)?BINDING_STOCK_MM:Number(settings.stockLengthMm);
  const capacity=stock-2*Number(settings.endAllowanceMm||0);
  const result={total,axis,difference:total-axis,stock,conflicts:bindingOverlaps(assembly.binding),packages:[]};
  if(!usesPileBoards(assembly,foundation))return result;
  for(const line of assembly.binding){
    const rows=groups.get(line.id)?.sort((a,b)=>a.ply-b.ply);
    if(!rows)continue;
    const stations=supportsByPackage?.get(line.id)||supportStations(line,assembly.piles);
    const used=new Map(),options=[],issues=[],confirmed=[],waiting=[];
    const reserve=(row,stops,list)=>{
      const lengths=[...stops,row.length].map((d,i)=>d-(stops[i-1]||0));
      list.push({key:row.key,id:row.id,ply:row.ply,stops,lengths});
      if(lengths.some(d=>d>capacity))issues.push(row.id+' · с припусками деталь длиннее 6 м');
      for(const d of stops){
        if(!used.has(d))used.set(d,[]);
        used.get(d).push(row);
      }
    };
    for(const row of rows){
      const raw=settings.memberOverrides?.[row.key]?.stockBreaksMm;
      if(raw==null||raw===''){if(row.length>capacity)waiting.push(row);continue;}
      if(invalidJoints.has(row.key)){
        issues.push(invalidJoints.get(row.key));
        continue;
      }
      const stops=Array.isArray(raw)?raw.map(Number):String(raw).split(/[;\s]+/).filter(Boolean).map(Number);
      reserve(row,stops,confirmed);
    }
    if(!waiting.length&&!confirmed.length&&!issues.length)continue;
    const length=rows[0].length;
    const triple=line.layers===3&&rows.length===3&&rows.every((r,i)=>r.ply===i&&r.length===length&&r.length===r.geometricLength);
    const candidates=stations.filter(d=>d>0&&d<length);
    const layout=triple&&waiting.length&&!issues.length?
      threePlies(candidates,length,capacity,rows.map(r=>confirmed.find(c=>c.key===r.key)?.stops)):null;
    for(const row of waiting){
      const available=candidates.filter(d=>{
        const others=used.get(d)||[];
        return others.length<Math.floor(rows.length/2)&&others.every(o=>Math.abs(o.ply-row.ply)>1);
      });
      const stops=layout?.[row.ply]??(row.length===row.geometricLength?suggest(row.length,capacity,available):null);
      if(!stops){issues.push(row.id+' · не хватает подходящих опор для доски 6 м. Проверьте свайное поле и ручные отметки.');continue;}
      reserve(row,stops,options);
    }
    const shared=[];
    for(const [d,at] of used){
      if(at.length<2)continue;
      if(triple&&at.length===2&&Math.abs(at[0].ply-at[1].ply)===2)shared.push(d);
      else if(at.length>Math.floor(rows.length/2)||at.some(a=>at.some(b=>Math.abs(a.ply-b.ply)===1)))
        issues.push(line.id+' · недопустимое совпадение стыков на '+d+' мм. Измените ручные отметки.');
    }
    shared.sort((a,b)=>a-b);
    const signature=shared.length?JSON.stringify([stations,...[...confirmed,...options].sort((a,b)=>a.ply-b.ply).map(r=>[r.key,r.stops])]):'';
    const approved=!!signature&&!options.length&&confirmed.length===3&&confirmed.every(({key})=>{
      const approval=settings.memberOverrides?.[key]?.bindingJointApproval;
      return approval?.signature===signature&&typeof approval.ref==='string'&&approval.ref.trim()&&
        approval.nodeRef===settings.memberOverrides[key].nodeRef;
    });
    const requiresReview=shared.length>0&&!approved;
    const pendingManual=requiresReview&&shared.some(d=>confirmed.filter(r=>r.stops.includes(d)).length>1);
    result.packages.push({id:line.id,options,issues,confirmed,shared,signature,approved,requiresReview,pendingManual,blocked:issues.length>0});
  }
  return result;
}
