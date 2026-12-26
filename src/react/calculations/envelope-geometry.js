import {wallPlacement} from './wall-placement.js';
import { exteriorHeight } from '../../calculations/floor-height.js';
import { gableLinks, drawingCategory } from './drawing-workbench.js';
import { roofAxonometricLines } from './roof-drawings.js';
import { productionLevels } from './production-levels.js';
import { rafterEndOutline } from './rafter-end-cuts.js';
import { structuralFlatRoofRise } from './roof-wall-plate.js';
import {flatRoofPlaneZ} from './flat-roof-visual.js';

// Shared by the 3D viewer and the automatic facade takeoff. No tiling,
// renderer, camera or screen-space measurements are needed here.
export function envelopeGeometry(report,project){
  const {plans,bases,roofBase:defaultRoofBase}=productionLevels(project,report.assembly.floors.length),roofBase=report.assembly.roofModel?.roofBase??defaultRoofBase;
  const roofContext={roof:{mainRoofShape:report.assembly.roofShape,flatSlopeMode:project.settings.roof.flatSlopeMode,ridgeAxis:report.assembly.axis,flatSlopeDirection:project.settings.roof.flatSlopeDirection}};
  const roofRise=(x,y)=>structuralFlatRoofRise(project,roofContext,report.assembly.bounds,[x,y]);
  const links=gableLinks(report,report.settings.gableLinks),placements=new Map(),missing=[];
  for(const s of report.surfaces){
    const category=drawingCategory(s),base=bases[(s.floor||1)-1]||0;
    if(s.roofPlacement)placements.set(s.id,{...s.roofPlacement,layer:'roof'});
    else if(s.planStart)placements.set(s.id,wallPlacement(s,base,category,report.assembly.floors));
    else if(category==='gables'){const link=links.find(l=>l.gable.id===s.id),wall=link?.wall,p=wall&&placements.get(wall.id);if(p){const offset=(link.offset||0)+(link.reverse?s.width:0),elevation=link.elevation||0;placements.set(s.id,{...p,origin:p.origin.map((n,i)=>n+p.u[i]*offset+p.v[i]*elevation),u:link.reverse?p.u.map(n=>-n):p.u,layer:'gables'});}else if(s.gableAnchor&&!report.settings.gableLinks[s.layoutKey])placements.set(s.id,wallPlacement(s.gableAnchor,s.gableAnchor.elevation,'gables',report.assembly.floors));else missing.push(s.id);}
    // Wall/partition datum is the top face of the floor, not its mid-plane.
    else if(category==='floor'||category==='ceiling'){
      const sloped=category==='ceiling'&&s.floor===plans.length&&project.settings.roof.flatSlopeMode==='structural'&&report.assembly.roofShape==='flat';
      const dx=sloped?roofRise(1,0)-roofRise(0,0):0,dy=sloped?roofRise(0,1)-roofRise(0,0):0;
      const length=Math.hypot(dx,dy,1);
      placements.set(s.id,{origin:[0,0,base+(category==='ceiling'?exteriorHeight(plans[(s.floor||1)-1],project.settings.sip)*1000+Number(s.thickness)/2+(sloped?roofRise(0,0):0):-Number(s.thickness)/2)],u:[1,0,dx],v:[0,1,dy],normal:[-dx/length,-dy/length,1/length],layer:category==='floor'&&s.floor>1?'interfloor':category});
    }
    else if(category==='roof'&&report.assembly.roofShape==='gable'&&/^КР-С[12]$/.test(s.id)){
      const a=report.assembly,axis=a.axis==='x',g=a.roofGeometry||{},span=axis?a.bounds.height:a.bounds.width,eave=Number(g.eaveOverhang||0)*1000,overhang=Number(g.gableOverhang||0)*1000,rise=Number(project.settings.roof.ridgeHeight||0)*1000,angle=Math.atan2(rise,span/2),second=s.id.endsWith('2'),sign=second?-1:1;
      const origin=axis?[a.bounds.x-overhang,a.bounds.y+(second?span+eave:-eave),roofBase-eave*Math.tan(angle)]:[a.bounds.x+(second?span+eave:-eave),a.bounds.y-overhang,roofBase-eave*Math.tan(angle)];
      placements.set(s.id,{origin,u:axis?[1,0,0]:[0,1,0],v:axis?[0,sign*Math.cos(angle),Math.sin(angle)]:[sign*Math.cos(angle),0,Math.sin(angle)],normal:axis?[0,-sign*Math.sin(angle),Math.cos(angle)]:[-sign*Math.sin(angle),0,Math.cos(angle)],layer:'roof'});
    }else if(category==='roof')missing.push(s.id);
  }
  const assembly=report.assembly,d=assembly.roofDrawing;
  const flatFace=assembly.roofShape==='flat'?assembly.roofModel?.faces.find(face=>face.group==='main'):null;
  const height=(p,name)=>{if(flatFace)return flatRoofPlaneZ(flatFace,p)-roofBase;const s=d?.sections.find(s=>s.name===name)||d?.sections.find(s=>{const x=p[d.across]-d.origin[d.across];return x>=Math.min(s.a[0],s.b[0])-.1&&x<=Math.max(s.a[0],s.b[0])+.1;});if(!s)return null;const x=p[d.across]-d.origin[d.across];return s.a[1]+(s.b[1]-s.a[1])*(x-s.a[0])/(s.b[0]-s.a[0]);};
  const detail=(m,layer)=>{
    if(m.worldA){const normal=m.normal||[0,0,1],profile=String(m.profile).split(/[×xх]/).map(Number),rafter=assembly.rafters.find(r=>r.faceId===m.faceId),face=assembly.roofModel?.faces.find(f=>f.id===m.faceId),rd=face?.warm?Number(face.thickness)||174:Number(String(rafter?.profile).split(/[×xх]/)[1])||0,cd=Number(String(assembly.counterLaths.find(r=>r.faceId===m.faceId)?.profile).split(/[×xх]/)[1])||0,offset=layer==='laths'?rd/2+cd+profile[0]/2:layer==='counterLaths'?rd/2+profile[1]/2:0;return [{...m,layer,flat:m.flat||layer==='laths',normal,a:m.worldA.map((x,i)=>x+normal[i]*offset),b:m.worldB.map((x,i)=>x+normal[i]*offset)}];}
    // Existing ridge rows have no chord heights: do not draw two coincident boards as a truss.
    if(layer==='roofTimbers'&&m.material?.startsWith('Коньковая')){missing.push(m.id);return [];}
    const za=height(m.a,m.name),zb=height(m.b,m.name);if(za==null||zb==null){missing.push(m.id);return [];}
    const section=d.sections.find(s=>s.name===m.name),normal=[0,0,1];
    if(flatFace)normal.splice(0,3,...flatFace.normal);
    else if(section)normal[d.across]=-(section.b[1]-section.a[1])/(section.b[0]-section.a[0]);
    const size=Math.hypot(...normal),unit=normal.map(n=>n/size),profile=String(m.profile).split(/[×xх]/).map(Number);
    const rafter=assembly.rafters.find(r=>r.name===m.name),rafterDepth=Number(String(rafter?.profile).split(/[×xх]/)[1])||0;
    const counter=assembly.counterLaths?.find(r=>r.name===m.name),counterDepth=Number(String(counter?.profile).split(/[×xх]/)[1])||0;
    // Place existing sections face-to-face; neither stock nor roof quantities change.
    const offset=layer==='laths'?rafterDepth/2+counterDepth+profile[0]/2:layer==='counterLaths'?rafterDepth/2+profile[1]/2:0;
    const at=(p,z)=>[...p.slice(0,2),roofBase+z].map((n,i)=>n+unit[i]*offset);
    return [{...m,layer,flat:layer==='laths',normal,a:at(m.a,za),b:at(m.b,zb)}];
  };
  const beams=[...roofAxonometricLines(assembly).map(m=>({...m,layer:'rafters',endCutOutline:m.endCutOutline||(report.settings.rafterEndCuts?rafterEndOutline(m.a,m.b,Number(m.profile.split(/[×xх]/)[1]))?.outline:null),a:[m.a[0],m.a[1],m.a[2]+roofBase],b:[m.b[0],m.b[1],m.b[2]+roofBase]})),
    ...(assembly.roofTimbers||[]).filter(m=>!m.excluded).flatMap(m=>detail(m,'roofTimbers')),...(assembly.laths||[]).filter(m=>!m.excluded).flatMap(m=>detail(m,'laths')),...(assembly.counterLaths||[]).filter(m=>!m.excluded).flatMap(m=>detail(m,'counterLaths')),
  ];
  for(const {id,short,part} of assembly.rafterExtensions||[]){
    const main=beams.find(b=>b.id===id&&b.layer==='rafters');
    if(!main)continue;
    Object.assign(main,{a:short.worldA,worldA:short.worldA,length:short.length,endCutOutline:short.endCutOutline||null,processing:short.processing});
    beams.push({...part,a:part.worldA,b:part.worldB,layer:'rafters'});
  }
  return {plans,bases,roofBase,defaultRoofBase,links,placements,missing,roofRise,flatFace,beams};
}
