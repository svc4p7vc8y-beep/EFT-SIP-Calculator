import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {projectOpeningToWall,nudgePlanSelection} from '../src/react/planner/geometry.js';
import {openingLineGeometry,diagonalDoorSwing} from '../src/react/planner/opening-drawing.js';
import {calculateClearAreas} from '../src/react/calculations/plan-clear-area.js';
import {projectOpeningDimensions} from '../src/react/calculations/opening-dimensions.js';
import {planFrameBeam,framePlanSupportGroups} from '../src/react/calculations/plan-frame-beam.js';
import {roofEditablePlanGroups,transformRoofMembers} from '../src/react/planner/roof-support-editor.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function fixture(){const p=createDefaultProject();Object.assign(p.plan,{house:{w:10,h:4,contourDefined:true},wallThickness:.174,partitionThickness:.1,rooms:[],walls:[],openings:[],platforms:[],wallGaps:[]});return p;}
test('diagonal internal doors project, clamp, move, persist and bind dimensions along the partition',()=>{
 const p=fixture();p.plan.walls=[{id:'diagonal',x1:1,y1:1,x2:4,y2:3}];
 const o=projectOpeningToWall({id:'d',type:'door',doorType:'interior',width:.9,height:2.05},{x:2.5,y:2},p.plan,{lockDoorType:true});
 near(o.x,2.5);near(o.y,2);near(o.angle,Math.atan2(2,3)*180/Math.PI);assert.equal(o.orientation,'d');assert.equal(o.wallRef,'wall:diagonal');assert.equal(o.outer,false);
 const line=openingLineGeometry(o,{x:o.x,y:o.y},o.width);near(Math.hypot(line.x2-line.x1,line.y2-line.y1),.9);near((line.y2-line.y1)/(line.x2-line.x1),2/3);
 const arc=diagonalDoorSwing(o,{x:0,y:0},90);assert.ok(!arc.arcs[0].includes('NaN'));
 p.plan.openings=[o];const saved=migrateProject(JSON.parse(JSON.stringify(p)));near(saved.plan.openings[0].angle,o.angle);
 nudgePlanSelection(p.plan,{type:'opening',id:'d'},.1,0);near((o.y-1)/(o.x-1),2/3);assert.ok(o.x>2.5);
 const clamped=projectOpeningToWall(o,{x:-10,y:-10},p.plan,{lockDoorType:true});near(Math.hypot(clamped.x-1,clamped.y-1),.45);
 const data=projectOpeningDimensions(p),row=data.openings.find(o=>o.id==='d');assert.ok(row,JSON.stringify(data.issues));near(row.left+row.width+row.right,Math.sqrt(13)*1000);
});
test('clear room dimensions plus mixed partition thicknesses and exterior walls equal the outside size',()=>{
 const p=fixture();p.plan.rooms=[{id:'a',x:0,y:0,w:3,h:4},{id:'b',x:3,y:0,w:3,h:4},{id:'c',x:6,y:0,w:4,h:4}];
 p.plan.walls=[{id:'frame',x1:3,y1:0,x2:3,y2:4,frameProfile:'50x150'},{id:'sip',x1:6,y1:0,x2:6,y2:4,partitionType:'sip',sipThickness:174}];
 const snapshot=JSON.stringify(p),r=calculateClearAreas(p.plan),widths=Object.values(r.rooms).map(room=>room.clearBounds.w);
 near(widths.reduce((s,w)=>s+w,0)+.15+.174+2*.174,10);
 for(const room of Object.values(r.rooms)){near(room.clearBounds.h+2*.174,4);near(room.clearArea,room.clearBounds.w*room.clearBounds.h);}
 p.plan.openings=[{id:'d',type:'door',orientation:'v',x:3,y:2,width:.9}];const doorway=calculateClearAreas(p.plan);near(doorway.rooms.a.clearBounds.w,r.rooms.a.clearBounds.w);near(doorway.clearArea-r.clearArea,.9*.15);
 p.plan.openings=[];assert.equal(JSON.stringify(p),snapshot);
});
test('manual ceiling beams are horizontal, editable, retained on the chosen floor and included in fabrication and scene',()=>{
 const p=fixture();const beam=planFrameBeam(p,1,{x:1,y:1},{x:5,y:2},'test-frame-beam');near(beam.z1,beam.z2);assert.equal(beam.packageProfile,p.settings.sip.partitionFrameSection.replace('x','×'));assert.equal(beam.packageCount,2);
 p.settings.productionCutting.roofSupports=[beam];const saved=migrateProject(JSON.parse(JSON.stringify(p)));assert.equal(saved.settings.productionCutting.roofSupports[0].editorLayer,'frame');
 assert.equal(framePlanSupportGroups([beam],1,roofEditablePlanGroups).length,1);assert.equal(framePlanSupportGroups([beam],2,roofEditablePlanGroups).length,0);
 const moved=transformRoofMembers([beam],[beam.id],{kind:'endpoint',index:1,point:{x:6000,y:2000}})[0];near(moved.x2,6000);near(moved.z1,moved.z2);
 const calc=calculateProject(p),report=calculateProductionCutting(p,calc);assert.ok(report.assembly.supports.some(s=>s.id===beam.id));assert.ok(report.members.some(m=>m.supportId===beam.id));
 const scene=productionScene(report,p),support=report.assembly.supports.find(s=>s.id===beam.id),plies=scene.beams.filter(o=>o.id===support.mark||o.id.startsWith(support.mark+':ply:'));assert.equal(plies.length,2);near(plies.reduce((sum,o)=>sum+o.a[0],0)/plies.length,beam.x1);near(plies.reduce((sum,o)=>sum+o.b[0],0)/plies.length,beam.x2);
 assert.ok(calc.lines.some(l=>l.source?.includes(beam.id)||l.id?.includes(beam.id)||l.name?.includes('Балка силового каркаса')),'beam must be priced');
});
