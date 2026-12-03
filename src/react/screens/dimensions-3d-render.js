import * as THREE from 'three';
import {dimensionLength} from '../planner/dimensions-3d.js';

export function snapMeasurementPoint(hit,camera,rect,x,y){
 const positions=hit.object.geometry.getAttribute('position'),normal=hit.face?.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();let best=16,point=hit.point.clone();
 for(let i=0;i<positions.count;i++){
  const world=new THREE.Vector3().fromBufferAttribute(positions,i).applyMatrix4(hit.object.matrixWorld);
  // Only corners on the picked surface: avoid snapping through a thin panel.
  if(world.distanceTo(hit.point)>.5||(normal&&Math.abs(world.clone().sub(hit.point).dot(normal))>.0001))continue;
  const screen=world.clone().project(camera);if(screen.z< -1||screen.z>1)continue;
  const distance=Math.hypot(rect.left+(screen.x+1)*rect.width/2-x,rect.top+(1-screen.y)*rect.height/2-y);
  if(distance<best){best=distance;point=world;}
 }
 return point.toArray();
}
export function drawDimensions3D(dimensions,points){
 const group=new THREE.Group();
 const add=(a,b)=>{
  const vertices=[new THREE.Vector3(...a),new THREE.Vector3(...b)];
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(vertices),new THREE.LineBasicMaterial({color:'#174ab8',depthTest:false}));line.renderOrder=100;group.add(line);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,512,96);ctx.strokeStyle='#174ab8';ctx.lineWidth=5;ctx.strokeRect(3,3,506,90);ctx.fillStyle='#102956';ctx.font='bold 52px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`${dimensionLength([a,b]).toLocaleString('ru-RU')} мм`,256,48);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthTest:false,sizeAttenuation:false}));label.position.copy(vertices[0]).lerp(vertices[1],.5);const scale=.32;label.scale.set(scale,scale*96/512,1);label.renderOrder=102;group.add(label);
 };
 for(const d of dimensions)add(d.a,d.b);
 if(points.length===2)add(...points);
 for(const point of [...dimensions.flatMap(d=>[d.a,d.b]),...points]){const marker=new THREE.Mesh(new THREE.SphereGeometry(.035,10,8),new THREE.MeshBasicMaterial({color:'#174ab8',depthTest:false}));marker.position.set(...point);marker.renderOrder=103;group.add(marker);}
 return group;
}
