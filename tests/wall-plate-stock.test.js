import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {inspectFrame} from '../src/react/calculations/frame-inspection.js';
import {stockJointPieces} from '../src/react/calculations/member-stock-joints.js';
import {longMemberPlans,applyStockRoute} from '../src/react/calculations/frame-stock-review.js';
import {attachPlateAxes} from '../src/react/calculations/wall-plate-stock.js';

function sample(front,back){
  const settings={kerfMm:3,endAllowanceMm:5,stockLengthMm:6000,memberOverrides:{}};
  const assembly={floors:[{}, {contour:[[0,0],[6000,0],[6000,3000],[0,3000]]}],roofTimbers:[],binding:[],piles:[]};
  const surfaces=[],members=[],unplacedMembers=[];
  for(const [n,position] of [[1,front],[3,back]]){
    const id='КР-М'+n,wall='Э2-С'+n,flip=n===3;
    const item={id,key:id,material:'Мауэрлат',profile:'100×150',length:6600,cutLength:6610,geometricLength:6600};
    const y=flip?3000:0,axis=flip?2925:75;
    members.push(item);unplacedMembers.push(item);
    assembly.roofTimbers.unshift({name:'Мауэрлат',id,worldA:[flip?6300:-300,axis,2800],worldB:[flip?-300:6300,axis,2800]});
    surfaces.push({id:wall,exterior:true,floor:2,baseZMm:250,width:6000,height:2500,thickness:150,
      planStart:[flip?6000:0,y],planEnd:[flip?0:6000,y],openings:[]});
    members.push({id:'stud'+n,surfaceId:wall,seam:true,a:[position-300,0],b:[position-300,2500],length:2500,geometricLength:2500});
  }
  return {assembly,surfaces,members,settings,unplacedMembers};
}
function review(r){
  attachPlateAxes(r.assembly,r.surfaces,r.members);
  return longMemberPlans(r);
}

test('Plate geometry is linked by id, and stations count from the correct end on opposite walls',()=>{
  for(const [f,b] of [[2810,3131.5],[2800,2590]]){
    const data=sample(f,b),[a,c]=review(data);
    assert.deepEqual(a.route.lengths,[f,6600-f]);
    assert.deepEqual(c.route.lengths,[Math.round(b),6600-Math.round(b)]);
    assert.deepEqual(a.route.axes[0].axis.map(Math.round),[f-300,75,2800]);
    assert.equal(c.route.axes[0].axis[0],6300-b);
    assert.equal(c.item.a[2],2800);
    assert.equal(applyStockRoute(data.settings,a,'',true),null);
    assert.equal(applyStockRoute(data.settings,a,'Узел 2',false),null);
    const memberOverrides=applyStockRoute(data.settings,a,'Узел 2',true);
    const parts=stockJointPieces([a.item],{...data.settings,memberOverrides}).pieces;
    assert.deepEqual(parts.map(p=>p.cutLength),[f+10,6610-f]);
    assert.deepEqual(parts[0].worldB,parts[1].worldA);
    assert.deepEqual(parts[1].worldB,a.item.b);
    data.members[1].excluded=true;
    review(data);
    const stale=stockJointPieces([a.item],{...data.settings,memberOverrides});
    assert.equal(stale.issues[0].code,'STOCK_JOINT');
    assert.deepEqual(stale.pieces,[a.item]);
  }
});

test('A lower wall, void, opening, pocket, short, missing or excluded support cannot authorise a cut',()=>{
  for(const change of [
    r=>r.surfaces[0].floor=1,r=>r.surfaces[0].exterior=false,r=>r.surfaces[0].blocked=true,
    r=>r.surfaces[0].openings.push({x:2100,width:800}),r=>r.members[1].excluded=true,
    r=>r.members[1].a[1]=650,r=>r.members[1].b[1]=2300,r=>r.members[1].length=2400,
    r=>r.members[0].notches=[{offsetMm:2799,lengthMm:100}],r=>r.members[1].notches=[{offsetMm:100,lengthMm:60}],
    r=>r.members[1].seam=false,r=>r.assembly.roofTimbers.pop(),r=>r.surfaces[0].baseZMm=0,
    r=>r.surfaces[0].planStart[1]=200,r=>r.surfaces[0].geometry=[[[[0,0],[6000,0],[6000,100],[0,100],[0,0]]]]
  ]){
    const r=sample(2800,2590);
    r.assembly.piles=[[2500,75]];
    r.assembly.binding=[{a:[0,75],b:[6000,75],profile:'50×150',layers:3}];
    change(r);
    const [a]=review(r);
    assert.equal(a.route,null,String(change));
    assert.ok(a.reason);
  }
});

test('Joint search reuses matching stock, with saw kerf and both end allowances',()=>{
  const r=sample(3300,3300);
  r.members[2].excluded=true;
  r.members.push({...r.members[1],id:'edge',a:[1700,0],b:[1700,2500]});
  r.members.push({id:'short',material:'Мауэрлат',profile:'100×150',length:3977,cutLength:3987});
  const [plan]=review(r);
  assert.deepEqual(plan.route.stops,[2000]);
  assert.equal(plan.layout.bars,2);
  r.settings.kerfMm=4;
  // The 2010 mm blank no longer fits. A third piece on another bearing does.
  assert.deepEqual(review(r)[0].route.stops,[2000,3300]);
  r.settings.kerfMm=3;
  r.members.at(-1).profile='50×150';
  assert.deepEqual(review(r)[0].route.stops,[3300]);
});

test('Looking up a candidate and inspecting the 3D scene never rewrites roof, rafters, cut list or price',()=>{
  const p=createDefaultProject(),c=calculateProject(p),r=calculateProductionCutting(p,c),s=productionScene(r,p);
  const snapshot=JSON.stringify([c.lines,r.assembly.rafters,r.assembly.roofTimbers,r.assembly.supports,r.timberStock,p]);
  const plans=longMemberPlans(r).filter(t=>t.item.plateAxes);
  assert.ok(plans.length>=2);
  const rows=inspectFrame(r,s);
  for(const t of plans){
    const beam=s.beams.find(b=>b.id===t.item.id);
    assert.deepEqual(t.item.a,beam.a);assert.deepEqual(t.item.b,beam.b);
    const view=rows.find(row=>row.id===t.item.key);
    assert.deepEqual(view.points,t.route.axes.map(axis=>axis.axis));
    assert.equal(view.level,'review');
    assert.ok(r.timberStock.unplaced.includes(t.item.id));
  }
  assert.equal(snapshot,JSON.stringify([c.lines,r.assembly.rafters,r.assembly.roofTimbers,r.assembly.supports,r.timberStock,p]));
});
