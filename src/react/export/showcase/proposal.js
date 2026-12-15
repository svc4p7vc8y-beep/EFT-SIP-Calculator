import { panelLabelPoint } from '../../calculations/drawing-labels.js';
import { showcaseModel } from './model.js';
import { buildClientEstimate, unpricedClientLines } from '../../calculations/client-estimate.js';
import { adjustedEstimateCalculation } from '../../calculations/price-adjustments.js';
import { buildEstimateParameters } from '../../calculations/estimate-parameters.js';
import { calculateClearAreas } from '../../calculations/plan-clear-area.js';
import { houseContourPoints, roomPoints } from '../../planner/geometry.js';
import { polygonArea } from '../../../calculations/plan-metrics.js';
import { openingLineGeometry } from '../../planner/opening-drawing.js';

const xy = points => points.map(({x,y})=>[Math.round(x*1000),Math.round(y*1000)]);
const short = value => String(value??'').trim().slice(0,100);
function labelPoint(room) {
  const ring=xy(roomPoints(room));
  const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
  return panelLabelPoint({x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y,shape:[[...ring,ring[0]]]});
}

function floorData({plan,floor}) {
  const clear=calculateClearAreas(plan);
  return {
    floor, outline:xy(houseContourPoints(plan)),
    rooms:plan.rooms.filter(room=>room.include!==false).map(room=>({
      name:short(room.name)||'Помещение',
      points:xy(roomPoints(room)), label:labelPoint(room),
      area:clear.rooms[room.id]?.clearArea ?? polygonArea(roomPoints(room)),
    })),
    openings:(plan.openings||[]).filter(o=>o.include!==false).map(o=>{
      const {x1,y1,x2,y2}=openingLineGeometry(o,{x:o.x,y:o.y},o.width);
      return [o.type==='window',...xy([{x:x1,y:y1},{x:x2,y:y2}]).flat()];
    }),
    walls:(plan.walls||[]).filter(w=>[w.x1,w.y1,w.x2,w.y2].every(Number.isFinite))
      .map(w=>[w.x1,w.y1,w.x2,w.y2].map(n=>Math.round(n*1000))),
    platforms:(plan.platforms||[]).filter(p=>p.include!==false).map(p=>xy(roomPoints(p)))
  };
}

// A strictly allowlisted, read-only snapshot. Never serialize the project, price lists or raw estimate.
export function clientProposal(project, calculation, {prices=true,date=new Date(),demo=false,localPrices=false}={}) {
  if (project.plan.house.contourDefined===false) throw new Error('Сначала завершите контур дома.');
  const options=project.settings.print||{};
  const adjusted=adjustedEstimateCalculation(project,calculation);
  if (prices && unpricedClientLines(adjusted,options).length)
    throw new Error('Заполните недостающие цены или снимите флажок «Показать стоимость».');
  const estimate=buildClientEstimate(adjusted,options);
  const groups=buildEstimateParameters(project,adjusted,options);
  const metrics=calculation.metrics;
  const {w,h}=project.plan.house;
  const model=showcaseModel(project,calculation,adjusted);
  const floors=metrics.floorPlans.map(floorData);
  const sections=estimate.sections.map(section=>({
    title:short(section.title),
    ...(prices ? {cost:section.lines.reduce((sum,line)=>sum+line.qty*line.price,0)} : {}),
    items:section.lines.map(l=>[short(l.name),l.qty,short(l.unit)]),
  }));
  return {
    number:short(project.meta.projectNum), date:date.toLocaleDateString('ru-RU'), demo,
    width:w, length:h, area:metrics.totalFloorArea, roomsArea:metrics.roomArea, outdoor:metrics.platformArea,
    floors, model, sections, labor:options.includeLabor!==false,
    ...(prices ? {total:estimate.totals.total, localPrices} : {}),
    specs:groups.map(({title,rows})=>({title:short(title),rows:rows.map(([k,v])=>[short(k),String(v)])})),
  };
}

export function clientHtml(data,template,viewer,clearing='',cedar='',daylight='',atlas='',patterns='') {
  const json=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  const image=value=>/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(value) ? value : '';
  const library=patterns.replace(/^export (?=const |function )/gm,'');
  return template.replace('/*ATLAS*/',()=>image(atlas)).replace('/*PATTERNS*/',()=>library).replace('/*CLEARING*/',()=>image(clearing)).replace('/*CEDAR*/',()=>image(cedar))
    .replace('/*DAY*/',()=>image(daylight)).replace('/*VIEWER*/',()=>viewer).replace('/*DATA*/',()=>json);
}
