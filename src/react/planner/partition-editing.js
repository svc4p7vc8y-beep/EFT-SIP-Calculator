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

// Distance normal to the selected wall, through its midpoint, to the nearest actual face.
export function wallClearances(plan,w,finished=false){
  const {ux,uy}=wallAxis(w),cx=(w.x1+w.x2)/2,cy=(w.y1+w.y2)/2;
  const outer=houseContourPoints(plan);
  const runs=[...outer.map((a,i)=>[a,outer[(i+1)%outer.length],true]),...partitionRuns(plan)];
  const half=partitionDepth(plan,{x:w.x1,y:w.y1},{x:w.x2,y:w.y2})*500;
  return [-1,1].map(sign=>{
    let min=Infinity;
    for(const [a,b,external] of runs){
      const vx=b.x-a.x,vy=b.y-a.y,det=ux*vx+uy*vy;
      if(Math.abs(det)<1e-6)continue;
      const t=((cx-a.x)*ux+(cy-a.y)*uy)/det;
      if(t<0||t>1)continue;
      const d=sign*((a.y+t*vy-cy)*ux-(a.x+t*vx-cx)*uy)*1000;
      if(d<1)continue;
      const other=!external&&localWallSettings(plan,a,b);
      const side=other&&((other.x2-other.x1)*ux+(other.y2-other.y1)*uy)*sign>0?'left':'right';
      const depth=external?Number(plan.wallThickness)*1000:partitionDepth(plan,a,b)*500+(finished?faceDepth(other?.faces?.[side]):0);
      min=Math.min(min,d-half-depth*Math.hypot(vx,vy)/Math.abs(det)-(finished?faceDepth(w.faces?.[sign<0?'left':'right']):0));
    }
    return Number.isFinite(min)?Math.round(min):null;
  });
}
