import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {planPointToThree,planDirectionToThree,documentViewDirection} from '../src/react/calculations/plan-3d-orientation.js';

test('document camera preserves plan sides for an asymmetric porch and agrees with drawing projection',()=>{
 for(const yaw of [0,35,90,180,270]){
  const camera=new THREE.OrthographicCamera(-20,20,20,-20,.1,100);
  camera.up.set(0,1,0);camera.position.set(...documentViewDirection(yaw)).multiplyScalar(20);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const angle=yaw*Math.PI/180;
  for(const point of [[8800,3400,0],[0,13300,0],[2000,4000,2500]]){
   const screen=new THREE.Vector3(...planPointToThree(point)).project(camera);
   const drawingX=point[0]*Math.cos(angle)-point[1]*Math.sin(angle);
   assert.ok(Math.abs(screen.x-drawingX/20000)<1e-8,'document X agrees with the unmirrored SVG fallback');
  }
 }
});

test('overhead 3D keeps plan right on screen right and plan bottom on screen bottom',()=>{
  const camera=new THREE.PerspectiveCamera(45,1,.1,100);
  camera.position.set(0,10,0);
  camera.up.set(0,0,-1);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  const projected=point=>new THREE.Vector3(...planPointToThree(point)).project(camera);
  const origin=projected([0,0,0]);
  assert.ok(projected([1000,0,0]).x>origin.x);
  assert.ok(projected([0,1000,0]).y<origin.y);
  assert.deepEqual(planDirectionToThree([0,1,0]),[0,0,1]);
  assert.deepEqual(planPointToThree([2000,3000,2500]),[2,2.5,3]);
});
