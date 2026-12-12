import {PrintPlanDiagram} from './PrintProjectDiagrams.jsx';
import {PaperDimension} from './OpeningDimensions.jsx';
import {boundsOf,houseContourPoints} from '../planner/geometry.js';
import {mountingOpeningProblems,mountingPlanStairs,mountingRoomLabels} from '../calculations/mounting-opening-plan.js';
import '../styles/mounting-opening-plan.css';

const xy=q=>[q.x,q.y];
const fmt=v=>Math.round(v).toLocaleString('ru-RU');
const openingCenter=(opening,p)=>p((opening.a[0]+opening.b[0])/2000,(opening.a[1]+opening.b[1])/2000);
function PlanDimensions({p,bounds,plan,chains,rows,labels,stairs,walls,problems}){
 const house=boundsOf(houseContourPoints(plan)),a=p(house.x,house.y),b=p(house.x2,house.y2),lo=p(bounds.x,bounds.y),hi=p(bounds.x2,bounds.y2);
 return <g className="mounting-plan-dimensions">
  {stairs.map(s=>{const A=p(s.x,s.y),B=p(s.x+s.w,s.y+s.h);return <g key={s.id} className="mounting-plan-stairs" fill="#fff" stroke="#89988c" strokeWidth="1"><rect x={A.x} y={A.y} width={B.x-A.x} height={B.y-A.y}/>{Array.from({length:s.steps-1},(_,i)=>s.vertical?<line key={i} x1={A.x+(B.x-A.x)*(i+1)/s.steps} x2={A.x+(B.x-A.x)*(i+1)/s.steps} y1={A.y} y2={B.y}/>:<line key={i} x1={A.x} x2={B.x} y1={A.y+(B.y-A.y)*(i+1)/s.steps} y2={A.y+(B.y-A.y)*(i+1)/s.steps}/>)}</g>;})}
  {labels.map(({room,x,y,width})=>{
   const q=p(x,y),usableWidth=Math.max(8,(p(x+width,y).x-q.x)*.93-6);
   const fontFor=(label,max)=>Math.min(max,usableWidth/(Math.max(1,label?.length||0)*.57));
   const font=fontFor(room.name,22);
   return <g key={room.id} className="mounting-room-label"><text x={q.x} y={q.y} style={{fontSize:font}}>{room.name}</text>{room.ceilingMode==='open-rafter'?<text x={q.x} y={q.y+font+4} style={{fontSize:fontFor('Второй свет',17)}}>Второй свет</text>:null}</g>;
  })}
  {chains.map(chain=>{
   const {wall,side}=chain,vertical=Math.abs(wall.b[0]-wall.a[0])<1,horizontal=Math.abs(wall.b[1]-wall.a[1])<1,points=chain.points.map(([x,y])=>xy(p(x/1000,y/1000)));
   const line=side==='left'?lo.x-48:side==='right'?hi.x+48:side==='top'?lo.y-48:hi.y+48;
   const levels=[-Infinity,-Infinity,-Infinity,-Infinity];
   const segments=chain.values.map((value,i)=>({value,A:points[i],B:points[i+1]})).sort((a,b)=>vertical?(a.A[1]+a.B[1])-(b.A[1]+b.B[1]):(a.A[0]+a.B[0])-(b.A[0]+b.B[0]));
   return <g key={wall.id} data-wall-chain={wall.id}>{segments.map(({value,A,B},i)=>{
    const length=Math.hypot(B[0]-A[0],B[1]-A[1]),width=fmt(value).length*22*.55,center=(vertical?A[1]+B[1]:A[0]+B[0])/2;
    // Adjacent short dimensions get their own label level, never illegible tiny type.
    const available=levels.findIndex(end=>center-width/2>end+10),level=available<0?levels.length-1:available;levels[level]=center+width/2;
    const axis=vertical?'vertical':horizontal?'horizontal':'aligned';
    const n=[-(B[1]-A[1])/(length||1),(B[0]-A[0])/(length||1)],signed=n[0]*wall.normal[0]+n[1]*wall.normal[1];
    return <PaperDimension key={i} a={A} b={B} axis={axis} line={axis==='aligned'?(signed<0?-1:1)*65:line} value={value} font={22} level={level} extensionColor="#adb4af"/>;
   })}</g>;
  })}
  {walls.map(wall=>{
   const from=p(wall.a[0]/1000,wall.a[1]/1000),to=p(wall.b[0]/1000,wall.b[1]/1000);
   const [nx,ny]=wall.normal;
   const offset=wall.exterior?21:15;
   const at=(q,other)=>({x:q.x+(other.x-q.x)*.045+nx*offset,y:q.y+(other.y-q.y)*.045+ny*offset+4});
   return <g key={wall.id} className="mounting-wall-reference">
    <text {...at(from,to)}>А</text><text {...at(to,from)}>Б</text>
    <text x={(from.x+to.x)/2+nx*offset} y={(from.y+to.y)/2+ny*offset+4}>{wall.id}</text>
   </g>;
  })}
  {rows.map((o,i)=>{
   const center=openingCenter(o,p),n=o.wall?.normal||[0,-1],problem=problems.get(o.key);
   const lane=rows.slice(0,i).filter(other=>{
    if(other.wallId!==o.wallId)return false;
    const point=openingCenter(other,p);
    return Math.hypot(center.x-point.x,center.y-point.y)<42;
   }).length;
   const offset=27+lane*26;
   return <text key={o.key} className={`mounting-opening-tag${problem?' has-problem':''}`} x={center.x-n[0]*offset} y={center.y-n[1]*offset+7}>{o.label}{problem?' !':''}</text>;
  })}
  <PaperDimension a={xy(a)} b={[b.x,a.y]} line={lo.y-92} value={house.w*1000} font={25}/>
  <PaperDimension a={xy(a)} b={[a.x,b.y]} axis="vertical" line={lo.x-94} value={house.h*1000} font={25}/>
 </g>;
}
export default function MountingOpeningPlan({project,plan,floor,chains,data,orientation='portrait',railingRoof}){
 const labels=mountingRoomLabels(plan),stairs=floor===1?mountingPlanStairs(plan):[],rows=data.openings.filter(o=>o.floor===floor).map(o=>({...o,wall:data.walls.find(w=>w.id===o.wallId)}));
 const problems=mountingOpeningProblems(data,floor);
 const visibleWallIds=new Set(rows.map(o=>o.wallId));
 const walls=data.walls.filter(w=>w.floor===floor&&visibleWallIds.has(w.id));
 return <div className={`mounting-opening-plan ${orientation}`}>
  <PrintPlanDiagram project={project} plan={plan} railingRoof={railingRoof} pileSettings={project.settings.piles} options={{showRoof:false,showPiles:false,showBinding:false,showDimensions:false,showLegend:false,showRoomLabels:false,showPlatforms:floor===1,extraBounds:stairs.flatMap(s=>[{x:s.x,y:s.y},{x:s.x+s.w,y:s.y+s.h}]),sheetView:orientation==='portrait'?{width:1000,height:1400,margin:132}:{width:1450,height:900,margin:132}}} renderOpeningDimensions={props=><PlanDimensions {...props} {...{plan,chains,rows,labels,stairs,walls,problems}}/>}/>
  <p>Размеры в мм. А и Б — торцы стены, О — окно, Д — дверь. Высоты и привязки внутренних проёмов указаны в ведомости. {chains.some(c=>c.staggered)?'Привязки проёмов в разных ярусах см. в ведомости. ':''}{problems.size?'Знак «!» отмечает проём, привязку которого нужно уточнить.':''}</p>
 </div>;
}
