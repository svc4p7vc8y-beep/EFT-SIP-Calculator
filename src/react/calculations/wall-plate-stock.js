import {wallPlacement} from './wall-placement.js';
import {profileHeight} from './attic-partition-profile.js';

const xyz=p=>p?.length===3&&p.every(Number.isFinite);
const along=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
export const isWallPlate=m=>/^КР-М\d+$/.test(m.id)&&m.material==='Мауэрлат';
const dimensions=m=>String(m.profile).split(/[×xх]/).map(Number);
const inNotch=(m,d)=>(m.notches||[]).some(n=>d>=Number(n.offsetMm)&&d<=Number(n.offsetMm)+Number(n.lengthMm));

function inRing([x,y],ring){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
const covered=(s,p)=>s.geometry?.some(([outer,...holes])=>inRing(p,outer)&&!holes.some(h=>inRing(p,h)));

// In the wall drawing the spline is shortened at both ends by the edge boards.
// Check the remaining physical path, including those boards, not just its label.
function fullStud(m,wall,rows){
  if(m.excluded||m.replacedByJamb||m.notches?.length||!m.a||!m.b||Math.abs(m.a[0]-m.b[0])>.01)return false;
  if(!(m.seam||m.role==='jamb'||m.role==='stud'||/стойк/iu.test(m.material)))return false;
  if(m.length!==m.geometricLength||!(m.length>0)||m.role==='opening-insert')return false;
  const x=m.a[0],low=Math.min(m.a[1],m.b[1]),high=Math.max(m.a[1],m.b[1]);
  const top=wall.topProfile?profileHeight(wall.topProfile,x):
    wall.heightStart!=null?wall.heightStart+(wall.heightEnd-wall.heightStart)*x/wall.width:wall.height;
  if(!(x>0&&x<wall.width&&top>0)||!Number.isFinite(high))return false;
  if((wall.openings||[]).some(o=>x>=o.x&&x<=o.x+o.width))return false;
  // An internal crossing of the wall outline at this station means a
  // cutout, header pocket or another interruption in the vertical path.
  for(const poly of wall.geometry||[])for(const ring of poly)for(let i=1;i<ring.length;i++){
    const [x1,y1]=ring[i-1],[x2,y2]=ring[i];
    if((x1>x)===(x2>x))continue;
    const y=y1+(y2-y1)*(x-x1)/(x2-x1);
    if(y>1&&y<top-1)return false;
  }
  const edgeAt=(z,target)=>Math.abs(z-target)<=1||rows.some(e=>{
    if(e.excluded||e.seam||!e.a||!e.b||e.length!==e.geometricLength||e.notches?.length)return false;
    const dx=e.b[0]-e.a[0],u=(x-e.a[0])/dx;
    if(!dx||!(u>=0&&u<=1))return false;
    const center=e.a[1]+u*(e.b[1]-e.a[1]),half=(e.faceWidth||dimensions(e)[1])/2;
    return Math.abs(center-z)<=half+1&&Math.abs(center-target)<=half+1;
  });
  return edgeAt(low,0)&&edgeAt(high,top)?top:false;
}

// All coordinates are in model millimetres. A pile alone never establishes
// support for the top wall plate. Keep the result separate from saw cuts.
export function attachPlateAxes(assembly,surfaces,members){
  const upper=assembly.floors.length;
  const ceiling=surfaces.find(s=>s.id==='Э'+upper+'-ПТ');
  const walls=surfaces.filter(w=>w.floor===upper&&w.exterior&&w.planStart&&w.planEnd&&
    !w.blocked&&!w.coldFrame&&!w.frameOnly&&!w.horizontal&&!w.gable);
  const supports=[];
  for(const wall of walls){
    const rows=members.filter(m=>m.surfaceId===wall.id);
    const {u,origin}=wallPlacement(wall,wall.baseZMm||0,'walls',assembly.floors);
    for(const stud of rows){
      const height=fullStud(stud,wall,rows);
      if(!height)continue;
      const point=origin.map((v,i)=>v+u[i]*stud.a[0]);
      supports.push({stud,wall,u,point,top:origin[2]+height});
    }
  }
  const geometry=new Map(assembly.roofTimbers.filter(t=>t.name==='Мауэрлат').map(t=>[t.id,t]));
  for(const m of members.filter(isWallPlate)){
    const timber=geometry.get(m.id);
    m.plateAxes=[];
    if(!timber||!xyz(timber.worldA)||!xyz(timber.worldB))continue;
    // Resolve the legacy override key before replacing local/absent endpoints.
    const a=m.a=[...timber.worldA],b=m.b=[...timber.worldB];
    m.name=timber.name;
    m.worldA=a;m.worldB=b;
    const dx=b[0]-a[0],dy=b[1]-a[1],span=Math.hypot(dx,dy);
    const [depth,width]=dimensions(m);
    if(m.excluded||timber.excluded||m.length!==m.geometricLength||!(span>0&&depth>0&&width>0)||
       Math.abs(Math.hypot(span,b[2]-a[2])-m.length)>1)continue;
    for(const {stud,wall,u,point,top} of supports){
      if(Math.abs(dx*u[1]-dy*u[0])>1)continue;
      const t=((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(span*span);
      const d=Math.round(t*m.length+1e-7),axis=along(a,b,t);
      const offset=Math.hypot(axis[0]-point[0],axis[1]-point[1]);
      if(d<=0||d>=m.length||offset>Math.min(width,wall.thickness,stud.normalDepthMm||wall.thickness)/2)continue;
      if([d,t*m.length].some(n=>inNotch(m,n)||inNotch(timber,n)))continue;
      const gap=axis[2]-depth/2-top;
      if(Math.abs(gap)>1&&(!ceiling||ceiling.blocked||Math.abs(gap-ceiling.thickness)>1||!covered(ceiling,axis)))continue;
      if(!m.plateAxes.some(s=>s.d===d))m.plateAxes.push({d,axis,wall:wall.id,stud:stud.id,mark:stud.displayMark||stud.id});
    }
    m.plateAxes.sort((l,r)=>l.d-r.d);
  }
}

export function plateAxisText(s){
  return s.wall+' · '+s.mark+' · '+s.axis.map((n,i)=>'XYZ'[i]+' '+Number(n.toFixed(1)).toLocaleString('ru-RU')).join(' / ')+' мм';
}
