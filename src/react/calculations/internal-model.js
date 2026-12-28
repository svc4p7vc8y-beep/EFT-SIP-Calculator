import { polygonArea } from '../../calculations/plan-metrics.js';
import { hasHorizontalCeiling, partitionHeight } from '../../calculations/floor-height.js';
import { isInteriorDoor } from './opening-types.js';
import { saunaLines } from './sauna-model.js';
import { roomDrainLines } from './room-drain.js';
import { showerCabinLines } from './shower-cabin.js';

const n = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const round = (value, digits = 2) => Math.round(n(value) * 10 ** digits) / 10 ** digits;
const roomPoints = room => Array.isArray(room?.points) && room.points.length >= 3 ? room.points : [
  {x:n(room?.x),y:n(room?.y)}, {x:n(room?.x)+n(room?.w),y:n(room?.y)},
  {x:n(room?.x)+n(room?.w),y:n(room?.y)+n(room?.h)}, {x:n(room?.x),y:n(room?.y)+n(room?.h)},
];
const perimeter = points => points.reduce((sum,p,index)=>{const q=points[(index+1)%points.length];return sum+Math.hypot(q.x-p.x,q.y-p.y);},0);
const ceil = value => Math.ceil(Math.max(0, n(value)));

export const DEFAULT_INTERNAL = Object.freeze({
  assemblyVersion: 1,
  mode: 'rooms',
  reserve: 1.1,
  battenStep: 0.6,
  paintConsumption: 0.12,
  tileGlueConsumption: 4,
  waterproofConsumption: 1.5,
  drywallProfileRate: 2.4,
  includePreparation: true,
  includeThresholds: true,
  includeSlopes: true,
  includeInteriorDoorSlopes: false,
  slopeDepth: 0.2,
  stretchMinimumArea: 5,
  roomFinishes: {},
  measuredRoomsOnly: false,
  fullPartitionInsulation: true,
  insulationBoardLength: 1000,
  insulationBoardWidth: 600,
  wallArea: 300,
  ceilingArea: 72,
  laminateArea: 75,
  tileArea: 30,
  doors: 5,
});

export function inferInternalPreset(name='') {
  const value=String(name).toLocaleLowerCase('ru');
  const wet=/(сануз|ванн|душ|прачеч)/u.test(value);
  const utility=/(котель|бойлер|технич)/u.test(value);
  const hall=/(прихож|тамбур|коридор|холл)/u.test(value);
  return {
    enabled: true,
    floorFinish: wet || utility || hall ? 'tile' : 'laminate',
    floorSubstrate: wet || utility ? 'gvl20' : 'osb12',
    heatedFloor: false,
    skirting: !wet,
    wallsFinish: wet ? 'drywall' : 'timber',
    wallFrame: wet ? 'metal' : 'direct',
    wallInsulation: false,
    wallVaporBarrier: false,
    drywallType: wet ? 'moisture' : 'standard',
    drywallLayers: 1,
    wallFinal: wet ? 'tile' : 'none',
    wallPaintCoats: 0,
    timberPaintCoats: 0,
    wetZone: wet,
    waterproofFloor: wet,
    waterproofWallShare: wet ? 0.35 : 0,
    ceilingFinish: wet ? 'stretch' : 'stretch',
    ceilingFrame: 'wood25',
    ceilingPaintCoats: 0,
    ceilingVaporBarrier: false,
    stretchType: 'pvc',
    stretchLights: 0,
    stretchPipes: 0,
    curtainNicheLength: 0,
    wallArea: null,
    floorArea: null,
    ceilingArea: null,
  };
}

export const wallInsulationMm = frame => frame==='wood50'?50:25;

export function doorThresholdLines(settings,doors) {
  if(!doors||settings.includeThresholds===false)return [];
  return [
    {catalogId:'MAT-217',key:'doors-threshold',qty:doors,group:'Межкомнатные двери',description:'Порог алюминиевый'},
    {catalogId:'LAB-120',key:'doors-threshold-work',qty:doors,group:'Межкомнатные двери',description:'Монтаж порогов'},
  ];
}

export function normalizeInternal(value={}) {
  const source=value && typeof value==='object'?value:{};
  return {...DEFAULT_INTERNAL,...source,roomFinishes:source.roomFinishes&&typeof source.roomFinishes==='object'?source.roomFinishes:{}};
}

export function internalRoomKey(floor, roomId) { return `${floor}:${roomId}`; }

export function interiorOpeningSlopeLengths(project) {
  const floorCount=Math.max(1,Math.min(2,n(project.meta?.floors,1)));
  const plans=[project.plan,...(project.upperFloors||[]).slice(0,floorCount-1)];
  const lengths=plans.flatMap(plan=>plan.openings||[]).reduce((lengths,opening)=>{
    if(opening.include===false||opening.includeInEstimate===false)return lengths;
    const length=Math.max(0,n(opening.width))+2*Math.max(0,n(opening.height));
    if(opening.type==='window'&&opening.outer!==false)lengths.windows+=length;
    else if(isInteriorDoor(opening))lengths.interiorDoors+=length;
    else if(opening.type==='door'&&opening.doorType!=='garage'&&(opening.doorType==='entrance'||opening.outer!==false))lengths.entranceDoors+=length;
    return lengths;
  },{windows:0,entranceDoors:0,interiorDoors:0});
  return Object.fromEntries(Object.entries(lengths).map(([key,value])=>[key,round(value,3)]));
}

export function resolveInternalRoom(settings, room) {
  const key=internalRoomKey(room.floor,room.id);
  return {...inferInternalPreset(room.name),...(settings.roomFinishes?.[key]||{})};
}

// Only an explicit bulk edit can add paint to an unpainted room.
export function paintAllTimberRooms(project, rooms, coats=1) {
  const finishes = project.settings.internal.roomFinishes ??= {};
  for (const room of rooms) {
    if (room.settings.enabled===false || room.settings.wallsFinish!=='timber') continue;
    const key=internalRoomKey(room.floor,room.id);
    if (Number(room.settings.timberPaintCoats)>=coats) continue;
    finishes[key]={...room.settings,...finishes[key],timberPaintCoats:coats};
  }
  return project;
}

export function buildInternalRooms(project, metrics, settingsInput) {
  const settings=normalizeInternal(settingsInput);
  const floorCount=Math.max(1,Math.min(2,n(project.meta?.floors,1)));
  const plans=[project.plan,...(project.upperFloors||[]).slice(0,floorCount-1)];
  const openingAreaByFloor=metrics.floorPlans?.map(item=>n(item.metrics.exteriorOpeningsArea)+n(item.metrics.interiorOpeningsArea)*2)||[];
  const finishWallByFloor=metrics.floorPlans?.map(item=>n(item.metrics.exteriorWallNetArea)+n(item.metrics.partitionNetArea)*2)||[];
  const openingWidthByFloor=plans.map(plan=>(plan.openings||[]).filter(o=>o.type==='door'&&o.includeInEstimate!==false).reduce((sum,o)=>sum+n(o.width),0));
  const stairArea=n(metrics.secondFloorOpeningArea);
  return plans.flatMap((plan,floorIndex)=>{
    const floor=floorIndex+1;
    const included=(plan.rooms||[]).filter(room=>room.include!==false);
    const records=included.map(room=>{const points=roomPoints(room);return {floor,id:room.id,name:room.name||`Помещение ${room.id}`,area:polygonArea(points),perimeter:perimeter(points),ceilingMode:room.ceilingMode};});
    const totalArea=records.reduce((sum,item)=>sum+item.area,0);
    const floorArea=n(metrics.floorPlans?.[floorIndex]?.metrics.floorArea);
    // Gross floor area includes the wall footprints. Only a complete room plan can omit the residual.
    // Preserve the old allowance until explicitly disabled, and keep it on floors without rooms.
    const onlyRooms=settings.measuredRoomsOnly===true && totalArea>0;
    const unassigned=onlyRooms?0:Math.max(0,floorArea-totalArea);
    if(unassigned>.01) records.push({floor,id:'unassigned',name:'Нераспределённая площадь',area:unassigned,perimeter:0,ceilingMode:'flat'});
    if(!records.length&&floorArea>0) records.push({floor,id:'unassigned',name:'Нераспределённая площадь',area:floorArea,perimeter:n(metrics.floorPlans?.[floorIndex]?.metrics.perimeter),ceilingMode:'flat'});
    const areaBasis=onlyRooms?totalArea:floorArea;
    const denominator=records.reduce((sum,item)=>sum+(item.perimeter||Math.sqrt(item.area)*4),0)||1;
    return records.map(record=>{
      const weight=(record.perimeter||Math.sqrt(record.area)*4)/denominator;
      const openingShare=n(openingAreaByFloor[floorIndex])*weight;
      const atticTop=floorIndex===plans.length-1 && plan.floorType==='attic' && !hasHorizontalCeiling(plan);
      const finishWallArea=Math.max(0,(n(finishWallByFloor[floorIndex])+(atticTop?n(metrics.atticGableFinishArea):0))*weight);
      const openingWidth=n(openingWidthByFloor[floorIndex])*weight;
      const floorOpening=floorCount>1?stairArea*(record.area/(areaBasis||totalArea||1)):0;
      const usableArea=Math.max(0,record.area-floorOpening);
      // Top roof finish covers the stair void too; it is not an interfloor deck.
      const ceilingArea=record.ceilingMode==='open-rafter'?0:atticTop
        ? n(metrics.atticRoofFinishArea)*record.area/(areaBasis||1) : usableArea;
      return {...record,saunaGeometry:{height:partitionHeight(plan),upperHeight:plans.slice(floorIndex+1).reduce((sum,p)=>sum+n(p.wallHeight,2.5)+.224,0),ridgeHeight:n(project.settings.roof?.ridgeHeight),passages:plans.length-floorIndex},area:round(usableArea,3),wallArea:round(finishWallArea,3),ceilingArea:round(ceilingArea,3),openingArea:round(openingShare,3),openingWidth:round(openingWidth,3),settings:resolveInternalRoom(settings,record)};
    });
  });
}

const line=(catalogId,key,qty,group,description,extra={})=>qty>0?{catalogId,key,qty,group,description,...extra}:null;
const stockTimber=(area,width,height,step,reserve)=>{const length=area/Math.max(.1,step);const purchased=ceil(length*reserve/6)*6;return purchased*width*height;};

export function calculateInternal(project, metrics, inputs, layers={panels:[],work:[]}) {
  const settings=normalizeInternal(project.settings.internal);
  if(settings.assemblyVersion!==1||settings.mode==='legacy') return {mode:'legacy',rooms:[],lines:[],totals:{floorArea:inputs.internal.laminateArea+inputs.internal.tileArea,wallArea:inputs.internal.wallArea,ceilingArea:inputs.internal.ceilingArea}};
  const reserve=Math.max(1,n(settings.reserve,1.1));
  const rooms=buildInternalRooms(project,metrics,settings);
  const lines=[];
  const add=(...args)=>{const value=line(...args);if(value)lines.push(value);};
  const covered=new Map();
  for(const panel of layers.panels)for(const face of panel.faces){
    const len=face.rooms.reduce((n,r)=>n+r.length,0);
    for(const r of face.rooms){
      const k=panel.floor+'-'+r.id;
      covered.set(k,(covered.get(k)||0)+panel.area*r.length/len);
    }
  }
  for(const room of [...rooms,...layers.work]) {
    const original=room.settings;
    const s=original.sauna?.enabled?{...original,wallsFinish:'none',ceilingFinish:'none'}:original;
    if(s.enabled===false)continue;
    if(!room.group){
    lines.push(...saunaLines(room,reserve,[...project.priceMat,...project.priceLab],project.sharedPriceCatalog?.source==='server'));
    lines.push(...roomDrainLines(room,project.priceMat));
    lines.push(...showerCabinLines(room,[...project.priceMat,...project.priceLab]));
    }
    const floorArea=room.group?0:Math.max(0,s.floorArea==null?room.area:n(s.floorArea));
    const wallArea=Math.max(0,(s.wallArea==null?room.wallArea:n(s.wallArea))-(covered.get(room.floor+'-'+room.id)||0));
    const ceilingArea=room.group?0:Math.max(0,s.ceilingArea==null?room.ceilingArea:n(s.ceilingArea));
    const roomLabel=`${room.floor} этаж · ${room.name}`;
    const floorGroup=`${roomLabel} · Пол`,wallGroup=room.group||`${roomLabel} · Стены`,ceilingGroup=`${roomLabel} · Потолок`;
    if(s.tileCompletion===true && s.wallsFinish==='drywall' && s.wallFinal==='tile') {
      const area=wallArea*Math.max(0,Math.min(1,n(s.waterproofWallShare,1)||1));
      const key=`${room.floor}-${room.id}-tile-completion`;
      add('MAT-215',`${key}-primer`,ceil(area*.15/10),wallGroup,'Грунтовка под плитку стен');
      add('LAB-125',`${key}-primer-work`,area,wallGroup,'Грунтование стен');
      add('MAT-104',`${key}-grout`,ceil(area*.3/2),wallGroup,'Затирка плитки стен');
      add('LAB-058',`${key}-grout-work`,area,wallGroup,'Затирка швов стен');
      if(area>0){
        add('MAT-109',`${key}-tape`,Math.max(0,n(s.tileTapeLength))*reserve,wallGroup,'Лента мокрых примыканий стен');
        add('MAT-216',`${key}-sealant`,ceil(n(s.tileSealLength)/10),wallGroup,'Герметик стен');
        add('LAB-126',`${key}-seal-work`,Math.max(0,n(s.tileSealLength)),wallGroup,'Герметизация стен');
      }
    }
    if(s.floorFinish!=='none'&&floorArea>0) {
      if(settings.includePreparation) add('LAB-119',`${room.floor}-${room.id}-floor-prep`,floorArea,floorGroup,'Подготовка основания пола');
      if(s.floorSubstrate==='osb12') {add('MAT-111',`${room.floor}-${room.id}-osb`,ceil(floorArea*reserve/3.125),floorGroup,'OSB-3 12 мм · лист 3,125 м²');add('MAT-218',`${room.floor}-${room.id}-osb-screws`,ceil(floorArea*20/500),floorGroup,'Крепёж OSB · 20 шт/м²');add('LAB-065',`${room.floor}-${room.id}-osb-work`,floorArea,floorGroup,'Монтаж OSB');}
      if(['gvl12','gvl20','gvl-double'].includes(s.floorSubstrate)) {const factor=s.floorSubstrate==='gvl-double'?2:1;const sheetArea=s.floorSubstrate==='gvl20'?.72:3;const id=s.floorSubstrate==='gvl20'?'MAT-207':'MAT-206';add(id,`${room.floor}-${room.id}-gvl`,ceil(floorArea*reserve*factor/sheetArea),floorGroup,'Основание ГВЛВ');add('MAT-214',`${room.floor}-${room.id}-gvl-screws`,ceil(floorArea*20*factor/500),floorGroup,'Крепёж ГВЛВ');add('MAT-230',`${room.floor}-${room.id}-gvl-glue`,ceil(floorArea*factor/20),floorGroup,'Клей соединений ГВЛВ');add('LAB-065',`${room.floor}-${room.id}-gvl-work`,floorArea*factor,floorGroup,'Монтаж основания ГВЛВ');}
      if(s.floorFinish==='laminate') {add('MAT-116',`${room.floor}-${room.id}-underlay`,floorArea*reserve,floorGroup,'Подложка под ламинат');add('MAT-108',`${room.floor}-${room.id}-laminate`,floorArea*reserve,floorGroup,'Ламинат');add('LAB-067',`${room.floor}-${room.id}-laminate-work`,floorArea,floorGroup,'Укладка ламината');}
      if(s.floorFinish==='tile') {add('MAT-215',`${room.floor}-${room.id}-floor-primer`,ceil(floorArea*.15/10),floorGroup,'Грунтовка пола');add('LAB-125',`${room.floor}-${room.id}-floor-primer-work`,floorArea,floorGroup,'Грунтование пола');if(s.waterproofFloor){add('MAT-103',`${room.floor}-${room.id}-waterproof`,ceil(floorArea*n(settings.waterproofConsumption,1.5)/20),floorGroup,'Гидроизоляция в два слоя');add('MAT-109',`${room.floor}-${room.id}-waterproof-tape`,room.perimeter*reserve,floorGroup,'Лента примыканий');add('LAB-057',`${room.floor}-${room.id}-waterproof-work`,floorArea,floorGroup,'Гидроизоляция пола');}add('MAT-115',`${room.floor}-${room.id}-tile-glue`,ceil(floorArea*n(settings.tileGlueConsumption,4)/25),floorGroup,'Плиточный клей');add('MAT-106',`${room.floor}-${room.id}-tile`,floorArea*reserve,floorGroup,'Керамогранит / плитка');add('MAT-104',`${room.floor}-${room.id}-grout`,ceil(floorArea*.3/2),floorGroup,'Затирка');add('MAT-216',`${room.floor}-${room.id}-sealant`,ceil(room.perimeter/10),floorGroup,'Герметик примыканий');add('LAB-062',`${room.floor}-${room.id}-tile-work`,floorArea,floorGroup,'Монтаж плитки');add('LAB-058',`${room.floor}-${room.id}-grout-work`,floorArea,floorGroup,'Затирка швов');add('LAB-126',`${room.floor}-${room.id}-seal-work`,room.perimeter,floorGroup,'Герметизация примыканий');}
      if(s.skirting){add('MAT-114',`${room.floor}-${room.id}-skirting`,ceil(Math.max(0,room.perimeter-room.openingWidth)*reserve/2.5),floorGroup,'Плинтус · планка 2,5 м');add('MAT-120',`${room.floor}-${room.id}-skirting-parts`,ceil(room.openingWidth*2+4),floorGroup,'Углы и соединители плинтуса');add('LAB-069',`${room.floor}-${room.id}-skirting-work`,Math.max(0,room.perimeter-room.openingWidth),floorGroup,'Монтаж плинтуса');}
    }
    if(s.wallsFinish==='timber'&&wallArea>0) {if(s.wallFrame==='wood25'){add('MAT-213',`${room.floor}-${room.id}-wall-batten`,stockTimber(wallArea,.025,.05,n(settings.battenStep,.6),reserve),wallGroup,'Брусок 25×50 · закупка хлыстами 6 м');add('LAB-060',`${room.floor}-${room.id}-wall-batten-work`,wallArea,wallGroup,'Монтаж обрешётки 25×50');}if(s.wallFrame==='wood50'){add('MAT-102',`${room.floor}-${room.id}-wall-batten`,stockTimber(wallArea,.05,.05,n(settings.battenStep,.6),reserve),wallGroup,'Брусок 50×50 · закупка хлыстами 6 м');add('LAB-128',`${room.floor}-${room.id}-wall-batten-work`,wallArea,wallGroup,'Монтаж обрешётки 50×50');}if(s.wallInsulation){add('MAT-100',`${room.floor}-${room.id}-wall-insulation`,wallArea*(wallInsulationMm(s.wallFrame)/1000)*reserve,wallGroup,'Тепло- и звукоизоляция');add('LAB-127',`${room.floor}-${room.id}-wall-insulation-work`,wallArea,wallGroup,'Монтаж изоляции');}if(s.wallVaporBarrier){add('MAT-112',`${room.floor}-${room.id}-wall-vapor`,ceil(wallArea*reserve/70),wallGroup,'Пароизоляция по проектному решению');add('MAT-119',`${room.floor}-${room.id}-wall-vapor-staples`,ceil(wallArea/70),wallGroup,'Крепёж пароизоляции');add('LAB-064',`${room.floor}-${room.id}-wall-vapor-work`,wallArea,wallGroup,'Монтаж пароизоляции');}add('MAT-105',`${room.floor}-${room.id}-wall-timber`,wallArea*.016*reserve,wallGroup,'Имитация бруса');add('MAT-121',`${room.floor}-${room.id}-wall-pins`,ceil(wallArea/25),wallGroup,'Скрытый крепёж');add('MAT-231',`${room.floor}-${room.id}-wall-trim`,room.perimeter*.25*reserve,wallGroup,'Углы и обрамления');add('LAB-061',`${room.floor}-${room.id}-wall-timber-work`,wallArea,wallGroup,'Монтаж имитации бруса');const coats=ceil(s.timberPaintCoats);if(coats){add('MAT-107',`${room.floor}-${room.id}-wall-paint`,wallArea*n(settings.paintConsumption,.12)*coats*reserve,wallGroup,'Краска для дерева');add('MAT-118',`${room.floor}-${room.id}-wall-paint-kit`,1,wallGroup,'Расходные материалы для окраски');add('LAB-066',`${room.floor}-${room.id}-wall-paint-work`,wallArea*coats,wallGroup,'Окраска имитации бруса');}}
    if(s.wallsFinish==='drywall'&&wallArea>0) {if(s.wallFrame==='metal'){add('MAT-211',`${room.floor}-${room.id}-pp`,ceil(wallArea*n(settings.drywallProfileRate,2.4)/3),wallGroup,'Профиль ПП 60×27');add('MAT-212',`${room.floor}-${room.id}-pn`,ceil(wallArea*.7/3),wallGroup,'Профиль ПН 28×27');add('MAT-222',`${room.floor}-${room.id}-hangers`,ceil(wallArea*1.1),wallGroup,'Прямые подвесы');add('MAT-223',`${room.floor}-${room.id}-seal-tape`,ceil(wallArea*.04),wallGroup,'Уплотнительная лента');add('LAB-114',`${room.floor}-${room.id}-frame-work`,wallArea,wallGroup,'Монтаж металлического каркаса');}else if(s.wallFrame==='wood25'||s.wallFrame==='wood50'){const thick=s.wallFrame==='wood50'?.05:.025;add(s.wallFrame==='wood50'?'MAT-102':'MAT-213',`${room.floor}-${room.id}-drywall-batten`,stockTimber(wallArea,thick,.05,n(settings.battenStep,.6),reserve),wallGroup,'Деревянная обрешётка · хлысты 6 м');add(s.wallFrame==='wood50'?'LAB-128':'LAB-060',`${room.floor}-${room.id}-drywall-batten-work`,wallArea,wallGroup,'Монтаж деревянной обрешётки');}if(s.wallInsulation){add('MAT-100',`${room.floor}-${room.id}-drywall-insulation`,wallArea*(wallInsulationMm(s.wallFrame)/1000)*reserve,wallGroup,'Тепло- и звукоизоляция');add('LAB-127',`${room.floor}-${room.id}-drywall-insulation-work`,wallArea,wallGroup,'Монтаж изоляции');}const boardId=s.drywallType==='moisture'?'MAT-209':s.drywallType==='fire'?'MAT-210':s.drywallType==='gvl'?'MAT-206':'MAT-208';const layers=Math.max(1,ceil(s.drywallLayers));add(boardId,`${room.floor}-${room.id}-drywall`,ceil(wallArea*layers*reserve/3),wallGroup,'Листовая облицовка');add('MAT-221',`${room.floor}-${room.id}-drywall-screws`,ceil(wallArea*32*layers/500),wallGroup,'Саморезы облицовки');add('LAB-115',`${room.floor}-${room.id}-drywall-work`,wallArea*layers,wallGroup,'Монтаж листов');add('MAT-219',`${room.floor}-${room.id}-putty`,ceil(wallArea*.8/20),wallGroup,'Шпаклёвка швов');add('MAT-220',`${room.floor}-${room.id}-joint-tape`,ceil(wallArea*2/50),wallGroup,'Армирующая лента');add('LAB-116',`${room.floor}-${room.id}-q2`,wallArea,wallGroup,'Заделка швов Q2');const final=s.wallFinal||'none';if(final==='paint'){const coats=Math.max(1,ceil(s.wallPaintCoats||2));add('MAT-219',`${room.floor}-${room.id}-finish-putty`,ceil(wallArea*1.2/20),wallGroup,'Финишная шпаклёвка');add('MAT-215',`${room.floor}-${room.id}-wall-primer`,ceil(wallArea*.15/10),wallGroup,'Грунтовка');add('MAT-224',`${room.floor}-${room.id}-wall-color`,wallArea*.12*coats*reserve,wallGroup,'Интерьерная краска');add('LAB-117',`${room.floor}-${room.id}-paint-prep`,wallArea,wallGroup,'Подготовка Q3/Q4');add('LAB-129',`${room.floor}-${room.id}-paint-work`,wallArea*coats,wallGroup,'Окраска стен');}if(final==='wallpaper'){add('MAT-225',`${room.floor}-${room.id}-wallpaper`,ceil(wallArea*reserve/5),wallGroup,'Обои');add('MAT-226',`${room.floor}-${room.id}-wallpaper-glue`,ceil(wallArea/30),wallGroup,'Клей для обоев');add('LAB-118',`${room.floor}-${room.id}-wallpaper-work`,wallArea,wallGroup,'Поклейка обоев');}if(final==='tile'){const tileWallArea=wallArea*Math.max(0,Math.min(1,n(s.waterproofWallShare,1)||1));if(s.wetZone){add('MAT-103',`${room.floor}-${room.id}-wall-waterproof`,ceil(tileWallArea*n(settings.waterproofConsumption,1.5)/20),wallGroup,'Гидроизоляция стен');add('LAB-057',`${room.floor}-${room.id}-wall-waterproof-work`,tileWallArea,wallGroup,'Гидроизоляция стен');}add('MAT-115',`${room.floor}-${room.id}-wall-tile-glue`,ceil(tileWallArea*n(settings.tileGlueConsumption,4)/25),wallGroup,'Плиточный клей');add('MAT-106',`${room.floor}-${room.id}-wall-tile`,tileWallArea*reserve,wallGroup,'Плитка стен');add('LAB-062',`${room.floor}-${room.id}-wall-tile-work`,tileWallArea,wallGroup,'Монтаж плитки стен');}}
    if(s.ceilingFinish==='timber'&&ceilingArea>0){if(s.ceilingFrame==='wood25'||s.ceilingFrame==='wood50'){const is50=s.ceilingFrame==='wood50';add(is50?'MAT-102':'MAT-213',`${room.floor}-${room.id}-ceiling-frame`,stockTimber(ceilingArea,is50?.05:.025,.05,n(settings.battenStep,.6),reserve),ceilingGroup,'Обрешётка потолка · хлысты 6 м');add(is50?'LAB-059':'LAB-060',`${room.floor}-${room.id}-ceiling-frame-work`,ceilingArea,ceilingGroup,'Монтаж обрешётки потолка');}if(s.ceilingVaporBarrier){add('MAT-112',`${room.floor}-${room.id}-ceiling-vapor`,ceil(ceilingArea*reserve/70),ceilingGroup,'Пароизоляция потолка');add('MAT-119',`${room.floor}-${room.id}-ceiling-vapor-staples`,ceil(ceilingArea/70),ceilingGroup,'Крепёж пароизоляции');add('LAB-064',`${room.floor}-${room.id}-ceiling-vapor-work`,ceilingArea,ceilingGroup,'Монтаж пароизоляции потолка');}add('MAT-105',`${room.floor}-${room.id}-ceiling-timber`,ceilingArea*.016*reserve,ceilingGroup,'Имитация бруса потолка');add('LAB-061',`${room.floor}-${room.id}-ceiling-timber-work`,ceilingArea,ceilingGroup,'Монтаж имитации бруса потолка');const coats=ceil(s.ceilingPaintCoats);if(coats){add('MAT-107',`${room.floor}-${room.id}-ceiling-paint`,ceilingArea*n(settings.paintConsumption,.12)*coats*reserve,ceilingGroup,'Краска потолка');add('LAB-066',`${room.floor}-${room.id}-ceiling-paint-work`,ceilingArea*coats,ceilingGroup,'Окраска потолка');}}
    if(s.ceilingFinish==='stretch'&&ceilingArea>0){const chargedArea=Math.max(ceilingArea,n(settings.stretchMinimumArea,5));add(s.stretchType==='fabric'?'MAT-233':'MAT-110',`${room.floor}-${room.id}-stretch`,chargedArea*reserve,ceilingGroup,'Полотно натяжного потолка');add('MAT-117',`${room.floor}-${room.id}-stretch-profile`,room.perimeter*reserve,ceilingGroup,'Профиль натяжного потолка');add('LAB-063',`${room.floor}-${room.id}-stretch-work`,chargedArea,ceilingGroup,'Монтаж натяжного потолка');add('MAT-227',`${room.floor}-${room.id}-stretch-lights`,ceil(s.stretchLights),ceilingGroup,'Платформы светильников');add('LAB-122',`${room.floor}-${room.id}-stretch-lights-work`,ceil(s.stretchLights),ceilingGroup,'Монтаж светильников');add('MAT-228',`${room.floor}-${room.id}-stretch-pipes`,ceil(s.stretchPipes),ceilingGroup,'Обходы труб');add('LAB-123',`${room.floor}-${room.id}-stretch-pipes-work`,ceil(s.stretchPipes),ceilingGroup,'Монтаж обходов труб');add('MAT-229',`${room.floor}-${room.id}-curtain-niche`,n(s.curtainNicheLength),ceilingGroup,'Профиль ниши карниза');add('LAB-124',`${room.floor}-${room.id}-curtain-niche-work`,n(s.curtainNicheLength),ceilingGroup,'Монтаж ниши карниза');}
  }
  const doors=Math.max(0,n(inputs.internal.doors));
  add('MAT-OPENING-FOAM','doors-foam',ceil(doors),'Межкомнатные двери','Сметный запас: 1 баллон на дверь; уточняется в ведомости');
  add('MAT-180','doors',doors,'Межкомнатные двери','Комплект межкомнатной двери');add('LAB-068','doors-work',doors,'Межкомнатные двери','Установка межкомнатной двери');add('MAT-070','doors-fasteners',doors,'Межкомнатные двери','Комплект крепежа двери');
  lines.push(...doorThresholdLines(settings,doors));
  const slopeLengths=interiorOpeningSlopeLengths(project);
  const slopeDepth=Math.max(.05,n(settings.slopeDepth,.2));
  const addSlopes=(key,length,group,previousLength=0)=>{
    const area=length*slopeDepth,previousArea=previousLength*slopeDepth,totalArea=area+previousArea;
    add('MAT-208',`${key}-board`,ceil(totalArea*reserve/3)-ceil(previousArea*reserve/3),group,'Гипсокартон для откосов');
    add('MAT-219',`${key}-putty`,ceil(totalArea*1.2/20)-ceil(previousArea*1.2/20),group,'Шпаклёвка откосов');
    add('MAT-215',`${key}-primer`,ceil(totalArea*.15/10)-ceil(previousArea*.15/10),group,'Грунтовка откосов');
    add('LAB-121',`${key}-work`,length,group,'Отделка откосов');
  };
  const exteriorSlopeLength=settings.includeSlopes?slopeLengths.windows+slopeLengths.entranceDoors:0;
  if(settings.includeSlopes)addSlopes('opening-slopes',exteriorSlopeLength,'Откосы окон и входных дверей');
  if(settings.includeInteriorDoorSlopes)addSlopes('interior-door-slopes',slopeLengths.interiorDoors,'Дополнительные откосы межкомнатных дверей',exteriorSlopeLength);
  return {mode:'rooms',rooms,lines:lines.filter(Boolean),totals:{floorArea:round(rooms.reduce((sum,r)=>sum+n(r.settings.floorArea==null?r.area:r.settings.floorArea),0)),wallArea:round(rooms.reduce((sum,r)=>sum+n(r.settings.wallArea==null?r.wallArea:r.settings.wallArea),0)),ceilingArea:round(rooms.reduce((sum,r)=>sum+n(r.settings.ceilingArea==null?r.ceilingArea:r.settings.ceilingArea),0))}};
}
