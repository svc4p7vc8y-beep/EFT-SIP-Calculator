import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {bindingReview,bindingJointOverrides,supportStations} from '../src/react/calculations/binding-review.js';
const run=p=>calculateProductionCutting(p,calculateProject(p));

test('Three six-metre plies prefer distinct piles and never introduce off-axis joints',()=>{
  const length=11200;
  const line={id:'a',profile:'50×150',layers:3,a:[0,0],b:[length,0]};
  const members=[0,1,2].map(ply=>({id:'m'+ply,key:'key'+ply,bindingId:'a',ply,length,geometricLength:length}));
  const calculate=piles=>bindingReview({binding:[line],foundationType:'screw',piles},members,{stockLengthMm:9000},{bindingType:'boards'}).packages[0];
  const entry=calculate([1500,3000,4500,6000,7500,9000,10500].map(x=>[x,0]));
  assert.equal(entry.options.length,3);
  assert.deepEqual(entry.shared,[]);
  assert.equal(entry.requiresReview,false);
  const sparse=calculate([[1000,0],[5600,400],[10200,0]]);
  assert.ok(sparse.blocked);
  assert.deepEqual(sparse.options,[]);
});

test('Shared outer joints require explicit review and a node reference, with a continuous middle board',()=>{
  const project=createDefaultProject(),settings=project.settings.productionCutting;
  settings.stockLengthMm=9000;
  settings.kerfMm=3;
  settings.endAllowanceMm=0;
  const cost=calculateProject(project).totals;
  const report=run(project);
  assert.equal(report.bindingReview.stock,6000);
  for(const entry of report.bindingReview.packages){
    const line=report.assembly.binding.find(m=>m.id===entry.id);
    const stations=supportStations(line,report.assembly.piles);
    for(const row of entry.options){
      assert.ok(row.stops.every(n=>stations.includes(n)));
      assert.ok(row.lengths.every(n=>n>0&&n<=6000));
    }
    if(entry.requiresReview){
      const [first,mid,last]=entry.options;
      assert.ok(entry.shared.every(n=>first.stops.includes(n)&&last.stops.includes(n)&&!mid.stops.includes(n)));
      assert.equal(bindingJointOverrides({},entry,'test',false),null);
      assert.equal(bindingJointOverrides({},entry,' ',true),null);
    }
    settings.memberOverrides=bindingJointOverrides(settings.memberOverrides,entry,'У1',true);
  }
  const saved=migrateProject(JSON.parse(JSON.stringify(project))),approved=run(saved);
  assert.ok(approved.bindingReview.packages.some(p=>p.approved));
  assert.ok(approved.bindingReview.purchase.cut>0);
  assert.deepEqual(calculateProject(saved).totals,cost);
  const ids=new Set(approved.fabricationMembers.filter(m=>m.bindingId).map(m=>m.id));
  const bars=approved.timberStock.bars.filter(b=>b.parts.some(p=>ids.has(p.id)));
  assert.equal(bars.length,approved.bindingReview.purchase.cut);
  assert.ok(bars.every(b=>b.used<=6000&&b.stockLengthMm===6000));
  const pkg=approved.bindingReview.packages.find(p=>p.approved),row=pkg.confirmed[0];
  const old=saved.settings.productionCutting.memberOverrides[row.key];
  delete old.bindingJointApproval;
  const held=run(saved);
  assert.ok(held.issues.some(i=>i.code==='BINDING_NODE'));
  assert.ok(!held.fabricationMembers.some(m=>m.assemblyMemberId===row.id));
  old.stockBreaksMm='3001';
  const invalid=run(saved);
  assert.ok(invalid.issues.some(i=>i.code==='BINDING_SUPPORT'&&i.message.includes('3001')));
  assert.ok(!invalid.fabricationMembers.some(m=>m.assemblyMemberId===row.id));
});
