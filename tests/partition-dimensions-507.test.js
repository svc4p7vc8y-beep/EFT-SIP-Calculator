import test from 'node:test';
import assert from 'node:assert/strict';
import {clearanceGuides,clearanceSpans,sectionSpans,draftDepth} from '../src/react/planner/partition-editing.js';
import {editPartitions,partitionSections} from '../src/react/planner/partition-workspace.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';

const wall=(id,x1,y1,x2,y2,profile='50x100')=>({id,x1,y1,x2,y2,include:true,frameProfile:profile,partitionType:'frame'});
const vertical=(id,x,profile)=>wall(id,x,.174,x,3.826,profile);
function layout(walls){
  const plan={house:{w:6,h:4,contourDefined:true},layoutMode:'walls',partitionJunctions:'butt',
    walls,rooms:[],openings:[],wallGaps:[],wallThickness:.174,partitionThickness:.1};
  let i=0;
  rebuildWallRooms(plan,()=>String(i++));
  return plan;
}
const measure=(plan,name,keys=[],shift=0)=>{
  const sections=partitionSections(plan);
  const target=sections.find(v=>v.id===name);
  return sectionSpans(target,clearanceGuides(plan,sections),keys,shift);
};
const distances=spans=>spans.map(s=>s.mm);
const fit=(plan,ids,side,mm)=>editPartitions(plan,ids,{gap:{side,mm}});

test('live two-sided dimensions start and end on faces for frame and SIP walls',()=>{
  const plan=layout([vertical('a',1,'45x145'),{...vertical('b',5),partitionType:'sip',sipThickness:174}]);
  const guides=clearanceGuides(plan,partitionSections(plan));
  const pen=vertical('p',3,'50x150');
  const spans=clearanceSpans(pen,draftDepth(pen)/2,guides);
  assert.deepEqual(distances(spans),[1838,1853]);
  assert.ok(Math.abs(spans[0].from.x-3.075)<1e-6);
  assert.ok(Math.abs(spans[0].to.x-4.913)<1e-6);
  assert.ok(Math.abs(spans[1].to.x-1.0725)<1e-6);
  const {plan:next,ids}=editPartitions(plan,[],{add:pen});
  assert.deepEqual(distances(measure(next,ids[0])),distances(spans));
});

test('moving an unselected wall excludes its old axis and matches release',()=>{
  const plan=layout([vertical('a',2),vertical('b',4.5,'50x150')]);
  const live=measure(plan,'a#0',['a#0'],-400);
  assert.deepEqual(distances(live),[1975,2176]);
  const moved=editPartitions(plan,['a#0'],{mm:-400});
  assert.deepEqual(distances(measure(moved.plan,moved.ids[0])),distances(live));
});

test('touching partitions keep an editable zero clearance with an outward direction',()=>{
  const plan=layout([vertical('a',2),vertical('b',2.1)]);
  const [g]=measure(plan,'a#0');
  assert.equal(g.mm,0);
  assert.ok(g.outward.x>g.from.x);
  const updated=fit(plan,['a#0'],0,350);
  assert.equal(measure(updated.plan,'a#0')[0].mm,350);
});

test('editing either side moves a horizontal wall, carries its opening and keeps the original reversible',()=>{
  const plan=layout([wall('a',.174,2,5.826,2)]);
  plan.openings=[{id:'door',x:3,y:2,width:.9,outer:false,wallRef:'wall:a',orientation:'h'}];
  const saved=structuredClone(plan);
  const a=fit(plan,['a#0'],0,2076);
  assert.deepEqual(distances(measure(a.plan,'a#0')),[2076,1476]);
  assert.equal(a.plan.openings[0].y,2.3);
  const b=fit(a.plan,a.ids,1,1776);
  assert.deepEqual(distances(measure(b.plan,'a#0')),[1776,1776]);
  assert.deepEqual(plan,saved);
  for(const mm of [0,-5,1.5,NaN,99999])assert.throws(()=>fit(plan,['a#0'],0,mm));
  assert.deepEqual(plan,saved);
});

test('reversed group members move together and do not let an internal gap stretch',()=>{
  const plan=layout([vertical('a',2),wall('b',4,3.826,4,.174)]);
  const ids=['a#0','b#0'];
  const live=measure(plan,ids[0],ids,-300);
  assert.deepEqual(distances(live),[1900,2076]);
  assert.throws(()=>fit(plan,ids,0,1800),/Обе перегородки/);
  const next=fit(plan,ids,1,2076);
  assert.deepEqual(distances(measure(next.plan,ids[0])),distances(live));
});

test('oblique walls use normal distances, finite neighbours only, and preserve reversed sides',()=>{
  const plan=layout([wall('a',.174,.174,3.826,3.826)]);
  const a=measure(plan,'a#0');
  assert.equal(a[0].mm,Math.round(1826*Math.SQRT2-50));
  assert.equal(a[1].mm,a[0].mm);
  assert.ok(Math.abs(a[1].to.x-.174)<1e-6);
  const pen=wall('test',1,.174,1,1.3);
  const refs=layout([wall('short',2,2,2,3.826)]);
  assert.deepEqual(distances(clearanceSpans(pen,50,clearanceGuides(refs,partitionSections(refs)))),[4776,776]);
});
