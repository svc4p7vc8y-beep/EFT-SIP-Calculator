import { foundationBlock } from './foundation-block.js';
import {assemblyPlatformView} from './platform-assembly.js';
// Wall bottoms are the first floor datum. Only an included SIP floor separates them from binding.
export const bindingTopMm=project=>project.services?.sipFloor===false?0:-Number(project.settings.sip.floorThickness);
export const supportTopMm=(project,assembly)=>bindingTopMm(project)-Math.max(0,...assembly.binding.map(m=>Number(String(m.profile).split(/[×xх]/)[1])||150));

// Missing dimensions remain axis markers, not invented manufactured piles.
export function foundationGeometry(report,project,includePlatforms=true){
 const assembly=assemblyPlatformView(report.assembly,includePlatforms),saved=project.documentation?.building?.foundation||{},d=assembly.blockDimensions||{};
 const block=assembly.foundationType==='concreteBlock',valid=v=>v!==''&&v!=null&&Number.isFinite(Number(v));
 const automaticTop=supportTopMm(project,assembly);
 const top=valid(saved.topMm)?Number(saved.topMm):automaticTop,width=valid(saved.widthMm)?Number(saved.widthMm):block?Number(d.widthMm):NaN,depth=valid(saved.depthMm)?Number(saved.depthMm):block?Number(d.lengthMm):width;
 const stack=block?foundationBlock(assembly):null;
 const bottom=valid(saved.bottomMm)?Number(saved.bottomMm):block&&Number(d.heightMm)>0?top-stack.stackHeightMm:NaN,height=top-bottom;
 // Keep explicitly dimensioned supports intact when manual elevations disagree with the stack.
 const conflict=block&&stack.rows>1&&valid(saved.bottomMm)&&Math.abs(height-stack.stackHeightMm)>.01;
 if(!project.services.foundation||assembly.foundationType==='slab')return [];
 return assembly.piles.flatMap((p,i)=>{
  const id=(block?'БЛ':'СВ')+(i+1),known=width>0&&depth>0&&height>0&&[width,depth,top,bottom].every(Number.isFinite);
  const square=block||assembly.foundationType==='reinforcedConcrete'||assembly.foundationType==='concrete';
  const ring=square?[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2],[-width/2,-depth/2]]:Array.from({length:25},(_,j)=>[width/2*Math.cos(j*Math.PI/12),depth/2*Math.sin(j*Math.PI/12)]);
  const support={id,layer:'foundation',mark:id,referenceOnly:!known,known,axis:[...p,top],shape:known?[ring]:[],thickness:height,placement:{origin:[...p,(top+bottom)/2],u:[1,0,0],v:[0,1,0],normal:[0,0,1],layer:'foundation'}};
  if(conflict) return {...support,blockHeightConflict:true};
  if(!known||!block||stack.rows===1) return support;
  return Array.from({length:stack.rows},(_,row)=>{
   const mark=row===0?id:`${id}.${row+1}`,z=top-row*Number(d.heightMm);
   return {...support,id:mark,mark,axis:[...p,z],thickness:Number(d.heightMm),
    placement:{...support.placement,origin:[...p,z-Number(d.heightMm)/2]}};
  });
 });
}
