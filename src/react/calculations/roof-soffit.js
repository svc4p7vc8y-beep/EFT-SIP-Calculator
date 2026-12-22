import clipping from 'polygon-clipping';
import {roofWorld,roofLocal} from './roof-project.js';
import {roofCoverExtension} from './roof-lath-overhang.js';
import {mainRoofModel} from './shared-roof-supports.js';
import {houseContourPoints} from '../planner/geometry.js';

const mm=n=>Math.round(n*1000)/1000;
const plan=points=>points.map(({x,y})=>[mm(x*1000),mm(y*1000)]);
const area=shape=>shape.reduce((sum,poly)=>sum+poly.reduce((s,ring,i)=>s+(i?-1:1)*Math.abs(
  ring.reduce((a,[x,y],j)=>{const [u,v]=ring[(j+1)%ring.length];return a+x*v-y*u;},0)
)/2,0),0)/1e6;
const perimeter=shape=>shape.flat().reduce((s,ring)=>s+ring.slice(1).reduce((a,[x,y],i)=>
  a+Math.hypot(x-ring[i][0],y-ring[i][1]),0),0)/1000;

// From each exposed rake inward to the nearest parallel wall / terrace beam.
// Always stop at the shared roof footprint, even if the wall steps back.
function rakeBand(a,b,base,centre){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(length<.01)return null;
  const sign=dx*(centre[1]-a[1])-dy*(centre[0]-a[0])<0?-1:1;
  const nx=-sign*dy/length,ny=sign*dx/length;
  const distance=([x,y])=>(x-a[0])*nx+(y-a[1])*ny;
  const along=([x,y])=>((x-a[0])*dx+(y-a[1])*dy)/length;
  let width=Infinity;
  base.forEach((p,i)=>{
    const q=base[(i+1)%base.length],d=distance(p);
    if(Math.abs(d-distance(q))>.01||d<-.01)return;
    if(Math.min(along(p),along(q))>=length-.01||Math.max(along(p),along(q))<=.01)return;
    width=Math.min(width,d);
  });
  if(!Number.isFinite(width)||width<.01)return null;
  const inward=([x,y])=>[mm(x+width*nx),mm(y+width*ny)];
  return [[a,b,inward(b),inward(a)]];
}

function onSlope(face,cut){
  const [nx,ny,nz]=face.normal,[x0,y0,z0]=face.origin;
  const lift=([x,y])=>[x,y,z0-((x-x0)*nx+(y-y0)*ny)/nz];
  const shape=cut.map(poly=>poly.map(ring=>ring.map(pt=>roofLocal(face,lift(pt)))));
  return {shape,lift};
}

// Only exposed edges and wall junctions get trim. A boundary crossing a
// valley can be split into several segments with different slopes.
function trimRise(cut,outline,lift){
  let extra=0;
  for(const ring of cut.flat())for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dy=b[1]-a[1],run=Math.hypot(dx,dy);
    if(run<.001)continue;
    const gain=Math.hypot(run,lift(b)[2]-lift(a)[2])/run-1;
    if(gain<1e-9)continue;
    const off=([x,y])=>Math.abs(dx*(y-a[1])-dy*(x-a[0]))/run;
    const along=([x,y])=>((x-a[0])*dx+(y-a[1])*dy)/run;
    for(const border of outline)for(let k=1;k<border.length;k++){
      const p=border[k-1],q=border[k];
      if(off(p)>.001||off(q)>.001)continue;
      const lo=Math.max(0,Math.min(along(p),along(q))),hi=Math.min(run,Math.max(along(p),along(q)));
      extra+=Math.max(0,hi-lo)*gain;
    }
  }
  return extra/1000;
}

export function soffitLayout(model,faces,base,house,includeTerraces,alongRafters=false){
  const slopes=faces.filter(f=>f.group==='main'&&f.polygon.length>=3);
  if(!slopes.length||base.length<3||house.length<3)return null;
  const projections=slopes.map(f=>[f.polygon.map(pt=>roofWorld(f,pt).slice(0,2).map(mm))]);
  const cover=clipping.union(...projections);
  const outside=clipping.difference(cover,[house]);
  const overhang=clipping.difference(outside,[base]);
  const projection=includeTerraces?outside:overhang;
  let level=projection,trim=perimeter(projection);
  const terraces=mm(area(outside)-area(overhang));
  const sloped=includeTerraces && terraces>0 && alongRafters;
  const rakes=[];
  for(const [i,f] of slopes.entries()){
    if(!level.length||Math.abs(f.normal[2])<.001)continue;
    if(sloped){
      // Continue each rafter plane across the eave to avoid a step at the
      // terrace edge. Subtract each installed piece before the next face.
      const cut=clipping.intersection(level,projections[i]);
      if(area(cut)<1e-8)continue;
      const {shape,lift}=onSlope(f,cut);
      rakes.push({faceId:f.id,shape});
      trim+=trimRise(cut,projection.flat(),lift);
      level=clipping.difference(level,cut);
      continue;
    }
    const ring=projections[i][0];
    const centre=[0,1].map(k=>ring.reduce((s,p)=>s+p[k],0)/ring.length);
    for(const edge of model.edges||[]){
      if(edge.kind!=='verge'||!edge.faces.includes(f.id))continue;
      // The batten-only extension moves the outer edge but keeps its direction.
      const nearest=p=>ring.reduce((a,b)=>Math.hypot(p[0]-a[0],p[1]-a[1])<Math.hypot(p[0]-b[0],p[1]-b[1])?a:b);
      const a=f.lathOverhang?nearest(edge.a):edge.a.slice(0,2).map(mm);
      const b=f.lathOverhang?nearest(edge.b):edge.b.slice(0,2).map(mm);
      const band=rakeBand(a,b,base,centre);
      if(!band)continue;
      const cut=clipping.intersection(level,overhang,projections[i],band);
      if(area(cut)<1e-8)continue;
      level=clipping.difference(level,cut);
      const {shape,lift}=onSlope(f,cut);
      rakes.push({faceId:f.id,shape});
      const run=Math.hypot(a[0]-b[0],a[1]-b[1]);
      trim+=(Math.hypot(run,lift(a)[2]-lift(b)[2])-run)/1000;
    }
  }
  const total=area(level)+rakes.reduce((s,r)=>s+area(r.shape),0);
  return {level,rakes,area:mm(total),trim:mm(trim),projection:mm(area(projection)),
    sloped,terraces,overhang:mm(area(overhang))};
}

export function projectSoffit(project,metrics,roof){
  if(!roof.geometry||!metrics.floorPlans?.length||!roof.footprint?.points?.length)return null;
  const model=mainRoofModel(project,roof,metrics);
  const faces=roofCoverExtension(model,project.settings.roof,roof.ridgeAxis).faces;
  return soffitLayout(model,faces,plan(roof.footprint.points),plan(houseContourPoints(metrics.floorPlans.at(-1).plan)),
    project.settings.external.soffitTerraces!==false,
    !!roof.footprint.included?.length && project.settings.external.soffitAlongRafters!==false);
}
