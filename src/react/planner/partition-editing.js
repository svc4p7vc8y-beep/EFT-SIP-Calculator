import {houseContourPoints,moveConnectedWall,partitionDepth,partitionRuns} from './geometry.js';
import {wallAxis,frameDepth,faceDepth} from '../calculations/partition-layers.js';
import {localWallSettings} from './wall-layout.js';

export function draftDepth(w){
  return w.partitionType==='sip'?Number(w.sipThickness)||124:frameDepth(w.bearing?w.bearingProfile||w.frameProfile:w.frameProfile);
}
export function lineWithProfile(line,draft){
  if(!draft)return {...line,bearing:false};
  const {reference,continuous,...data}=draft;
  const {ux,uy}=wallAxis(line);
  const delta=(reference==='left'?1:reference==='right'?-1:0)*draftDepth(data)/2000;
  const wall={...line,...structuredClone(data)};
  for(const i of [1,2]){
    wall['x'+i]-=uy*delta;wall['y'+i]+=ux*delta;
  }
  return wall;
}
export function movePartition(plan,id,mm){
  const w=plan.walls.find(w=>w.id===id);
  if(!w||!Number.isFinite(mm))return;
  const {ux,uy}=wallAxis(w);
  moveConnectedWall(plan,id,-uy*mm/1000,ux*mm/1000,.001,false);
}

// Keep guide depths in mm, points in plan metres. The editor reuses the
// static faces during a pointer gesture. Split a run only at real joints.
export function clearanceGuides(plan,sections){
  const outer=houseContourPoints(plan);
  const guides=outer.map((a,i)=>({a,b:outer[(i+1)%outer.length],depth:(Number(plan.wallThickness)||.174)*1000}));
  function add(a,b,wall,id){
    guides.push({a,b,wall,id,depth:partitionDepth(plan,a,b)*500});
  }
  if(sections){
    for(const {line,host,id} of sections){
      add({x:line.x1,y:line.y1},{x:line.x2,y:line.y2},host,id);
    }
  }else for(const [a,b] of partitionRuns(plan))add(a,b,localWallSettings(plan,a,b));
  return guides;
}

// Project along the wall normal from its midpoint. Hit only finite segments,
// compensating for the angle between the two faces on oblique layouts.
export function clearanceSpans(w,half,guides,finished=false){
  const {ux,uy}=wallAxis(w),cx=(w.x1+w.x2)/2,cy=(w.y1+w.y2)/2;
  if(!ux&&!uy)return [];
  const point=mm=>({x:cx-uy*mm/1000,y:cy+ux*mm/1000});
  return [-1,1].map(sign=>{
    const offset=half+(finished?faceDepth(w.faces?.[sign<0?'left':'right']):0);
    let min=Infinity,hit;
    for(const {a,b,depth,wall,id} of guides){
      const vx=b.x-a.x,vy=b.y-a.y,det=ux*vx+uy*vy;
      if(Math.abs(det)<1e-6)continue;
      const t=((cx-a.x)*ux+(cy-a.y)*uy)/det;
      if(t< -1e-8||t>1+1e-8)continue;
      const d=sign*((a.y+t*vy-cy)*ux-(a.x+t*vx-cx)*uy)*1000;
      if(d<1)continue;
      const side=wall&&((wall.x2-wall.x1)*ux+(wall.y2-wall.y1)*uy)*sign>0?'left':'right';
      const inset=depth+(finished?faceDepth(wall?.faces?.[side]):0);
      const gap=d-offset-inset*Math.hypot(vx,vy)/Math.abs(det);
      if(gap<min){min=gap;hit=id}
    }
    if(!Number.isFinite(min))return null;
    return {mm:Math.round(min+1e-8)||0,from:point(sign*offset),to:point(sign*(offset+min)),
      outward:point(sign*(offset+1000)),hit};
  });
}

export function wallClearances(plan,w,finished=false){
  const half=partitionDepth(plan,{x:w.x1,y:w.y1},{x:w.x2,y:w.y2})*500;
  return clearanceSpans(w,half,clearanceGuides(plan),finished).map(g=>g?.mm??null);
}

// A moving section must never be measured against its own former position.
// Other selected parallel sections travel by the same vector, even reversed.
export function sectionSpans(section,guides,keys=[],mm=0){
  const {ux,uy,line,id}=section,dx=-uy*mm/1000,dy=ux*mm/1000;
  const half=guides.find(g=>g.id===id)?.depth;
  if(half==null)return [];
  const shifted=p=>({x:p.x+dx,y:p.y+dy});
  const references=guides.filter(g=>g.id!==id).map(g=>{
    if(!mm||!keys.includes(g.id))return g;
    const axis=wallAxis(g.wall);
    return Math.abs(axis.ux*ux+axis.uy*uy)>.999999?{...g,a:shifted(g.a),b:shifted(g.b)}:g;
  });
  return clearanceSpans({...line,x1:line.x1+dx,y1:line.y1+dy,x2:line.x2+dx,y2:line.y2+dy},half,references);
}
