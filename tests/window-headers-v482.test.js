import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';

function oldHouse() {
  const p=createDefaultProject();
  p.plan={...p.plan, house:{w:8.8,h:13.3},walls:[],
    rooms:[{id:'living',x:.174,y:8.9,w:8.452,h:4.226,ceilingMode:'open-rafter'}],
    openings:[{id:'w14',type:'window',outer:true,orientation:'h',x:5.564816657788826,y:13.3,width:1.2,height:1.2,sillHeight:.85}],
    platforms:[{id:'end', x:0,y:13.3,w:8.8,h:2.5,kind:'terrace',roof:{mode:'shared',shape:'gable'}}]};
  Object.assign(p.settings.roof,{structureMode:'manual',rafterSystem:'layered',ridgeAxis:'y',ridgeHeight:2});
  p.settings.productionCutting.windowSupportHeaders={enabled:false,bearingMm:150};
  return migrateProject(JSON.parse(JSON.stringify(p)));
}

const rows=c=>c.lines.filter(row=>row.id?.startsWith('production-support-window-support-header:'));

test('a shared terrace purlin crossing the wall produces one real header on opening an old project',()=>{
  const p=oldHouse(), before=structuredClone(p);
  const c=calculateProject(p), cut=calculateProductionCutting(p,c);
  assert.equal(c.roof.windowHeaders.headers.length,3);
  assert.equal(cut.incompleteSurfaces.length,0);
  assert.ok(!cut.members.some(m=>m.role==='roof-opening-header'));
  const pack=cut.members.filter(m=>m.supportId?.startsWith('window-support-header:'));
  assert.equal(pack.length,3);
  assert.ok(pack.every(m=>m.length===1500&&m.profile==='50×150'));
  const beams=productionScene(cut,p).beams.filter(b=>b.autoWindowHeader);
  assert.equal(beams.length,3);
  assert.equal(new Set(beams.map(b=>b.y1)).size,3);
  assert.ok(beams.every(b=>b.z1===2125 && b.z2===2125 && b.headerBearingMm===150));
  assert.equal(rows(c).length,3);
  assert.ok(rows(c).every(row=>row.catalogId==='MAT-023'&&row.qty===.01125&&!row.pricePending));
  assert.equal(rows(c).reduce((sum,row)=>sum+row.qty*row.price,0),891);
  const wall=cut.members.filter(m=>m.surfaceId==='Э1-С3'&&!m.excluded&&m.a);
  assert.ok(!wall.some(m=>Math.min(m.a[0],m.b[0])<3985&&Math.max(m.a[0],m.b[0])>2485&&
    Math.max(m.a[1],m.b[1])>2050&&Math.min(m.a[1],m.b[1])<2200));
  assert.equal(wall.filter(m=>m.role==='opening-insert'&&m.length===210).length,2);
  assert.deepEqual(p,before);
});

test('header opt-out survives reopen and removes the pocket, price, boards and schematic fallback',()=>{
  const p=oldHouse(), config=p.settings.productionCutting.windowSupportHeaders;
  config.bearingMm=200;
  const c=calculateProject(p);
  assert.ok(rows(c).length===3 && rows(c).every(row=>row.qty===.012));
  p.settings.productionCutting.roofSupports=c.roof.windowHeaders.headers;
  assert.equal(rows(calculateProject(p)).length,3);
  config.underPurlins=false;
  const reopened=migrateProject(JSON.parse(JSON.stringify(p)));
  const off=calculateProject(reopened),cut=calculateProductionCutting(reopened,off);
  assert.equal(rows(off).length,0);
  assert.ok(!productionScene(cut,reopened).beams.some(b=>b.autoWindowHeader));
  assert.ok(!cut.members.some(m=>m.role==='roof-opening-header'));
  assert.ok(cut.members.some(m=>m.role==='jamb'&&m.length===2410));
  assert.ok(cut.issues.some(entry=>entry.code==='ROOF_OPENING_HEADER_CHECK'));
});

test('moving an opening, manual work and insufficient seats prevent a duplicate or impossible package',()=>{
  const p=oldHouse(),o=p.plan.openings[0];
  const wall=calculateProductionCutting(p,calculateProject(p)).surfaces.find(s=>s.id==='Э1-С3');
  const key='roof-opening-header:'+wall.layoutKey+':1:w14';
  p.settings.productionCutting.memberOverrides[key]={length:1550,profile:'145×200',nodeRef:'У-1'};
  const manual=calculateProject(p);
  assert.equal(rows(manual).length,0);
  assert.equal(calculateProductionCutting(p,manual).members.find(m=>m.key===key).length,1550);
  delete p.settings.productionCutting.memberOverrides[key];
  p.plan.openings.push({...o,id:'another',x:o.x+1.25});
  const collision=calculateProject(p);
  assert.equal(rows(collision).length,0);
  assert.ok(collision.roof.windowHeaders.issues.some(i=>i.openingId===o.id));
  p.plan.openings.pop();
  o.x=4.4;
  assert.equal(rows(calculateProject(p)).length,0);
  o.x=5.56;
  p.services.roof=false;
  assert.equal(rows(calculateProject(p)).length,0);
});

test('a 185 mm end panel clears a 150 mm seat, a 45 mm edge and half a 90 mm spline',()=>{
  const p=oldHouse();
  p.settings.productionCutting.minPanelWidthMm=150;
  p.plan.openings.push({...p.plan.openings[0],id:'near',x:8.1,width:1});
  const cut=calculateProductionCutting(p,calculateProject(p));
  const parts=cut.parts.filter(m=>m.surfaceId==='Э1-С3');
  assert.ok(parts.some(m=>m.x===2395 && m.width===240));
  assert.ok(!cut.issues.some(entry=>entry.code==='SIP_JUNCTION'&&entry.target==='Э1-С3'));
  assert.ok(parts.every(m=>m.width>=150 && m.width<=1250));
});

test('one locked board keeps the entire manually adjusted pack present only once',()=>{
  const p=oldHouse(),s=p.settings.productionCutting;
  s.roofSupports=calculateProject(p).roof.windowHeaders.headers;
  s.roofSupports[0].autoLocked=true;
  s.windowSupportHeaders.underPurlins=false;
  const c=calculateProject(p);
  assert.equal(c.roof.windowHeaders.headers.length,0);
  assert.equal(rows(c).length,3);
  assert.equal(productionScene(calculateProductionCutting(p,c),p).beams.filter(b=>b.autoWindowHeader).length,3);
});
