import {platformStairs} from '../../calculations/platform-stairs.js';
import {coldAdditions,additionFloorDescription,sipFootprint} from '../calculations/addition-floors.js';
import {houseContourPoints} from '../planner/geometry.js';
import {existingWallEdge} from '../planner/existing-building.js';
import {openingSupplyEnabled} from '../calculations/opening-scope.js';
import {platformDeckEnabled} from '../calculations/platform-deck-frame.js';
import {FACADE_SIDES} from '../calculations/house-elevations.js';
import {normalizeEstimateImages} from './estimate-images.js';
// A contract document is an editable snapshot; it never writes construction settings.
export const ASSIGNMENT_TYPES=[['cabin','Бытовка / модульное строение'],['residential','ИЖС / жилой дом'],['garden','Садовый / дачный дом'],['bath','Баня'],['garage','Гараж / хозпостройка'],['utility','Хозяйственная постройка'],['custom','Другой тип строения']];
const text=v=>typeof v==='string'?v:typeof v==='number'&&Number.isFinite(v)?String(v):'';
const mm=v=>Number.isFinite(Number(v))?`${Math.round(Number(v)*1000)} мм`:'';
const names={boards:'Пакет досок',beam:'Брус',screw:'Винтовые сваи',block:'Блоки',slab:'Плита',flat:'Плоская с уклоном',shed:'Односкатная',gable:'Двускатная',cold:'Холодная',warm:'Тёплая',sip:'SIP',profile:'Профилированный лист','profile-st15':'Профлист ST15',slate:'Шифер волновой 40/150','metal-tile':'Металлочерепица',soft:'Мягкая кровля с ОСБ',pps:'ППС',frame:'Каркасная',shared:'Общие с домом',none:'Нет'};
const label=v=>names[v]||text(v);
const join=items=>items.filter(v=>v!==''&&v!==undefined&&v!==null).join('; ');
const state=v=>v===false?'excluded':v===true?'included':'agree';
export function assignmentType(project){const name=`${project.meta?.projectName||''} ${project.meta?.buildingType||''}`.toLowerCase();return /хозяйствен|хозблок|хозпост/.test(String(project.meta?.buildingType||'').toLowerCase())?'utility':/бытов|модул/.test(name)?'cabin':/баня|бани/.test(name)?'bath':/хозяйствен|хозблок|хозпост/.test(name)?'utility':/гараж/.test(name)?'garage':/садов|дачн|летний/.test(name)?'garden':/ижс|жилой/.test(name)?'residential':'custom';}
export function assignmentSources(project){
 const plan=project.plan||{},settings=project.settings||{},sip=settings.sip||{},roof=settings.roof||{},piles=settings.piles||{},services=project.services||{},result={};
 const add=(key,title,value,scope)=>{result[key]={label:title,value:text(value),scope:state(scope)};};
 add('size','Основной контур',join([plan.house?.w?`${mm(plan.house.w)} × ${mm(plan.house.h)}`:'Контур не задан','База размеров и привязки — по согласованному чертежу']));
 add('floors','Этажность',project.meta?.floors);
 add('rooms','Помещения и назначение',[plan,...(project.upperFloors||[])].flatMap((floor,fi)=>(floor.rooms||[]).filter(r=>r.include!==false).map((r,i)=>`Этаж ${fi+1}, ${r.name||`помещение ${i+1}`}${r.ceilingMode==='second-light'?' — второй свет':''}`)).join('\n'));
 add('height','Высота стен',plan.wallHeight?mm(plan.wallHeight):'');
 if(piles.bindingOnly===true&&['screw','reinforcedConcrete'].includes(piles.pileType))add('piles','Фундамент','Без свай · опоры уже установлены',false);
 else add('piles','Фундамент',join([piles.pileType==='screw'?'Винтовые сваи':label(piles.pileType),piles.screwPileVariant, piles.spacing?`Заданный шаг ${mm(piles.spacing)}`:'']),services.foundation);
 add('binding','Обвязка',join([label(piles.bindingType),piles.bindingBoardWidthMm?`Доска ${piles.bindingBoardWidthMm} × ${piles.bindingBoardHeightMm} мм`:'',piles.bindingLayers?`Слоёв: ${piles.bindingLayers}`:'']),services.foundation);
 for(const [id,title,thickness,family,enabled]of [['floor','Пол',sip.floorThickness,sip.floorPanelFamily,services.sipFloor],['walls','Наружные стены',sip.wallThickness,sip.wallPanelFamily,services.sipWalls],['ceiling','Потолок',sip.ceilingThickness,sip.ceilingPanelFamily,services.sipCeiling],['interfloor','Межэтажное перекрытие',sip.secondFloorThickness,sip.secondFloorPanelFamily,Number(project.meta?.floors)>1&&services.sipSecondFloor!==false]])add(id,title,join(['SIP',label(family),thickness?`${thickness} мм`:'']),enabled);
 const levels=[plan,...(project.upperFloors||[])].slice(0,Number(project.meta?.floors)||1);
 const zones=coldAdditions(plan);
 if(zones.some(z=>z.floorMode!=='sip')){
   const sipHere=services.sipFloor&&sipFootprint(plan,'floor').area>0;
   result.floor.scope=state(!!sipHere||zones.some(z=>z.floorMode==='joists'));
   result.floor.value=[sipHere?result.floor.value:'',...zones.filter(z=>z.floorMode!=='sip')
     .map(z=>z.name+' — '+additionFloorDescription(z))].filter(Boolean).join('\n');
 }
 if(levels.length===1&&zones.some(z=>z.ceilingMode==='none')){
   const sipHere=services.sipCeiling&&sipFootprint(plan,'ceiling').area>0;
   result.ceiling.scope=state(!!sipHere);
   result.ceiling.value=[sipHere?result.ceiling.value:'',...zones.filter(z=>z.ceilingMode==='none')
     .map(z=>z.name+' — без СИП-потолка')].filter(Boolean).join('\n');
 }
 if(levels.some(p=>p.coldWallIndices?.length)){
   result.walls.value=levels.map((p,i)=>{
     const points=houseContourPoints(p);
     const cold=(p.coldWallIndices||[]).map(n=>n+1).join(', ');
     const warm=points.some((a,n)=>!p.coldWallIndices?.includes(n)&&!existingWallEdge(p,a,points[(n+1)%points.length]))||p.coldDividers?.length;
     return join(['Этаж '+(i+1),warm?result.walls.value:'',cold?'Каркас 50×150 мм, ОСБ-3 12 мм снаружи без утепления · стены № '+cold:'']);
   }).join('\n');
 }
 add('partitions','Перегородки',join([label(sip.partitionType),sip.partitionThickness?`${sip.partitionThickness} мм`:'','Состав каждой перегородки — по плану']),services.partitions);
 add('roof','Основная кровля',join([label(roof.shape),label(roof.type),roof.shape==='flat'?`Уклон ${roof.flatSlopePercent??''}%`:'',label(roof.covering)]),services.roof);
 add('rafters','Стропильная система',join([roof.rafterSection?`Доска ${roof.rafterSection.replace('x',' × ')} мм`:'',roof.rafterStep?`Шаг ${mm(roof.rafterStep)}`:'']),services.roof);
 add('overhangs','Свесы',join([roof.eaveOverhang!==undefined?`Карнизный ${mm(roof.eaveOverhang)}`:'',roof.gableOverhang!==undefined?`Фронтонный ${mm(roof.gableOverhang)}`:'']),services.roof);
 add('terraces','Террасы и крыльцо',(plan.platforms||[]).filter(p=>p.include!==false).map((p,i)=>join([`${i+1}. ${p.kind==='porch'?'Крыльцо':'Терраса'}`,`${mm(p.w)} × ${mm(p.h)}`,`Настил: ${platformDeckEnabled(p,settings.terrace)?'да':'нет'}`,`Лаги: ${p.joistsEnabled===false?'нет':'да'}`,'Ступеней: '+(platformStairs(p).map(s=>s.steps).join(' + ')||'0'),p.roof?`Кровля: ${label(p.roof.mode)}`:''])).join('\n')||'В плане не добавлены',services.terrace);
 const deckPlatforms=(plan.platforms||[]).filter(p=>p.include!==false&&platformDeckEnabled(p,settings.terrace));
 add('deck','Настил веранды',deckPlatforms.length?join([`${(settings.terrace?.deckBoard||'45x145').replace('x',' × ')} мм`,...deckPlatforms.map(p=>p.name||(p.kind==='porch'?'Крыльцо':'Терраса'))]):'Нет · настил отключён',Boolean(services.terrace&&deckPlatforms.length));
 add('supports','Столбы, балки, фермы, узлы','Сечения, отметки, привязки и опирание — по согласованной схеме',services.roof);
 add('openings','Окна и двери',[plan,...(project.upperFloors||[])].flatMap((floor,fi)=>(floor.openings||[]).map(o=>({...o,floor:fi+1}))).map((o,i)=>`${i+1}. Этаж ${o.floor}, ${o.type==='window'?'окно':'дверь'}: ${mm(o.width)} × ${mm(o.height)}; поставка ${o.includeInEstimate===false?'выключена':!openingSupplyEnabled(services,o.type)?'выключена в составе расчёта':'по спецификации'}`).join('\n')||'В плане не добавлены',openingSupplyEnabled(services,'window')||openingSupplyEnabled(services,'door'));
 for(const[id,title,service]of [['electric','Электрика','engineeringElectric'],['water','Водоснабжение','engineeringPlumbing'],['sewer','Канализация','engineeringSewerage'],['heating','Отопление','engineeringHeating'],['ventilation','Вентиляция','engineeringVentilation'],['internal','Внутренняя отделка','internalFinish'],['external','Наружная отделка','externalFinish'],['delivery','Доставка и разгрузка','delivery']])add(id,title,'',services[service]);
 return result;
}
const sections=[
 ['geometry','Габариты и планировка',['size','floors','height','rooms']],['structure','Фундамент и несущие конструкции',['piles','binding','floor','walls','partitions','interfloor','ceiling']],['roof','Кровля и опоры',['roof','rafters','overhangs','supports']],['terrace','Веранда, террасы и крыльцо',['terraces','deck']],['openings','Окна и двери',['openings']],['finish','Отделка',['internal','external']],['engineering','Инженерные системы',['electric','water','sewer','heating','ventilation']],['delivery','Доставка и условия площадки',['delivery']]
];
const extra={utility:['Требования к хозяйственной постройке',['Назначение и условия хранения','Нагрузки на пол и размещение оборудования','Отопление, вентиляция и инженерные вводы']],residential:['Требования к жилому дому',['Сезонность проживания и число жильцов','Температура в помещениях и отопление','Состав утеплённого контура','Мокрые помещения и гидроизоляция','Требования к вентиляции и инженерным вводам']],cabin:['Требования к бытовке',['Назначение помещений','Сезонность использования','Требования к перевозке и установке']],garden:['Требования к садовому дому',['Сезонность использования','Планируемое отопление и утепление']],bath:['Требования к бане',['Парная, печь и дымоход','Влажные зоны, гидроизоляция и слив','Отделка парной и вентиляция']],garage:['Требования к гаражу / хозпостройке',['Назначение и нагрузки на пол','Ворота и въезд','Вентиляция и инженерные вводы']],custom:['Особые требования',['Назначение','Требования заказчика']]};
export function createTechnicalAssignment(project,type=assignmentType(project)){
 if(!ASSIGNMENT_TYPES.some(([id])=>id===type))type='custom';
 const source=assignmentSources(project),meta=project.meta||{};
 const doc={schemaVersion:1,type,header:{title:'Техническое задание',appendix:'',contract:'',contractDate:'',customer:meta.customer||'',contractor:'',address:meta.address||'',project:join([meta.projectName,meta.projectNum?`№${meta.projectNum}`:'']),revision:'',date:new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'}),purpose:meta.buildingType||'',useMode:''},images:[],showPlan:true,facadeSides:[],showSignatures:true,showScope:true,note:'',sections:sections.map(([id,title,keys])=>({id,title,enabled:true,rows:keys.map(key=>({id:key,sourceKey:key,...source[key],sourceValue:source[key].value,sourceScope:source[key].scope,manual:false,scopeManual:false,enabled:true,notes:''}))}))};
 return applyAssignmentType(doc,type);
}
export function applyAssignmentType(raw,type){
 const doc=structuredClone(raw);doc.type=ASSIGNMENT_TYPES.some(([id])=>id===type)?type:'custom';
 for(const[id,[title,labels]]of Object.entries(extra)){
  let section=doc.sections.find(s=>s.id===`type-${id}`);
  if(!section){section={id:`type-${id}`,title,enabled:id===doc.type,rows:labels.map((label,i)=>({id:`${id}-${i}`,label,value:'',notes:'',scope:'agree',enabled:true}))};doc.sections.push(section);}
  else section.enabled=id===doc.type;
 }
 return doc;
}
export function normalizeTechnicalAssignment(raw,project){
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.sections))return createTechnicalAssignment(project);
 const base=createTechnicalAssignment(project,raw.type);
 const doc={...base,...raw,schemaVersion:1,type:base.type,images:normalizeEstimateImages(raw.images).map(image=>({...image,enabled:raw.images.find(item=>item?.id===image.id)?.enabled!==false})),showPlan:raw.showPlan!==false,facadeSides:FACADE_SIDES.map(([id])=>id).filter(id=>Array.isArray(raw.facadeSides)&&raw.facadeSides.includes(id)),showSignatures:raw.showSignatures!==false,showScope:raw.showScope!==false,note:text(raw.note),header:Object.fromEntries(Object.keys(base.header).map(k=>[k,text(raw.header?.[k]??base.header[k])])),sections:raw.sections.filter(s=>s&&typeof s==='object'&&typeof s.id==='string').map(s=>({...s,title:text(s.title),enabled:s.enabled!==false,rows:(Array.isArray(s.rows)?s.rows:[]).filter(r=>r&&typeof r.id==='string').map(r=>({...r,label:text(r.label),value:text(r.value),notes:text(r.notes),enabled:r.enabled!==false,scope:['included','excluded','agree'].includes(r.scope)?r.scope:'agree'}))}))};
 // Repair the old derived deck row without replacing deliberately edited contract terms.
 const source=assignmentSources(project).deck;
 for(const section of doc.sections)for(const row of section.rows)if(row.sourceKey==='deck'){
  if(!row.manual){row.value=source.value;row.sourceValue=source.value;}
  if(!row.scopeManual){row.scope=source.scope;row.sourceScope=source.scope;}
 }
 return doc;
}
export function refreshAssignmentSources(raw,project){
 const doc=normalizeTechnicalAssignment(raw,project),sources=assignmentSources(project);
 for(const section of doc.sections)for(const row of section.rows){const source=sources[row.sourceKey];if(!source)continue;if(!row.manual)row.value=source.value;if(!row.scopeManual)row.scope=source.scope;row.sourceValue=source.value;row.sourceScope=source.scope;}
 return doc;
}
export function assignmentIssues(raw,project){
 const doc=normalizeTechnicalAssignment(raw,project),sources=assignmentSources(project),issues=[];
 for(const s of doc.sections.filter(s=>s.enabled))for(const r of s.rows.filter(r=>r.enabled)){
  if(r.sourceKey&&sources[r.sourceKey]&&(r.sourceValue!==sources[r.sourceKey].value||r.sourceScope!==sources[r.sourceKey].scope))issues.push(`${r.label}: данные проекта изменились. Обновите из проекта или оставьте ручную редакцию.`);
 }
 for(const p of project.plan?.platforms||[]){if(p.include===false)continue;const depth=Number(p.y2)-Number(p.y);if(Number.isFinite(depth)&&Math.abs(depth-Number(p.h))>.002)issues.push('Глубина террасы в координатах и параметрах отличается. Уточните размер перед подписанием.');}
 if(!doc.header.customer)issues.push('Не заполнен заказчик.');if(!doc.header.contract)issues.push('Не указан номер договора.');
 return issues;
}
export const assignmentScopeLabel=value=>({included:'Входит',excluded:'Не входит',agree:'Согласовать'}[value]||'Согласовать');
