import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {sharedTimberBudget,shopTimberStock} from '../src/react/calculations/shared-timber-stock.js';
import {stockJointPieces} from '../src/react/calculations/member-stock-joints.js';
import {supportStations} from '../src/react/calculations/binding-review.js';

const settings={kerfMm:'',endAllowanceMm:'',stockLengthMm:6000,memberOverrides:{}};
function sample(parts,source){
  const report={settings,members:parts,fabricationMembers:parts,unplacedMembers:parts.filter(m=>m.cutLength>6000),bindingReview:{packages:[]}};
  return sharedTimberBudget(report,[{section:'sip',id:'test',kind:'material',price:1121,...source}]).groups[0];
}
function check(bars){
  for(const bar of bars){
    let end=0;
    for(const p of bar.parts){
      assert.ok(p.start>=end&&p.length>0);
      end=p.start+p.length;
    }
    assert.ok(end<=bar.used&&bar.used<=6000);
  }
}
test('SIP packs: pool floor and ceiling, no credit for two unsupported 6910 mm pieces',()=>{
  const parts=[];
  for(const [surfaceId,counts] of [['Э1-ПОЛ',[[705,8],[1077,22],[1205,8],[1250,32]]],
    ['Э1-ПТ',[[1077,22],[2455,3],[3055,3],[3855,3],[4455,3],[6910,2]]]]){
    for(const [length,num] of counts)for(let i=0;i<num;i++)parts.push({
      id:'J'+parts.length,surfaceId,length,cutLength:length,material:'Клеёный пакет',profile:'195×90',estimateProfile:'195×95',seam:true});
  }
  const g=sample(parts,{catalogId:'MAT-188',qty:168,unit:'м.п.'});
  assert.deepEqual([g.bars.length,g.reserve,g.count,g.deficit,g.deficit*g.price],[25,4,29,6,6726]);
  assert.equal(g.proposed.length,0);
  check(g.bars);
  const assigned=[...g.bars.flatMap(b=>b.parts),...g.pending];
  // Draft support is useful for planning but its tails are not free stock.
  for(const m of parts.filter(p=>p.length===6910)){
    Object.assign(m,{designedSplice:true,geometricLength:6910,a:[100,45],b:[100,6955],key:m.id,
      axisBasis:'beam',frameAxes:[{d:3855,axis:[100,3900,2962],stud:'beam'}]});
  }
  const preview=sample(parts,{catalogId:'MAT-188',qty:168,unit:'м.п.'});
  assert.deepEqual([preview.proposed.length,preview.count,preview.hold,preview.deficit],[2,29,1,6]);
  check(preview.bars);
  assert.equal(assigned.length,106);
  assert.equal(new Set(assigned.map(p=>p.id)).size,106);
});
test('Mixed structural roles share one section. A planed board and a different product stay separate',()=>{
  const parts=[['Стропило','50×150',4537],['Стойка','50×150',1031],['Торцевая','45×145',1220],['Обрешётка','25×100',900]]
    .map(([material,profile,cutLength],i)=>({id:'КР-'+i,material,profile,cutLength}));
  const result=shopTimberStock(parts,{...settings,kerfMm:3});
  check(result.bars);
  assert.equal(result.bars.length,3);
  assert.deepEqual(result.bars.find(b=>b.catalogId==='MAT-023').parts.map(p=>p.start),[0,4540]);
  const pair=[...parts.slice(0,2)];pair[1]={...pair[1],cutLength:1462};
  assert.equal(shopTimberStock(pair,{...settings,kerfMm:3}).bars.length,2);
  assert.equal(shopTimberStock(pair,{...settings,kerfMm:0}).bars.length,1);
});
test('The saw only consumes a single kerf between two parts using the full blank',()=>{
  const parts=[3000,2997].map((length,i)=>({id:'КР-'+i,profile:'50×150',cutLength:length,length}));
  const opts={...settings,kerfMm:3,endAllowanceMm:0};
  const plan=sharedTimberBudget({settings:opts,fabricationMembers:parts,unplacedMembers:[],bindingReview:{packages:[]}},
    [{id:'row',kind:'material',catalogId:'MAT-023',unit:'м³',qty:.045}]);
  assert.equal(plan.groups[0].deficit,0);
  assert.equal(plan.groups[0].bars[0].used,6000);
  assert.equal(shopTimberStock(parts,opts).bars.length,1);
});
test('Only the deficit is added. No duplicated purchase on migration, manual edits take precedence',()=>{
  const p=createDefaultProject(),snapshot=structuredClone(p);
  const c=calculateProject(p);
  assert.deepEqual(p,snapshot);
  assert.ok(!c.commonStock.error);
  const extra=c.lines.filter(l=>l.source==='common-stock');
  assert.ok(extra.length);
  assert.equal(new Set(extra.map(l=>l.catalogId)).size,extra.length);
  for(const g of c.commonStock.groups){
    check(g.bars);
    assert.ok(g.qty+g.additional+1e-7>=g.count*g.each);
    assert.ok(Math.abs(g.additional-Math.max(0,g.count*g.each-g.qty))<1e-7);
  }
  const copy=migrateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(calculateProject(copy).lines.filter(l=>l.source==='common-stock'),extra);
  const {id,catalogId}=extra[0];
  copy.estimateOverrides=[{lineId:id,catalogId,excluded:true}];
  const adjusted=calculateProject(copy);
  assert.ok(!adjusted.lines.some(l=>l.id===id));
  assert.ok(adjusted.commonStock.groups.find(g=>g.catalogId===catalogId).missing>0);
  assert.deepEqual(p.priceMat,copy.priceMat);
});
test('No piles or unsupported stock breaks added; approved work and purchase preview stay separate',()=>{
  const p=createDefaultProject(),c=calculateProject(p),r=calculateProductionCutting(p,c);
  const piles=r.assembly.piles;
  assert.equal(piles.length,c.foundation.totalPiles);
  const selected=c.commonStock.groups.flatMap(g=>g.proposed).filter(q=>q.id.startsWith('ОБ-'));
  assert.ok(selected.length);
  for(const item of selected){
    const m=r.unplacedMembers.find(m=>m.id===item.id);
    assert.ok(m);
    const line=r.assembly.binding.find(a=>a.id===m.bindingId);
    assert.ok(item.stops.every(s=>supportStations(line,piles).includes(s)));
  }
  const m={id:'КР-КН1',key:'k',length:9000,supportStops:[]};
  const f=stockJointPieces([m],{...settings,memberOverrides:{k:{stockBreaksMm:'4500',nodeRef:'Надпись'}}});
  assert.equal(f.issues[0].code,'STOCK_JOINT');
  assert.deepEqual(f.pieces,[m]);
});
