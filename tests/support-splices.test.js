import test from 'node:test';
import assert from 'node:assert/strict';
import {planSpliceSupports,ridgeAudit,setSupportLayout} from '../src/react/calculations/support-splices.js';
import {normalizeProductionCutting} from '../src/react/state/production-cutting.js';
import {stockJointPieces} from '../src/react/calculations/member-stock-joints.js';
import {applyStockRoute} from '../src/react/calculations/frame-stock-review.js';

function fixture(){
  const settings=normalizeProductionCutting({stockLengthMm:6000,supportLayout:{ceiling:true,ridge:true}});
  const project={plan:{house:{w:10.5,h:7},wallHeight:2.85,wallThickness:.174,openings:[]},
    settings:{productionCutting:settings,formulas:{roofRidgeExtra:0},links:{roofRidgeFromPlan:true}}};
  const contour=[[0,0],[10500,0],[10500,7000],[0,7000]];
  const floor={contour,bearing:[{a:[174,3900],b:[4350,3900]}],openings:[]};
  const surfaces=[{id:'Э1-ПТ',geometry:[[[...contour,contour[0]]]],thickness:224}];
  const members=[];
  function member(id,length,extra={}){
    const m={id,key:id,geometricLength:length,cutLength:length,length,...extra};
    members.push(m);
    return m;
  }
  const seams=[4667,5833].map(x=>member('seam'+x,6910,{surfaceId:'Э1-ПТ',seam:true,a:[x,45],b:[x,6955],profile:'195×90'}));
  const binding=[4215,6285].map(x=>{
    const id='line'+x;
    member(id,2284,{bindingId:id});
    return {a:[x,2358],b:[x,4642],group:'house',layers:1,id};
  });
  const piles=binding.flatMap(t=>[t.a,t.b]);
  const roofTimbers=[1,2].map(i=>{
    const id='КР-КН'+i+'-1';
    member(id,11100,{profile:'100×50'});
    return {id,length:11100,a:[-300,3500],b:[10800,3500]};
  });
  const rafters=[-300,4941,5559,10800].flatMap(x=>[0,1].map(i=>({
    id:x+'-'+i,ridgeMate:x+'-'+(1-i),worldA:[x,i?7500:-500,2920],worldB:[x,3500,4977],
    normal:[0,i ? .457 : -.457,.889],profile:'50×150'
  })));
  const supports=[];
  for(const x of [4773,5727])for(const y of [2333,4667]){
    const group=x+'-'+y;
    for(const [role,z,heightMm] of [['post',3174,1030],['sleeper',3124,100],['purlin',4229,50]]){
      const mark=group+role;
      member(mark,role==='post'?1030:900);
      supports.push({role,mark,group,heightMm,autoLayout:'layered-frame',profile:'50×150',
        a:[x,y,z],b:role==='post'?[x,y,4204]:[x+900,y,z]});
    }
  }
  const assembly={floors:[floor],axis:'x',roofShape:'gable',rafterSystem:'layered',members:[],binding,piles,roofTimbers,rafters,supports};
  const run=()=>{planSpliceSupports(assembly,surfaces,members,settings,project);return assembly.supportLayout};
  return {project,settings,seams,floor,members,assembly,run,surfaces,member};
}

test('roof audit distinguishes extra metre from real overhangs and keeps custom settings',()=>{
  const {project:p,assembly:a,settings}=fixture();
  for(const r of a.roofTimbers)r.length+=1000;
  p.settings.formulas.roofRidgeExtra=1;
  assert.deepEqual(ridgeAudit(p,a),{measured:11100,planned:12100,delta:1000,extra:1000,correctable:true});
  assert.equal(setSupportLayout(structuredClone(p),{},true).settings.formulas.roofRidgeExtra,0);
  assert.equal(p.settings.formulas.roofRidgeExtra,1);
  settings.memberOverrides['detail:КР-КН1-1']={lengthMm:12500};
  assert.equal(ridgeAudit(p,a).correctable,false);
  p.settings.links.roofRidgeFromPlan=false;
  assert.equal(ridgeAudit(p,a),null);
  setSupportLayout(p,{},true);
  assert.equal(p.settings.formulas.roofRidgeExtra,1);
  assert.equal(settings.supportLayout,undefined);
});

test('ceiling A and staggered ridge B use existing lines and paired rafters, preserve all piles',()=>{
  const {assembly:a,seams,run,settings}=fixture();
  const before=structuredClone(a.piles),layout=run();
  assert.deepEqual(layout.axes.map(s=>[s.stop,s.length-s.stop]),[[3855,3055],[3855,3055],[5241,5859],[5859,5241]]);
  assert.equal(layout.parts.length,8);
  assert.deepEqual(before,a.piles);
  assert.equal(a.roofTimbers[0].worldA[2]-a.roofTimbers[1].worldA[2],50);
  for(const m of seams)assert.equal(stockJointPieces([m],settings).pieces.length,1);
});

test('do not bridge missing supports, masked members, openings, shortened stock or altered spans',()=>{
  for(const change of [
    t=>t.assembly.piles.pop(),
    t=>t.floor.openings.push({x:4215,y:3900,width:900,orientation:'h'}),
    t=>t.settings.ceilingMaxSpanMm=3500,
    t=>t.settings.memberOverrides['support-layout:ОП-ПТ-1']={exclude:true}
  ]){
    const t=fixture();change(t);assert.equal(t.run().parts.filter(m=>m.group==='ПТ').length,0);
  }
  for(const change of [
    t=>t.assembly.rafters.find(r=>r.id==='4941-1').excluded=true,
    t=>t.members.find(m=>m.id.endsWith('sleeper')).excluded=true,
    t=>t.settings.endAllowanceMm=100,
    t=>t.assembly.supports.find(s=>s.role==='post').b[2]--
  ]){
    const t=fixture();change(t);assert.equal(t.run().parts.filter(m=>m.group==='КН').length,0);
    assert.ok(t.assembly.roofTimbers.every(m=>!m.worldA));
  }
});

test('support proposal needs a node and becomes invalid if a support or an end condition changes',()=>{
  const {seams,settings,run}=fixture();run();
  const m=seams[0],plan={item:m,stock:6000,capacity:6000,route:{stops:[3855],axes:m.frameAxes}};
  assert.equal(applyStockRoute(settings,plan,'',true),null);
  assert.equal(applyStockRoute(settings,plan,'test',false),null);
  settings.memberOverrides=applyStockRoute(settings,plan,'test',true);
  assert.deepEqual(stockJointPieces([m],settings).pieces.map(n=>n.length),[3855,3055]);
  m.frameAxes[0].ends=[{x:4667,y:45,name:'window'}];
  assert.equal(stockJointPieces([m],settings).issues[0].code,'STOCK_JOINT');
  m.frameAxes[0].ends=[];
  m.frameAxes[0].signature[0][1][0]+=20;
  assert.equal(stockJointPieces([m],settings).issues[0].code,'STOCK_JOINT');
  delete settings.memberOverrides[m.key].plateReference;
  assert.equal(stockJointPieces([m],settings).issues[0].code,'STOCK_JOINT');
});

test('wall plate: merge only an uninterrupted full-height seam over the wall',()=>{
  for(const obstacle of ['clear','window','excluded','gap','notch','manual']){
    const t=fixture();
    t.settings.supportLayout={plates:true};
    const wall={id:'end',floor:1,exterior:true,width:7000,height:2850,thickness:174,planStart:[10500,0],planEnd:[10500,7000]};
    t.surfaces.push(wall);
    const plate=t.member('КР-М2',6850,{material:'Мауэрлат',profile:'100×150'});
    t.assembly.roofTimbers.push({...plate,name:plate.material,worldA:[10425,75,3124],worldB:[10425,6925,3124]});
    const seam={surfaceId:'end',seam:true,profile:'145×90',faceWidth:90,material:'Брус',panels:[]};
    const lower=t.member('low',2500,{...seam,a:[2333,0],b:[2333,2500]});
    const upper=t.member('top',350,{...seam,a:[2333,2500],b:[2333,2850]});
    if(obstacle==='window')wall.openings=[{x:2200,width:900}];
    if(obstacle==='excluded')upper.excluded=true;
    if(obstacle==='gap')upper.a[1]++;
    if(obstacle==='notch')plate.notches=[{offsetMm:2250,lengthMm:10}];
    if(obstacle==='manual')t.settings.memberOverrides.low={lengthMm:2500};
    const info=t.run(),allowed=obstacle==='clear';
    assert.equal(info.splines.length,allowed?1:0,obstacle);
    assert.equal(lower.length,allowed?2850:2500);
    assert.equal(t.members.includes(upper),!allowed);
  }
});
