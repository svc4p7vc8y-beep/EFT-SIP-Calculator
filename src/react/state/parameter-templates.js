import { updateRoofLathing } from '../calculations/roof-lathing.js';
import { SCREW_PILE_KITS } from '../data/foundation-kits.js';
import { openingSupplyEnabled } from '../calculations/opening-scope.js';
import { synchronizeWallThickness } from './wall-thickness.js';
import { scopeEstimateOverrideToCurrentCatalog } from './estimate-edits.js';

// Explicit scalar fields only. Never copy a complete settings subtree, room or roof object.
const flag = (path, label) => ({path,label,kind:'flag'});
const service = (key,label) => flag('services.'+key,label);
const choice = (path,label,options,lines) => ({path,label,kind:'choice',options,lines});
const number = (path,label,min,max,unit='',integer=false) => ({path,label,min,max,unit,integer,kind:'number'});
const thickness = {'124':'124 мм','174':'174 мм','224':'224 мм'};
const family = {pps:'PPS','mineral-wool':'Минвата','csp-pps':'CSP PPS'};
const stage = {rough:'Черновая',prefinish:'Предчистовая',complete:'Полная'};
const group = (id,title,...fields) => ({id,title,fields});
const panel = (key,label,line,serviceKey) => group(key,label,service(serviceKey,'Включить в смету'),
  choice('sip.'+key+'Thickness','Толщина',thickness,['sip:panel-'+line]),
  choice('sip.'+key+'PanelFamily','Тип панели',family,['sip:panel-'+line]),
  ...(key==='wall'?[]:[choice('sip.'+key+'PanelWidth','Ширина',{'0.625':'625 мм','1.25':'1250 мм'})]));
export const templateGroups = [
  group('foundation','Фундамент и обвязка',service('foundation','Включить в смету'),
    choice('piles.pileType','Основание',{screw:'Винтовые сваи',reinforcedConcrete:'Забивные ЖБ сваи',concreteBlock:'Бетонные блоки',slab:'Плита'}),
    choice('piles.screwPileVariant','Винтовая свая',Object.fromEntries(SCREW_PILE_KITS.map(k=>[k.value,k.label]))),
    choice('piles.bindingType','Обвязка',{boards:'Пакет досок',timber:'Брус 150×150'}),
    flag('piles.blockInstallation','Монтаж блоков'),number('piles.blocksPerSupport','Блоков в опоре',1,100,'шт.',true),
    number('foundation.thicknessMm','Толщина плиты',1,2000,'мм',true),flag('foundation.xpsEnabled','Утепление плиты')),
  panel('floor','Пол SIP','floor','sipFloor'),panel('secondFloor','Перекрытие SIP','secondFloor','sipSecondFloor'),
  panel('wall','Наружные стены','walls','sipWalls'),panel('ceiling','Потолок SIP','ceiling','sipCeiling'),
  group('partitions','Перегородки',service('partitions','Включить в смету'),
    choice('sip.partitionType','Тип по умолчанию',{frame:'Каркас',sip:'SIP'}),
    choice('sip.partitionFrameSection','Доска каркаса',{'45x95':'45×95','45x145':'45×145','45x195':'45×195','50x100':'50×100','50x150':'50×150'}),
    choice('sip.partitionThickness','Толщина SIP',thickness,['sip:panel-partitions']),
    choice('sip.partitionPanelFamily','Тип панели',family,['sip:panel-partitions']),
    choice('sip.partitionCalculationMode','Расчёт каркаса',{linear:'По стойкам и обвязкам',area:'По площади'})),
  group('frame','Каркас и крепёж',
    choice('sip.connectorType','Соединение панелей',{thermal:'Термобрус','board-pack':'Клеёный пакет','board-kit':'Комплект для пакета досок',solid:'Брус естественной влажности'}),
    number('sip.wastePercent','Запас панелей',0,100,'%'),number('nodeFasteners.reservePercent','Запас крепежа',0,100,'%')),
  group('roof','Кровля',service('roof','Включить в смету'),
    choice('roof.type','Тип кровли',{cold:'Холодная',sip:'Тёплая SIP',combo:'Комбинированная'}),
    choice('roof.sipPanelThickness','Толщина SIP',thickness,['roof:sip-panel','roof:sip-frame']),
    flag('roof.includeCovering','Покрытие'),choice('roof.covering','Материал',{profile:'Профлист С-21','profile-st15':'Профлист ST-15','metal-tile':'Металлочерепица',soft:'Мягкая кровля + OSB',slate:'Шифер волновой'}),
    flag('roof.includeEaveTrim','Карнизная планка'),flag('roof.includeVergeTrim','Торцевая планка'),
    flag('roof.includeRidgeSeal','Уплотнитель конька'),flag('roof.includeGutter','Водосток'),
    number('roof.wastePercent','Запас покрытия',0,100,'%')),
  group('openings','Окна и двери',service('windows','Поставка окон'),service('doors','Двери и ворота')),
  group('terrace','Террасы и крыльцо',service('terrace','Включить в смету'),
    choice('terrace.deckBoard','Настил',{none:'Нет','45x145':'45×145 мм','28x145':'28×145 мм'})),
  group('engineering','Инженерия',
    ...[['Electric','Электрика','electric'],['Plumbing','Водоснабжение','water'],['Sewerage','Канализация','sewer'],['Ventilation','Вентиляция','ventilation'],['Heating','Отопление','heating']].flatMap(([key,label,id])=>[
      service('engineering'+key,label),choice('engineering.'+id+'Stage',label+' · стадия',stage)]),
    flag('engineering.electricPanel','Щит и защита'),flag('engineering.electricGrounding','Заземление'),
    choice('engineering.waterSource','Источник воды',{well:'Колодец',borehole:'Скважина (справочно)',central:'Центральный ввод'}),
    choice('engineering.sewerSystem','Канализация · система',{rings:'Кольца',bio:'Станция',central:'Сеть'}),
    choice('engineering.ventilationSolution','Вентиляция · система',{natural:'Естественная',decentralized:'Рекуперация',supply:'Общий приток'}),
    flag('engineering.underfloorHeating','Тёплый пол'),flag('engineering.includeDesign','Схемы и разметка')),
  group('internal','Внутренняя отделка',service('internalFinish','Включить в смету'),flag('internal.includePreparation','Подготовка'),
    flag('internal.includeSlopes','Откосы'),flag('internal.includeInteriorDoorSlopes','Откосы внутренних дверей'),flag('internal.includeThresholds','Пороги')),
  group('external','Наружная отделка',service('externalFinish','Включить в смету'),
    choice('external.cladding','Облицовка',{siding:'Сайдинг',wood:'Дерево',metal:'Профлист','metal-st15':'ST-15',brick:'Панели под кирпич',bitumen:'Фасадная плитка',combined:'Комбинированная · доли проекта'}),
    choice('external.gableFinishMode','Отделка фронтонов',{auto:'Авто · по стенам',facade:'Как у фасада',roof:'Как у кровли',none:'Без отделки'}),
    flag('external.insulationEnabled','Утепление'),flag('external.windEnabled','Ветрозащита'),
    flag('external.counterEnabled','Контробрешётка'),flag('external.trimsEnabled','Доборные элементы'),
    flag('external.soffitEnabled','Подшивка свесов'),flag('external.plinthEnabled','Цоколь'),
    number('external.reserve','Запас отделки',0,100,'%')),
  group('delivery','Доставка',service('delivery','Включить в смету'),number('delivery.distance','Расстояние',0,100000,'км'),number('delivery.trips','Рейсы',0,10000,'шт.',true),
    flag('delivery.allIn','Общая доставка'),choice('delivery.cabinMode','Аренда бытовки',{auto:'При сборке',on:'Вкл.',off:'Выкл.'}),
    flag('delivery.wasteEnabled','Вывоз мусора'),number('delivery.wasteCount','Количество вывозов',1,10000,'шт.',true))
];
export const templateFields = templateGroups.flatMap(g=>g.fields);
export const templateFormat='eft-parameter-template-v1';
export function fieldText(f,v) {
  if(v==null)return 'Не задано';
  if(f.kind==='flag')return v?'Да':'Нет';
  return f.options?.[v] ?? (String(v)+(f.unit?' '+f.unit:''));
}
function valid(f,v){
  if(f.kind==='flag')return typeof v==='boolean';
  if(f.kind==='choice')return typeof v==='string' && Object.hasOwn(f.options,v);
  return Number.isFinite(v) && (!f.integer||Number.isInteger(v)) && v>=f.min && v<=f.max;
}
export function templateValue(project,path){
  const [section,key]=path.split('.');
  if(section==='services'){
    if(key==='windows'||key==='doors')return openingSupplyEnabled(project.services,key==='windows'?'window':'door');
    return project.services?.[key];
  }
  const value=project.settings?.[section]?.[key];
  if(path==='roof.sipPanelThickness')return String(value??project.settings?.sip?.ceilingThickness??224);
  return value;
}
export function captureTemplate(project, name='Новый шаблон'){
  const values={};
  for(const field of templateFields){
    const value=templateValue(project,field.path);
    if(valid(field,value))values[field.path]=value;
  }
  return {format:templateFormat,name,values};
}
export function parseTemplate(input){
  if(input?.format!==templateFormat||typeof input.name!=='string'||!input.name.trim()||!input.values||
     Array.isArray(input.values)||typeof input.values!=='object')throw Error('Выберите файл шаблона параметров ЭФТ.');
  const values={};
  for(const f of templateFields)if(Object.hasOwn(input.values,f.path)){
    if(!valid(f,input.values[f.path]))throw Error('Проверьте поле «'+f.label+'».');
    values[f.path]=input.values[f.path];
  }
  if(!Object.keys(values).length)throw Error('Выберите хотя бы один параметр.');
  if(Object.keys(values).length!==Object.keys(input.values).length)throw Error('В файле есть неизвестные параметры. Обновите калькулятор или выберите другой шаблон.');
  return {format:templateFormat,name:input.name.trim().slice(0,80),values};
}
export function templateDiff(project,template){
  const {values}=parseTemplate(template);
  return templateGroups.map(group=>({...group,fields:group.fields.filter(f=>Object.hasOwn(values,f.path)).map(f=>({
    ...f,before:templateValue(project,f.path),after:values[f.path]
  })).filter(f=>f.before!==f.after)})).filter(g=>g.fields.length);
}
export function applyParameterTemplate(project,template,lines=[]){
  const changed=templateDiff(project,template).flatMap(g=>g.fields);
  if(changed.some(f=>['services.windows','services.doors'].includes(f.path))){
    const windows=templateValue(project,'services.windows'),doors=templateValue(project,'services.doors');
    Object.assign(project.services,{openings:true,windows,doors});
  }
  // A legacy roof can inherit ceiling thickness. Keep its original thickness
  // if only the ceiling was selected, including after a project round-trip.
  if(changed.some(f=>f.path==='sip.ceilingThickness') && project.settings.roof.sipPanelThickness==null)
    project.settings.roof.sipPanelThickness=templateValue(project,'roof.sipPanelThickness');
  for(const {path,after,lines:ids} of changed){
    for(const id of ids||[])scopeEstimateOverrideToCurrentCatalog(project,lines.find(line=>line.id===id));
    const [section,key]=path.split('.');
    const target=section==='services'?project.services:(project.settings[section]??={});
    if (path === 'roof.covering') {
      for(const line of lines) if (/^roof:.*cover(-work)?$/.test(line.id)) scopeEstimateOverrideToCurrentCatalog(project,line);
      updateRoofLathing(target,key,after);
    } else target[key]=after;
    if(path==='roof.includeCovering'){
      target.showRoofCover=target.showLath=after;
      if(!after)target.showCounterLath=false;
    }
  }
  if(changed.some(f=>f.path==='sip.wallThickness'))synchronizeWallThickness(project,'wallThickness');
  if(changed.some(f=>['sip.partitionThickness','sip.partitionType','sip.partitionFrameSection'].includes(f.path)))
    synchronizeWallThickness(project,'partitionType');
  return project;
}
