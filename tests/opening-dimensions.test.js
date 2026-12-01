import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {projectOpeningDimensions,facadeOpeningDimensions,planOpeningBatches} from '../src/react/calculations/opening-dimensions.js';
const project=()=>{const p=createDefaultProject();p.plan.house={w:10,h:4,contourDefined:true,points:[{x:0,y:0},{x:10,y:0},{x:10,y:4},{x:0,y:4}]};p.plan.rooms=[];p.plan.walls=[];p.plan.openings=[];p.plan.platforms=[];p.settings.sip.wallThickness='124';p.plan.wallThickness=.124;return p;};
test('opening dimensions use actual wall ends, include non-supplied openings and preserve all project data',()=>{
 const p=project();p.services.openings=false;p.plan.openings=[{id:'win',type:'window',outer:true,orientation:'h',x:2,y:0,width:1.2,height:1.4,sillHeight:.8,subtractFromSip:false,includeInEstimate:false},{id:'door',type:'door',outer:true,orientation:'h',x:7.5,y:4,width:1,height:2.07},{id:'side',type:'window',outer:true,orientation:'v',x:10,y:2,width:1,height:1.2}];
 const before=structuredClone(p),data=projectOpeningDimensions(p),w=data.openings.find(o=>o.id==='win');
 assert.equal(w.left,1400);assert.equal(w.right,7400);assert.equal(w.width,1200);assert.equal(w.height,1400);assert.equal(w.sill,800);assert.deepEqual(p,before);
 const front=facadeOpeningDimensions(data,'front');assert.equal(front.length,1);assert.equal(front[0].left,1400);assert.equal(front[0].right,7400);
 const back=facadeOpeningDimensions(data,'back');assert.equal(back.length,1);assert.equal(back[0].left,2000);assert.equal(back[0].right,7000);
 const side=data.openings.find(o=>o.id==='side');assert.equal(side.left,1376);assert.equal(side.right,1376);
 p.plan.house.points.reverse();const flipped=facadeOpeningDimensions(projectOpeningDimensions(p),'front');assert.equal(flipped[0].left,1400);assert.equal(flipped[0].right,7400);
});
test('floor levels, sill overrides and print batches keep each opening exactly once',()=>{
 const p=project();p.meta.floors=2;p.plan.wallHeight=2.5;p.settings.sip.secondFloorThickness='224';
 p.plan.openings=Array.from({length:7},(_,i)=>({id:`w${i}`,type:'window',outer:true,orientation:'h',x:1+i*1.2,y:0,width:.6,height:1.2}));p.settings.productionCutting.openingSills={'1:w0':950};p.upperFloors=[structuredClone(p.plan)];
 const data=projectOpeningDimensions(p);assert.equal(data.openings.find(o=>o.key==='1:w0').sill,950);assert.equal(data.openings.find(o=>o.key==='2:w0').base,2724);
 const batches=planOpeningBatches(data,1);assert.equal(batches.length,3);assert.equal(new Set(batches.flat().map(o=>o.key)).size,7);assert.ok(batches.every(b=>b.filter(o=>o.side==='top').length<=3));
});
test('invalid or ambiguous bindings are reported instead of manufacturing false offsets',()=>{
 const p=project();p.plan.openings=[{id:'bad',type:'door',outer:true,orientation:'h',x:5,y:2,width:1,height:2}];const data=projectOpeningDimensions(p);assert.equal(data.openings.length,0);assert.equal(data.issues.length,1);
 const wall={id:'near',floor:1,exterior:true,a:[0,0],b:[10000,0],normal:[0,-1],base:0};
 const hidden={...wall,id:'behind',a:[0,1000],b:[10000,1000]};const o={key:'o',floor:1,wallId:'behind',a:[1000,1000],b:[2000,1000],base:0,outline:[],left:1000,right:8000};assert.equal(facadeOpeningDimensions({walls:[wall,hidden],openings:[o]},'front').length,0);
});
