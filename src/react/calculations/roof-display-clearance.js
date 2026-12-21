import {beamFrame} from './beam-frame.js';

// Display-only separation, not a purchased spacer or a construction allowance.
export const ROOF_DISPLAY_CLEARANCE_MM=8;
export const OPAQUE_ROOF_LAYERS=['roofCover','sheetCover','waterproofing'];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const unit=v=>{const length=Math.hypot(...v);return length?v.map(n=>n/length):null;};
export function roofBeamTop(face,item){
 const n=unit(face.normal||[]),normal=unit(item.normal||[0,0,1]);
 if(!n||!normal||Math.abs(dot(n,normal))<.999||!item.a?.every(Number.isFinite)||!item.b?.every(Number.isFinite))return null;
 if(item.faceId&&item.faceId!==face.id)return null;
 const frame=beamFrame(item.a,item.b,item.normal),section=String(item.profile).split(/[×xх]/).map(Number);if(!frame||section.length!==2||!section.every(v=>v>0))return null;
 const [width,depth]=item.flat?[section[1],section[0]]:section;
 if(face.polygon?.length&&face.u&&face.v){
  const local=[item.a,item.b].map(p=>{const delta=p.map((v,i)=>v-face.origin[i]);return [dot(delta,face.u),dot(delta,face.v)];}),margin=Math.max(width,depth)/2;
  for(const axis of [0,1])if(Math.max(...local.map(p=>p[axis]))+margin<Math.min(...face.polygon.map(p=>p[axis]))||Math.min(...local.map(p=>p[axis]))-margin>Math.max(...face.polygon.map(p=>p[axis])))return null;
 }
 const heights=[item.a,item.b].map(p=>dot(p.map((v,i)=>v-face.origin[i]),n));
 // A parallel roof elsewhere in the model is not an underlay for this facet.
 if(Math.max(...heights)<-500||Math.min(...heights)>500)return null;
 const halfExtent=Math.abs(dot(frame.across,n))*width/2+Math.abs(dot(frame.depth,n))*depth/2;
 return Math.max(...heights)+halfExtent;
}
// A collar tie on the axis of the last rafter may project beyond the wall.
// Only consider ties parallel to this gable and within its own span.
export function gableDisplayDepth(surface,placement,beams){
 const half=Number(surface.thickness)/2;
 const {normal,origin,u,v}=placement;
 let outer=half;
 for(const tie of beams){
  if(tie.excluded||tie.roofMemberKind!=='hanging-riegel'||!tie.a||!tie.b)continue;
  const section=String(tie.profile).split(/[×xх]/).map(Number);
  const width=section[tie.flat?1:0];
  if(!(width>0&&Number.isFinite(width)))continue;
  const points=[tie.a,tie.b].map(point=>point.map((c,i)=>c-origin[i]));
  const distances=points.map(point=>dot(point,normal));
  if(Math.abs(distances[0]-distances[1])>1||Math.abs(distances[0]-half)>width/2)continue;
  const along=points.map(point=>dot(point,u));
  if(Math.min(...along)>=surface.width||Math.max(...along)<=0)continue;
  const height=dot(points[0],v);
  if(height<0||height>surface.height)continue;
  outer=Math.max(outer,distances[0]+width/2+2);
 }
 return outer;
}
export function roofDisplayTop(face,beams,fallback=0){
 const candidates=beams.filter(m=>['rafters','laths','counterLaths'].includes(m.layer)&&!m.excluded).map(m=>roofBeamTop(face,m)).filter(Number.isFinite);
 return Math.max(face.warm?Number(face.thickness||0)/2:0,...(candidates.length?candidates:[fallback]));
}
export function roofCoverCenterOffset(face,beams,fallback=0,thickness=4){return roofDisplayTop(face,beams,fallback)+ROOF_DISPLAY_CLEARANCE_MM+thickness/2;}
export function panelDisplayAppearance({layer,referencePlane=false,windowGlass=false,windowOpeningMark=false,display='solid'}){
 const transparentPanels=display==='transparent'&&!OPAQUE_ROOF_LAYERS.includes(layer);
 return {transparent:referencePlane||windowGlass||windowOpeningMark||transparentPanels,opacity:referencePlane?0:windowGlass?.72:transparentPanels?.28:1,depthWrite:!referencePlane&&!windowOpeningMark&&!transparentPanels};
}
