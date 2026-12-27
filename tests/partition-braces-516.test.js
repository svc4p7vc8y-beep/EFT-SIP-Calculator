import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {normalizeProductionCutting} from '../src/react/state/production-cutting.js';
import {partitionFrameMembers} from '../src/react/calculations/partition-cutting.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {buildCommercialScope} from '../src/react/calculations/commercial-scope.js';
import {buildClientEstimate} from '../src/react/calculations/client-estimate.js';

function frame(openings,options={},overrides={}){
  const wall={id:'test',width:5000,height:2500,startExterior:true,frameProfile:'50×100',openings,...overrides};
  return partitionFrameMembers(wall,normalizeProductionCutting(options));
}
const door={x:1800,width:900,sill:0,height:2050};
const diagonals=members=>members.filter(m=>m.role==='brace');
const stock={stockLengthMm:6000,endAllowanceMm:12,kerfMm:3};

test('a moved door changes the entire diagonal, including bevels, notch contours and allowances',()=>{
  for(const x of [500,1800,3600]){
    const members=frame([{...door,x}],stock);
    const [b]=diagonals(members);
    assert.equal(diagonals(members).length,1);
    assert.ok(b.autoBay);
    assert.ok(b.outline.every(([u])=>u<=x)||b.outline.every(([u])=>u>=x+door.width));
    assert.equal(b.cutLength,b.length+24);
    assert.ok(b.cutLength<=6000);
    assert.ok(members.some(m=>m.notches?.some(n=>n.type==='brace')));
    const [lo,hi]=b.autoBay;
    for(const pos of [lo+25,hi-25])assert.ok(members.some(m=>m.material==='Стойка перегородки'&&m.a[0]===pos));
  }
  assert.equal(diagonals(frame([door],{partitionBraceDirection:'left-right'})).length,0);
  assert.equal(diagonals(frame([door],{partitionBracing:false})).length,0);
  assert.equal(diagonals(frame([door],{stockLengthMm:2200})).length,0);
  assert.equal(diagonals(frame([{...door,x:100,width:4800}])).length,0);
});

test('multiple openings permit a single full-height bay with real supports, never a splice',()=>{
  const [b]=diagonals(frame([{...door,x:100},{...door,x:9000,gap:true,height:2500}],stock,{width:10000}));
  assert.ok(b.autoBay[0]>=1000&&b.autoBay[1]<=9000);
  assert.ok(b.cutLength<=6000&&b.cutLength>b.length);
  assert.equal(b.a[1],2450);
  assert.equal(b.b[1],50);
});

function example(){
  const p=createDefaultProject();
  Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallThickness:.174,wallHeight:2.5,
    rooms:[],openings:[{id:'d',outer:false,type:'door',doorType:'interior',orientation:'h',x:3,y:2,width:.9,height:2.05,wallRef:'wall:w'}],
    walls:[{id:'w',x1:.174,x2:5.826,y1:2,y2:2,frameProfile:'50x100'}],wallGaps:[],platforms:[]});
  Object.assign(p.settings.productionCutting,stock);
  return p;
}

test('3D, stock, estimate and file roundtrip agree on the same added brace',()=>{
  for(const p of [example(),migrateProject(JSON.parse(JSON.stringify(example())))]){
    const c=calculateProject(p),r=calculateProductionCutting(p,c);
    const [b]=diagonals(r.members).filter(m=>m.surfaceId.includes('ПГ'));
    assert.ok(b.autoBay);
    assert.equal(productionScene(r,p).panels.filter(m=>m.id===b.id).length,1);
    assert.equal(r.partitionStock.bars.flatMap(a=>a.parts).filter(m=>m.id===b.id&&m.length===b.cutLength).length,1);
    const l=c.lines.find(l=>l.id==='sip:partition-board-25×150');
    assert.equal(l.qty,.0225);
    assert.ok(l.price>0);
    p.settings.productionCutting.partitionBracing=false;
    assert.ok(!calculateProject(p).lines.some(line=>line.id===l.id));
  }
});

test('the trimmed outer corner changes only the production fragment of a full-height gap',()=>{
  const p=example();
  p.plan.wallGaps=[{id:'g',orientation:'v',outer:true,x:6,y:3,width:2,x1:6,y1:2,x2:6,y2:4}];
  const run=()=>calculateProductionCutting(p,calculateProject(p));
  const s=run().surfaces.find(s=>s.id==='Э1-С2');
  assert.equal(s.blocked,false);
  assert.equal(s.openings.find(o=>o.gap).width,1826);
  assert.equal(p.plan.wallGaps[0].width,2);
  p.plan.wallGaps[0].y=3.1;
  assert.ok(run().issues.some(i=>i.code==='OPENING_WALL'));
});

test('manual total plus cabin and waste are itemized once in the client quote and scope',()=>{
  const p=example();
  Object.assign(p.settings.delivery,{allIn:true,totalPrice:80000,wasteEnabled:true,wasteCount:2});
  const c=calculateProject(p);
  const lines=options=>buildClientEstimate(c,options).sections.find(s=>s.key==='delivery').lines;
  const amount=rows=>rows.reduce((s,l)=>s+l.qty*l.price,0);
  assert.equal(amount(lines({})),168000);
  assert.equal(amount(lines({includeLabor:false})),98000);
  assert.match(buildCommercialScope(p,c).find(s=>s.key==='delivery').details,/бытовки/i);
  p.settings.delivery.cabinMode='off';
  assert.deepEqual(calculateProject(p).lines.filter(l=>l.section==='delivery').map(l=>l.id),['delivery:total','delivery:waste']);
});
