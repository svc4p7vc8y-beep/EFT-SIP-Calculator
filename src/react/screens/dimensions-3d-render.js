import * as THREE from 'three';
import {dimensionLength,dimensionDrawing} from '../planner/dimensions-3d.js';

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
 const add=(a,b,offset)=>{
  const drawing=dimensionDrawing(a,b,offset);if(!drawing)return;
  const line=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(drawing.segments.flat().map(p=>new THREE.Vector3(...p))),new THREE.LineBasicMaterial({color:'#111111',depthTest:false}));line.renderOrder=100;group.add(line);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const ctx=canvas.getContext('2d');ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(0,0,512,96);ctx.fillStyle='#111111';ctx.font='bold 52px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`${dimensionLength([a,b]).toLocaleString('ru-RU')} мм`,256,48);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthTest:false,sizeAttenuation:false,transparent:true}));label.position.set(...drawing.label);const scale=.25;label.scale.set(scale,scale*96/512,1);label.renderOrder=102;group.add(label);
 };
 for(const d of dimensions)add(d.a,d.b,d.offsetM);
 if(points.length===2)add(...points);
 for(const point of points){const marker=new THREE.Mesh(new THREE.SphereGeometry(.035,10,8),new THREE.MeshBasicMaterial({color:'#111111',depthTest:false}));marker.position.set(...point);marker.renderOrder=103;group.add(marker);}
 return group;
}
