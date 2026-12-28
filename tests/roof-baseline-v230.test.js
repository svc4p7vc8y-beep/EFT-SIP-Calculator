import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';

// v230 costs remain the reference before the v232 rigel, v234 main roof lath rows,
// and the terrace roof row alignment. v402 adds mandatory end-wall rafter stations. The terrace case includes its changed lath and fastener quantities.
// v465 excludes gable cladding from roofing when exterior finishing is off, including the terrace.
// v527 continues the slope over the eave. Increased rafter allowance buys one more
// whole board, reducing the shared stock top-up by 1,188 RUB on cold gables.
const commonStockCost={'cold gable':15066,'warm SIP gable':31926,'cold hip':9126,'cold tiered':24570,
  'structural flat':21900,'tapered flat':9126,'L-shaped hip':24978,'gable with terrace roof':12690};
const cases=[
  {name:'cold gable',stockDeltaM3:0.075,shape:'gable',faces:2,area:70.205,rafters:34,rigelVolume:.36,oldCost:1773629.50,cost:1773329.50,currentCost:1788588.00},
  {name:'warm SIP gable',shape:'gable',type:'sip',faces:2,area:70.205,warmArea:70.205,rafters:0,roofSurfaces:2,oldCost:2132073.90,cost:2131773.90,currentCost:2130168.60},
  {name:'cold hip',stockDeltaM3:0.097,shape:'hip',faces:4,area:73.470,rafters:46,oldCost:1986081.00,cost:1986528.60},
  {name:'cold tiered',stockDeltaM3:0.165,shape:'tiered',faces:2,area:68.534,rafters:34,currentCost:1760230.95,oldCost:1781627.55,cost:1770272.75},
  {name:'structural flat',stockDeltaM3:0.09,shape:'flat',flatSlopeMode:'structural',faces:1,area:60.275,rafters:17,oldCost:1622214.65,cost:1652391.45,currentCost:1686857.45},
  {name:'tapered flat',stockDeltaM3:0.09,shape:'flat',flatSlopeMode:'tapered',faces:1,area:60.275,rafters:0,oldCost:1605359.15,cost:1635535.95},
  {name:'L-shaped hip',stockDeltaM3:0.101,shape:'hip',lShaped:true,faces:8,area:75.340,rafters:63,oldCost:2326238.48,cost:2326765.28,currentCost:2208326.38},
  {name:'gable with terrace roof',stockDeltaM3:0.105,shape:'gable',terrace:true,faces:4,area:70.205,rafters:44,rigelVolume:.36,oldCost:1978169.15,cost:1978728.35,currentCost:1997699.65},
];

for(const scenario of cases)test(`v230 roof baseline: ${scenario.name}`,()=>{
  const project=createDefaultProject();
  project.settings.roof.lathStep=.35; // Preserve the v230 roof fixture.
  project.settings.piles.screwPileVariant='legacy'; // Keep the v230 foundation price fixed while testing roof changes.
  project.plan.house={w:8,h:6};project.plan.rooms=[];project.plan.openings=[];project.plan.platforms=[];
  project.settings.productionCutting.roofDesign.enabled=true;
  project.settings.roof.shape=scenario.shape;
  // Keep the v230 accessory assumptions explicit; new projects now start with these options off.
  Object.assign(project.settings.roof,{includeEaveTrim:true,includeVergeTrim:true,includeRidgeSeal:true});
  if(scenario.type)project.settings.roof.type=scenario.type;
  if(scenario.flatSlopeMode){project.settings.roof.flatSlopeMode=scenario.flatSlopeMode;project.settings.roof.flatSlopePercent=5;}
  if(scenario.lShaped){project.plan.house={w:10,h:8,points:[[0,0],[10,0],[10,4],[4,4],[4,8],[0,8]].map(([x,y])=>({x,y}))};project.settings.roof.eaveOverhang=0;project.settings.roof.gableOverhang=0;}
  if(scenario.terrace)project.plan.platforms=[{id:'T',kind:'terrace',x:1,y:6,w:4,h:2,roof:{mode:'cold',shape:'gable'}}];
  const calculation=calculateProject(project),report=calculateProductionCutting(project,calculation),model=report.assembly.roofModel;
  assert.equal(model.faces.length,scenario.faces);
  assert.ok(Math.abs(model.mainArea-scenario.area)<.001,`${model.mainArea} m²`);
  assert.ok(Math.abs(model.warmArea-(scenario.warmArea||0))<.001,`${model.warmArea} m² warm`);
  assert.equal(report.assembly.rafters.length,scenario.rafters);
  assert.equal(report.surfaces.filter(surface=>surface.roofFaceId).length,scenario.roofSurfaces||0);
  const rigelCost=scenario.shape==='gable'&&scenario.type!=='sip'?8316:0;
  const oldLathCount=Math.ceil((calculation.roof.geometry.totalSlopeArea/calculation.roof.lathStep+calculation.roof.mainEaveLength)/6);
  const lathPrice=calculation.lines.find(line=>line.id==='roof:lath')?.price||0;
  const lathDelta=(calculation.roof.mainLathBoardCount-oldLathCount)*6*.025*.1*lathPrice;
  const oldCross=Math.ceil((calculation.roof.geometry.totalSlopeArea/calculation.roof.lathStep+calculation.roof.mainEaveLength)/calculation.roof.rafterStructure.module);
  const fastenerDelta=!calculation.roof.rafterStructure.pairCount?0:(calculation.roof.lathCrossingCount-oldCross)*calculation.inputs.formulas.roofLathNailsPerCrossing*calculation.inputs.formulas.roofLathNailKgEach*(calculation.lines.find(line=>line.id==='roof:general-fasteners')?.price||0);
  // v241 prices the four end-bearing extensions and the terrace outer tie.
  const endPairAndPlateDelta=scenario.shape==='gable'&&scenario.type!=='sip'?6776.4:0;
  const terraceTieDelta=scenario.terrace?1584:0;
  const terraceFrameDelta=scenario.terrace
    ? (calculation.lines.find(line=>line.id==='terrace:frame-board')?.qty-.282)*26400 : 0;
  // v495 adds 10 six-metre foundation boards above the baseline by axis (MAT-023).
  assert.equal(calculation.foundation.boardCount-calculation.foundation.axisBoardCount,10);
  // The terrace consumes whole 6 m stock for posts, frame boards and decking.
  const terraceStock=scenario.terrace?(.056+.018)*26400+.0135*52107.28:0;
  const topUp=calculation.lines.filter(l=>l.source==='common-stock').reduce((sum,l)=>sum+l.qty*l.price,0);
  assert.equal(Math.round(topUp*100)/100,commonStockCost[scenario.name]);
  assert.equal(Math.round((calculation.totals.total-topUp-45000-25000-10*1188-terraceStock-(scenario.stockDeltaM3||0)*26400)*100)/100,scenario.currentCost??Math.round((scenario.cost+rigelCost+lathDelta+fastenerDelta+endPairAndPlateDelta+terraceTieDelta+terraceFrameDelta)*100)/100);
  assert.equal(calculation.lines.find(line=>line.id==='roof:hanging-rigels')?.qty||0,scenario.rigelVolume??(rigelCost?.315:0));
});
