export function rafterEndOutline(a,b,depth) {
 const run=Math.hypot(b[0]-a[0],b[1]-a[1]),length=Math.hypot(run,b[2]-a[2]);
 if(!(run>0&&depth>0&&length>0))return null;
 const shift=-(b[2]-a[2])/run*depth/2,upperAtEnd=b[2]>=a[2];
 const outline=[[-length/2+(upperAtEnd?0:-shift),-depth/2],[length/2+(upperAtEnd?-shift:0),-depth/2],[length/2+(upperAtEnd?shift:0),depth/2],[-length/2+(upperAtEnd?0:shift),depth/2]];
 return {outline,blankLength:Math.ceil(length+Math.abs(shift))};
}

const section=m=>String(m.profile).split(/[×xх]/).map(Number);

// The two purchased 100 × 50 rows sit immediately below the paired rafters.
// The top corner 50 mm off the ridge axis is lower than the apex.
export function layeredRidgeTop(rafters,across){
  return Math.min(...rafters.map(r=>{
    const depth=section(r)[1],ny=Math.abs(r.normal?.[across]),nz=r.normal?.[2];
    return nz>0&&depth>0?r.worldB[2]-(depth/2+50*ny)/nz:NaN;
  }));
}

export function positionRidgeRow(wood,member,top,index){
  const z=top-25-50*index;
  Object.assign(wood,{worldA:[...wood.a.slice(0,2),z],worldB:[...wood.b.slice(0,2),z],
    normal:[0,0,1],flat:false,estimateIds:['roof:layered-ridge-boards','roof:layered-ridge-work'],
    name:index===0?'Коньковая доска · верхний ряд':'Коньковая доска · нижний ряд'});
  // Keep the original local a/b fields out of the override fingerprint.
  Object.assign(member,{worldA:wood.worldA,worldB:wood.worldB,name:wood.name});
}

export function placeLayeredRidges(assembly){
  if(assembly.roofShape!=='gable'||assembly.usesRoofPlanes||assembly.rafterSystem!=='layered')return;
  const across=assembly.axis==='x'?1:0;
  const rows=assembly.roofTimbers.filter(t=>/^КР-КН[12]-\d+$/.test(t.id)&&t.a&&t.b);
  if(!rows.length)return;
  const pairs=assembly.rafters.filter(r=>r.ridgeMate&&!r.excluded&&r.worldB&&
    Math.abs(r.worldB[across]-rows[0].a[across])<1);
  const top=layeredRidgeTop(pairs,across);
  if(!Number.isFinite(top)||pairs.some(r=>Math.abs(r.worldB[2]-pairs[0].worldB[2])>1)){
    assembly.issues.push('Коньковые доски: нет общей отметки встречных стропил. Проверьте геометрию конька.');
    return;
  }
  for(const row of rows){
    const member=assembly.members.find(m=>m.id===row.id);
    if(member)positionRidgeRow(row,member,top,row.id.startsWith('КР-КН1-')?0:1);
  }
  const along=1-across;
  const clashes=assembly.supports.filter(s=>s.role==='purlin'&&s.autoLayout==='layered-frame'&&!s.excluded&&
    rows.some(row=>Math.abs(s.a[across]-row.a[across])<125&&
      Math.abs(s.a[2]-row.worldA[2])<(s.heightMm+50)/2&&
      s.a[along]<row.b[along]&&s.b[along]>row.a[along]));
  if(clashes.length)assembly.issues.push('Коньковые доски пересекают прогон рамы '+
    [...new Set(clashes.map(s=>s.group))].join(', ')+'. Проверьте высоту и узел опирания до распила.');
}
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
