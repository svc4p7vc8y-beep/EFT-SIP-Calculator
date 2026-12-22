import clipping from 'polygon-clipping';
import { houseContourPoints, roomPoints } from '../planner/geometry.js';
import { clearFloorGeometry } from '../planner/wall-layout.js';
import { normalizeFoundationSlab, polygonMetrics, slabQuantities } from './foundation-slab.js';

export function normalizeInsideSlab(raw={}) {
  const s=normalizeFoundationSlab({...raw,extensionMm:0,blind:{enabled:false},structuralApproval:'not_confirmed'});
  return {
    ...s,enabled:raw.enabled===true, roomId:raw.roomId||'',
    thicknessMm:Number(raw.thicknessMm)>0?s.thicknessMm:100,
    sandThicknessMm:raw.sandThicknessMm==null?0:s.sandThicknessMm,
    stoneThicknessMm:raw.stoneThicknessMm==null?0:s.stoneThicknessMm,
    meshEnabled:raw.meshEnabled===true || (raw.meshEnabled==null && raw.enabled!==true),
    meshWorkEnabled:raw.meshWorkEnabled!==false,
    stoneDeliveryEnabled:raw.stoneDeliveryEnabled!==false,
    stoneTrips:Math.min(999,Math.max(1,Math.round(Number(raw.stoneTrips)||1))),
    meshWorkPrice:Number(raw.meshWorkPrice)>0?Number(raw.meshWorkPrice):null,
    stoneDeliveryPrice:Number(raw.stoneDeliveryPrice)>0?Number(raw.stoneDeliveryPrice):null,
    meshOverlapMm:Math.max(0,Math.min(1000,Math.round(Number(raw.meshOverlapMm??100)) || 0)),
    meshLayers:Number(raw.meshLayers)===2?2:1,
    meshCardsManual:Math.max(0,Math.floor(Number(raw.meshCardsManual)||0)),
    geotextile:raw.geotextile===true,film:raw.film===true,
  };
}

// One 2 × 3 m card at each occupied grid position. The first card covers
// its full width, subsequent cards add only the part beyond the overlap.
// Each disjoint pour is laid out separately, with no reuse of offcuts.
export function meshTakeoff(geometry,settings) {
  if(!settings.meshEnabled)return {meshCards:0,meshAutomatic:0};
  const overlap=settings.meshOverlapMm/1000;
  let perLayer=0;
  for(const polygon of geometry){
    const xs=polygon[0].map(p=>p[0]),ys=polygon[0].map(p=>p[1]);
    const x=Math.min(...xs),y=Math.min(...ys),width=Math.max(...xs)-x,height=Math.max(...ys)-y;
    const count=(length,size)=>Math.max(1,Math.ceil((length-overlap)/(size-overlap)-1e-9));
    const layout=(w,h)=>{
      const nx=count(width,w),ny=count(height,h);
      if(polygon.length===1 && polygon[0].every(([a,b])=>(a===x||a===x+width)&&(b===y||b===y+height)) && polygon[0].length===5)return nx*ny;
      if(nx*ny>50000)throw new Error('Слишком большая сетка');
      let cards=0;
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
        const left=x+i*(w-overlap)+(i?overlap:0),right=x+i*(w-overlap)+w;
        const top=y+j*(h-overlap)+(j?overlap:0),bottom=y+j*(h-overlap)+h;
        if(clipping.intersection(polygon,[[[left,top],[right,top],[right,bottom],[left,bottom]]]).length)cards++;
      }
      return cards;
    };
    perLayer+=Math.min(layout(3,2),layout(2,3));
  }
  const meshAutomatic=perLayer*settings.meshLayers;
  return {meshCards:settings.meshCardsManual||meshAutomatic,meshAutomatic};
}

function bindingFootprints(foundation) {
  const half=Number(foundation.bindingProfile?.split(/[×хx]/)[0])*foundation.bindingLayers/2000;
  if (!(half>0)) return [];
  return (foundation.bindingLines||[]).flatMap(({x1,y1,x2,y2,include})=>{
    const len=Math.hypot(x2-x1,y2-y1);
    if(!len||include===false)return [];
    const dx=(y1-y2)*half/len,dy=(x2-x1)*half/len;
    return [[[[x1+dx,y1+dy],[x2+dx,y2+dy],[x2-dx,y2-dy],[x1-dx,y1-dy]]]];
  });
}

export function calculateInsideSlab(project,foundation) {
  const settings=normalizeInsideSlab(project.settings.insideSlab);
  const inactive=message=>({settings,active:false,errors:message?[message]:[]});
  if (!settings.enabled) return inactive();
  if (!project.services.foundation) return inactive('Включите фундамент в составе расчёта.');
  if (project.services.sipFloor) return inactive('Отключите SIP-пол в составе расчёта для внутренней заливки.');
  const plan=project.plan;
  if (plan.house?.contourDefined===false) return inactive('Сначала замкните контур дома.');
  try {
    const room=(plan.rooms||[]).find(r=>r.id===settings.roomId);
    if (settings.roomId && !room) return inactive('Помещение удалено. Выберите зону заливки заново.');
    const house=houseContourPoints(plan);
    const free=clearFloorGeometry(plan,bindingFootprints(foundation));
    const geometry=room?clipping.intersection(free,[roomPoints(room).map(p=>[p.x,p.y])]):free;
    let area=0,perimeter=0;
    for(const poly of geometry) poly.forEach((ring,i)=>{
      const metrics=polygonMetrics(ring.map(([x,y])=>({x,y})));
      area+=(i?-1:1)*metrics.area;
      perimeter+=metrics.perimeter;
    });
    if (!(area>.001)) return inactive('Нет свободной площади внутри стен. Проверьте контур и обвязку.');
    const quantities=slabQuantities(settings,house,[],{area,perimeter});
    return {...quantities,...meshTakeoff(geometry,settings),geometry,zone:room?.name||'Весь первый этаж',
      geotextileAreaM2:settings.geotextile?quantities.geotextileAreaM2:0,
      filmAreaM2:settings.film?quantities.filmAreaM2:0};
  } catch {
    return inactive('Не удалось построить внутренний контур. Проверьте стены и перегородки.');
  }
}
