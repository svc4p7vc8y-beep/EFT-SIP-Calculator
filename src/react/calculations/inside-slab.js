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
    geotextile:raw.geotextile===true,film:raw.film===true,
  };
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
    return {...quantities,geometry,zone:room?.name||'Весь первый этаж',
      geotextileAreaM2:settings.geotextile?quantities.geotextileAreaM2:0,
      filmAreaM2:settings.film?quantities.filmAreaM2:0};
  } catch {
    return inactive('Не удалось построить внутренний контур. Проверьте стены и перегородки.');
  }
}
