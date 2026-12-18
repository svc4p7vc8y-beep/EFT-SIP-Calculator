import clipping from 'polygon-clipping';
import { productionLevels } from './production-levels.js';
import { PLATFORM_FRAME_BOARD_DEPTH_MM } from './platform-deck-frame.js';
import { railingLayout } from './platform-railings.js';

function outline({house}) {
  const points = house.points?.length >= 3 ? house.points :
    [{x:0,y:0},{x:house.w,y:0},{x:house.w,y:house.h},{x:0,y:house.h}];
  return points.map(p => [Math.round(p.x*1000), Math.round(p.y*1000)]);
}

// Work in mm. A ground platform can reach the wall axis. The upper deck
// stops at the outside face, leaving doors and both storeys untouched.
export function balconyFootprint(project, p) {
  const upper = project.upperFloors?.[0];
  if (!upper || Number(project.meta.floors)<2 || p.kind!=='terrace') return null;
  const walls = [outline(project.plan),outline(upper)];
  const x = Math.round(p.x*1000), y = Math.round(p.y*1000);
  const x2 = Math.round((p.x+p.w)*1000), y2 = Math.round((p.y+p.h)*1000);
  if (![x,y,x2,y2].every(Number.isFinite) || x2<=x || y2<=y) return null;
  const free = clipping.difference([[[x,y],[x2,y],[x2,y2],[x,y2]]], ...walls.map(w=>[w]));
  if (free.length!==1 || free[0].length!==1) return null;
  const ring=free[0][0], xs=ring.map(q=>q[0]), ys=ring.map(q=>q[1]);
  const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
  if (r-l<400 || b-t<400 || ring.some(([u,v])=>![l,r].includes(u)||![t,b].includes(v))) return null;
  const corners=[[l,t],[r,t],[r,b],[l,b]];
  // Never run a railing across a wall or a balcony entrance.
  const open=corners.map((a,i)=>{
    const d=corners[(i+1)%4], k=i%2;
    return !walls.some(w=>w.some((u,j)=>{
      const v=w[(j+1)%w.length];
      return Math.abs(u[1-k]-a[1-k])<=1 && Math.abs(v[1-k]-a[1-k])<=1 &&
        Math.min(Math.max(u[k],v[k]),Math.max(a[k],d[k]))-Math.max(Math.min(u[k],v[k]),Math.min(a[k],d[k]))>1;
    }));
  });
  if (open.every(Boolean) || !open.some(Boolean)) return null;
  return {x:l/1000,y:t/1000,w:(r-l)/1000,h:(b-t)/1000,open};
}

export function terraceBalconies(project,roof={}) {
  if (!project.services.terrace || Number(project.meta.floors)<2 || !project.upperFloors?.[0]) return [];
  const deckHeightMm=productionLevels(project,2).bases[1];
  const thickness=project.settings.terrace.deckBoard==='28x145'?28:45;
  return project.plan.platforms.flatMap((p,index)=>{
    if (!p.balconyEnabled || p.include===false) return [];
    const rect=balconyFootprint(project,p);
    if (!rect) return [];
    const {x,y,w,h,open}=rect;
    const result=roof.terraceRoofs?.find(e=>e.platform.id===p.id)?.result;
    const section=result?.postSection || (p.roof?.postSection && p.roof.postSection!=='auto'
      ? p.roof.postSection : Number(project.settings.sip.wallThickness)<=124?'100x100':'150x100');
    const profile=section.replace('x','×'),[dx,dy]=profile.split('×').map(n=>Number(n)/2000);
    const points=[[dx,dy],[w-dx,dy],[w-dx,h-dy],[dx,h-dy]];
    const id='balcony-'+p.id;
    const railings=points.flatMap((a,i)=>open[i]?[{id:'edge-'+i,a,b:points[(i+1)%4]}]:[]);
    const top=deckHeightMm-thickness-PLATFORM_FRAME_BOARD_DEPTH_MM;
    const bottom=Number(p.postBaseZMm??p.deckHeightMm)||0;
    const supports=result?.supportLayout?.posts||[];
    const posts=points.flatMap(([u,v],i)=>{
      if (!open[i] || !open[(i+3)%4] || bottom>=top) return [];
      const X=Math.round((x+u)*1000),Y=Math.round((y+v)*1000);
      if (supports.some(q=>Math.hypot(q.a[0]-X,q.a[1]-Y)<100 && q.b[2]>=top)) return [];
      return [{id:'platform:'+id+':post:'+i,platformId:p.id,profile,layer:'platforms',anchorMode:p.postAnchorMode||'auto',
        a:[X,Y,bottom],b:[X,Y,top],name:'Наружная стойка балкона',structuralStatus:'unverified'}];
    });
    const balcony={...rect,id,parentPlatformId:p.id,name:'Балкон '+(index+1),kind:'balcony',
      deckHeightMm,joistSpacingMm:p.joistSpacingMm,steps:0,deckEnabled:true,joistsEnabled:true,
      foundation:{mode:'none'},binding:{mode:'none'},roof:{mode:'none'},posts,railings,
      railingSettings:{...p.railingSettings,postProfile:profile,heightMm:p.balconyRailHeightMm??p.railingSettings?.heightMm??950}};
    balcony.railing=railingLayout(balcony,[],profile);
    if (bottom>=top) balcony.railing.issues.push('Низ стойки балкона выше рамы. Проверьте отметку основания.');
    return [balcony];
  });
}
