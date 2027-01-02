import {productionMark} from './production-assembly.js';
import {planPointToThree} from './plan-3d-orientation.js';

// Several depth slices can describe one notched board. Conversely, a binding
// line has several distinct rows with the same scene id.
export function sameFrameBoard(a,b){
  return a.layer===b.layer && a.id===b.id && a.row===b.row && a.packageIndex===b.packageIndex;
}

function boardName(item,member){
  if(item.autoWindowHeader)return item.name;
  if(item.layer==='laths'||item.layer==='counterLaths')return member.material||item.name;
  if(item.layer==='platforms'){
    if(item.id.includes(':post:'))return 'Стойка · '+member.surface;
    if(item.id.includes(':tie:'))return 'Балка · '+member.surface;
  }
  if(member.supportId && item.name)return item.name;
  return member.name||member.material||item.name||'Деталь каркаса';
}

// Coordinates in the picked mesh, in mm. Placed studs keep surface XY,
// beams use local Y, rafters have their placement baked into their vertices.
function boardAxis(item,member){
  if(item.placement&&member.a&&member.b)return [[...member.a.slice(0,2),0],[...member.b.slice(0,2),0]];
  if(item.layer==='rafters')return [item.a,item.b].map(p=>planPointToThree(p).map(n=>n*1000));
  const half=member.length/2;
  return [[0,-half,0],[0,half,0]];
}

function cutAt(item,member,pieces,point,clips,targetId){
  if(!pieces.length)return member;
  const [a,b]=boardAxis(item,member);
  const delta=b.map((v,i)=>v-a[i]),length=Math.hypot(...delta);
  if(!length)return member;
  const axis=delta.map(v=>v/length);
  const projection=p=>axis.reduce((s,v,i)=>s+p[i]*v,0);
  const start=projection(a),offset=(projection(point)-start)*member.length/length;
  const part=pieces.find(p=>p.id===targetId)||pieces.find(p=>offset<p.stockStartMm+p.length)||pieces.at(-1);
  const lo=part.stockStartMm,hi=lo+part.length;
  clips.push({axis,min:lo>0?start+lo*length/member.length:null,
    max:hi<member.length?start+hi*length/member.length:null});
  return part;
}

export function frameBoardSelection(report,item,point,target=null){
  const clips=[];
  const row=item.layer==='binding'?item.row:undefined;
  const count=row!=null?item.layers:item.packageCount;
  let ply=row??item.packageIndex;
  const members=report.members;
  let member;
  if(row!=null){
    member=members.find(m=>m.bindingId===item.id&&m.ply===row);
  }else if(item.mark && count>1 && item.packageProfile){
    // A built-up post is a single box, unlike a beam with separate ply meshes.
    if(ply==null){
      const width=Number(item.packageProfile.split(/[×xх]/)[0]);
      if(width>0){
        ply=target?.ply??Math.min(count-1,Math.max(0,Math.floor(point[0]/width+count/2)));
        const min=(ply-count/2)*width;
        clips.push({axis:[1,0,0],min,max:min+width});
      }
    }
    member=members.find(m=>m.id===item.mark+'-Д'+(ply+1))||members.find(m=>m.id===item.mark);
  }else member=members.find(m=>m.id===item.id);

  if(!member){
    const length=item.length|| (item.a&&item.b?Math.hypot(...item.b.map((n,i)=>n-item.a[i])):null);
    return {name:item.name||item.material||'Элемент каркаса',profile:item.profile,length,
      status:item.referenceOnly?'Справочно · без позиции в раскрое':'Без позиции в раскрое',clips,sourceId:item.id};
  }
  const pieces=(report.fabricationMembers||[]).filter(m=>m.assemblyMemberId===member.id);
  const part=cutAt(item,member,pieces,point,clips,target?.id);
  const stock=report.timberStock;
  const bar=stock?.bars?.find(b=>b.parts.some(p=>p.id===part.id));
  const entry=bar?.parts.find(p=>p.id===part.id);
  const packageOnly=ply!=null&&count>1&&member.id===item.mark;
  const status=member.excluded?'Исключена из раскроя':
    stock?.heldSupports?.includes(part.id)?'До согласования узла · без карты распила':
    member.designedSplice&&member.frameAxes?.[0]?.stud==='ОП-КН-5'&&stock?.unplaced?.includes(part.id)?
      'Конёк Б · '+member.frameAxes[0].d+' + '+(member.length-member.frameAxes[0].d)+' мм · до согласования узла':
    stock?.unplaced?.includes(part.id)?'Не размещена на заготовке':
    !bar?'Без карты распила':'';
  return {
    sourceId:member.id,partId:part.id,name:boardName(item,member),
    mark:productionMark(entry||part),bar:bar?.id,profile:packageOnly?item.packageProfile:part.profile,
    length:part.length,cutLength:entry?.length??part.cutLength,clips,status,packageOnly,
    ply:ply!=null&&count>1?String(ply+1)+'/'+count:null
  };
}

// Display marks repeat. Navigate only by physical ID, following a cut back
// to its assembly member before resolving the particular row / post ply.
export function frameBoardById(report,items,id){
  const piece=report.fabricationMembers?.find(p=>p.id===id);
  const member=report.members.find(m=>m.id===(piece?.assemblyMemberId||id));
  if(!member||member.excluded)return null;
  for(const item of items){
    let ply;
    if(member.bindingId){
      if(item.layer!=='binding'||item.id!==member.bindingId||item.row!==member.ply)continue;
    }else if(item.mark&&member.supportId&&member.id.startsWith(item.mark+'-Д')){
      ply=Number(member.id.slice(item.mark.length+2))-1;
      if(!(ply>=0&&ply<item.packageCount)||item.packageIndex!=null&&item.packageIndex!==ply)continue;
    }else if(item.id!==member.id)continue;
    const board=frameBoardSelection(report,item,[0,0,0],{id,ply});
    if(board.sourceId===member.id&&(!piece||piece.id===board.partId))return {...board,item};
  }
  return null;
}
