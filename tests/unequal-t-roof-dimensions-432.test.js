import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {pitchedContourRoof} from '../src/react/calculations/pitched-contour-roof.js';
import {dimensionDrawing,dimensionLength} from '../src/react/planner/dimensions-3d.js';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
const points=[[0,9.74],[18.25,9.74],[18.25,2.9],[13.5,2.9],[13.5,0],[8,0],[8,1.4],[0,1.4]].map(([x,y])=>({x,y}));
const area=ring=>Math.abs(ring.reduce((sum,p,i)=>{const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-q[0]*p[1];},0))/2;
for(const transform of [p=>p,p=>({x:p.y,y:p.x}),p=>({x:-p.x,y:p.y}),p=>({x:p.x,y:-p.y})])test('unequal T shoulders retain branch roof and exactly cover the saved contour in every orientation '+transform.toString(),()=>{
 const saved=points.map(transform),before=JSON.stringify(saved),roof=pitchedContourRoof(saved,{shape:'gable',axis:'x',eave:0,gable:0,ridgeHeight:1.8});assert.equal(roof.facets.length,5);assert.equal(JSON.stringify(saved),before);
 const polys=roof.facets.map(f=>[f.vertices.map(p=>[p.x,p.y])]);const union=clipping.union(...polys),expected=clipping.union([saved.map(p=>[p.x,p.y])]);assert.deepEqual(clipping.difference(expected,union),[]);assert.deepEqual(clipping.difference(union,expected),[]);assert.ok(Math.abs(polys.reduce((s,p)=>s+area(p[0]),0)-area(expected[0][0]))<.00001);
});
test('shared terraces fill the outer roof boundary but never erase unequal T ridge and two valleys',()=>{
 const p=createDefaultProject();p.plan.house={w:18.25,h:9.74,points:structuredClone(points),contourDefined:true};p.plan.rooms=[];p.plan.walls=[];p.plan.openings=[];p.plan.platforms=[{id:'left',kind:'terrace',x:0,y:0,w:8,h:1.4,roof:{mode:'shared'}},{id:'right',kind:'terrace',x:13.5,y:0,w:4.75,h:2.9,roof:{mode:'shared'}}];Object.assign(p.settings.roof,{shape:'gable',type:'cold',ridgeAxis:'x',ridgeHeight:1.8,eaveOverhang:.5,gableOverhang:.5});const before=structuredClone(p.plan),c=calculateProject(p),r=calculateProductionCutting(p,c),m=r.assembly.roofModel;
 assert.equal(c.roof.pitched.facets.length,5);assert.equal(m.edges.filter(e=>e.kind==='valley').length,2);assert.ok(!m.issues.some(i=>['ROOF_FORM','ROOF_GAP','ROOF_AREA','ROOF_TOPOLOGY'].includes(i.code)));assert.ok(Math.abs(c.roof.geometry.totalSlopeArea-222.52)<.01);assert.ok(Math.abs(m.mainArea-c.roof.geometry.totalSlopeArea)<.01);assert.ok(r.assembly.rafters.length>0);assert.deepEqual(p.plan,before);
});
test('3D dimension has two extension lines, arrowheads and unchanged true distance for horizontal, vertical and diagonal picks',()=>{
 for(const [a,b]of [[[0,0,0],[4,0,0]],[[1,0,1],[1,3,1]],[[0,0,0],[3,4,12]]]){const d=dimensionDrawing(a,b,.5);assert.equal(d.segments.length,7);assert.equal(dimensionLength([d.start,d.end]),dimensionLength([a,b]));assert.ok(Math.abs(Math.hypot(...d.start.map((v,i)=>v-a[i]))-.5)<1e-9);assert.deepEqual(d.segments[1][0],a);assert.deepEqual(d.segments[2][0],b);assert.ok(d.segments.flat(2).every(Number.isFinite));}
 assert.equal(dimensionDrawing(null,[1,2,3]),null);assert.equal(dimensionDrawing([0,0,0],[0,0,0]),null);
});
