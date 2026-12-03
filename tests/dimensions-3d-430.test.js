import test from 'node:test';
import assert from 'node:assert/strict';
import {dimensionLength,validDimensions} from '../src/react/planner/dimensions-3d.js';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import * as THREE from 'three';
import {snapMeasurementPoint} from '../src/react/screens/dimensions-3d-render.js';
test('3D dimensions measure true spatial diagonal in mm, reject invalid and zero annotations',()=>{
 assert.equal(dimensionLength([[0,0,0],[3,4,12]]),13000);
 assert.equal(dimensionLength([[0,0,0],[.001,0,0]]),1);
 assert.equal(validDimensions([{id:'ok',a:[0,0,0],b:[3,4,12]},{id:'bad',a:[0,0,0],b:[NaN,0,0]},{id:'zero',a:[1,1,1],b:[1,1,1]}]).length,1);
 assert.deepEqual(validDimensions(null),[]);
});
test('3D annotations survive project and plan file reopen without changing estimate or house geometry',()=>{
 const p=createDefaultProject(),before=calculateProject(p);p.dimensions3d=[{id:'test',a:[0,0,0],b:[3,4,12]}];
 const reopened=migrateProject(JSON.parse(JSON.stringify(p)));assert.deepEqual(reopened.dimensions3d,p.dimensions3d);
 const plan=projectFromPlanFile(p,JSON.parse(JSON.stringify(createPlanTransfer(p))));assert.deepEqual(plan.dimensions3d,p.dimensions3d);
 const after=calculateProject(p);assert.deepEqual(after.lines,before.lines);assert.deepEqual(after.totals,before.totals);assert.deepEqual(after.metrics,before.metrics);assert.deepEqual(plan.plan.house,p.plan.house);
});
test('corner snap uses transformed vertices and pixel tolerance, otherwise preserves hit point',()=>{
 const camera=new THREE.PerspectiveCamera(42,1,.01,100);camera.position.set(0,0,5);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const object=new THREE.Mesh(new THREE.BoxGeometry(1,1,1));object.updateMatrixWorld();const point=new THREE.Vector3(.49,.49,.5);const corner=new THREE.Vector3(.5,.5,.5),q=corner.clone().project(camera),rect={left:0,top:0,width:500,height:500};
 assert.deepEqual(snapMeasurementPoint({object,point},camera,rect,(q.x+1)*250,(1-q.y)*250),corner.toArray());
 const center=new THREE.Vector3(0,0,.5);assert.deepEqual(snapMeasurementPoint({object,point:center},camera,rect,250,250),center.toArray());
 object.geometry.dispose();object.material.dispose();
});

