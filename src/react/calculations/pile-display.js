import {screwPileKit} from '../data/foundation-kits.js';

// Preview dimensions in mm. Never feed an assumed grade or head size into
// the fabrication drawings, quantity takeoff or engineering checks.
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;
const rectangle=(w,d)=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
const circle=w=>Array.from({length:20},(_,i)=>[w/2*Math.cos(i*Math.PI/10),w/2*Math.sin(i*Math.PI/10)]);

export function pileDisplay(supports,project,view){
  const settings=project.settings.piles;
  const concrete=settings.pileType==='reinforcedConcrete';
  if(view==='document'||(!concrete&&settings.pileType!=='screw'))
    return supports.filter(p=>p.known).map(p=>({...p,timber:true}));
  const saved=project.documentation?.building?.foundation||{};
  const [diameter,nominal]=(screwPileKit(settings.screwPileVariant)?.value||'108-2500').split('-').map(Number);
  const width=positive(saved.widthMm)||(concrete?150:diameter);
  const depth=concrete?(positive(saved.depthMm)||width):width;
  const exposure=Math.max(10,positive(settings.pileExposureMm)||300);
  const headSize=Math.max(200,width,depth);
  return supports.flatMap(support=>{
    const [x,y,top]=support.axis;
    const manual=saved.bottomMm;
    const total=manual!==''&&manual!=null&&Number.isFinite(Number(manual))?top-Number(manual):(concrete?3000:nominal);
    if(!(total>0))return [];
    const cap=Math.min(8,total/4);
    // Clip only the plan preview. Keep shaft.length at the full design length.
    const shown=view==='plan'?Math.min(600,total):view==='client'?Math.min(exposure,total):total;
    const bottom=top-shown;
    const base={...support,referenceOnly:true,estimateIds:['foundation:piles'],pileDisplay:true};
    const part=(name,materialKey,shape,z1,z2)=>({
      ...base,name,visualName:name,materialKey,shape:[shape],thickness:z2-z1,
      placement:{...support.placement,origin:[x,y,(z1+z2)/2]}
    });
    const name=concrete?'Железобетонная свая':'Винтовая свая';
    const shaft=part(name,concrete?'concrete':'steel',concrete?rectangle(width,depth):circle(width),bottom,top-cap);
    shaft.length=total;
    if(!concrete&&(view==='working'||view==='plan')&&shown>500)shaft.flightDiameter=width;
    const plate=part('Оголовок сваи · схема','steel',rectangle(headSize,headSize),top-cap,top);
    plate.id=support.id+':cap';
    return [shaft,plate];
  });
}
