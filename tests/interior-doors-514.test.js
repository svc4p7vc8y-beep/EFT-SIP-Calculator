import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {resolvePlan3DSelection} from '../src/react/calculations/plan-3d-selection.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {showcaseModel} from '../src/react/export/showcase/model.js';

function fixture(){
  const p=createDefaultProject();
  Object.assign(p.services,{partitions:true,doors:true,internalFinish:true});
  p.settings.links.internalFinishFromPlan=true;
  Object.assign(p.settings.internal,{mode:'rooms',assemblyVersion:1,roomFinishes:{},includeThresholds:true});
  const wall={id:'w',x1:.174,x2:5.826,y1:2,y2:2,partitionType:'frame',frameProfile:'50x100',fill:[{id:'MAT-051',mm:100}]};
  const door={id:'d',type:'door',orientation:'h',outer:false,x:2,y:2,width:.8,height:2.1,sill:0,wallRef:'wall:w'};
  Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallHeight:2.5,wallThickness:.174,
    partitionThickness:.1,rooms:[],walls:[wall],openings:[door],wallGaps:[],platforms:[],layoutMode:'walls'});
  let i=0;
  rebuildWallRooms(p.plan,()=>String(++i));
  return p;
}
function render(p){
  const c=calculateProject(p),r=calculateProductionCutting(p,c);
  const s=productionScene(r,p,{includeFinishes:true,pileView:'plan'});
  return {c,r,s,doors:s.panels.filter(item=>item.interiorDoor)};
}
const costIds=['MAT-180','LAB-068','MAT-217','LAB-120'];
const prices=rows=>costIds.map(id=>rows.find(l=>l.id===id)?.price);
const catalog=p=>[...p.priceMat,...p.priceLab];
test('door set, installation and aluminium threshold priced once in both modes',()=>{
  const p=fixture();
  const seed=JSON.parse(readFileSync(new URL('../server/beget-api/price-catalog.seed.json',import.meta.url)));
  assert.deepEqual(prices(catalog(seed)),[14500,9000,250,300]);
  for (const mode of ['rooms','legacy']){
    p.settings.internal.mode=mode;
    const {c,r,s,doors}=render(p);
    const rows=c.lines.filter(l=>costIds.includes(l.catalogId));
    assert.equal(rows.length,4);
    assert.equal(rows.reduce((acc,l)=>acc+l.price*l.qty,0),24050);
    const leaf=doors.filter(d=>d.doorLeaf);
    assert.equal(leaf.length,1);assert.deepEqual(leaf[0].estimateIds,['internal:doors']);
    assert.equal(doors.filter(d=>d.id.endsWith(':threshold')).length,1);
    assert.ok(doors.every(d=>d.shape.flat(2).every(Number.isFinite)));
    const detail=resolvePlan3DSelection(r,p,leaf[0].id);
    assert.deepEqual([detail.width,detail.height],[800,2100]);
    assert.ok(s.panels.every(a=>!a.interiorDoor||!r.parts.some(b=>a.id===b.id)));
    const client=showcaseModel(p,c);
    assert.ok(client.meshes.some(m=>m[0]==='inside'&&m[4]==='interiorDoor'));
    assert.ok(!client.meshes.some(m=>m[0]==='door'));
  }
});
test('disabled thresholds, doors, omitted openings, manual quantities and hidden client lines',()=>{
  const p=fixture();
  p.settings.internal.includeThresholds=false;
  const {c,doors}=render(p);
  assert.ok(doors.length&&!doors.some(d=>d.id.endsWith(':threshold')));
  assert.ok(!c.lines.some(l=>costIds.slice(2).includes(l.catalogId)));
  const adjusted={...c,sections:c.sections.map(s=>({...s,lines:s.lines.filter(l=>l.id!=='internal:doors')}))};
  assert.ok(!showcaseModel(p,c,adjusted).meshes.some(m=>m[4]==='interiorDoor'));
  for(const [obj,key] of [[p.services,'internalFinish'],[p.services,'doors'],[p.plan.openings[0],'includeInEstimate'],[p.plan.openings[0],'include']]){
    obj[key]=false;assert.equal(render(p).doors.length,0);obj[key]=true;
  }
  p.settings.links.internalFinishFromPlan=false;p.settings.internal.doors=0;
  assert.equal(render(p).doors.length,0);
  p.settings.internal.doors=3;
  assert.equal(render(p).doors.filter(d=>d.doorLeaf).length,1);
});
test('old doors with disabled cutouts remain visible without changing structural geometry',()=>{
  const p=fixture();
  p.plan.openings[0].subtractFromSip=false;
  const {doors,r}=render(p);
  const leaf=doors.filter(d=>d.doorLeaf);
  assert.equal(leaf.length,1);
  assert.match(leaf[0].visualNote,/Вырез в раскрое отключён/);
  assert.ok(!r.surfaces.some(s=>s.openings?.some(o=>o.id==='d')));
  assert.ok(doors.every(d=>Number.isFinite(d.thickness)&&d.placement.origin.every(Number.isFinite)));
  p.services.internalFinish=false;
  const off=render(p);
  assert.deepEqual(r.parts,off.r.parts);
  assert.deepEqual(r.members,off.r.members);
  assert.equal(off.doors.length,0);
  p.services.internalFinish=true;
  p.plan.openings[0].x=5.45;
  const nearEnd=render(p).doors.find(d=>d.doorLeaf);
  assert.match(nearEnd.visualNote,/пересечение 24 мм/);
  assert.equal((nearEnd.shape[0][0][0]+nearEnd.shape[0][1][0])/2,5450-174);
});
test('migrate old defaults once, preserve local and server snapshots and custom rates',()=>{
  const old=fixture();old.appVersion=238;
  for(const [i,value] of [9500,7500,900,300].entries()){
    const r=catalog(old).find(l=>l.id===costIds[i]);r.price=value;
    if(i===2)r.name='Порог межкомнатный';
  }
  const upgraded=migrateProject(old);
  assert.deepEqual(prices(catalog(upgraded)),[14500,9000,250,300]);
  const labor=q=>q.priceLab.find(l=>l.id==='LAB-068');
  labor(upgraded).price=7500;
  assert.equal(labor(migrateProject(upgraded)).price,7500);
  for(const flag of ['localPriceCatalog','sharedPriceCatalog'])
    assert.deepEqual(prices(catalog(migrateProject({...old,[flag]:{revision:2}}))),[9500,7500,900,300]);
  labor(old).price=7300;
  assert.equal(labor(migrateProject(old)).price,7300);
});
test('cavity counted once, room insulation separate, custom face deducted from room',()=>{
  const p=fixture();
  const wall=p.plan.walls[0];
  p.services.internalFinish=false;
  const core=c=>c.lines.filter(l=>l.id.endsWith('-fill-0'));
  const off=calculateProject(p);
  assert.equal(core(off).length,1);
  p.services.internalFinish=true;
  for (const room of p.plan.rooms)p.settings.internal.roomFinishes['1:'+room.id]={wallsFinish:'timber',wallFrame:'wood50',wallInsulation:true,wallVaporBarrier:true};
  const before=calculateProject(p);
  const wallWork=c=>c.lines.filter(l=>l.id.endsWith('-wall-insulation-work')).reduce((n,l)=>n+l.qty,0);
  wall.faces={left:{batten:'50x50',finish:'timber',extra:true,film:'vapor'}};
  const after=calculateProject(p);
  assert.equal(core(after)[0].qty,core(off)[0].qty);
  const extra=after.lines.filter(l=>l.id.endsWith('-left-extra-work'));
  assert.equal(extra.length,1);
  assert.ok(Math.abs(wallWork(before)-wallWork(after)-extra[0].qty)<.02);
  assert.equal(after.lines.filter(l=>l.id.endsWith('-left-film')).length,1);
});
