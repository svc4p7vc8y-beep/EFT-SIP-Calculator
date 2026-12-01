const profile=name=>{const m=String(name).match(/(\d+(?:[.,]\d+)?)\s*[×xх*]\s*(\d+(?:[.,]\d+)?)/);return m?m.slice(1).map(v=>Number(v.replace(',','.'))).sort((a,b)=>a-b):null;};
const eligible=row=>['м³','м3','м.п.','м'].includes(row.unit)&&/доск|рейк|брусок/i.test(row.name)&&!/террасн|имитац|пакет|комплект|термобрус/i.test(row.name);
export function beamBoardOptions(project) {
 const groups=new Map();
 for(const row of project.priceMat||[]){if(!eligible(row))continue;const p=profile(row.name);if(!p)continue;const finish=/строган/i.test(row.name)?'planed':'project',key=`${finish}:${p.join('×')}`;if(!groups.has(key))groups.set(key,{key,thickness:p[0],depth:p[1],finish,label:`${p.join('×')} мм`,catalogId:row.id});}
 return [...groups.values()].sort((a,b)=>Number(b.finish==='planed')-Number(a.finish==='planed')||a.thickness-b.thickness||a.depth-b.depth);
}
export function beamBoardCatalog(project,member) {
 const c=member.beamPackage,p=profile(member.packageProfile);if(!p)return null;
 const rows=(project.priceMat||[]).filter(row=>eligible(row)&&profile(row.name)?.join('×')===p.join('×')&&(c?.finish!=='planed'||/строган/i.test(row.name)));
 return rows.find(row=>row.id===member.estimateCatalogId)||rows.find(row=>(/строган/i.test(row.name))===(c?.finish==='planed'))||rows[0]||null;
}
