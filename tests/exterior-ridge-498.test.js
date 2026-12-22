import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {shiftExterior} from '../src/react/planner/exterior-wall-edit.js';
import {houseContourPoints} from '../src/react/planner/geometry.js';
import {attachCorner,platformLinks} from '../src/react/planner/platform-anchors.js';
import {moveFoundationPile,moveFoundationRow} from '../src/react/planner/foundation-editing.js';
import {fitGableEnds} from '../src/react/calculations/rafter-end-cuts.js';
import {beamFrame} from '../src/react/calculations/beam-frame.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';

function fixture(){
 const p=createDefaultProject();
 Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallThickness:.174,
   rooms:[{id:'one',name:'Одна',x:.174,y:.174,w:5.652,h:3.652}],walls:[],wallGaps:[],layoutMode:'rooms',
   openings:[{id:'one',x:6,y:1.75,orientation:'v',outer:true,type:'window',width:1.2,height:1.5}],
   platforms:[{id:'t',kind:'terrace',x:0,y:4,w:6,h:2},{id:'k',kind:'porch',x:6,y:1,w:2,h:2}],
   pileRows:[],piles:[],excludedPiles:[],bindingLines:[],facades:[]});
 return p;
}
test('An exterior face moves its window, inner face and linked terrace corner only',()=>{
 const p=fixture(),origin=structuredClone(p);
 const plan=shiftExterior(p.plan,1,100,p.settings.piles);
 assert.equal(plan.house.w,6.1);
 assert.equal(plan.openings[0].x,6.1);
 assert.ok(Math.abs(plan.rooms[0].w-5.752)<.00001);
 assert.equal(plan.platforms[0].w,6.1);
 assert.equal(plan.platforms[1].x,6);
 assert.deepEqual(p,origin);
 assert.throws(()=>shiftExterior(plan,1,-6200),/направление/);
 assert.throws(()=>shiftExterior(plan,2,-2000),/проём/);
});
test('An explicitly released corner stays free on reopening, even at the same coordinates',()=>{
 const p=fixture(),plan=p.plan,t=plan.platforms[0];
 attachCorner(t,houseContourPoints(plan),1,{kind:'free'});
 const copy=migrateProject(JSON.parse(JSON.stringify(p)));
 const next=shiftExterior(copy.plan,1,100,copy.settings.piles);
 assert.equal(next.platforms[0].w,6);
 assert.equal(platformLinks(next.platforms[0],houseContourPoints(next))[1].kind,'free');
});
test('A wall arriving at an unlinked porch does not pick it up on its next move',()=>{
 const p=fixture();
 Object.assign(p.plan.platforms[1],{x:6.1,y:0});
 const coincident=shiftExterior(p.plan,1,100,p.settings.piles);
 const next=shiftExterior(coincident,1,100,p.settings.piles);
 assert.equal(next.platforms[1].x,6.1);
 assert.equal(next.platforms[1].cornerLinks[0].kind,'free');
});
test('A pile link preserves its offset on individual and row moves',()=>{
 const p=fixture(),q=p.plan;
 const pile={id:'a',source:'manual',x:5.925,y:1};
 q.piles.push(pile);
 attachCorner(q.platforms[1],houseContourPoints(q),0,{kind:'pile',x:pile.x,y:pile.y});
 assert.ok(moveFoundationPile(q,pile,{x:6.025,y:1},p.settings.piles));
 assert.equal(q.platforms[1].x,6.1);
 assert.equal(q.platforms[1].w,1.9);
 q.piles=[];q.pileRows=[{id:'r',x1:6.025,y1:1,x2:6.025,y2:3,count:2}];
 moveFoundationRow(q,'r',.2,0,'pileRows',p.settings.piles);
 assert.equal(q.platforms[1].x,6.3);
 assert.equal(q.platforms[1].cornerLinks[0].x,6.225);
});
test('Opposite roof ends land in a vertical centre plane, ridge is below both slopes',()=>{
 const left={id:'l',worldA:[0,0,0],worldB:[0,3000,1200],endB:[{kind:'ridge'}],profile:'50×150'};
 const right={id:'r',worldA:[0,3000,1200],worldB:[0,6000,0],endA:[{kind:'ridge'}],profile:'50×150'};
 const lone={...left,id:'s',worldA:[1000,0,0],worldB:[1000,3000,1200]};
 const ridge={id:'axis',roofMemberKind:'ridge',worldA:[-100,3000,1200],worldB:[2000,3000,1200],profile:'50×150'};
 const assembly={members:[],roofTimbers:[ridge],rafters:[left,right,lone]};
 fitGableEnds(assembly,{});
 assert.deepEqual(assembly.ridgeChecks,{count:3,missing:['s']});
 assert.equal(left.ridgeMate,'r');
 assert.equal(right.ridgeMate,'l');
 for(const r of assembly.rafters){
   const f=beamFrame(r.worldA,r.worldB),center=(r.worldA[1]+r.worldB[1])/2;
   const ys=r.endCutOutline.map(([s,t])=>center+s*f.along[1]+t*f.depth[1]);
   assert.equal(ys.filter(y=>Math.abs(y-3000)<1e-6).length,2);
 }
 assert.ok(Math.abs(ridge.worldA[2]+75-(1200-75*Math.hypot(1,.4)-25*.4))<.001);
});
test('3D and takeoff use the same cuts even when optional non-ridge cuts are off',()=>{
 const p=createDefaultProject(),c=calculateProject(p),report=calculateProductionCutting(p,c);
 const scene=productionScene(report,p);
 const r=report.assembly.rafters.find(m=>m.ridgeMate);
 assert.ok(r);
 const member=report.members.find(m=>m.id===r.id);
 assert.ok(member.cutLength>member.length);
 assert.deepEqual(scene.beams.find(m=>m.id===r.id).endCutOutline,member.endCutOutline);
});
