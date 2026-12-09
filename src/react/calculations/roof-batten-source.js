// Main-roof battens can be generated both by the established rafter layout and
// by SIP-facet detailing. Compare whole row coverage, since stock joints may be
// split differently. Keep the established IDs and their project overrides.
export function repeatedWarmBattenIds(assembly,warm,faces){
 const repeated=new Set(),signature=items=>items.map(m=>`${m.profile}:${Math.round(m.length)}`).sort().join('|');
 const rows=(items,position,face)=>{const groups=new Map();for(const m of items){const y=position(m);if(!Number.isFinite(y))return null;const key=`${m.profile}:${y.toFixed(2)}`,row=groups.get(key)||{profile:m.profile,y,length:0,min:Infinity,max:-Infinity};row.length+=m.length;for(const p of [m.worldA||m.a,m.worldB||m.b]){if(!p)return null;const u=face.u.reduce((s,n,i)=>s+n*((p[i]??face.origin[i])-face.origin[i]),0);row.min=Math.min(row.min,u);row.max=Math.max(row.max,u);}groups.set(key,row);}return [...groups.values()].sort((a,b)=>a.profile.localeCompare(b.profile)||a.y-b.y);};
 for(const face of faces.filter(f=>f.group==='main'))for(const key of ['laths','counterLaths']){
  const legacy=(assembly[key]||[]).filter(m=>!m.faceId&&m.name===face.name),generated=(warm[key]||[]).filter(m=>m.faceId===face.id);if(!legacy.length||!generated.length)continue;
  let same=legacy.length===generated.length&&signature(legacy)===signature(generated);
  if(!same&&key==='laths'){
   const low=Math.min(...face.polygon.map(p=>p[1])),a=rows(legacy,m=>m.slopeY,face),b=rows(generated,m=>m.worldA?face.v.reduce((s,n,i)=>s+n*(m.worldA[i]-face.origin[i]),0)-low:NaN,face);
   same=!!a&&!!b&&a.length===b.length&&a.every((r,i)=>r.profile===b[i].profile&&Math.abs(r.y-b[i].y)<=1&&Math.abs(r.length-b[i].length)<=generated.length*.001+1&&Math.abs(r.min-b[i].min)<=1&&Math.abs(r.max-b[i].max)<=1);
  }
  if(same)generated.forEach(m=>repeated.add(m.id));
 }return repeated;
}
