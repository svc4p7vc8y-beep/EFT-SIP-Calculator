import {productionPrintDocument} from '../src/react/export/production-print.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountingOpeningChains,mountingOpeningProblems,mountingChainPages,mountingPlanBounds,mountingRoomLabels,mountingPlanStairs} from '../src/react/calculations/mounting-opening-plan.js';

test('mounting chains keep shared opening edges once, exact gaps and independent floors',()=>{
 const wall={id:'top',floor:1,exterior:true,a:[0,0],b:[10000,0],length:10000,normal:[0,-1]};
 const data={walls:[wall,{...wall,id:'upper',floor:2}],openings:[{wallId:'top',start:1000,end:2200},{wallId:'top',start:2200,end:3400},{wallId:'upper',start:100,end:900}]};
 const before=structuredClone(data),chains=mountingOpeningChains(data,1);
 assert.equal(chains.length,1);assert.deepEqual(chains[0].stations,[0,1000,2200,3400,10000]);assert.deepEqual(chains[0].values,[1000,1200,1200,6600]);assert.equal(chains[0].values.reduce((a,b)=>a+b,0),wall.length);assert.deepEqual(data,before);
});
test('reversed and diagonal wall chains measure along the wall, not its projection',()=>{
 const wall={id:'d',floor:1,exterior:true,a:[3000,4000],b:[0,0],length:5000,normal:[.8,-.6]};
 const chain=mountingOpeningChains({walls:[wall],openings:[{wallId:'d',start:1000,end:2000}]},1)[0];
 assert.deepEqual(chain.values,[1000,1000,3000]);assert.deepEqual(chain.points[1],[2400,3200]);assert.deepEqual(chain.points.at(-1),[0,0]);
 const pages=mountingChainPages([chain,{...chain,wall:{...wall,id:'d2'}}]);assert.equal(pages.length,2);assert.equal(pages.flat().length,2);
});
test('plan bounds never mutate the saved house polygon when including platforms',()=>{
 const plan={house:{points:[{x:0,y:0},{x:8,y:0},{x:8,y:10},{x:0,y:10}]},platforms:[{x:8,y:3,w:2,h:2}]},before=structuredClone(plan);
 assert.equal(mountingPlanBounds(plan).w,10);assert.equal(mountingPlanBounds(plan,false).w,8);assert.deepEqual(plan,before);
});
test('corridor label avoids enclosed smaller rooms and respects explicit label position',()=>{
 const plan={rooms:[{id:'corridor',name:'Коридор',x:0,y:0,w:6,h:6},{id:'boiler',name:'Бойлерная',x:2,y:2,w:4,h:4},{id:'label',name:'Ручная',x:9,y:0,w:1,h:1,labelX:9.25,labelY:.3}]};
 const before=structuredClone(plan),labels=mountingRoomLabels(plan),c=labels[0];assert.ok(c.x<2||c.y<2);assert.equal(labels[2].x,9.25);assert.equal(labels[2].y,.3);assert.deepEqual(plan,before);
});

test('stair symbols follow saved width, side, offset and disabled steps',()=>{
 const plan={platforms:[{id:'a',x:0,y:10,w:8,h:2,steps:3,tread:.28,stairWidth:1.2,stairOffset:1,stairSide:'bottom'},{id:'off',steps:0}]},before=structuredClone(plan);
 const [stairs]=mountingPlanStairs(plan);assert.equal(mountingPlanStairs(plan).length,1);assert.equal(stairs.x,4.4);assert.equal(stairs.y,12);assert.ok(Math.abs(stairs.h-.84)<1e-8);assert.deepEqual(plan,before);
});

test('independent print window defines both portrait paper sizes for mixed albums',()=>{const html=productionPrintDocument({html:'<section>Plan</section>',paper:'A4'});assert.ok(html.includes('@page mountingPortraitA3{size:297mm 420mm'));assert.ok(html.includes('@page mountingPortraitA4{size:210mm 297mm'));});

test('mounting suppresses misleading chains for overlapping or out-of-wall openings',()=>{
 const wall={id:'w',floor:1,exterior:true,a:[0,0],b:[4000,0],length:4000,normal:[0,-1]};
 const openings=[{key:'outside',wallId:'w',start:-200,end:600},{key:'a',wallId:'w',start:1000,end:2000},{key:'b',wallId:'w',start:1800,end:2800},{key:'valid',wallId:'w',start:3000,end:4000}];
 const data={walls:[wall],openings};
 assert.deepEqual([...mountingOpeningProblems(data,1).keys()],['outside','a','b']);
 assert.deepEqual(mountingOpeningChains(data,1)[0].values,[]);
 assert.deepEqual(mountingOpeningChains({...data,openings:[openings[3]]},1)[0].values,[3000,1000]);
});
test('stacked and sloped openings do not trigger a false overlap on plan',()=>{
 const wall={id:'w',floor:1,exterior:true,a:[0,0],b:[4000,0],length:4000,normal:[0,-1]};
 const lower={key:'lower',wallId:'w',start:1000,end:2200,outline:[[1000,0,0],[2200,0,0],[2200,0,2000],[1000,0,2000]]};
 const upper={key:'upper',wallId:'w',start:1200,end:2200,outline:[[1200,0,2050],[2200,0,2050],[1200,0,3000]]};
 const data={walls:[wall],openings:[lower,upper]};
 assert.equal(mountingOpeningProblems(data,1).size,0);
 assert.equal(mountingOpeningChains(data,1)[0].staggered,true);
 assert.equal(mountingOpeningProblems({...data,openings:[lower,{...upper,outline:upper.outline.map(([x,y,z])=>[x,y,z-100])}]},1).size,2);
});
