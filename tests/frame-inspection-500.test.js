import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectFrame} from '../src/react/calculations/frame-inspection.js';
import {stockRoute,longMemberPlans,applyStockRoute,distinctJointPreview,boardStation} from '../src/react/calculations/frame-stock-review.js';
import {stockJointPieces} from '../src/react/calculations/member-stock-joints.js';
import {bindingReview} from '../src/react/calculations/binding-review.js';

test('Three plies on piles: stagger preview uses extra axes but does not insert them or sign off the package',()=>{
  const line={id:'OB',a:[10000,0],b:[0,0],length:10000,profile:'50×150',layers:3};
  const piles=[0,2500,5000,7500,10000].map(x=>[x,0]);
  const assembly={binding:[line],foundationType:'screw',piles};
  const boards=[0,1,2].map(ply=>({key:'b'+ply,id:'b'+ply,ply,bindingId:'OB',length:10000,geometricLength:10000}));
  const [entry]=bindingReview(assembly,boards,{}, {bindingType:'boards'}).packages;
  assert.ok(entry.requiresReview);
  assert.deepEqual(boardStation(line,2500),[7500,0]);
  const before=JSON.stringify(assembly);
  const alt=distinctJointPreview(entry,line,piles,6000);
  assert.ok(alt.added.length>0);
  assert.equal(alt.rows.flat().length,new Set(alt.rows.flat()).size);
  for(const row of alt.rows){
    let prev=0;
    for(const d of [...row,10000]){
      assert.ok(d-prev>0&&d-prev<=6000);
      assert.ok(piles.some(([x])=>x===10000-d)||alt.added.some(({axis})=>axis[0]===10000-d));
      prev=d;
    }
  }
  assert.equal(JSON.stringify(assembly),before);
  assert.equal(distinctJointPreview({...entry,confirmed:[{}]},line,piles,6000),null);
  assert.ok(entry.requiresReview&&!entry.approved);
});

test('Select only actual stations with allowance and no unsupported final piece',()=>{
  assert.equal(stockRoute(12000,5998,[6000]),null);
  assert.equal(stockRoute(12001,6000,[5000]),null);
  assert.deepEqual(stockRoute(12000,5998,[3000,4000,8000,9000]).lengths,[4000,4000,4000]);
  assert.deepEqual(stockRoute(7200,6000,[3600,3600,7100,-1]).stops,[3600]);
});
test('Long boards over partitions: stagger, avoid notches, require a project detail and explicit review',()=>{
  const plate={id:'m',key:'detail',surfaceId:'Э1-ПГ2',material:'Верхняя обвязка',a:[7000,2775],b:[0,2775],length:7000,geometricLength:7000,notches:[{offsetMm:3400,lengthMm:200}]};
  const edge={...plate,id:'e',key:'edge',material:'Опорная доска на ребре',a:[7000,2675],b:[0,2675]};
  const studs=[2700,3500,4000].map(x=>({surfaceId:plate.surfaceId,a:[x,50],b:[x,2750],material:'Стойка перегородки',length:2700}));
  const settings={stockLengthMm:6000,endAllowanceMm:5,memberOverrides:{}};
  const report={members:[plate,edge,...studs],unplacedMembers:[plate,edge],settings};
  const [first,second]=longMemberPlans(report);
  assert.deepEqual(first.route.stops,[3000]);
  assert.deepEqual(second.route.stops,[4300]);
  assert.equal(applyStockRoute(settings,first,'',true),null);
  assert.equal(applyStockRoute(settings,first,'A',false),null);
  const overrides=applyStockRoute(settings,first,'A',true);
  assert.deepEqual(settings.memberOverrides,{});
  const result=stockJointPieces([plate],{...settings,memberOverrides:overrides});
  assert.deepEqual(result.pieces.map(p=>p.cutLength),[3010,4010]);
  assert.equal(applyStockRoute({...settings,memberOverrides:overrides},first,'B',true),null);
  plate.excluded=true;
  assert.equal(longMemberPlans(report).length,1);
});
test('A pile on the wrong side, above a window or without binding is not a wall plate joint',()=>{
  const plate={id:'R',key:'R',name:'Мауэрлат',a:[0,0],b:[9000,0],length:9000,geometricLength:9000,profile:'100×150'};
  const line={a:[0,0],b:[9000,0],profile:'50×150',layers:3};
  const report={assembly:{binding:[line],floors:[{openings:[{x:4500,y:75,width:1000,orientation:'h'}]}],piles:[[4500,0],[3600,230]]},members:[plate],settings:{stockLengthMm:6000},unplacedMembers:[plate]};
  assert.equal(longMemberPlans(report)[0].route,null);
  report.assembly.piles.push([3100,0]);
  assert.deepEqual(longMemberPlans(report)[0].route.stops,[3100]);
  report.assembly.binding=[];
  assert.equal(longMemberPlans(report)[0].route,null);
});

test('Check both bearings, missing and intermediate piles, height conflicts and geometry after a move',()=>{
  const line={id:'B',a:[0,0],b:[9000,0],layers:3,profile:'50×150'};
  const beam={type:'purlin',id:'R',a:[0,0,3000],b:[9000,0,3000],profile:'100×200'};
  const posts=[0,9000].map(x=>({type:'post',id:'P'+x,a:[x,0,0],b:[x,0,2900],profile:'150×150'}));
  const report={assembly:{foundationType:'screw',binding:[line],floors:[],supports:[beam,...posts]},members:[],unplacedMembers:[]};
  const scene={foundation:[{id:'one',axis:[0,0,-300]},{id:'two',axis:[9000,0,-300]}]};
  const run=()=>inspectFrame(report,scene);
  const result=run().find(r=>r.group==='roof');
  assert.equal(result.level,'axis');
  assert.ok(result.ids.includes('one')&&result.ids.includes('two'));
  posts[0].a[0]=posts[0].b[0]=3000;
  assert.equal(run().find(r=>r.id==='post:P0').level,'review');
  posts[1].b[2]=2850;
  assert.ok(run().find(r=>r.group==='roof').details.some(s=>s.includes('зазор 50 мм')));
  report.assembly.binding=[];
  assert.ok(run().filter(r=>r.group==='posts').every(r=>r.level==='gap'));
  posts[1].b[2]=2900;
  report.assembly.binding=[line];scene.foundation.pop();
  assert.ok(run().find(r=>r.id==='post:P9000').level==='gap');
});

test('A flat purlin has a 50 mm depth. A sleeper is an intermediate level, not proof of bearing',()=>{
  const roof={type:'purlin',id:'roof',a:[0,0,3500],b:[3000,0,3500],profile:'50×150',flat:true};
  const bed={type:'sleeper',id:'bed',a:[0,0,2900],b:[3000,0,2900],profile:'100×150',flat:true};
  const post={type:'post',id:'post',a:[0,0,2950],b:[0,0,3475],profile:'50×150'};
  const report={assembly:{foundationType:'screw',binding:[{...bed,id:'B',layers:3}],floors:[],supports:[roof,post,bed]},members:[],unplacedMembers:[]};
  const [entry]=inspectFrame(report,{foundation:[{id:'P',axis:[0,0,-300]}]}).filter(m=>m.id==='post:post');
  assert.ok(entry.ids.includes('roof')&&entry.ids.includes('bed')&&entry.ids.includes('P'));
  assert.equal(entry.level,'review');
});
