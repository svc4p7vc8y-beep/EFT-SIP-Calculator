import test from 'node:test';import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';import {calculateProject} from '../src/react/calculations/estimate-engine.js';import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';import {productionScene} from '../src/react/calculations/production-scene.js';import {roofBeamTop,roofCoverCenterOffset,panelDisplayAppearance,ROOF_DISPLAY_CLEARANCE_MM} from '../src/react/calculations/roof-display-clearance.js';
const face={id:'a',origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,1,0],polygon:[[0,0],[1000,0],[1000,1000],[0,1000]],warm:false};
test('roof covering clears the actual lath upper face instead of an unrelated first stock profile',()=>{
 const beam={layer:'laths',faceId:'a',normal:[0,0,1],profile:'25×100',flat:true,a:[0,500,250],b:[1000,500,250]};assert.equal(roofBeamTop(face,beam),262.5);const center=roofCoverCenterOffset(face,[beam],100,4);assert.equal(center-2-262.5,ROOF_DISPLAY_CLEARANCE_MM);
 assert.equal(roofBeamTop(face,{...beam,faceId:'other'}),null);assert.equal(roofBeamTop(face,{...beam,faceId:undefined,a:[2000,500,250],b:[3000,500,250]}),null);
});
test('opaque roofing keeps depth testing while transparent SIP panels and glazing remain available',()=>{
 for(const layer of ['roofCover','sheetCover','waterproofing']){const state=panelDisplayAppearance({layer,display:'transparent'});assert.equal(state.opacity,1);assert.equal(state.transparent,false);assert.equal(state.depthWrite,true);}
 assert.equal(panelDisplayAppearance({layer:'walls',display:'transparent'}).opacity,.28);assert.equal(panelDisplayAppearance({layer:'windows',windowGlass:true}).opacity,.72);assert.equal(panelDisplayAppearance({layer:'roofSurface',referencePlane:true}).opacity,0);
});
test('all pitched covering textures clear timber on cold and SIP roofs without changing stock or estimate',()=>{
 for(const type of ['cold','sip'])for(const covering of ['profile','profile-st15','metal-tile','soft']){
  const p=createDefaultProject();p.settings.roof.type=type;p.settings.roof.covering=covering;const c=calculateProject(p),r=calculateProductionCutting(p,c),before=JSON.stringify({p,r,c}),scene=productionScene(r,p,{includeFinishes:true}),faces=(r.assembly.roofCoverModel||r.assembly.roofModel).faces;
  for(const cover of scene.panels.filter(x=>x.layer==='roofCover')){const f=faces.find(f=>cover.id.startsWith(`finish:${f.id}:cover:`));if(!f)continue;const offset=cover.placement.origin.reduce((sum,v,i)=>sum+(v-f.origin[i])*f.normal[i],0)-cover.thickness/2;for(const beam of scene.beams){if(!['rafters','laths','counterLaths'].includes(beam.layer))continue;const top=roofBeamTop(f,beam);if(top!=null)assert.ok(offset-top>=ROOF_DISPLAY_CLEARANCE_MM-.001,`${type}/${covering}/${beam.id}: ${offset-top}`);}}
  assert.equal(JSON.stringify({p,r,c}),before);
 }
});
test('flat sheet covering also separates from the upper laths',()=>{
 const p=createDefaultProject();Object.assign(p.settings.roof,{shape:'flat',flatCoverSystem:'sheet',flatSlopeMode:'structural',flatSlopePercent:10});const c=calculateProject(p),r=calculateProductionCutting(p,c),scene=productionScene(r,p,{includeFinishes:true});const covers=scene.panels.filter(p=>p.layer==='sheetCover');assert.ok(covers.length);const f=r.assembly.roofModel.faces.find(f=>f.group==='main');for(const cover of covers){const bottom=cover.placement.origin.reduce((s,v,i)=>s+(v-f.origin[i])*f.normal[i],0)-cover.thickness/2;for(const beam of scene.beams.filter(b=>['laths','counterLaths','rafters'].includes(b.layer))){const top=roofBeamTop(f,beam);if(top!=null)assert.ok(bottom>=top+ROOF_DISPLAY_CLEARANCE_MM-.001);}}
});
