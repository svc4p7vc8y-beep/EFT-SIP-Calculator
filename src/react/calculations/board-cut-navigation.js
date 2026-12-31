// A bar can be shared by different surfaces. Scope filters bars, not their physical contents.
export function boardCutIndex(report){
  const pieces=report.fabricationMembers||report.members;
  const byId=new Map(pieces.map(m=>[m.id,m]));
  const byParent=new Map();
  const scope=report.scopeMembers&&new Set(report.scopeMembers.map(m=>m.id));
  const rows=new Map(),groups=[];
  function add(key,label,ids,bar){
    const parts=ids.map(id=>byId.get(id)).filter(Boolean);
    if(!parts.length)return;
    const group={key,label,parts,bar};
    groups.push(group);
    parts.forEach(m=>{
      rows.set(m.id,group);
      if(m.assemblyMemberId){
        const list=byParent.get(m.assemblyMemberId)||[];
        list.push(m);
        byParent.set(m.assemblyMemberId,list);
      }
    });
  }
  for(const bar of report.timberStock.bars){
    add(bar.id,bar.id+' · '+bar.profile,bar.parts.map(p=>p.id),bar);
  }
  const pending=(report.timberStock.heldSupports||[]).filter(id=>!scope||scope.has(id));
  add('unplaced','Не размещены на хлысте',report.timberStock.unplaced);
  add('held','До согласования узла',pending);
  for(const list of byParent.values())list.sort((a,b)=>a.stockStartMm-b.stockStartMm);
  return {groups,rows,byId,byParent};
}

export function locateBoardCut(index,selection){
  const id=index.rows.has(selection)?selection:index.byParent.get(selection)?.[0]?.id;
  const group=selection?index.rows.get(id):index.groups[0];
  const part=index.byId.get(id)||group?.parts[0];
  return {part,group,related:index.byParent.get(part?.assemblyMemberId)||[]};
}
