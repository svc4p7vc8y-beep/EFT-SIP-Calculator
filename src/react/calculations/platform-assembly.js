import {platformStairPlacement} from '../../calculations/platform-stairs.js';
import {railingLayout,projectPlatformPosts} from './platform-railings.js';
import { normalizeTerracePlatform } from '../../calculations/terrace-model.js';
import { roofAt, roofHeight } from './roof-project.js';
import { platformDeckEnabled, platformDeckFrame, PLATFORM_DECK_THICKNESS_MM } from './platform-deck-frame.js';
import {platformRoofSupportLayout} from './platform-roof-support-layout.js';

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];

// Presentation of saved platforms, not a second material/strength calculation.
export function platformAssembly(project, calculation, roofModel) {
  if (!project.services.terrace) return [];
  return [...(project.plan.platforms||[]),...(calculation.terrace?.balconies||[])].filter(p=>p.include!==false&&p.w>0&&p.h>0).map((raw,index)=>{
    const p=normalizeTerracePlatform(raw),x=(Number(p.x)||0)*1000,y=(Number(p.y)||0)*1000,w=Number(p.w)*1000,h=Number(p.h)*1000;
    const result=calculation.roof?.terraceRoofs?.find(r=>r.platform.id===p.id)?.result;
    const count=Math.max(0,Math.min(200,Math.round(Number(p.steps)||0))),tread=(Number(p.tread)||.3)*1000,riser=(Number(p.riser)||.18)*1000;
    const deckZ=p.deckHeightMm!==''&&p.deckHeightMm!=null&&Number.isFinite(Number(p.deckHeightMm))?Number(p.deckHeightMm):0;
    const side=p.stairSide||'bottom',vertical=['left','right'].includes(side),width=Math.min((Number(p.stairWidth)||1.2)*1000,vertical?h:w);
    const offset=platformStairPlacement(p).offset*1000;
    const treadAxis=vertical?[side==='left'?-1:1,0,0]:[0,side==='top'?-1:1,0];
    const steps=Array.from({length:count},(_,i)=>{
      const distance=i*tread,ring=side==='left'?rect(x-distance-tread,y+(h-width)/2+offset,tread,width):side==='right'?rect(x+w+distance,y+(h-width)/2+offset,tread,width):side==='top'?rect(x+(w-width)/2+offset,y-distance-tread,width,tread):rect(x+(w-width)/2+offset,y+h+distance,width,tread);
      return {id:`platform:${p.id}:step:${i+1}`,ring,treadAxis,z:deckZ-(i+1)*riser,thickness:45};
    });
    const faces=(roofModel?.faces||[]).filter(f=>f.group===`terrace:${p.id}`),posts=[],ties=[];
    const supports=result&&(result.supportLayout||platformRoofSupportLayout(project,p,result,roofModel));
    if(p.kind==='balcony') posts.push(...p.posts);
    if(supports){posts.push(...supports.posts);ties.push(...supports.ties);}
    const deckThicknessMm=project.settings.terrace?.deckBoard==='28x145'?28:PLATFORM_DECK_THICKNESS_MM;
    const deckFrame=platformDeckFrame(p,deckThicknessMm);
    return {id:p.id,parentPlatformId:p.parentPlatformId,name:p.name||(p.kind==='porch'?'Крыльцо':'Терраса')+` ${index+1}`,kind:p.kind,deckEnabled:platformDeckEnabled(p,project.settings.terrace),joistsEnabled:p.joistsEnabled!==false,contour:rect(x,y,w,h),deckZ,thickness:deckThicknessMm,steps,faces,posts,ties,
      railing:p.kind==='balcony'?p.railing:railingLayout(p,[...posts,...projectPlatformPosts(project,p,result||{}).filter(q=>!posts.some(s=>s.id===q.id))],result?.postSection),
      frameMembers:deckFrame.members,stringers:deckFrame.stringers,joistSpacingMm:deckFrame.joistSpacingMm,frameIssues:deckFrame.issues,
      foundationMode:p.foundation.mode,bindingMode:p.binding.mode,referenceOnly:true};
  });
}

export function assemblyPlatformView(assembly, include=true) {
  if(include)return assembly;
  const keep=assembly.piles.map((p,i)=>({p,source:assembly.pileSources?.[i]})).filter(p=>p.source!=='platform');
  const platformFaces=new Set((assembly.platforms||[]).flatMap(p=>p.faces.map(f=>f.id)));
  return {...assembly,platforms:[],binding:assembly.binding.filter(m=>m.group!=='platform'),piles:keep.map(p=>p.p),pileSources:keep.map(p=>p.source),members:assembly.members.filter(m=>!String(m.surfaceId).startsWith('platform:')),rafters:assembly.rafters.filter(m=>!platformFaces.has(m.faceId)),roofTimbers:assembly.roofTimbers.filter(m=>!platformFaces.has(m.faceId)),laths:assembly.laths.filter(m=>!platformFaces.has(m.faceId)),counterLaths:assembly.counterLaths.filter(m=>!platformFaces.has(m.faceId)),roofModel:assembly.roofModel?{...assembly.roofModel,faces:assembly.roofModel.faces.filter(f=>!platformFaces.has(f.id))}:assembly.roofModel};
}
