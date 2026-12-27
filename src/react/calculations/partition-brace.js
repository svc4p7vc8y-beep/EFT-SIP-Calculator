import clipping from 'polygon-clipping';
import {singleBevelBrace} from './partition-geometry.js';

// One brace per eligible run. Preserve the original corner choice whenever
// possible. Only automatic layout may relocate its ends to a clear bay.
export function partitionBrace(surface,settings,members,studTop,top){
  const t=Number(surface.frameProfile.split(/[×xх]/)[0]),W=surface.width;
  const profile=settings.partitionBraceProfile||'25×150';
  const [depth,faceWidth]=profile.split(/[×xх]/).map(Number);
  const stock=Number(settings.stockLengthMm)||6000,allowance=Number(settings.endAllowanceMm||0);
  const holes=surface.openings||[];
  const obstacles=holes.map(o=>{
    const x=o.x,y=Number(o.sill),right=x+o.width,high=y+o.height;
    return [[[x,y],[right,y],[right,high],[x,high],[x,y]]];
  });
  const manual=['left-right','right-left'].includes(settings.partitionBraceDirection);
  const preferred=manual?(settings.partitionBraceDirection==='left-right'?'left':'right'):
    surface.endExterior&&!surface.startExterior?'right':'left';
  const sides=manual||!!surface.startExterior!==!!surface.endExterior?[preferred]:['left','right'];

  function fit(side,left,right,local){
    const forward=side==='left',low=t,high=studTop(forward?left+t/2:right-t/2);
    const span=right-left-t;
    if(high<=low||span<=faceWidth)return null;
    const proposal=singleBevelBrace(side,forward?span:0,faceWidth,span,low,high);
    if(!proposal)return null;
    const {a,b,outline}=proposal;
    for(const p of [a,b,...outline])p[0]+=left+(forward?0:t);
    if(outline.some(([x,y])=>y>top(x)+.001))return null;
    if(obstacles.some(box=>clipping.intersection([[...outline,outline[0]]],box).length))return null;
    const dx=b[0]-a[0],dy=b[1]-a[1],axis=Math.hypot(dx,dy);
    const projected=outline.map(([x,y])=>((x-a[0])*dx+(y-a[1])*dy)/axis);
    const length=Math.ceil(Math.max(...projected)-Math.min(...projected));
    const cutLength=length+2*allowance;
    const angleDeg=Math.round(Math.atan2(-dy,Math.abs(dx))*1800/Math.PI)/10;
    const place=local?'Простенок '+Math.round(left)+'–'+Math.round(right)+' мм от начала стены':'Крайние стойки';
    return {a,b,profile,faceWidth,outline,length,cutLength,angleDeg,role:'brace',reinforcement:true,
      ...(local?{autoBay:[left,right]}:{}),
      normalSide:settings.partitionNotchFace==='back'?-1:1,
      notchDepthMm:settings.partitionBraceNotchDepthMm==null||settings.partitionBraceNotchDepthMm===''?depth:settings.partitionBraceNotchDepthMm,
      processing:`Укосина ${profile}. ${place}. Сверху ${forward?'слева направо':'справа налево'} до внутренней грани стойки. Один плоский срез на каждом торце ${angleDeg}°. Угол, врезки и крепёж проверить по рабочему узлу.`};
  }
  let oversize=null;
  for(const side of sides){
    const original=fit(side,0,W,false);
    if(!original)continue;
    if(manual||!holes.length||original.cutLength<=stock)return original;
    oversize??=original;
  }
  if(manual||!holes.length)return null;

  // Both ends must belong to full-height posts in the same uninterrupted
  // section. No short studs above doors, no joins, no trimming the aperture.
  const studs=members.filter(m=>m.material==='Стойка перегородки'&&m.a[1]===t)
    .map(m=>m.a[0]).sort((a,b)=>a-b);
  let best=null,score=Infinity;
  for(let i=0;i<studs.length-1;i++){
    const left=studs[i]-t/2;
    for(let j=i+1;j<studs.length;j++){
      const right=studs[j]+t/2;
      if(right-left-t>stock||holes.some(o=>o.x<right-.001&&o.x+o.width>left+.001))break;
      // A horizontal bevel cannot be assumed to seat on a sloping top plate.
      if(surface.topProfile&&[left,...surface.topProfile.map(p=>p[0]),right]
        .some(x=>x>=left&&x<=right&&Math.abs(top(x)-top(left))>.001))continue;
      const side=right===W&&left>0?'right':left===0&&right<W?'left':preferred;
      const candidate=fit(side,left,right,true);
      if(!candidate||candidate.cutLength>stock)continue;
      // Geometric preference for comparable horizontal and vertical runs.
      // This ranks drawings only, it never certifies a connection.
      const delta=Math.abs(45-candidate.angleDeg);
      if(delta<score){best=candidate;score=delta;}
    }
  }
  return best||oversize;
}
