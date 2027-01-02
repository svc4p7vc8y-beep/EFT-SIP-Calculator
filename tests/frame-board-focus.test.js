import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,EventDispatcher,Group,LineBasicMaterial,LineSegments,Mesh,MeshBasicMaterial,PerspectiveCamera,Plane,Vector3} from 'three';
import {boardCamera,boardPose,boardVertices,fadeFrame} from '../src/react/screens/frame-board-focus.js';

function piece(x=0){
  const mesh=new Mesh(new BoxGeometry(6,.15,.05));
  mesh.position.set(x,2,1);
  mesh.rotateZ(.43);
  mesh.updateMatrixWorld();
  return mesh;
}
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);

test('Camera fits just the chosen middle cut and ply in a rotated mesh',()=>{
  const mesh=piece(7);
  const planes=[
    new Plane(v(1),-1),new Plane(v(-1),2.3),
    new Plane(v(0,1),.025),new Plane(v(0,-1),.025)
  ].map(p=>p.applyMatrix4(mesh.matrixWorld));
  const points=boardVertices(mesh,planes);
  const bounds=new Box3().setFromPoints(points.map(p=>mesh.worldToLocal(p.clone())));
  assert.ok(bounds.min.distanceTo(v(1,-.025,-.025))<1e-6);
  assert.ok(bounds.max.distanceTo(v(2.3,.025,.025))<1e-6);
  const pose=boardPose(points,v(),new PerspectiveCamera(42,1));
  assert.ok(pose.target.distanceTo(mesh.localToWorld(v(1.65)))<1e-6);
});

test('Close-up keeps sloped, vertical and short boards in frame above the info card',()=>{
  for(const angle of [0,.5,Math.PI/2]){
    const mesh=piece();mesh.rotation.set(0,.27,angle);mesh.updateMatrixWorld();
    for(const scale of [1,.04]){
      mesh.scale.x=scale;mesh.updateMatrixWorld();
      const points=boardVertices(mesh,[]);
      for(const aspect of [.4,1,2.4])for(const pad of [0,.34]){
        const camera=new PerspectiveCamera(42,aspect,.1,80);
        const pose=boardPose(points,v(),camera,{bottom:pad,top:.28});
        camera.position.copy(pose.position);camera.lookAt(pose.target);camera.updateMatrixWorld();
        for(const point of points){
          const p=point.clone().project(camera);
          assert.ok(Math.abs(p.x)<.8&&p.y<=.441&&p.y>=pad-.74*(1-pad)&&Math.abs(p.z)<1);
        }
      }
    }
  }
  assert.equal(boardPose([],v(),new PerspectiveCamera()),null);
});

test('Frame transparency restores faces and shared edges without revealing disabled layers',()=>{
  const face=piece(),edge=new LineSegments(undefined,new LineBasicMaterial({transparent:true,opacity:.8}));
  const hidden=new Mesh(undefined,new MeshBasicMaterial());hidden.visible=false;
  face.add(edge);const group=new Group();group.add(face,face.clone());
  const restore=fadeFrame([group,hidden]);
  assert.ok(face.material.transparent&&face.material.opacity<.25&&!face.material.depthWrite);
  assert.ok(edge.material.opacity<.25&&edge.material.opacity>.05);
  assert.equal(hidden.material.opacity,1);assert.equal(hidden.visible,false);
  restore();
  assert.equal(face.material.opacity,1);assert.equal(face.material.transparent,false);
  assert.equal(edge.material.opacity,.8);assert.equal(face.material.depthWrite,true);
});

test('Rapid changes replace the flight, drag interrupts it, overview returns to original camera',()=>{
  const c=new PerspectiveCamera(42,1);c.position.set(12,9,10);
  const start=c.position.clone();
  const controls=Object.assign(new EventDispatcher(),{target:v(),enableDamping:true,update(){}});
  const focus=boardCamera(c,controls,v());
  const pts=boardVertices(piece(5),[]);
  focus.show(boardVertices(piece(),[]));focus.show(pts);
  focus.update(performance.now()+600);
  assert.ok(controls.target.distanceTo(v(5,2,1))<1e-6);
  c.aspect=.5;assert.equal(focus.resize(),true);
  const expected=boardPose(pts,v(),c);assert.ok(c.position.distanceTo(expected.position)<1e-6);
  focus.show(boardVertices(piece(),[]));controls.dispatchEvent({type:'start'});
  c.position.set(4,4,4);
  focus.update(performance.now()+600);
  assert.deepEqual(c.position,v(4,4,4));assert.equal(focus.resize(),false);
  focus.clear();focus.update(performance.now()+600);
  assert.ok(c.position.distanceTo(start)<1e-6);assert.deepEqual(controls.target,v());
  focus.dispose();
});

test('Overview refits the current viewport after a tablet rotation or a manual zoom',()=>{
  const camera=new PerspectiveCamera(42,1.5);
  camera.position.set(1,2,4);
  const controls=Object.assign(new EventDispatcher(),{target:v(),update(){}});
  const focus=boardCamera(camera,controls,v());
  const full=()=>({position:v(8,7,10/camera.aspect),target:v()});
  const pts=boardVertices(piece(2),[]);
  focus.show(pts);
  camera.aspect=.5;focus.resize();
  focus.clear(full);focus.update(performance.now()+600);
  assert.ok(camera.position.distanceTo(full().position)<1e-6);
  camera.position.set(1,1,1);
  focus.show(pts);focus.clear(full,true);focus.update(performance.now()+600);
  assert.ok(camera.position.distanceTo(full().position)<1e-6);
  focus.dispose();
});
