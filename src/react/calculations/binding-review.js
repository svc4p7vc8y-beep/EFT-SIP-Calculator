import {bindingPlanRows} from './binding-rows.js';

// All distances are measured from the actual board end, not the pile axis.
// This is a layout proposal. Only the user's confirmed node goes to stockJointPieces.
function supportStations(line,piles) {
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

export function bindingReview(assembly,members,settings,foundation,invalidJoints=new Set()){
  const boards=members.filter(m=>m.bindingId&&!m.excluded);
  const groups=new Map();
  for(const board of boards){
    if(!groups.has(board.bindingId))groups.set(board.bindingId,[]);
    groups.get(board.bindingId).push(board);
  }
  const total=boards.reduce((s,m)=>s+m.length,0);
  const axis=Math.round((foundation?.requiredBoardLength||0)*1000);
  const capacity=Number(settings.stockLengthMm)-2*Number(settings.endAllowanceMm||0);
  const result={total,axis,difference:total-axis,stock:Number(settings.stockLengthMm),conflicts:bindingOverlaps(assembly.binding),packages:[]};
  if(foundation?.bindingType!=='boards'||!['screw','reinforcedConcrete'].includes(assembly.foundationType))return result;
  for(const line of assembly.binding){
    const rows=groups.get(line.id);
    if(!rows)continue;
    const stations=supportStations(line,assembly.piles);
    const used=new Map(),options=[],issues=[],confirmed=[];
    const free=(d,ply)=>{
      const others=used.get(d)||[];
      return others.length<Math.floor(rows.length/2)&&others.every(i=>Math.abs(i-ply)>1);
    };
    function reserve(d,ply){
      if(!used.has(d))used.set(d,[]);
      used.get(d).push(ply);
    }
    const waiting=[];
    for(const row of rows){
      const value=settings.memberOverrides?.[row.key]||{},raw=value.stockBreaksMm;
      if(raw==null||raw===''){if(row.length>capacity)waiting.push(row);continue;}
      if(invalidJoints.has(row.key)){
        issues.push(row.id+' · проверьте отметки и обозначение рабочего узла');
        continue;
      }
      const stops=Array.isArray(raw)?raw.map(Number):String(raw).split(/[;\s]+/).filter(Boolean).map(Number);
      for(const d of stops){
        if(!stations.includes(d)||!free(d,row.ply))issues.push(row.id+' · проверьте опору и разбежку на '+d+' мм');
        reserve(d,row.ply);
      }
      confirmed.push({id:row.id,stops});
    }
    for(const row of waiting){
      const candidates=stations.filter(d=>d<row.length&&free(d,row.ply));
      const stops=row.length===row.geometricLength?suggest(row.length,capacity,candidates):null;
      if(!stops){issues.push(row.id+' · нужен проект стыка или другая длина хлыста');continue;}
      for(const d of stops)reserve(d,row.ply);
      options.push({key:row.key,id:row.id,stops});
    }
    if(options.length||issues.length||confirmed.length)result.packages.push({id:line.id,options,issues,confirmed});
  }
  return result;
}
