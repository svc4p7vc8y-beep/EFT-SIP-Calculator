import clipping from 'polygon-clipping';
import {houseContourPoints,boundsOf} from '../planner/geometry.js';
import {polygonSummary} from './interfloor-voids.js';
import {bindingTopMm} from './foundation-geometry.js';
import {platformDeckFrame, PLATFORM_FRAME_BOARD_DEPTH_MM, PLATFORM_FRAME_BOARD_WIDTH_MM} from './platform-deck-frame.js';

export function additionFinish(raw={}){
  return {
    floorMode:['none','joists'].includes(raw.floorMode)?raw.floorMode:'sip',
    ceilingMode:raw.ceilingMode==='none'?'none':'sip',
    deckBoard:['none','28x145'].includes(raw.deckBoard)?raw.deckBoard:'45x145',
    joistSpacingMm:Number(raw.joistSpacingMm)>=200&&Number(raw.joistSpacingMm)<=1200?Math.round(raw.joistSpacingMm):500,
  };
}

// The contour is normalised by attachedHouseContour. Its forward chain from
// the first to the second joint is the extension, even when it wraps past 0.
// Use the structural footprint, never the label, room finish or bounding box.
export function coldAdditions(plan){
  if(!plan?.house||plan.house.contourDefined===false)return [];
  const points=houseContourPoints(plan),n=points.length;
  const whole=plan.attachment?.wallMode==='existing'&&(plan.coldWallIndices?.length||plan.attachment.coldFloor);
  const joints=whole?[plan.attachment.coldFloor||{}]:plan.coldDividers||[];
  if(!Array.isArray(joints))return [];
  return joints.flatMap((joint,index)=>{
    if(!whole&&(!Number.isInteger(joint?.from)||!Number.isInteger(joint.to)||!points[joint.from]||!points[joint.to]))return [];
    const chain=whole?points:Array.from({length:(joint.to-joint.from+n)%n+1},(_,i)=>points[(joint.from+i)%n]);
    if(chain.length<3)return [];
    const shape=clipping.union([chain.map(p=>[p.x,p.y])]);
    if(!shape.length)return [];
    const {area,perimeter}=polygonSummary(shape);
    if(area<.0001)return [];
    const id='cold-'+(index+1);
    return [{id,index,whole:!!whole,name:'Холодная пристройка '+(index+1),shape,
      area:Math.round(area*1e6)/1e6,perimeter,...boundsOf(chain),...additionFinish(joint)}];
  });
}

export function changeAdditionFloor(plan,zone,patch){
  const item=zone.whole?plan.attachment?.coldFloor:plan.coldDividers?.[zone.index];
  const choices=additionFinish({...item,...patch});
  if(zone.whole)plan.attachment.coldFloor=choices;
  else if(item)Object.assign(item,choices);
}

// Leave the architectural floor area and the foundation footprint intact.
export function sipFootprint(plan,layer){
  const excluded=coldAdditions(plan).filter(z=>z[layer+'Mode']!=='sip');
  if(!excluded.length)return null;
  const shell=[houseContourPoints(plan).map(p=>[p.x,p.y])];
  const shape=clipping.difference(shell,...excluded.map(z=>z.shape));
  const {area}=polygonSummary(shape);
  return {
    shape,area:Math.round(Math.max(0,area)*100)/100,
    contours:shape.map(poly=>poly[0].slice(0,-1).map(([x,y])=>({x,y}))),
    geometryMm:shape.map(poly=>poly.map(ring=>ring.map(p=>p.map(n=>Math.round(n*1000))))),
  };
}

export function additionFloorDescription(zone){
  if(zone.floorMode==='none')return 'Без пола';
  if(zone.floorMode==='sip')return 'СИП-пол';
  return 'Лаги 50×150 мм, шаг до '+zone.joistSpacingMm+' мм, '+
    (zone.deckBoard==='none'?'без настила':'настил '+zone.deckBoard.replace('x','×')+' мм');
}

export function additionLevel(project,zone){
  const thickness=zone.deckBoard==='none'?0:zone.deckBoard==='28x145'?28:45;
  return {thickness,deckZ:bindingTopMm(project)+PLATFORM_FRAME_BOARD_DEPTH_MM+thickness};
}

// Sloping sides and recesses use the same stock profile as the rectangular
// terrace. Intersect each joist axis with the inner face of the perimeter.
function shapedFrame(zone,ring,z){
  const width=PLATFORM_FRAME_BOARD_WIDTH_MM,alongX=zone.w>=zone.h;
  const members=[],bands=[];
  const add=(kind,a,b)=>{
    const length=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])-.00001);
    if(length>0)members.push({a:[...a,z],b:[...b,z],kind,length,profile:'50×150',
      name:kind==='rim'?'Рама пола':'Лага настила',structuralStatus:'unverified'});
  };
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
    if(l<=.01)continue;
    const move=(p,d)=>[p[0]-dy/l*d,p[1]+dx/l*d];
    add('rim',move(a,width/2),move(b,width/2));
    bands.push([[a,b,move(b,width),move(a,width)]]);
  }
  const inner=clipping.difference([ring],...bands);
  const axis=alongX?0:1,across=1-axis,origin=(alongX?zone.x:zone.y)*1000;
  const span=(alongX?zone.w:zone.h)*1000-width*2;
  const count=Math.ceil(span/zone.joistSpacingMm);
  for(let i=1;i<count;i++){
    const u=origin+width+i*span/count,intersections=[];
    for(const poly of inner)for(const loop of poly)for(let j=1;j<loop.length;j++){
      const p=loop[j-1],q=loop[j];
      if((p[axis]<=u)===(q[axis]<=u))continue;
      intersections.push(p[across]+(q[across]-p[across])*(u-p[axis])/(q[axis]-p[axis]));
    }
    intersections.sort((a,b)=>a-b);
    const point=v=>alongX?[u,v]:[v,u];
    for(let j=1;j<intersections.length;j+=2)add('joist',point(intersections[j-1]),point(intersections[j]));
  }
  return {members,stringers:[],joistSpacingMm:zone.joistSpacingMm,
    frameLengthMm:members.reduce((s,m)=>s+m.length,0),stringerLengthMm:0};
}

export function additionDecks(project){
  return coldAdditions(project.plan).filter(z=>z.floorMode==='joists').map(zone=>{
    const {thickness,deckZ}=additionLevel(project,zone);
    const ring=zone.shape[0][0].map(p=>p.map(n=>Math.round(n*1000)));
    const rect=Math.abs(zone.w*zone.h-zone.area)<1e-6;
    const layout=rect?platformDeckFrame({...zone,steps:0,deckHeightMm:deckZ},thickness)
      :shapedFrame(zone,ring,bindingTopMm(project)+PLATFORM_FRAME_BOARD_DEPTH_MM/2);
    const members=layout.members.map((m,i)=>({...m,id:zone.id+'-floor-'+(i+1),layer:'floor'}));
    return {...zone,thickness,deckZ,ring,layout:{...layout,members}};
  });
}

// Boards run across the joists. Crop the last board at the actual perimeter.
export function deckSkins(deck){
  if(!deck.thickness)return [];
  const alongX=deck.w>=deck.h,swap=(u,v)=>alongX?[u,v]:[v,u];
  const min=(alongX?deck.x:deck.y)*1000,max=min+(alongX?deck.w:deck.h)*1000;
  const start=(alongX?deck.y:deck.x)*1000,end=start+(alongX?deck.h:deck.w)*1000;
  const skins=[];
  for(let v=start;v<end-.001;v+=145){
    const band=[[swap(min,v),swap(max,v),swap(max,v+145),swap(min,v+145)]];
    for(const shape of clipping.intersection([deck.ring],band)){
      skins.push({id:deck.id+'-deck-'+(skins.length+1),layer:'floor',shape,timber:true,thickness:deck.thickness,
        name:'Настил · '+deck.name,placement:{origin:[0,0,deck.deckZ-deck.thickness/2],u:[1,0,0],v:[0,1,0],normal:[0,0,1],layer:'floor'}});
    }
  }
  return skins;
}
