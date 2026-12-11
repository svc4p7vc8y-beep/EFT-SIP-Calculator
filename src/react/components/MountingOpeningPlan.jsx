import {PrintPlanDiagram} from './PrintProjectDiagrams.jsx';
import {PaperDimension} from './OpeningDimensions.jsx';
import {boundsOf,houseContourPoints} from '../planner/geometry.js';
import {mountingPlanStairs,mountingRoomLabels} from '../calculations/mounting-opening-plan.js';
import '../styles/mounting-opening-plan.css';

const xy=q=>[q.x,q.y];
const fmt=v=>Math.round(v).toLocaleString('ru-RU');
function PlanDimensions({p,bounds,plan,chains,rows,labels,stairs}){
 const house=boundsOf(houseContourPoints(plan)),a=p(house.x,house.y),b=p(house.x2,house.y2),lo=p(bounds.x,bounds.y),hi=p(bounds.x2,bounds.y2);
 return <g className="mounting-plan-dimensions">
  {stairs.map(s=>{const A=p(s.x,s.y),B=p(s.x+s.w,s.y+s.h);return <g key={s.id} className="mounting-plan-stairs" fill="#fff" stroke="#89988c" strokeWidth="1"><rect x={A.x} y={A.y} width={B.x-A.x} height={B.y-A.y}/>{Array.from({length:s.steps-1},(_,i)=>s.vertical?<line key={i} x1={A.x+(B.x-A.x)*(i+1)/s.steps} x2={A.x+(B.x-A.x)*(i+1)/s.steps} y1={A.y} y2={B.y}/>:<line key={i} x1={A.x} x2={B.x} y1={A.y+(B.y-A.y)*(i+1)/s.steps} y2={A.y+(B.y-A.y)*(i+1)/s.steps}/>)}</g>;})}
  {labels.map(({room,x,y,width})=>{const q=p(x,y),screenWidth=p(x+width,y).x-q.x,font=Math.min(22,Math.max(12,screenWidth/(Math.max(1,room.name?.length||0)*.55)));return <g key={room.id} className="mounting-room-label"><text x={q.x} y={q.y} style={{fontSize:font}}>{room.name}</text>{room.ceilingMode==='open-rafter'?<text x={q.x} y={q.y+24} style={{fontSize:Math.min(17,font)}}>Второй свет</text>:null}</g>;})}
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
    return <PaperDimension key={i} a={A} b={B} axis={axis} line={axis==='aligned'?(signed<0?-1:1)*65:line} value={value} font={22} level={level}/>;
   })}</g>;
  })}
  {rows.map(o=>{const chainWall=chains.find(c=>c.wall.id===o.wallId)?.wall,wall=chainWall||o.wall,center=p((o.a[0]+o.b[0])/2000,(o.a[1]+o.b[1])/2000),n=wall?.normal||[0,-1];return <text key={o.key} className="mounting-opening-tag" x={center.x-n[0]*27} y={center.y-n[1]*27+7}>{o.label}</text>;})}
  <PaperDimension a={xy(a)} b={[b.x,a.y]} line={lo.y-100} value={house.w*1000} font={25}/>
  <PaperDimension a={xy(a)} b={[a.x,b.y]} axis="vertical" line={lo.x-105} value={house.h*1000} font={25}/>
 </g>;
}
export default function MountingOpeningPlan({project,plan,floor,chains,data,orientation='portrait',railingRoof}){
 const labels=mountingRoomLabels(plan),stairs=floor===1?mountingPlanStairs(plan):[],rows=data.openings.filter(o=>o.floor===floor).map(o=>({...o,wall:data.walls.find(w=>w.id===o.wallId)}));
 return <div className={`mounting-opening-plan ${orientation}`}>
  <PrintPlanDiagram project={project} plan={plan} railingRoof={railingRoof} pileSettings={project.settings.piles} options={{showRoof:false,showPiles:false,showBinding:false,showDimensions:false,showLegend:false,showRoomLabels:false,showPlatforms:floor===1,extraBounds:stairs.flatMap(s=>[{x:s.x,y:s.y},{x:s.x+s.w,y:s.y+s.h}]),sheetView:orientation==='portrait'?{width:1000,height:1400,margin:155}:{width:1450,height:900,margin:155}}} renderOpeningDimensions={props=><PlanDimensions {...props} {...{plan,chains,rows,labels,stairs}}/>}/>
  <p>Размеры в мм. Цепочки — между торцами стены и краями проёмов; марки О — окна, Д — двери. Высоты и внутренние проёмы — в ведомости проёмов этажа.</p>
 </div>;
}
