import {planIntersection} from './roof-fabrication.js';
// Geometric framing proposal. Header capacity, bracing and connections require project nodes.
import clipping from 'polygon-clipping';
import { singleBevelBrace, partitionNotches,boardFootprint } from './partition-geometry.js';
import { clearGapPositions } from './clear-gap-framing.js';
import { profileHeight } from './attic-partition-profile.js';

export function partitionFrameMembers(surface,settings) {
  if(surface.blocked)return [];
  const profile=surface.frameProfile, [t]=profile.split(/[×xх]/).map(Number),W=surface.width,H=surface.height,layers=surface.topPlateLayers||1;
  if(!(t>0&&H>(layers+1)*t))return [];
  const members=[],holes=surface.openings||[];
  const topProfile=surface.topProfile||[[0,H],[W,H]],top=x=>profileHeight(topProfile,x);
  const slopeAt=x=>{const i=topProfile.findIndex((p,i)=>i>0&&x<=p[0]+.001);return i>0?(topProfile[i][1]-topProfile[i-1][1])/(topProfile[i][0]-topProfile[i-1][0]||1):0;};
  const studTop=x=>Math.min(...[Math.max(0,x-t/2),x,Math.min(W,x+t/2)].map(u=>top(u)-layers*t*Math.hypot(1,slopeAt(u))));
  const add=(a,b,material,extra={})=>{const length=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1]));if(length<=0)return;
    members.push({id:`${surface.id}-К${members.length+1}`,a,b,length,cutLength:length+2*Number(settings.endAllowanceMm||0),material,profile,role:'frame',surface:surface.name,surfaceId:surface.id,panels:[],source:surface.bearing?'Несущая перегородка · проектное сечение':'Каркас перегородки',processing:'Сопряжения, усиление перемычек и раскосы по рабочему узлу',...extra});};
  const doorSpans=holes.filter(o=>Number(o.sill)===0).map(o=>[o.x,o.x+o.width]).sort((a,b)=>a[0]-b[0]);
  let from=0;for(const [a,b]of doorSpans){if(a>from)add([from,t/2],[a,t/2],'Нижняя обвязка перегородки');from=Math.max(from,b);}if(from<W)add([from,t/2],[W,t/2],'Нижняя обвязка перегородки');
  const gaps=holes.filter(o=>o.gap).map(o=>[o.x,o.x+o.width]).sort((a,b)=>a[0]-b[0]);
  const topRun=(from,to,offset,material,extra={})=>{
    for(let i=1;i<topProfile.length;i++){
      const a=Math.max(from,topProfile[i-1][0]),b=Math.min(to,topProfile[i][0]);if(b<=a)continue;
      const s=(topProfile[i][1]-topProfile[i-1][1])/(topProfile[i][0]-topProfile[i-1][0]||1),down=offset*Math.hypot(1,s),start=[a,top(a)-down],end=[b,top(b)-down];
      if(!surface.topProfile){add(start,end,material,extra);continue;}
      const footprint=boardFootprint({a:start,b:end,profile,...extra}),polygon=clipping.intersection([[...footprint,footprint[0]]],[[[a,-100000],[b,-100000],[b,100000],[a,100000],[a,-100000]]]);
      const outline=polygon[0]?.[0]?.slice(0,-1);if(!outline)continue;
      const axis=Math.hypot(b-a,end[1]-start[1]),us=outline.map(p=>((p[0]-start[0])*(b-a)+(p[1]-start[1])*(end[1]-start[1]))/axis),length=Math.ceil(Math.max(...us)-Math.min(...us));
      add(start,end,material,{...extra,outline,length,cutLength:length+2*Number(settings.endAllowanceMm||0),processing:'Обвязка под скатом; торцы по геометрии развёртки, стыки и крепёж по рабочему узлу'});
    }
  };
  for(let layer=0;layer<layers;layer++){let start=0;for(const [a,b]of gaps){if(a>start)topRun(start,a,(layer+.5)*t,'Верхняя обвязка перегородки');start=Math.max(start,b);}if(start<W)topRun(start,W,(layer+.5)*t,'Верхняя обвязка перегородки');}
  const anchors=[t/2,W-t/2,...holes.flatMap(o=>[o.x-t/2,o.x+o.width+t/2])];
  for(const x of surface.sheetJoints||[])if(anchors.every(a=>Math.abs(a-x)>=t))anchors.push(x);
  anchors.sort((a,b)=>a-b);
  const positions=new Set(anchors);
  for(let i=1;i<anchors.length;i++){
    if(!surface.studStep&&Number(settings.partitionClearGapMm)>0){for(const x of clearGapPositions(anchors[i-1],anchors[i],t,Number(settings.partitionClearGapMm)))positions.add(x);}
    else {const count=Math.ceil((anchors[i]-anchors[i-1])/Math.max(100,Number(surface.studStep)||settings.frameStepMm));for(let j=1;j<count;j++)positions.add(anchors[i-1]+(anchors[i]-anchors[i-1])*j/count);}
  }
  for(const o of holes){
    if(Number(o.sill)>0)add([o.x,Number(o.sill)-t/2],[o.x+o.width,Number(o.sill)-t/2],'Подоконная доска');
    if(Number(o.sill)+o.height<H-layers*t)add([o.x,Number(o.sill)+o.height+t/2],[o.x+o.width,Number(o.sill)+o.height+t/2],'Перемычка проёма · сечение проверить');}
  const jambs=holes.flatMap(o=>[o.x-t/2,o.x+o.width+t/2]);
  const junctions=new Set();
  for(const x of surface.junctionStuds||[])if(x>=t/2&&x<=W-t/2&&!holes.some(o=>x+t/2>o.x&&x-t/2<o.x+o.width)){
    // A coincident existing stud already carries the junction. Do not count
    // another board, but place a real stud at a previously unsupported T.
    const near=[...positions].find(v=>Math.abs(v-x)<t-.01);
    if(near==null){positions.add(x);junctions.add(x);}
    else if(near!==t/2&&near!==W-t/2&&!jambs.some(j=>Math.abs(j-near)<.01)){positions.delete(near);positions.add(x);junctions.add(x);}
  }
  const trussStuds=new Map();
  surface.trussSupportConflicts=[];
  for(const support of (surface.planStart||surface.start)?surface.roofTrussSupports||[]:[]){
    const hit=planIntersection(surface.planStart||surface.start,surface.planEnd||surface.end,[support.x1,support.y1],[support.x2,support.y2]);
    if(!hit)continue;
    const centre=Math.max(t,Math.min(W-t,hit.t*W)),pair=[centre-t/2,centre+t/2];
    if(pair.some(x=>holes.some(o=>x+t/2>o.x+.01&&x-t/2<o.x+o.width-.01))){surface.trussSupportConflicts.push(support.id);continue;}
    for(const x of [...positions])if(pair.some(v=>Math.abs(v-x)<t-.01)&&x!==t/2&&x!==W-t/2)positions.delete(x);
    for(const x of pair){positions.add(x);trussStuds.set(x,support.id);}
  }
  for(const x of [...positions].sort((a,b)=>a-b)){
    if(x<t/2-.01||x>W-t/2+.01)continue;
    if(jambs.some(j=>Math.abs(j-x)<t-.01)&&!jambs.some(j=>Math.abs(j-x)<.01))continue;
    const opening=holes.find(o=>x+t/2>o.x+.01&&x-t/2<o.x+o.width-.01);
    if(!opening&&studTop(x)>t)add([x,t],[x,studTop(x)],'Стойка перегородки',trussStuds.has(x)?{reinforcement:true,bearingTrussId:trussStuds.get(x),processing:'Двойная стойка под фермой-прогоном; крепление по рабочему узлу'}:junctions.has(x)?{reinforcement:true,junction:true,processing:'Стойка принимающей перегородки в Т-примыкании; крепёж по узлу'}:{});
    else if(opening){if(Number(opening.sill)>2*t)add([x,t],[x,Number(opening.sill)-t],'Стойка под окном');const above=Number(opening.sill)+opening.height+t;if(above<studTop(x))add([x,above],[x,studTop(x)],'Стойка над проёмом');}
  }
  const depth=Number(profile.split(/[×xх]/)[1]);
  if(settings.bearingEdgeBoard){
    let start=t;
    const edgeDetails={role:'edge-board',faceWidth:depth,reinforcement:true,normalSide:settings.partitionNotchFace==='back'?-1:1,notchDepthMm:settings.bearingEdgeNotchDepthMm==null||settings.bearingEdgeNotchDepthMm===''?t:settings.bearingEdgeNotchDepthMm,processing:'Доска на ребре под верхней обвязкой, утоплена в стойки на толщину доски; крепёж по рабочему узлу'};
    for(const [a,b]of gaps){if(a>start)topRun(start,a,layers*t+depth/2,'Опорная доска на ребре',edgeDetails);start=Math.max(start,b);}
    if(start<W-t)topRun(start,W-t,layers*t+depth/2,'Опорная доска на ребре',edgeDetails);
  }
  if(settings.partitionCornerBacking)for(const [x,backing]of [[t*1.5,surface.startBacking],[W-t*1.5,surface.endBacking]]){
    if(backing&&studTop(x)>t&&!holes.some(o=>x+t/2>o.x&&x-t/2<o.x+o.width))add([x,t],[x,studTop(x)],'Угловая стойка под обшивку',{reinforcement:true,backing:true,processing:'Угол / Т-примыкание; положение доски и крепёж по узлу'});
  }
  if((surface.bearing||surface.startExterior||surface.endExterior)&&settings.partitionBracing){
    const braceProfile=settings.partitionBraceProfile||'25×150',faceWidth=Number(braceProfile.split(/[×xх]/)[1]);
    const low=t;
    const intersectsOpening=outline=>holes.some(o=>clipping.intersection([[...outline,outline[0]]],[[[o.x,Number(o.sill)],[o.x+o.width,Number(o.sill)],[o.x+o.width,Number(o.sill)+o.height],[o.x,Number(o.sill)+o.height],[o.x,Number(o.sill)]]]).length);
    const sides=settings.partitionBraceDirection==='right-left'?['right']:settings.partitionBraceDirection==='left-right'?['left']:surface.startExterior&&!surface.endExterior?['left']:surface.endExterior&&!surface.startExterior?['right']:['left','right'];
    for(const side of sides){
      const x=side==='left'?t/2:W-t/2;
      const high=studTop(x);if(high<=low)continue;
      // Span the wall, stopping at the inner face of the opposite terminal stud.
      // One horizontal bevel per end; the terminal stud is never cut through.
      const span=W-t,proposal=singleBevelBrace(side,side==='left'?span:0,faceWidth,span,low,high);
      if(proposal&&side==='right')for(const p of [proposal.a,proposal.b,...proposal.outline])p[0]+=t;
      if(proposal&&!intersectsOpening(proposal.outline)&&proposal.outline.every(([u,v])=>v<=top(u)+.001)){
        const {a,b,outline}=proposal,axis=Math.hypot(b[0]-a[0],high-low),along=outline.map(([u,v])=>(u-a[0])*(b[0]-a[0])/axis+(v-high)*(low-high)/axis),length=Math.ceil(Math.max(...along)-Math.min(...along));
        add(a,b,'Укосина перегородки',{profile:braceProfile,faceWidth,outline,length,cutLength:length+2*Number(settings.endAllowanceMm||0),role:'brace',reinforcement:true,normalSide:settings.partitionNotchFace==='back'?-1:1,notchDepthMm:settings.partitionBraceNotchDepthMm==null||settings.partitionBraceNotchDepthMm===''?Number(braceProfile.split(/[×xх]/)[0]):settings.partitionBraceNotchDepthMm,processing:`Укосина ${braceProfile}; верхний ${side==='left'?'левый':'правый'} угол → внутренняя грань противоположной крайней стойки; один плоский срез на каждом торце ${Math.round(Math.atan2(high-low,Math.abs(b[0]-a[0]))*180/Math.PI*10)/10}°; врезки и крепёж по рабочему узлу`});
        break; // One chosen direction; never a crossed pair in the same wall.
      }
    }
  }
  const cutters=members.filter(m=>m.role==='brace'||m.role==='edge-board');
  for(const member of members){
    const vertical=Math.abs(member.a[0]-member.b[0])<.01;
    if(vertical||member.role==='edge-board')member.notches=partitionNotches(member,cutters.filter(c=>c!==member&&(vertical||c.role==='brace')));
  }
  return members;
}
