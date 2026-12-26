import {bindingTopMm} from './foundation-geometry.js';
import {envelopeGeometry} from './envelope-geometry.js';

const pos=(p,[x,y])=>p.origin.map((q,i)=>q+p.u[i]*x+p.v[i]*y);
const size=m=>m.profile.split(/[×xх]/).map(Number);
const valid=m=>!m.excluded&&m.length===m.geometricLength&&m.profile===m.estimateProfile;
const clear=(m,d)=>!(m.notches||[]).some(n=>d>=n.offsetMm-1&&d<=n.offsetMm+n.lengthMm+1);
function add(m,d,axis,wall,stud,mark){
  d=Math.round(d);
  if(d>0&&d<m.length&&clear(m,d)&&axis.every(Number.isFinite)&&!m.frameAxes.some(e=>e.d===d))
    m.frameAxes.push({d,axis,wall,stud,mark:mark||stud});
}

function rim(m,assembly,project){
  m.axisBasis='Периметр · опора на обвязку над сваей';
  if(!valid(m)||!project.services.foundation||m.a.length!==3||m.a[2]!==m.b[2])return;
  const [width,depth]=size(m),top=bindingTopMm(project);
  if(Math.abs(m.a[2]-depth/2-top)>1){
    m.axisProblem='Низ доски и верх обвязки расходятся на '+Math.round(Math.abs(m.a[2]-depth/2-top))+' мм. Требуется узел опирания.';
    return;
  }
  const dx=m.b[0]-m.a[0],dy=m.b[1]-m.a[1],len=Math.hypot(dx,dy);
  if(!len||Math.abs(len-m.length)>1)return;
  for(const b of assembly.binding){
    if(b.excluded)continue;
    const bx=b.b[0]-b.a[0],by=b.b[1]-b.a[1],bl=Math.hypot(bx,by),bw=size(b)[0]*b.layers;
    if(!bl||!(bw>0))continue;
    for(const [i,[x,y]] of assembly.piles.entries()){
      const station=((x-b.a[0])*bx+(y-b.a[1])*by)/bl;
      if(station<-.5||station>bl+.5||Math.abs((x-b.a[0])*by-(y-b.a[1])*bx)>bl||!clear(b,station))continue;
      const d=((x-m.a[0])*dx+(y-m.a[1])*dy)/len;
      const point=[m.a[0]+d*dx/len,m.a[1]+d*dy/len,m.a[2]];
      if(Math.hypot(point[0]-x,point[1]-y)+width/2>bw/2+1)continue;
      add(m,d,point,b.id,b.id,'Опора '+(i+1));
    }
  }
}

// Only a full stud between two active gable plates qualifies. A short
// cripple, a removed sloping plate or another housing breaks that path.
function seated(stud,plates,x,end,sign){
  const d=Math.abs(stud.a[1]-end);
  if(!clear(stud,d))return false;
  return plates.some(p=>{
    if(!p.a||!p.b||!valid(p))return false;
    const dx=p.b[0]-p.a[0],dy=p.b[1]-p.a[1],len=Math.hypot(dx,dy);
    if(Math.abs(dx)<1)return false;
    const t=(x-p.a[0])/dx;
    return t>=0&&t<=1&&clear(p,t*len)&&Math.abs(sign*(p.a[1]+t*dy-end)*Math.abs(dx)/len-size(p)[0])<=1;
  });
}

function frameAxes(m,wall,place,studs){
  const brace=m.role==='brace';
  m.axisBasis=brace?'Укосина · только по отдельному согласованному узлу':'Обвязка фронтона · торец полной стойки';
  if(!valid(m)||!wall||wall.blocked||!place||!m.a||!m.b)return;
  const dx=m.b[0]-m.a[0],dy=m.b[1]-m.a[1],len=Math.hypot(dx,dy);
  if(Math.abs(dx)<1||!len)return;
  // A brace has bevelled ends. Distances are measured from the blank edge.
  const margin=brace&&m.outline?.length?-Math.min(...m.outline.map(([x,y])=>((x-m.a[0])*dx+(y-m.a[1])*dy)/len)):0;
  if(Math.abs(len+2*margin-m.length)>1)return;
  const plates=studs.filter(s=>s.material==='Обвязка фронтона');
  for(const stud of studs){
    if(!valid(stud)||!stud.a||!stud.b||Math.abs(stud.a[0]-stud.b[0])>1||!/стойка (фронтона|перегородки)/i.test(stud.material))continue;
    const x=stud.a[0],t=(x-m.a[0])/dx,y=m.a[1]+t*dy;
    if(t<=0||t>=1)continue;
    const lo=Math.min(stud.a[1],stud.b[1]),hi=Math.max(stud.a[1],stud.b[1]);
    if((wall.openings||[]).some(o=>x>=o.x-1&&x<=o.x+o.width+1))continue;
    if(brace){
      // The brace's own housing is the intersection. Other laps disqualify it.
      const offset=Math.abs(y-stud.a[1]);
      const here=(stud.notches||[]).filter(n=>offset>=n.offsetMm-1&&offset<=n.offsetMm+n.lengthMm+1);
      if(y<=lo||y>=hi||here.length!==1||here[0].type!=='brace'||here[0].depthMm!==m.notchDepthMm)continue;
    }else{
      const face=size(m)[0];
      const gap=Math.min(Math.abs(y-hi),Math.abs(y-lo))*Math.abs(dx)/len;
      if(Math.abs(gap-face)>1||hi<=lo||!seated(stud,plates,x,lo,-1)||!seated(stud,plates,x,hi,1))continue;
    }
    add(m,len*t+margin,pos(place,[x,y]),m.surfaceId,stud.id,stud.displayMark);
  }
}

export function attachFrameAxes(assembly,surfaces,members,settings,project){
  const long=members.filter(m=>!m.excluded&&(m.cutLength>Number(m.stockLengthMm||settings.stockLengthMm)||
    settings.memberOverrides?.[m.key]?.stockBreaksMm));
  let placements;
  for(const m of long){
    if(m.kind!=='rim'&&m.material!=='Обвязка фронтона'&&m.role!=='brace')continue;
    m.frameAxes=[];
    if(m.kind==='rim')rim(m,assembly,project);
    else{
      placements??=envelopeGeometry({assembly,surfaces,settings},project).placements;
      frameAxes(m,surfaces.find(s=>s.id===m.surfaceId),placements.get(m.surfaceId),members.filter(s=>s.surfaceId===m.surfaceId));
    }
    m.frameAxes.sort((a,b)=>a.d-b.d);
    if(!m.frameAxes.length&&!m.axisProblem)m.axisProblem=m.role==='brace'?'Нет проверенного пересечения со стойкой для узла укосины.':'Нет полной опоры на отметке доски. Проверьте высоту, вырезы и примыкания.';
  }
}
