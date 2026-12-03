import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {interfloorVoids,polygonSummary} from '../src/react/calculations/interfloor-voids.js';
import {flatWallDrop,setFlatWallDrop} from '../src/react/calculations/flat-wall-height.js';
import {exteriorWallConstruction} from '../src/react/calculations/wall-construction.js';
import {projectArea} from '../src/shared/project-area.js';

function fixture(){const p=createDefaultProject();p.meta.floors=2;Object.assign(p.plan,{house:{w:6,h:10,contourDefined:true},rooms:[{id:'light',x:0,y:0,w:6,h:4,include:true,ceilingMode:'open-rafter'}],openings:[],platforms:[]});p.upperFloors=[{...structuredClone(p.plan),rooms:[{id:'other',points:[{x:0,y:4},{x:4,y:4},{x:4,y:5},{x:6,y:5},{x:6,y:10},{x:0,y:10}]}],wallHeight:4,floorOpenings:[]}];return p;}

test('second light cuts actual lower-room outline out of upper floor, independently of upper room boundaries',()=>{
 const p=fixture(),before=structuredClone(p),c=calculateProject(p),r=calculateProductionCutting(p,c);
 assert.equal(c.metrics.secondFloorArea,36);assert.equal(c.metrics.secondLightOpeningArea,24);
 assert.equal(polygonSummary(r.surfaces.find(s=>s.id==='Э2-ПОЛ').geometry).area,36e6);
 assert.equal(polygonSummary(r.surfaces.find(s=>s.id==='Э1-ПОЛ').geometry).area,60e6);
 assert.equal(polygonSummary(r.surfaces.find(s=>s.id==='Э2-ПТ').geometry).area,60e6);
 assert.deepEqual(p,before);
});
test('diagonal second light clips to shifted upper footprint and overlapping stairs are counted once',()=>{
 const p=fixture();p.plan.rooms=[{id:'diagonal',ceilingMode:'open-rafter',points:[{x:-1,y:0},{x:6,y:0},{x:6,y:2},{x:0,y:4}]}];
 p.upperFloors[0].floorOpenings=[{id:'stairs',x:1,y:1,width:1,length:1}];
 const holes=interfloorVoids(p.plan,p.upperFloors[0]);assert.equal(holes.area,18);assert.equal(holes.secondLightArea,17);
 const c=calculateProject(p),r=calculateProductionCutting(p,c),shape=r.surfaces.find(s=>s.id==='Э2-ПОЛ').geometry;
 assert.equal(polygonSummary(shape).area,42e6);
 const scaled=holes.geometry.map(poly=>poly.map(ring=>ring.map(([x,y])=>[x*1000,y*1000])));
 assert.equal(polygonSummary(clipping.intersection(shape,scaled)).area,0);
 p.plan.rooms[0].include=false;assert.equal(interfloorVoids(p.plan,p.upperFloors[0]).area,1);
 p.plan.rooms[0].include=true;p.plan.rooms[0].openCeilingArea=0;assert.equal(interfloorVoids(p.plan,p.upperFloors[0]).area,1);
});
test('4 m upper walls accept 2 m drop across 6 m; dimensions, calculation and reopening retain the drop',()=>{
 const p=fixture();Object.assign(p.settings.roof,{shape:'flat',flatSlopeMode:'structural',flatSlopeDirection:'left',flatWallHeightReference:'high'});
 setFlatWallDrop(p,2);assert.ok(Math.abs(p.settings.roof.flatSlopePercent-100/3)<1e-9);assert.ok(Math.abs(flatWallDrop(p)-2)<1e-9);
 const restored=migrateProject(JSON.parse(JSON.stringify(p))),c=calculateProject(restored),r=calculateProductionCutting(restored,c);
 assert.ok(Math.abs(c.roof.flatSlopePercent-100/3)<1e-9);assert.ok(Math.abs(flatWallDrop(restored)-2)<1e-9);
 const walls=exteriorWallConstruction(restored.upperFloors[0],restored.settings.sip,restored.settings.roof);
 assert.ok(Math.abs(Math.min(...walls.flatMap(w=>[w.heightStart,w.heightEnd]))-2)<1e-9);assert.equal(Math.max(...walls.flatMap(w=>[w.heightStart,w.heightEnd])),4);
 const upper=r.surfaces.filter(s=>s.floor===2&&s.exterior);assert.equal(Math.min(...upper.flatMap(w=>[w.heightStart,w.heightEnd])),2000);assert.equal(Math.max(...upper.flatMap(w=>[w.heightStart,w.heightEnd])),4000);
});
test('shared project area uses real contour or sizes, supports old metadata and ignores a misleading name',()=>{
 assert.equal(projectArea({meta:{projectName:'Дом 12х6'},plan:{house:{w:6,h:10}}}),60);
 assert.equal(projectArea({plan:{house:{w:6,h:10,points:[{x:0,y:0},{x:6,y:0},{x:6,y:4},{x:3,y:4},{x:3,y:10},{x:0,y:10}]}}}),42);
 assert.equal(projectArea({meta:{area:'62,5'}}),62.5);assert.equal(projectArea({}),0);
});

test('a remaining 174 mm bearing strip keeps the project minimum and remains diagnosed rather than fabricated',()=>{
 const p=fixture();p.plan.rooms=[{id:'light',x:.174,y:.174,w:5.652,h:3.826,ceilingMode:'open-rafter'}];
 const c=calculateProject(p),r=calculateProductionCutting(p,c),floor=r.surfaces.find(s=>s.id==='Э2-ПОЛ');
 assert.ok(Math.abs(polygonSummary(floor.geometry).area/1e6-(60-5.652*3.826))<1e-8);
 assert.equal(floor.blocked,true);assert.ok(r.issues.some(i=>i.target==='Э2-ПОЛ'&&i.code==='MIN_PANEL_WIDTH'));
 assert.equal(p.settings.productionCutting.minPanelWidthMm,250);
 p.plan.rooms[0].openCeilingArea=10;
 const partial=calculateProductionCutting(p,calculateProject(p));
 assert.ok(partial.issues.some(i=>i.code==='INTERFLOOR_OPENING'));
});
