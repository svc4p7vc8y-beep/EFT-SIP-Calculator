import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {planFrameBeam} from '../src/react/calculations/plan-frame-beam.js';
import {applyFrameBeamPackage,beamPackageSection} from '../src/react/calculations/frame-beam-package.js';
import {beamBoardOptions} from '../src/react/calculations/beam-board-catalog.js';
import {transformRoofMembers} from '../src/react/planner/roof-support-editor.js';
import {productionEstimateLines} from '../src/react/calculations/production-estimate.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {timberProcurement} from '../src/react/calculations/timber-procurement.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const make=()=>{const p=createDefaultProject();p.plan.rooms=[];p.plan.platforms=[];p.plan.openings=[];return {p,beam:planFrameBeam(p,1,{x:0,y:1},{x:3,y:1},'test-beam')};};
test('new manual beams use planed 45x145 boards and never resize their package from length',()=>{
 const {p,beam}=make();assert.equal(beam.packageProfile,'45×145');assert.equal(beam.profile,'90×145');assert.equal(beam.beamPackage.finish,'planed');
 const long=transformRoofMembers([beam],[beam.id],{kind:'length',length:9000})[0];assert.equal(long.packageCount,2);assert.equal(long.profile,'90×145');assert.equal(long.beamPackage.mode,'manual');
 const options=beamBoardOptions(p);assert.equal(options[0].finish,'planed');assert.deepEqual(options.filter(o=>o.finish==='planed').map(o=>o.label),['45×95 мм','45×145 мм','45×195 мм']);assert.ok(options.some(o=>o.thickness===50&&o.depth===200));
 const line=productionEstimateLines({...p,settings:{...p.settings,productionCutting:{...p.settings.productionCutting,roofSupports:[beam]}}})[0];assert.equal(line.catalogId,'MAT-006');assert.equal(line.price,340);near(line.qty,6);
});
for(const [boardOrientation,stackAxis,profile]of [['edge','width','135×145'],['edge','height','45×435'],['flat','width','435×45'],['flat','height','145×135']])test(`${boardOrientation}/${stackAxis}: plan section, 3D and individual stock preserve the same boards`,()=>{
 const {p,beam}=make(),member=applyFrameBeamPackage(beam,{...beam.beamPackage,manualCount:3,boardOrientation,stackAxis});assert.equal(member.profile,profile);p.settings.productionCutting.roofSupports=[member];
 const calculation=calculateProject(p),line=calculation.lines.find(l=>l.id===`production-support-${member.id}`);assert.equal(line.catalogId,'MAT-006');near(line.qty,9);assert.equal(line.price,340);
 const report=calculateProductionCutting(p,calculation),boards=report.members.filter(m=>m.supportId===member.id);assert.equal(boards.length,3);assert.ok(boards.every(m=>m.profile==='45×145'&&m.length===3000));
 const support=report.assembly.supports.find(s=>s.id===member.id),scene=productionScene(report,p),plies=scene.beams.filter(m=>m.id===support.mark||m.id.startsWith(support.mark+':ply:'));assert.equal(plies.length,3);assert.ok(plies.every(m=>m.profile===(boardOrientation==='edge'?'45×145':'145×45')));
 const range=axis=>Math.max(...plies.map(m=>m.a[axis]))-Math.min(...plies.map(m=>m.a[axis]));const s=beamPackageSection(member.beamPackage);near(range(2),stackAxis==='height'?2*s.boardHeight:0);near(range(1),stackAxis==='width'?2*s.boardWidth:0);
 const purchase=timberProcurement(p,{lines:[line],sections:[]},report);assert.equal(purchase.unresolved.length,0);assert.equal(purchase.rows.length,1);near(purchase.rows[0].lengthM,9);near(purchase.rows[0].volumeM3,.058725);assert.equal(purchase.rows[0].finish,'строганая');
});
test('automatic v425 results freeze at the displayed count, saved geometry and prices survive migration',()=>{
 const {p,beam}=make(),old={...beam,profile:'300×150',packageProfile:'50×150',packageCount:6,beamPackage:{mode:'auto',manualCount:2,boardThicknessMm:50,boardDepthMm:150,lineLoadKNperM:1}};p.settings.productionCutting.roofSupports=[old];
 const saved=migrateProject(JSON.parse(JSON.stringify(p))),m=saved.settings.productionCutting.roofSupports[0];assert.equal(m.profile,'300×150');assert.equal(m.packageCount,6);assert.equal(m.beamPackage.manualCount,6);assert.equal(m.beamPackage.mode,'manual');assert.equal(m.beamPackage.lineLoadKNperM,1);
 const moved=transformRoofMembers([m],[m.id],{kind:'length',length:12000})[0];assert.equal(moved.packageCount,6);assert.equal(moved.profile,m.profile);assert.deepEqual(saved.priceMat,p.priceMat);
});
test('custom board sizes remain editable; planed timber cannot take the price of a different grade',()=>{
 const {p,beam}=make(),custom=applyFrameBeamPackage(beam,{...beam.beamPackage,boardThicknessMm:22,boardDepthMm:123});p.settings.productionCutting.roofSupports=[custom];assert.equal(productionEstimateLines(p)[0].pricePending,true);
 assert.throws(()=>applyFrameBeamPackage(beam,{...beam.beamPackage,manualCount:2.5}),/целых/);assert.throws(()=>applyFrameBeamPackage(beam,{...beam.beamPackage,boardDepthMm:0}),/Ширина/);
 const plain=applyFrameBeamPackage(beam,{...beam.beamPackage,boardThicknessMm:50,boardDepthMm:150});p.settings.productionCutting.roofSupports=[plain];assert.equal(productionEstimateLines(p)[0].pricePending,true);
 const sawn=applyFrameBeamPackage(plain,{...plain.beamPackage,finish:'project'});p.settings.productionCutting.roofSupports=[sawn];assert.ok(productionEstimateLines(p)[0].price>0);
});
