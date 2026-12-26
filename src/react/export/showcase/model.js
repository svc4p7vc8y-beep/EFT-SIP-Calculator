import { isClientLineIncluded } from '../../calculations/client-estimate.js';
import { MATERIAL_LABELS } from '../../calculations/finish-scene.js';
import { panelMaterialKey } from '../../screens/surface-key.js';
import { surfaceSizes } from '../../screens/surface-patterns.js';
import { ShapeUtils, Vector2 } from 'three';
import { beamFrame } from '../../calculations/beam-frame.js';
import { productionScene } from '../../calculations/production-scene.js';
import { calculateProductionCutting } from '../../calculations/production-cutting.js';

// Films are construction inspection layers only. Leave their estimate entries
// and the exposed waterproof covering of flat roofs intact.
const films = new Set(['vaporBarrier','windBarrier','roofMembrane']);
const overhead = new Set(['roof','roofSurface','platformRoof','sheetCover','roofCover','roofMembrane',
  'roofTimbers','rafters','counterLaths','laths','trussTemplates','flashing','ridgeCap','roofEdgeTrim','flatCsp','flatOsb',
  'waterproofing','drains','parapet','gables','ceiling','ceilingFinish','soffit','soffits','mauerlat']);
const skins = new Set(['roofSurface','sheetCover','roofCover','roofMembrane','roofEdgeTrim','ridgeCap',
  'facadeFinish','facadeInsulation','windBarrier','facadeTrim','waterproofing','platformRoof','flatCsp','flashing']);

function material(item) {
  const {layer}=item;
  // Only entrance doors locate the outdoor camera and get the exterior stain.
  if (item.interiorDoor) return 'inside';
  if (item.windowGlass) return 'glass';
  if (item.windowFrame || layer==='windows' || item.doorFrame) return 'frame';
  if (layer==='doors') return item.doorLeaf ? 'door' : 'frame';
  if (layer==='foundation' || layer==='existingBuilding') return 'stone';
  if (item.id?.endsWith(':deck')) return 'deck';
  if (item.timber || layer==='platforms' || layer==='binding') return 'wood';
  if (layer==='floor' || layer==='ceiling') return 'floor';
  if (layer==='partitions') return 'inside';
  if (layer==='walls' || layer==='facadeFinish') return 'wall';
  if (layer==='gables') return 'wood';
  if (layer==='facadeTrim' || layer==='drains' || layer==='flashing' || layer==='roofEdgeTrim') return 'frame';
  return overhead.has(layer) ? 'roof' : 'inside';
}

function prism(shape, placement, thickness) {
  const {origin,u,v,normal}=placement;
  const rings=shape.map(r=>r.map(([x,y])=>new Vector2(x,y)));
  // Triangulate in the panel's own plane, preserving openings and non-rectangular edges.
  const triangles=ShapeUtils.triangulateShape(rings[0],rings.slice(1));
  const points=rings.flat(),n=points.length;
  const vertices=[-0.5,0.5].flatMap(sign=>points.flatMap(({x,y})=>origin.map((value,i)=>
    Math.round(value+x*u[i]+y*v[i]+sign*thickness*normal[i]))));
  const faces=triangles.flatMap(([a,b,c])=>[a,b,c,a+n,c+n,b+n]);
  let start=0;
  for (const ring of rings) {
    for(let i=0;i<ring.length;i++) {
      const a=start+i,b=start+(i+1)%ring.length;
      faces.push(a,b,a+n,b,b+n,a+n);
    }
    start+=ring.length;
  }
  return {vertices,faces};
}

function beam(item) {
  const frame=beamFrame(item.a,item.b,item.normal);
  const sizes=String(item.profile).split(/[×xх]/).map(Number);
  if (!frame || !sizes.every(n=>n>0)) return null;
  const [w,h=w]=item.flat ? sizes.reverse() : sizes;
  const r=frame.length/2, d=h/2;
  const outline=item.endCutOutline || [[-r,-d],[r,-d],[r,d],[-r,d]];
  return prism([outline],{origin:item.a.map((a,i)=>(a+item.b[i])/2),
    u:frame.along,v:frame.depth,normal:frame.across},w);
}

// No material prices, construction identifiers or user metadata enter the mesh.
export function showcaseModel(project, calculation, adjusted=calculation) {
  const report=calculateProductionCutting(project,calculation);
  // Use visible, ungrouped client rows. The print layout can merge many materials
  // into one line, losing the per-wall material links needed by finishScene.
  const options=project.settings.print||{};
  const lines=adjusted.sections.flatMap(s=>s.lines.filter(l=>isClientLineIncluded(s,l,options)));
  const visualEstimate={...report.visualEstimate,lines};
  const scene=productionScene({...report,visualEstimate},project,{includeFinishes:true,includeGableSamples:true,pileView:'client'});
  const cladding=new Set();
  const surfaces=new Map(report.surfaces.map(s=>[s.id,s]));
  let approximate=false;
  const meshes=[];
  const add=(item,geo,isBeam=false)=>{
    // As in the plan viewer, construction reference planes have no visible skin.
    if(item.referenceOnly&&['roofSurface','platformRoof'].includes(item.layer))return;
    if (!geo?.faces.length || !geo.vertices.every(Number.isFinite)) return;
    // Bit 4: a preview-only skin. It is never a priced or structural panel.
    if(item.sampleOnly){
      meshes.push(item.layer==='gables'?['wall',7,geo.vertices,geo.faces,'','gable']:['wall',6,geo.vertices,geo.faces]);
      return;
    }
    const top=overhead.has(item.layer) || overhead.has(item.placement?.layer) || item.name==='Мауэрлат';
    const skin=skins.has(item.layer) || (!isBeam && !item.timber &&
      ['roof','walls','ceiling','gables','partitions'].includes(item.layer));
    const surface=isBeam && item.layer!=='drains' ? 'wood' : material(item);
    const mesh=[surface,Number(top)+2*Number(skin),geo.vertices,geo.faces];
    // The client sees the actual panel family even when cutting is pending.
    // Keep the incomplete flag and leave warning colours in the production editor.
    const assigned=isBeam ? (item.layer==='drains'?'steel':'timber') : panelMaterialKey(item,surfaces,{presentation:true});
    const key=Object.hasOwn(surfaceSizes,assigned)?assigned:null;
    if(item.layer==='facadeFinish'&&key) {
      cladding.add(key);
      if(item.visualNote?.includes('долям'))approximate=true;
    }
    if(key)mesh.push(key);
    // Same local texture axes as ExtrudeGeometry's planar UVs in ProductionHouse3D.
    if(key==='osb'||(key==='deck'&&item.materialKey==='deck'))mesh.push([...item.placement.origin,...item.placement.u,...item.placement.v]);
    else if(item.layer==='roofCover'&&item.id.includes(':roof-end:'))mesh.push('gable');
    else if(item.layer==='facadeFinish'&&item.placement?.layer==='gables')mesh.push('gable');
    meshes.push(mesh);
  };
  for (const item of [...scene.panels,...scene.previews]) {
    if(films.has(item.layer))continue;
    if(item.shape?.[0]?.length>=3 && item.placement && item.thickness>0)
      add(item,prism(item.shape,item.placement,item.thickness));
  }
  for(const item of scene.beams) add(item,beam(item),true);
  if (!meshes.length) throw new Error('В проекте пока нет объёмной модели.');
  return {meshes,facade:[...cladding].map(k=>MATERIAL_LABELS[k]),approximate,
    filtered:!!options.excludedEstimateLayers?.length,
    incomplete:Boolean(scene.missing?.length || scene.previews.length || scene.blockers.length),
    axesOnly:scene.foundation.some(p=>!p.known)};
}
