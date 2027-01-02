import {Box3,MathUtils,Spherical,Vector3} from 'three';

// Keep original materials and raycast targets. Restore shared materials once.
export function fadeFrame(meshes){
  const saved=new Map();
  for(const mesh of meshes){
    if(!mesh.visible)continue;
    mesh.traverseVisible(node=>{
      const m=node.material;
      if(!m||saved.has(m))return;
      saved.set(m,{transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite});
      if(!m.transparent)m.needsUpdate=true;
      m.transparent=true;
      m.opacity*=node.isLine ? .13 : .105;
      m.depthWrite=false;
    });
  }
  return ()=>{
    for(const [material,state] of saved){
      Object.assign(material,state);
      if(!state.transparent)material.needsUpdate=true;
    }
  };
}

// Mesh bounds can include an entire binding run or all plies of a post.
// Intersect the actual triangles with the same world planes used by the highlight.
export function boardVertices(mesh,planes){
  const {attributes:{position},index}=mesh.geometry;
  const vertices=Array.from({length:position.count},(_,i)=>
    new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
  if(!planes.length)return vertices;
  const result=[];
  const vertex=i=>vertices[index?index.getX(i):i];
  for(let i=0;i<(index?.count??position.count);i+=3){
    let face=[vertex(i),vertex(i+1),vertex(i+2)];
    for(const plane of planes){
      if(!face.length)break;
      const clipped=[];
      let a=face.at(-1),da=plane.distanceToPoint(a);
      for(const b of face){
        const db=plane.distanceToPoint(b);
        if((da<0)!==(db<0))clipped.push(a.clone().lerp(b,da/(da-db)));
        if(db>=0)clipped.push(b);
        a=b;da=db;
      }
      face=clipped;
    }
    result.push(...face);
  }
  return result;
}

// Show the long side at a slight angle. Prefer the side outside the building.
// Use the real projections, including depth, to keep both ends in the viewport.
export function boardPose(points,home,camera,{bottom=0,top=0}={}){
  if(!points.length)return null;
  const box=new Box3().setFromPoints(points);
  const target=box.getCenter(new Vector3()),size=box.getSize(new Vector3());
  const outward=target.clone().sub(home).setY(0);
  const direction=new Vector3(1,0,1);
  if(Math.max(size.x,size.z)>Math.max(.22,size.y*.35)){
    const axis=size.x>size.z?'x':'z';
    const first=points.reduce((a,b)=>a[axis]<b[axis]?a:b);
    const last=points.reduce((a,b)=>a[axis]>b[axis]?a:b);
    direction.subVectors(last,first).setY(0).cross(camera.up);
    if(direction.dot(outward)<0)direction.negate();
  }else if(outward.lengthSq()>.01)direction.copy(outward);
  direction.normalize().applyAxisAngle(camera.up,.23).setY(.33).normalize();
  const right=new Vector3().crossVectors(camera.up,direction).normalize();
  const up=new Vector3().crossVectors(direction,right);
  const slope=Math.tan(MathUtils.degToRad(camera.getEffectiveFOV()/2));
  // Limit the projected vertical interval on short canvases: leave the
  // overview control above and the material card below the piece.
  const pad=MathUtils.clamp(bottom,0,.52);
  const low=pad-.73*(1-pad);
  const high=Math.min(pad+.73*(1-pad),1-2*MathUtils.clamp(top,0,.36));
  const offset=(high+low)/2,halfHeight=(high-low)/2;
  let distance=.85;
  for(const p of points){
    const v=p.clone().sub(target),z=v.dot(direction);
    const width=Math.abs(v.dot(right))/(slope*camera.aspect*.78);
    const height=Math.abs(v.dot(up)/slope+offset*z)/halfHeight;
    distance=Math.max(distance,z+Math.max(width,height,camera.near*2));
  }
  target.addScaledVector(up,-offset*distance*slope);
  return {target,position:target.clone().addScaledVector(direction,distance)};
}

// One transition per viewer, driven by its existing render loop. A pointer
// gesture immediately takes over, even halfway through a change of stock bar.
export function boardCamera(camera,controls,home,getPadding=()=>({})){
  let flight=null,points=null,previous=null;
  const stop=()=>{flight=null;points=null;};
  controls.addEventListener('start',stop);
  const pose=()=>({target:controls.target.clone(),position:camera.position.clone(),aspect:camera.aspect});
  const polar=p=>new Spherical().setFromVector3(p.position.clone().sub(p.target));
  function place(p){
    camera.position.copy(p.position);
    controls.target.copy(p.target);
    controls.update();
  }
  function move(to){
    const from=pose(),a=polar(from),b=polar(to);
    const turn=b.theta-a.theta;
    b.theta=a.theta+Math.atan2(Math.sin(turn),Math.cos(turn));
    flight={from,to,a,b,start:performance.now()};
    if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      flight=null;place(to);
    }
  }
  const fit=()=>boardPose(points,home,camera,getPadding());
  return {
    show(vertices){
      if(!vertices.length)return;
      const damping=controls.enableDamping;
      controls.enableDamping=false;controls.update();controls.enableDamping=damping;
      previous??=pose();
      points=vertices;
      move(fit());
    },
    clear(overviewPose,wholeFrame=false){
      if(!previous)return;
      stop();
      // Refit after a tablet rotation instead of restoring the landscape zoom.
      move(overviewPose&&(wholeFrame||previous.aspect!==camera.aspect)?overviewPose():previous);
      previous=null;
    },
    reset(){stop();previous=null;},
    resize(){
      if(!points)return false;
      flight=null;place(fit());return true;
    },
    update(now){
      if(!flight)return;
      const {from,to,a,b,start}=flight;
      const t=MathUtils.smoothstep(now-start,0,480);
      if(t===1){flight=null;place(to);return;}
      controls.target.lerpVectors(from.target,to.target,t);
      camera.position.setFromSphericalCoords(
        MathUtils.lerp(a.radius,b.radius,t),MathUtils.lerp(a.phi,b.phi,t),
        MathUtils.lerp(a.theta,b.theta,t)).add(controls.target);
    },
    dispose(){controls.removeEventListener('start',stop);}
  };
}
