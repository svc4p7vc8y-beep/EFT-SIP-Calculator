import {resolvePartitionPoint} from './partition-snapping.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const round=v=>Math.round(v*1000)/1000;

function deviation(p,a,b){
  const x=b.x-a.x,y=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
  return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);
}

// Simplify only the pointer trace. Existing walls never pass through the
// straightening step. Tolerance follows screen scale, with a metric cap.
function corners(trace,tolerance){
  const keep=new Set([0,trace.length-1]);
  const stack=[[0,trace.length-1]];
  while(stack.length){
    const [i,j]=stack.pop();
    let max=tolerance,cut=-1;
    for(let k=i+1;k<j;k++){
      const d=deviation(trace[k],trace[i],trace[j]);
      if(d>max){cut=k;max=d}
    }
    if(cut===-1)continue;
    if(keep.size>=65)throw Error('Слишком много поворотов. Разделите набросок на несколько штрихов.');
    keep.add(cut);stack.push([i,cut],[cut,j]);
  }
  return [...keep].sort((a,b)=>a-b).map(i=>({...trace[i]}));
}

// The straight pen depends only on the two ends, both in the preview and
// on release. Prefer a square line without jumping to a nearby off-axis node.
export function straightEnd(start,raw,targets,radius,lock=false){
  const dx=Math.abs(raw.x-start.x),dy=Math.abs(raw.y-start.y);
  if(!lock&&(!radius||Math.min(dx,dy)>Math.max(dx,dy)*.12))
    return resolvePartitionPoint(raw,targets,radius,start);
  const key=dx>=dy?'y':'x';
  const projected={...raw,[key]:start[key]};
  const end=resolvePartitionPoint(projected,targets,radius,start);
  if(Math.abs(end.point[key]-start[key])<.0005)return end;
  const aligned={...targets,nodes:targets.nodes.filter(q=>Math.abs(q[key]-start[key])<.0005)};
  const retry=resolvePartitionPoint(projected,aligned,radius,start);
  if(Math.abs(retry.point[key]-start[key])<.0005)return retry;
  return resolvePartitionPoint(projected,targets,0);
}

export function sketchWalls(trace,targets,radius,unitsPerPixel){
  const tolerance=Math.max(.012,Math.min(.18,unitsPerPixel*6));
  if(trace.length<2)throw Error('Проведите линию по плану.');
  const points=corners(trace,tolerance);
  const last=points.length-1;
  const a=resolvePartitionPoint(points[0],targets,radius);
  const b=resolvePartitionPoint(points[last],targets,radius);
  const closed=last>=3&&distance(points[0],points[last])<=Math.max(radius,tolerance);
  // Only constrain near-square strokes. Keep diagonal segments and use a
  // shared corner for consecutive legs, including the closing leg.
  const axes=points.slice(1).map((q,i)=>{
    const dx=Math.abs(q.x-points[i].x),dy=Math.abs(q.y-points[i].y);
    return dx<=dy*.22?'x':dy<=dx*.22?'y':null;
  });
  points[0]=a.point;
  points[last]=closed?{...a.point}:b.point;
  for(const [i,key] of axes.entries()){
    if(!key)continue;
    const start=points[i],end=points[i+1];
    if(i===last-1&&(closed||b.snap)){
      if(i===0&&a.snap){
        // Slide along either face, but do not move a true endpoint.
        if(b.snap.guide){
          const q=resolvePartitionPoint({...end,[key]:start[key]},targets,radius,start);
          if(q.snap?.guide)Object.assign(end,q.point);
        }else if(a.snap.guide){
          const q=resolvePartitionPoint({...start,[key]:end[key]},targets,radius,end);
          if(q.snap?.guide)Object.assign(start,q.point);
        }
      }else start[key]=end[key];
    }else end[key]=start[key];
  }
  const lines=points.slice(1).map((p,i)=>({
    x1:round(points[i].x),y1:round(points[i].y),x2:round(p.x),y2:round(p.y)
  }));
  if(lines.some(w=>Math.hypot(w.x2-w.x1,w.y2-w.y1)<.05))
    throw Error('Короткий штрих. Попробуйте провести линию длиннее или увеличить план.');
  return lines;
}
