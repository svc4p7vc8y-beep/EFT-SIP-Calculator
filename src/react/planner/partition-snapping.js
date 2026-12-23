import {houseInnerCorners, houseContourPoints} from './geometry.js';

const mm = n => Math.round(n*1000)/1000;
const point = p => ({x:mm(p.x), y:mm(p.y)});
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const cross = (a,b) => a.x*b.y-a.y*b.x;
const difference = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
const dot = (a,b) => a.x*b.x+a.y*b.y;
const along = (a,u,t) => ({x:a.x+t*u.x,y:a.y+t*u.y});
const clamp = (v,lo,hi) => Math.max(lo,Math.min(v,hi));
const eps = .001;

function segment(a,b,label,wall) {
  const size=distance(a,b);
  if(size<eps || !Number.isFinite(size))return null;
  return {a,b,label,wall,size,u:{x:(b.x-a.x)/size,y:(b.y-a.y)/size}};
}
function crossing(a,b) {
  const det=cross(a.u,b.u);
  if(Math.abs(det)<1e-7)return null;
  const offset=difference(b.a,a.a);
  const t=cross(offset,b.u)/det, v=cross(offset,a.u)/det;
  if(t < -eps || t > a.size+eps || v < -eps || v > b.size+eps)return null;
  return along(a.a,a.u,t);
}
function closest(s,p){
  return along(s.a,s.u,clamp(dot(difference(p,s.a),s.u),0,s.size));
}

// Build once per draft/layer change. Hidden reference layers cannot attract a
// pointer, and finite segments never create phantom nodes on their extensions.
export function partitionTargets(plan,refs={}){
  const inner=houseInnerCorners(plan);
  const ring=inner.length>=3 ? inner : houseContourPoints(plan);
  const segments=ring.map((a,i)=>segment(a,ring[(i+1)%ring.length],'Грань стены'));
  const faces=new Set(segments);
  const append=(lines,label,physical=false)=>{
    for(const w of lines||[]){
      if(w.include===false)continue;
      segments.push(segment({x:w.x1,y:w.y1},{x:w.x2,y:w.y2},label,physical?w:null));
    }
  };
  append(plan.walls,'Перегородка',true);
  append(refs.purlins,'Прогон');
  append(refs.base,'Обвязка');
  append(refs.rafters,'Стропило');
  const lines=segments.filter(Boolean);
  const nodes=new Map();
  const add=(p,label,priority)=>{
    const key=Math.round(p.x*1000)+':'+Math.round(p.y*1000);
    if(!nodes.has(key)||nodes.get(key).priority<priority)nodes.set(key,{...point(p),label,priority});
  };
  for(const [i,s] of lines.entries()){
    for(const p of [s.a,s.b])add(p,s.wall?'Конец перегородки':s.label,1);
    for(let j=0;j<i;j++){
      const other=lines[j];
      const p=crossing(s,other);
      if(p)add(p,s.wall||other.wall?'Узел перегородки':'Пересечение',2);
    }
  }
  for(const p of refs.nodes||[])add(p,'Т-узел прогона',3);
  for(const p of refs.piles||[])add(p,'Свая',4);
  return {lines,faces,nodes:[...nodes.values()],width:plan.house.w,height:plan.house.h};
}

// A true node wins over projecting onto an adjacent edge. For a nearly
// orthogonal stroke intersect the locked direction with the actual edge,
// instead of changing one coordinate of an already snapped diagonal point.
export function resolvePartitionPoint(raw,targets,radius,origin=null,grip=null) {
  const {width,height,lines,nodes}=targets;
  const inside=p=>p.x>=-eps&&p.y>=-eps&&p.x<=width+eps&&p.y<=height+eps;
  const finish=(p,label='',guide=null)=>{
    const q=point({x:clamp(p.x,0,width),y:clamp(p.y,0,height)});
    return {point:q,snap:label?{point:q,label,guide}:null};
  };
  if(radius<=0)return finish(raw);
  let nearest=null,limit=radius;
  for(const n of nodes){
    const d=distance(raw,n);
    if(d>limit||!inside(n)||origin&&distance(origin,n)<.05||grip&&distance(grip,n)<eps)continue;
    nearest=n;limit=d;
  }
  if(nearest)return finish(nearest,nearest.label);
  let axis=null;
  if(origin){
    const dx=Math.abs(raw.x-origin.x),dy=Math.abs(raw.y-origin.y);
    const tolerance=Math.min(radius,Math.max(dx,dy)*.12);
    if(Math.min(dx,dy)<tolerance){
      const u=dx>dy?{x:1,y:0}:{x:0,y:1};
      const span=width+height;
      axis=segment(along(origin,u,-span),along(origin,u,span),dx>dy?'Горизонталь':'Вертикаль');
    }
  }
  let best=null;
  for(const s of lines){
    if(grip && s.wall?.id===grip.wallId)continue;
    const hit=axis&&crossing(axis,s);
    const q=hit&&distance(raw,hit)<=radius?hit:closest(s,raw);
    const d=distance(q,raw);
    if(d>limit||!inside(q)||origin&&distance(origin,q)<.05)continue;
    best={q,line:s};limit=d;
  }
  if(best)return finish(best.q,best.line.label,best.line);
  if(axis)return finish(closest(axis,raw),axis.label);
  return finish(raw);
}

// Show handles only on real, unconnected ends of the selected section,
// never on a door jamb or on a temporary split at an intersection.
export function freePartitionEnds(section,targets) {
  const handles=[];
  if(!section)return handles;
  for(const index of [1,2]){
    const p={x:section.host['x'+index],y:section.host['y'+index]};
    if(distance(p,{x:section.line['x'+index],y:section.line['y'+index]})>=eps)continue;
    const attached=targets.lines.some(s=>(targets.faces.has(s)||s.wall&&s.wall!==section.host)&&distance(p,closest(s,p))<eps);
    if(!attached)handles.push({...p,index});
  }
  return handles;
}

// Move only along the normal. Snap to finite overlapping reference axes,
// free ends, intersections and supports without changing the selected span.
export function partitionDrag(first,from,to,targets,radius,selected=[first]){
  const u={x:first.ux,y:first.uy},normal={x:-u.y,y:u.x};
  const shift=dot(difference(to,from),normal);
  const free={first,mm:Math.round(shift*100)*10,snap:null};
  if(radius<=0)return free;
  let best=null,limit=radius;
  for(const s of selected){
    if(Math.abs(first.ux*s.ux+first.uy*s.uy)<.999999)continue;
    const a={x:s.line.x1,y:s.line.y1};
    const end=dot(difference({x:s.line.x2,y:s.line.y2},a),u);
    const lo=Math.min(0,end),hi=Math.max(0,end);
    const consider=(p,label,guide)=>{
      const offset=difference(p,a);
      const t=dot(offset,u),delta=dot(offset,normal),d=Math.abs(delta-shift);
      if(d>limit||t<lo-eps||t>hi+eps||Math.abs(delta)<eps)return;
      if(best&&Math.abs(d-limit)<1e-6&&distance(best.snap.point,to)<=distance(p,to))return;
      best={first,mm:Math.round(1000*delta),snap:{point:point(p),label,guide}};
      limit=d;
    };
    for(const line of targets.lines){
      if(line.wall||Math.abs(cross(u,line.u))>.00001||targets.faces.has(line))continue;
      const t1=dot(difference(line.a,a),u),t2=dot(difference(line.b,a),u);
      const left=Math.max(lo,Math.min(t1,t2)),right=Math.min(hi,Math.max(t1,t2));
      if(right-left<=eps)continue;
      const q=along(a,u,clamp(dot(difference(to,a),u),left,right));
      consider(closest(line,q),line.label,line);
    }
    for(const n of targets.nodes)consider(n,n.label,null);
  }
  return best||free;
}
