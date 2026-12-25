import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {planPointToThree} from '../calculations/plan-3d-orientation.js';

const color={gap:0xd43a2b,review:0xdd7400,axis:0x168069};
const position=p=>new THREE.Vector3(...planPointToThree(p));

// The inspection uses the actual generated geometry, in a private scene.
// It cannot change the editing camera, layer preferences, picking or exports.
export function frameViewer(host,source){
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setClearColor(0xf7faf8);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  host.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.005,1500);
  const controls=new OrbitControls(camera,renderer.domElement);
  const light=new THREE.DirectionalLight(0xffffff,2);
  light.position.set(6,15,9);
  scene.add(light,new THREE.HemisphereLight(0xffffff,0xdfded5,1.9));
  const solid=new THREE.MeshStandardMaterial({color:0x186856,side:THREE.DoubleSide});
  const focus=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
  const context=new THREE.MeshBasicMaterial({color:0x698276,opacity:.105,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  const dot=new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false});
  const ball=new THREE.SphereGeometry(1,20,12),pins=new THREE.Group();
  const cut=new THREE.BoxGeometry(1,1,1),ink=new THREE.MeshBasicMaterial({color:0x5c2112});
  scene.add(pins);
  const parts=[];
  for(const item of source.meshes){
    const {id,layer}=item.userData;
    if(!id)continue;
    const mesh=new THREE.Mesh(item.geometry,context);
    item.updateWorldMatrix(true,false);
    mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(item.matrixWorld);
    scene.add(mesh);
    parts.push({mesh,id,ambient:['binding','roofTimbers','mauerlat','piles','foundation','supports','portalB','trussTemplates'].includes(layer)});
  }
  const draw=()=>renderer.render(scene,camera);
  let home;
  function fit(){
    if(!home)return;
    const {center,size}=home;
    const dist=Math.max(size.y*.85+size.x*.29+size.z*.65,(size.x+size.z*.65)/camera.aspect,1.2)*1.55;
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(new THREE.Vector3(.48,.62,1).normalize(),dist);
    controls.update();
    draw();
  }
  function show(row,background){
    const ghost=background;
    const ids=new Set(row.ids);
    const box=new THREE.Box3();
    let ply=0;
    for(const {mesh,id,ambient} of parts){
      const base=id.split(':ply:')[0];
      const match=ids.has(id)||ids.has(base);
      mesh.visible=match||ambient&&ghost;
      mesh.material=match?(id===row.ids[0]||base===row.ids[0]?focus:solid):context;
      if(row.splice&&id===row.ids[0]&&ply++===1)mesh.material=solid;
      if(match)box.expandByObject(mesh);
    }
    pins.clear();
    focus.color.setHex(color[row.level]);
    dot.color.setHex(row.plate?0x12364c:color[row.level]);
    if(row.splice){
      const {width,depth,angle}=row.splice;
      for(const sign of [-1,1]){
        const seam=new THREE.Mesh(cut,ink);
        seam.scale.set(.018,(depth+6)/1000,(width+4)/1000);
        seam.rotation.y=-angle;
        seam.position.copy(position(row.points[0]));
        seam.position.x-=sign*Math.sin(angle)*width/1000;
        seam.position.z+=sign*Math.cos(angle)*width/1000;
        pins.add(seam);
      }
    }
    for(const point of row.splice?[]:row.points){
      const pin=new THREE.Mesh(ball,dot);
      pin.position.copy(position(point));
      pin.renderOrder=10;
      box.expandByPoint(pin.position);
      pins.add(pin);
    }
    if(box.isEmpty())return draw();
    const size=box.getSize(new THREE.Vector3());
    // Focus a splice on its own pile instead of framing a whole 18 m package.
    if(row.group==='binding'&&row.points.length===1){
      home={center:position(row.points[0]),size:new THREE.Vector3(1.3,1.15,1.2)};
    }else home={center:box.getCenter(new THREE.Vector3()),size};
    for(const p of pins.children)if(p.geometry===ball)p.scale.setScalar(Math.max(.04,home.size.length()*.011));
    fit();
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    fit();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(host);resize();
  controls.addEventListener('change',draw);
  return {show,fit,dispose(){
    observer.disconnect();controls.removeEventListener('change',draw);controls.dispose();
    for(const resource of [ball,solid,focus,context,dot,cut,ink])resource.dispose();
    renderer.dispose();renderer.domElement.remove();
  }};
}
