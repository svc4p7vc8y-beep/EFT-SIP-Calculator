import * as THREE from 'three';
import {planDirectionToThree,documentViewDirection} from '../calculations/plan-3d-orientation.js';
let renderer;
const clean=ring=>ring.filter((p,i)=>i===0||Math.hypot(...p.map((v,k)=>v-ring[i-1][k]))>.001).filter((p,i,a)=>i!==a.length-1||Math.hypot(...p.map((v,k)=>v-a[0][k]))>.001);
// One offscreen WebGL context for all document illustrations. Depth testing, not
// average face order, decides which timber/panel is in front. No project mutation.
export function renderProductionView(view){
 if(!view.worldFaces.length)return null;
 if(!renderer){renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false});renderer.setPixelRatio(1);renderer.setSize(1500,950);renderer.setClearColor('#ffffff');renderer.outputColorSpace=THREE.SRGBColorSpace;}
 const worldFaces=view.worldFaces.map(face=>({...face,rings:face.rings.map(ring=>ring.map(planDirectionToThree))}));
 const scene=new THREE.Scene(),positions=[],colors=[],edgePositions=[],contextPositions=[],contextColors=[],emphasisPositions=[],emphasisColors=[];
 const light=new THREE.Vector3(...planDirectionToThree([-.3,-.5,1])).normalize();
 for(const face of worldFaces){
  const rings=face.rings.map(clean).filter(r=>r.length>=3);if(!rings.length)continue;
  const points=rings[0].map(p=>new THREE.Vector3(...p)),origin=points[0],u=points[1].clone().sub(origin).normalize();let n;
  for(let i=2;i<points.length;i++){n=new THREE.Vector3().crossVectors(u,points[i].clone().sub(origin));if(n.length()>.001){n.normalize();break;}}
  if(!n||n.length()<.001)continue;const v=new THREE.Vector3().crossVectors(n,u).normalize();
  const flat=rings.map(r=>r.map(p=>{const d=new THREE.Vector3(...p).sub(origin);return new THREE.Vector2(d.dot(u),d.dot(v));}));
  const triangles=THREE.ShapeUtils.triangulateShape(flat[0],flat.slice(1)),vertices=rings.flat();
  const shade=.75+.25*Math.abs(n.dot(light)),color=new THREE.Color(face.color).multiplyScalar(face.context?1:shade),dest=face.context?contextPositions:face.highlight?emphasisPositions:positions,col=face.context?contextColors:face.highlight?emphasisColors:colors;
  for(const triangle of triangles)for(const index of triangle){dest.push(...vertices[index]);col.push(color.r,color.g,color.b);}
  if(!face.context)for(const ring of rings)for(let i=0;i<ring.length;i++)edgePositions.push(...ring[i],...ring[(i+1)%ring.length]);
 }
 const addMesh=(pos,col,context=false,highlight=false)=>{if(!pos.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));const m=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:context,opacity:context?.13:1,depthWrite:!context,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});const mesh=new THREE.Mesh(g,m);mesh.renderOrder=context?-1:highlight?2:0;scene.add(mesh);};
 addMesh(contextPositions,contextColors,true);addMesh(positions,colors);addMesh(emphasisPositions,emphasisColors,false,true);
 if(edgePositions.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(edgePositions,3));const lines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:'#4c534f',transparent:true,opacity:.72}));lines.renderOrder=3;scene.add(lines);}
 const box=new THREE.Box3().setFromObject(scene),center=box.getCenter(new THREE.Vector3()),span=Math.max(...box.getSize(new THREE.Vector3()).toArray(),1);
 const camera=new THREE.OrthographicCamera(-span,span,span, -span,.1,span*8);camera.up.set(0,1,0);camera.position.copy(center).add(new THREE.Vector3(...documentViewDirection(view.yaw)).normalize().multiplyScalar(span*3));camera.lookAt(center);camera.updateMatrixWorld(true);
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const face of worldFaces)for(const ring of face.rings)for(const p of ring){const q=new THREE.Vector3(...p).applyMatrix4(camera.matrixWorldInverse);minX=Math.min(minX,q.x);maxX=Math.max(maxX,q.x);minY=Math.min(minY,q.y);maxY=Math.max(maxY,q.y);}let width=maxX-minX,height=maxY-minY,cx=(minX+maxX)/2,cy=(minY+maxY)/2;const aspect=1500/950;width=Math.max(width,height*aspect)*1.08;height=width/aspect;camera.left=cx-width/2;camera.right=cx+width/2;camera.top=cy+height/2;camera.bottom=cy-height/2;camera.updateProjectionMatrix();
 try{renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');}finally{scene.traverse(n=>{n.geometry?.dispose();n.material?.dispose();});renderer.renderLists.dispose();}
}
