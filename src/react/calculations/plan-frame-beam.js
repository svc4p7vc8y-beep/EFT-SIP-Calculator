import {productionLevels} from './production-levels.js';
import {applyFrameBeamPackage} from './frame-beam-package.js';

// A horizontal member at the ceiling support elevation, independent of roof slope.
export function planFrameBeam(project,floor,a,b,id=`frame-beam-${crypto.randomUUID()}`) {
  const length=Math.hypot(b.x-a.x,b.y-a.y)*1000;
  if(![a.x,a.y,b.x,b.y,length].every(Number.isFinite)||length<100)throw new Error('Балка должна быть не короче 100 мм.');
  const plans=[project.plan,...(project.upperFloors||[])],plan=plans[floor-1];
  if(!plan)throw new Error('Этаж не найден.');
  const profile=String(project.settings.sip.partitionFrameSection||'50x150').replace(/[xх]/g,'×');
  const depth=Number(profile.split('×')[1])||150;
  const levels=productionLevels(project,Math.max(floor,Number(project.meta.floors)||1));
  // Z describes the centreline: the top face meets the ceiling's lower face.
  const ceiling=floor<levels.plans.length?levels.bases[floor]-Number(project.settings.sip.secondFloorThickness||0):levels.roofBase;
  const z=ceiling-depth/2;
  const previous=project.settings.productionCutting.roofSupports.findLast(m=>m.editorLayer==='frame'&&m.type==='beam'&&m.beamPackage);
  return applyFrameBeamPackage({id,type:'beam',name:'Балка силового каркаса',frameFloor:floor,frameBaseMm:levels.bases[floor-1]||0,editorLayer:'frame',profile,
    x1:a.x*1000,y1:a.y*1000,z1:z,x2:b.x*1000,y2:b.y*1000,z2:z,
    planGroupId:id,editorSource:'manual',autoLocked:true,lengthMm:length,angleDeg:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,
    estimateEnabled:true,nodeRef:'',startSupport:'',endSupport:'',foundationRef:''},previous?{...previous.beamPackage,mode:'auto'}:undefined);
}
export function framePlanSupportGroups(items,floor,group) {
  return group(items.filter(m=>m.editorLayer==='frame'&&Number(m.frameFloor)===floor));
}
