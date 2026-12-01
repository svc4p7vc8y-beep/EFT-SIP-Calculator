import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {planFrameBeam} from '../src/react/calculations/plan-frame-beam.js';
import {frameBeamPackageReport,applyFrameBeamPackage} from '../src/react/calculations/frame-beam-package.js';
import {transformRoofMembers} from '../src/react/planner/roof-support-editor.js';
import {productionEstimateLines} from '../src/react/calculations/production-estimate.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {timberProcurement} from '../src/react/calculations/timber-procurement.js';
const inputs={mode:'auto',boardThicknessMm:50,boardDepthMm:150,manualCount:2,lineLoadKNperM:1,bearingLeftMm:150,bearingRightMm:150,designBendingMPa:13,designShearMPa:1.5,elasticModulusMPa:10000,deflectionLimitRatio:300};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const make=(length=4)=>{const p=createDefaultProject();p.plan.rooms=[];p.plan.platforms=[];p.plan.openings=[];return {p,beam:planFrameBeam(p,1,{x:0,y:1},{x:length,y:1},'test-beam')};};
test('automatic package uses actual span and explicit input limits; manual count survives length changes',()=>{
 const {beam}=make();const short=applyFrameBeamPackage(beam,inputs);assert.equal(short.packageCount,2);const report=frameBeamPackageReport(short);near(report.check.spanM,3.85);assert.equal(report.check.structuralVerified,false);
 const long=transformRoofMembers([short],[short.id],{kind:'length',length:6000})[0];assert.equal(long.packageCount,6);assert.equal(long.profile,'300×150');
 const manual=transformRoofMembers([long],[long.id],{kind:'patch',patch:{beamPackage:{...inputs,mode:'manual',manualCount:3}}})[0];assert.equal(manual.packageCount,3);
 const extended=transformRoofMembers([manual],[manual.id],{kind:'endpoint',index:1,point:{x:7000,y:1000}})[0];assert.equal(extended.packageCount,3);assert.equal(extended.beamPackage.mode,'manual');assert.equal(frameBeamPackageReport(extended).check.preliminarySectionScreen,'EXCEEDS_INPUT_LIMITS');
});
test('missing inputs and excessive spans never masquerade as successful automatic design',()=>{
 const {beam}=make();assert.equal(frameBeamPackageReport(beam).status,'missing');const missing=applyFrameBeamPackage(beam,{...inputs,elasticModulusMPa:''});assert.equal(missing.packageCount,2);assert.equal(frameBeamPackageReport(missing).status,'missing');
 const excessive=applyFrameBeamPackage({...beam,x2:20000},inputs);assert.equal(frameBeamPackageReport(excessive).status,'exceeded');assert.equal(excessive.packageCount,2);assert.equal(frameBeamPackageReport(excessive).check.preliminarySectionScreen,'EXCEEDS_INPUT_LIMITS');
 assert.throws(()=>applyFrameBeamPackage(beam,{...inputs,bearingLeftMm:3000,bearingRightMm:3000}),/опирания/);assert.throws(()=>applyFrameBeamPackage(beam,{...inputs,manualCount:2.5}),/целых/);
});
test('every board is counted once in production, 3D, cubic and linear procurement and the estimate',()=>{
 const {p,beam}=make(3),manual=applyFrameBeamPackage(beam,{...inputs,mode:'manual',manualCount:3,boardDepthMm:200});p.settings.productionCutting.roofSupports=[manual];
 const line=productionEstimateLines(p).find(l=>l.id===`production-support-${manual.id}`);assert.ok(line.price>0);near(line.qty,.09);assert.ok(['м³','м3'].includes(line.unit));
 const calculation=calculateProject(p),priced=calculation.lines.find(l=>l.id===line.id);near(priced.qty,.09);assert.equal(priced.sectionProfile,'150×200');const report=calculateProductionCutting(p,calculation),boards=report.members.filter(m=>m.supportId===manual.id);assert.equal(boards.length,3);assert.ok(boards.every(m=>m.profile==='50×200'&&m.length===3000));
 const support=report.assembly.supports.find(s=>s.id===manual.id),scene=productionScene(report,p);assert.equal(scene.beams.filter(m=>m.id===support.mark||m.id.startsWith(support.mark+':ply:')).length,3);
 const purchase=timberProcurement(p,{lines:[priced],sections:[]},report);assert.equal(purchase.unresolved.length,0);assert.equal(purchase.rows.length,1);near(purchase.rows[0].lengthM,9);near(purchase.rows[0].volumeM3,.09);
 const custom={...p.priceMat.find(r=>r.id===line.catalogId),id:'linear-board',unit:'м.п.',price:500};p.priceMat.push(custom);manual.estimateCatalogId=custom.id;near(productionEstimateLines(p).find(l=>l.id===line.id).qty,9);
});
test('old single beams remain unchanged and package inputs survive import and seed the next beam',()=>{
 const {p,beam}=make(),old={...beam};delete old.beamPackage;delete old.packageProfile;delete old.packageCount;old.profile='50×150';p.settings.productionCutting.roofSupports=[old];const migrated=migrateProject(JSON.parse(JSON.stringify(p)));assert.equal(migrated.settings.productionCutting.roofSupports[0].profile,'50×150');assert.equal(migrated.settings.productionCutting.roofSupports[0].beamPackage,undefined);
 p.settings.productionCutting.roofSupports=[applyFrameBeamPackage(beam,{...inputs,mode:'manual',manualCount:3})];const saved=migrateProject(JSON.parse(JSON.stringify(p)));assert.equal(saved.settings.productionCutting.roofSupports[0].beamPackage.manualCount,3);const next=planFrameBeam(saved,1,{x:0,y:1},{x:6,y:1},'second');assert.equal(next.packageCount,6);assert.equal(next.beamPackage.mode,'auto');
});
