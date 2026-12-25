import { clientEstimateMeta } from '../calculations/client-estimate.js';
import { formatNumber } from '../utils/format.js';

export default function EstimateProjectFacts({ project, calculation, formationDate }) {
  const {metrics} = calculation;
  const {customer, address} = clientEstimateMeta(project);
  const length = metres => formatNumber(metres, Number.isInteger(Math.round(metres*1000)/10) ? 2 : 3);
  const openings = metrics.floorPlans.reduce((sum,{plan})=>sum+(plan.openings?.length||0),0);
  return <>
    <dl>
      {customer && <div><dt>Заказчик</dt><dd>{customer}</dd></div>}
      {address && <div><dt>Адрес</dt><dd>{address}</dd></div>}
      <div><dt>Дата расчёта</dt><dd>{formationDate}</dd></div>
      <div><dt>Автор</dt><dd>{project.meta.author || 'ЭФТ'}</dd></div>
    </dl>
    <dl>
      <div><dt>Габариты дома</dt><dd>{length(project.plan.house.w)} × {length(project.plan.house.h)} м · {metrics.floorCount} эт.</dd></div>
      <div><dt>Периметр / проёмы на плане</dt><dd>{formatNumber(metrics.perimeter,2)} м / {openings} шт.</dd></div>
      <div><dt>Площадь этажей</dt><dd>{formatNumber(metrics.totalFloorArea)} м²</dd></div>
      {metrics.floorCount > 1 ? <div><dt>Полезная площадь / лестничный проём</dt><dd>{formatNumber(metrics.totalUsableFloorArea)} / {formatNumber(metrics.secondFloorOpeningArea)} м²</dd></div> : null}
      <div><dt>Площадь помещений</dt><dd>{formatNumber(metrics.roomArea)} м²</dd></div>
      {project.services.sipFloor && metrics.sipFloorArea!=null && <div><dt>СИП-пол</dt><dd>{formatNumber(metrics.sipFloorArea)} м²</dd></div>}
      {project.services.sipCeiling && <div><dt>СИП-потолок</dt><dd>{formatNumber(metrics.ceilingArea)} м²</dd></div>}
      <div><dt>Перегородки на плане</dt><dd>{formatNumber(metrics.firstFloorPartitionNetArea)}{metrics.floorCount > 1 && ' / '+formatNumber(metrics.secondFloorPartitionNetArea)} м²</dd></div>
      <div><dt>Основной тип перегородок</dt><dd>{project.settings.sip.partitionType==='sip'?`СИП-панели ${project.settings.sip.partitionThickness} мм`:`Деревянный каркас ${String(project.settings.sip.partitionFrameSection||'50x100').replace('x','×')} мм`}</dd></div>
      {metrics.openCeilingArea>0 && <div><dt>Второй свет</dt><dd>{formatNumber(metrics.openCeilingArea)} м²</dd></div>}
      <div><dt>Высота стен</dt><dd>{metrics.floorPlans.map(({ floor, plan }) => `${floor} эт. ${length(plan.wallHeight)} м`).join(' · ')}</dd></div>
      {project.upperFloors?.[0]?.floorType === 'attic' && metrics.floorCount > 1 ? <div><dt>Мансардный этаж</dt><dd>Наружные стены {formatNumber(project.upperFloors[0].wallHeight)} м · перегородки {formatNumber(project.upperFloors[0].partitionHeight)} м · {project.upperFloors[0].atticHorizontalCeiling ? 'горизонтальный SIP-потолок' : 'потолок по скатам'}</dd></div> : null}
      <div><dt>Наружные / внутренние стены</dt><dd>{project.plan.wallThickness * 1000} / {project.plan.partitionThickness * 1000} мм</dd></div>
    </dl>
  </>;
}
