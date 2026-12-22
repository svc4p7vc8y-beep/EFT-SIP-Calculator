import {houseContourPoints} from './geometry.js';
const mm=n=>Math.round(n*1000)/1000;
const close=(a,b)=>a&&b&&Math.hypot(a.x-b.x,a.y-b.y)<.001;
export const corners=t=>[{x:t.x,y:t.y},{x:t.x+t.w,y:t.y},{x:t.x+t.w,y:t.y+t.h},{x:t.x,y:t.y+t.h}];
export function platformLinks(t,outline) {
  return corners(t).map((p,i)=>{
    const stored=t.cornerLinks?.[i];
    if(stored)return {...stored};
    // Legacy files only recorded coordinates. Never infer a pile link from
    // terrace-generated piles, which follow the platform themselves.
    const index=outline.findIndex(q=>close(q,p));
    return index<0?{kind:'free'}:{kind:'house',index};
  });
}
export function attachCorner(t,outline,index,link) {
  t.cornerLinks=platformLinks(t,outline);
  t.cornerLinks[index]=link;
}
// Rectangular platforms have four independent edges. A link drives the two
// edges meeting at that corner, leaving the opposite edges in place.
function fitted(t,links,moves){
  const values=[t.x,t.y,t.x+t.w,t.y+t.h],set=new Map();
  moves.forEach(({dx,dy},i)=>{
    for(const [edge,d] of [[i===0||i===3?0:2,dx],[i<2?1:3,dy]]){
      if(Math.abs(d)<.0005)continue;
      if(set.has(edge)&&Math.abs(set.get(edge)-d)>.0005)throw Error('Привязки одной стороны площадки требуют разных сдвигов.');
      set.set(edge,d);
    }
  });
  const [x,y,x2,y2]=values.map((n,i)=>mm(n+(set.get(i)||0)));
  const w=mm(x2-x),h=mm(y2-y);
  if(w<Math.min(.5,t.w)||h<Math.min(.5,t.h))throw Error('Площадка станет уже 500 мм. Проверьте привязки углов.');
  const result={...t,x,y,x2,y2,w,h,cornerLinks:links};
  for(const [i,p] of corners(result).entries()){
    const origin=corners(t)[i],m=moves[i];
    if(links[i].kind!=='free'&&!close(p,{x:origin.x+m.dx,y:origin.y+m.dy}))
      throw Error('Углы площадки закреплены за разными опорами. Освободите один из углов.');
  }
  if(t.railings?.length)result.railings=t.railings.map(r=>{
    const point=([a,b])=>[mm(a*w/t.w),mm(b*h/t.h)];
    return {...r,a:point(r.a),b:point(r.b)};
  });
  return result;
}
export function followPlatformLinks(plan,oldOutline,newOutline,pileMoves=[]){
  const platforms=(plan.platforms||[]).map(t=>{
    const links=platformLinks(t,oldOutline);
    const moves=links.map(link=>{
      if(link.kind==='house'){
        const a=oldOutline[link.index],b=newOutline[link.index];
        if(a&&b)return {dx:b.x-a.x,dy:b.y-a.y};
      }else if(link.kind==='pile'){
        const change=pileMoves.find(m=>close(m.from,link));
        if(change){
          Object.assign(link,{x:mm(change.to.x),y:mm(change.to.y)});
          return {dx:change.to.x-change.from.x,dy:change.to.y-change.from.y};
        }
      }
      return {dx:0,dy:0};
    });
    if(moves.some(m=>Math.hypot(m.dx,m.dy)>.0005))return fitted(t,links,moves);
    // A house corner arriving at a previously free platform must not snap
    // it on the next drag or on reopening the project.
    if(platformLinks(t,newOutline).some((v,i)=>v.kind!==links[i].kind))return {...t,cornerLinks:links};
    return t;
  });
  plan.platforms=platforms;
}
export function followPiles(plan,moves){
  if(!plan.platforms?.some(t=>t.cornerLinks?.some(l=>l?.kind==='pile')))return true;
  const outline=houseContourPoints(plan);
  try{followPlatformLinks(plan,outline,outline,moves);return true}catch{return false}
}
// A direct drag of the platform deliberately changes its old connection.
export function relinkMovedCorners(plan,t,previous) {
  const ring=houseContourPoints(plan),old=corners(previous);
  const links=platformLinks(previous,ring);
  const inferred=platformLinks({...t,cornerLinks:undefined},ring);
  t.cornerLinks=corners(t).map((p,i)=>close(p,old[i])?links[i]:inferred[i]);
  t.x2=mm(t.x+t.w);t.y2=mm(t.y+t.h);
}
