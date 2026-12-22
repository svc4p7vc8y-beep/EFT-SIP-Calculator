export function rafterEndOutline(a,b,depth) {
 const run=Math.hypot(b[0]-a[0],b[1]-a[1]),length=Math.hypot(run,b[2]-a[2]);
 if(!(run>0&&depth>0&&length>0))return null;
 const shift=-(b[2]-a[2])/run*depth/2,upperAtEnd=b[2]>=a[2];
 const outline=[[-length/2+(upperAtEnd?0:-shift),-depth/2],[length/2+(upperAtEnd?-shift:0),-depth/2],[length/2+(upperAtEnd?shift:0),depth/2],[-length/2+(upperAtEnd?0:shift),depth/2]];
 return {outline,blankLength:Math.ceil(length+Math.abs(shift))};
}

const section=m=>String(m.profile).split(/[×xх]/).map(Number);
function upperEnd(m){
 const a=m.worldA,b=m.worldB;
 if(!a||!b||Math.abs(a[2]-b[2])<.001||m.excluded)return null;
 const [top,low,end]=a[2]>b[2]?[a,b,m.endA]:[b,a,m.endB];
 if(end?.length&&!end.some(x=>x.kind==='ridge'))return null;
 const dx=low[0]-top[0],dy=low[1]-top[1],run=Math.hypot(dx,dy);
 if(run<1)return null;
 return {m,top,ux:dx/run,uy:dy/run,slope:(top[2]-low[2])/run,tagged:end?.some(x=>x.kind==='ridge')};
}
function under(r,{top,ux,uy}){
 const a=r.worldA,b=r.worldB,x=b[0]-a[0],y=b[1]-a[1],len=Math.hypot(x,y);
 if(!len||Math.abs(x*ux+y*uy)>.001*len)return false;
 const t=((top[0]-a[0])*x+(top[1]-a[1])*y)/len;
 return t>=-.5&&t<=len+.5&&Math.abs((top[0]-a[0])*y-(top[1]-a[1])*x)<.5*len;
}

// Model-space measurements in mm. Preserve the roof surfaces and axis lengths.
// Only the upper, plumb end is automatic. A valley end is a separate joint.
export function fitGableEnds(assembly,settings){
 const ridges=assembly.roofTimbers.filter(r=>['ridge','ridge-package'].includes(r.roofMemberKind)&&r.worldA&&r.worldB&&!r.excluded);
 const ends=assembly.rafters.map(upperEnd).filter(Boolean);
 const members=new Map(assembly.members.map(m=>[m.id,m]));
 const missing=[],levels=new Map();
 let count=0;
 for(const end of ends){
   const {m,top,ux,uy,slope}=end;
   const pair=ends.find(e=>e!==end&&ux*e.ux+uy*e.uy<-.99999&&Math.hypot(...top.map((x,i)=>x-e.top[i]))<.5);
   const supports=ridges.filter(r=>under(r,end));
   if(!pair&&!end.tagged&&!supports.length)continue;
   if(end.tagged&&!supports.length&&!pair&&!assembly.roofModel?.edges?.some(r=>r.kind==='ridge'&&under({worldA:r.a,worldB:r.b},end)))continue;
   const depth=section(m)[1],cut=rafterEndOutline(m.worldA,m.worldB,depth);
   if(!cut)continue;
   count++;
   if(!pair)missing.push(m.id);
   Object.assign(m,{endCutOutline:cut.outline,ridgeMate:pair?.m.id||null});
   const member=members.get(m.id);
   if(member)Object.assign(member,{endCutOutline:cut.outline,cutLength:cut.blankLength+2*Number(settings.endAllowanceMm||0),
     processing:'Вертикальный зарез по оси конька. '+(pair?'Встречное стропило '+pair.m.id+'.':'Нет встречной ноги на оси. Проверить узел.')+
       (m.compoundCutRequired?' Сложный запил у ендовы или ребра по проекту.':' Опирание и крепёж по проекту.')});
   for(const r of supports){
     const [width,height]=section(r);
     // Clear both top corners of the ridge timber, not only its centreline.
     const center=top[2]-depth/2*Math.hypot(1,slope)-width/2*slope-height/2;
     if(Number.isFinite(center))levels.set(r,Math.min(levels.get(r)??Infinity,center));
   }
 }
 for(const [r,level] of levels){
   if(Math.abs(r.worldA[2]-r.worldB[2])>.5)continue;
   const z=Math.min(level,r.worldA[2]);
   for(const key of ['worldA','worldB'])r[key]=[...r[key].slice(0,2),z];
   const m=members.get(r.id);
   if(m)Object.assign(m,{worldA:r.worldA,worldB:r.worldB});
 }
 assembly.ridgeChecks={count,missing};
}
