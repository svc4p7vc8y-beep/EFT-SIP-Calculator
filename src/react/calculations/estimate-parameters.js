import {platformStairs} from '../../calculations/platform-stairs.js';
import {coldAdditions,additionFloorDescription} from './addition-floors.js';
import { foundationBlock } from './foundation-block.js';
import { isClientLineIncluded, isEstimateCutting } from './client-estimate.js';
import { includesKitAssembly } from './delivery-options.js';
import { estimateLayerId, estimateLayerStages } from './estimate-layer-scope.js';
import { CONNECTOR_TYPES, ROOF_COVERINGS, ROOF_TYPES, scopeDescription } from './commercial-scope.js';
import { platformDeckEnabled, PLATFORM_FRAME_PROFILE } from './platform-deck-frame.js';
import { hasSeparateOverhangs, roofOverhangValue } from './roof-overhangs.js';
import { roofPanelThickness } from './roof-panel-settings.js';
import { ROOF_FORM_OPTIONS, roofFormValue } from './roof-form.js';
import { formatNumber } from '../utils/format.js';

const join = (...values) => values.filter(Boolean).join(' · ');
const unique = values => [...new Set(values.filter(Boolean))].join(', ');
const profile = value => String(value).replace(/[xх]/g, '×') + ' мм';
const family = value => ({ 'mineral-wool':'ОСП + минвата', 'csp-pps':'ЦСП + ППС' }[value] || 'ОСП + ППС');
const mm = value => Math.round(Number(value) * 1000);
const area = value => value > 0 && formatNumber(value, 2) + ' м²';
const size = line => line?.catalogName?.match(/\d+\s*[xх×]\s*\d+(?=\s*мм)/i)?.[0]?.replace(/[xх]/g, '×');
const coverage = lines => join(
  lines.some(l => l.kind !== 'labor') && 'Материалы',
  lines.some(l => l.kind === 'labor' && !isEstimateCutting(l)) && 'Работы',
  lines.some(isEstimateCutting) && 'Раскрой',
);

function foundationRows(foundation, find, piles, internal) {
  const block = foundationBlock(piles, foundation.totalPiles);
  const screw = find('piles'), concrete = find('concrete-piles'), blocks = find(block.key);
  const pile = screw || concrete || blocks;
  const rows = [];
  if(foundation.bindingOnly)rows.push(['Основание','Без свай · обвязка по готовым опорам']);
  if (pile) {
    const dimensions = pile.catalogName?.match(/\d+\s*мм\s+\d+(?:[,.]\d+)?\s*м|\d+\s*[хx×]\s*\d+(?:\s*[хx×]\s*\d+)?\s*мм/i);
    rows.push([screw ? 'Винтовые сваи' : concrete ? 'ЖБ сваи' : 'Блоки', join(pile.qty + ' шт.', blocks ? block.size : dimensions?.[0], blocks && block.installation, blocks && block.layout)]);
  }
  const inside=foundation.insideSlab;
  if (find('inside-concrete') && inside?.active) rows.push(['Внутренняя стяжка',join(inside.zone,area(inside.areaM2),'B25',inside.settings.thicknessMm+' мм',formatNumber(inside.concreteOrderM3,3)+(internal?' м³ с запасом':' м³'),
    find('inside-sand') && 'песок '+inside.settings.sandThicknessMm+' мм',find('inside-stone') && 'щебень '+inside.settings.stoneThicknessMm+' мм '+(inside.settings.stonePacking==='bag'?'в мешках':'навалом'),
    find('inside-mesh') && `сетка Ø5 мм 100×100 мм · 2×3 м · ${inside.meshCards} шт. · нахлёст ${inside.settings.meshOverlapMm} мм · слоёв ${inside.settings.meshLayers}`,
    find('inside-mesh-work') && 'укладка сетки '+area(find('inside-mesh-work').qty),
    find('inside-stone-delivery') && 'доставка щебня · рейсов '+find('inside-stone-delivery').qty,
    find('inside-geotextile') && 'геотекстиль',find('inside-film') && 'плёнка',find('inside-xps') && 'XPS '+inside.settings.xpsThicknessMm+' мм')]);
  if (find('slab-concrete')) rows.push(['Плита', join('В25', foundation.slab?.settings?.thicknessMm && foundation.slab.settings.thicknessMm + ' мм', area(foundation.slab?.areaM2))]);
  if (find('concrete-base-beam')) rows.push(['По готовому бетону', 'Брус 100×150 мм']);
  if (find('binding-board')) rows.push(['Обвязка', join(
    foundation.bindingType === 'timber' ? 'Брус' : 'Доска в ' + foundation.bindingLayers + ' сл.',
    profile(foundation.bindingProfile), formatNumber(foundation.bindingLength, 2) + ' м')]);
  if(internal&&find('binding-board')&&foundation.bindingBudget){
    const b=foundation.bindingBudget;
    rows.push(['Закупка обвязки',join(b.count+' шт × 6 м','по осям '+b.axes+' шт',b.preliminary&&'предварительно · проверить узлы')]);
  }
  return rows;
}

function sipRows(project, calculation, section, lines, internal) {
  const s = project.settings.sip, m = calculation.metrics;
  const rows = [], partitions = [];
  const stock = lines.filter(l => l.source === 'sip-mixed-stock');
  const hasStock = (thickness, type) => stock.some(l => l.id.startsWith('sip:mixed-panel-' + type + '-' + thickness + '-'));
  const panels = lines.filter(l => estimateLayerId(section, l).endsWith('|panel'));
  const surfaces = [
    ['Пол', 'Пол 1 этажа', 'floor', m.sipFloorArea??m.floorArea, 'sipFloor'],
    ['Межэтажное перекрытие / пол 2 этажа', 'Межэтажное перекрытие', 'secondFloor', m.secondFloorArea, 'sipSecondFloor'],
    ['Наружные стены 1 этажа', 'Стены 1 этажа', 'wall', m.floorPlans?.[0]?.metrics?.sipWallNetArea ?? m.firstFloorExteriorWallNetArea, 'sipWalls'],
    ['Наружные стены 2 этажа', 'Стены 2 этажа', 'wall', m.floorPlans?.[1]?.metrics?.sipWallNetArea ?? m.secondFloorExteriorWallNetArea, 'sipWalls'],
    ['Потолок', 'Потолок', 'ceiling', m.ceilingArea, 'sipCeiling'],
  ];
  for (const [group, label, key, surfaceArea, service] of surfaces) {
    const thickness = s[key + 'Thickness'], type = s[key + 'PanelFamily'];
    const supplied = panels.some(l => l.estimateGroup === group)
      || (project.services[service] && surfaceArea > 0 && hasStock(thickness, type));
    const remaining = lines.filter(l => l.estimateGroup === group);
    if (supplied) rows.push([label, join(thickness + ' мм', family(type), area(surfaceArea))]);
    else if (remaining.length) rows.push([label, 'Без панелей · ' + coverage(remaining)]);
  }
  for(const zone of coldAdditions(project.plan)){
    const included=lines.some(l=>l.source==='addition-floor'&&l.id.startsWith('sip:'+zone.id+'-'));
    const floor=zone.floorMode==='none'||included?additionFloorDescription(zone):'';
    const ceiling=m.floorCount===1&&zone.ceilingMode==='none'?'Без СИП-потолка':'';
    if(floor||ceiling)rows.push([zone.name,join(area(zone.area),floor,ceiling)]);
  }
  if(lines.some(l=>l.source==='cold-wall'))for(const {floor,metrics} of m.floorPlans){
    if(metrics.coldWallArea>0)rows.push(['Стены '+floor+' этажа · каркас',join('50×150 мм','ОСБ-3 12 мм снаружи','без утепления',area(metrics.coldWallArea))]);
  }
  if (rows.some(([label]) => label.startsWith('Стены'))) {
    rows.push(['Высота стен', m.floorPlans.map(({ floor, plan }) => floor + ' эт. · ' + mm(plan.wallHeight) + ' мм').join(', ')]);
  }
  if (m.openCeilingArea > 0 && rows.length) rows.push(['Второй свет', area(m.openCeilingArea)]);
  const connectors = lines.filter(l => l.id.endsWith('-connector'));
  const sizes = unique(connectors.map(size));
  if (connectors.length) rows.push(['Соединение', join(CONNECTOR_TYPES[s.connectorType] || 'термобрус', sizes && profile(sizes))]);
  if (panels.length || stock.length) {
    const lengths = stock.length ? unique(stock.map(l => l.id.split('-').at(-1))) : mm(calculation.inputs.formulas.panelLength);
    if (lengths) rows.push(['Длина панелей', lengths + ' мм']);
    if (internal && s.wastePercent != null) rows.push(['Запас СИП', s.wastePercent + ' %']);
  }
  const partitionPanels = panels.filter(l => l.id.startsWith('sip:panel-partitions'));
  if (partitionPanels.length || (stock.length && lines.some(l => l.id.startsWith('sip:install-partitions')))) {
    const thicknesses = unique(partitionPanels.map(l => l.catalogName?.match(/[×хx](\d+)\s*мм/i)?.[1]));
    partitions.push(['СИП', join((thicknesses || s.partitionThickness) + ' мм', family(s.partitionPanelFamily))]);
  }
  const frame = lines.filter(l => l.id.startsWith('sip:partition-board'));
  if (frame.length) partitions.push(['Каркас', profile(unique(frame.map(l => l.id.match(/\d+[×xх]\d+/)?.[0] || size(l) || s.partitionFrameSection)))]);
  if (lines.some(l => l.id.startsWith('sip:partition-reinforcement'))) partitions.push(['Усиление', 'Включено']);
  if (!partitions.length && lines.some(l => /перегород/i.test(l.estimateGroup))) partitions.push(['Перегородки', coverage(lines.filter(l => /перегород/i.test(l.estimateGroup)))]);
  for(const p of calculation.internal?.layers?.panels||[]){
    const fill=p.core.map(l=>l.mm).join(' + ');
    if(fill||p.faces.length)partitions.push([p.id,join(fill&&'Заполнение '+fill+' мм',...p.faces.map(f=>join(f.group,
      f.film!=='none'&&'плёнка',f.batten!=='none'&&('обрешётка '+(f.batten==='metal'?'металл':profile(f.batten))),
      ({timber:'имитация бруса',tile:'ГКЛВ + плитка',paint:'ГКЛ + окраска',wallpaper:'ГКЛ + обои',drywall:'ГКЛ',none:'без обшивки'})[f.finish])))]);
  }
  return { rows, partitions };
}

const runningMetres = qty => formatNumber(qty, 2) + ' м';
function trimRow(internal, label, description, material, installed) {
  return [label, material && join(description, installed > 0 && 'Длина ' + runningMetres(installed),
    (internal ? 'К закупке ' : 'В смете ') + runningMetres(material.qty))];
}
function facadeTrims(lines, trim, internal) {
  if(!trim)return [];
  return [
    ['corners','Углы фасада','Стыки облицовки',trim.outerCornerLength+trim.innerCornerLength],
    ['startLength','Стартовая планка','По низу стен',trim.startLength],
    ['finishLength','Финишная планка','Верхняя кромка отделки',trim.finishLength],
    ['openingTrimLength','Обрамление','По периметру проёмов',trim.openingTrimLength],
    ['jointLength','Соединительные планки','Стыки панелей',trim.jointLength],
    ['sills','Отливы','Под окнами',trim.sillLength],
  ].flatMap(([suffix,label,note,length])=>{
    const rows=lines.filter(l=>l.kind!=='labor' && (l.id==='external:'+suffix || l.id.endsWith('-'+suffix)));
    return rows.map(row=>trimRow(internal,rows.length>1?row.name:label,note,row,rows.length===1?length:0));
  });
}
function roofRows(project, calculation, find, internal) {
  const s = project.settings.roof, roof = calculation.roof, r = roof.rafterStructure;
  const form = ROOF_FORM_OPTIONS.find(item => item.value === roofFormValue(s))?.label;
  const overhang = (keys, fallback) => hasSeparateOverhangs(s)
    ? keys.map(k => mm(roofOverhangValue(s, k, fallback))).join(' / ') + ' мм'
    : mm(roof[fallback]) + ' мм';
  const covering = find('flat-waterproof-top') ? 'Рулонная гидроизоляция' :
    find('cover') ? ROOF_COVERINGS[s.covering] || 'профлист С-21' : 'Не включено';
  return [
    ['Тип', join(form, ROOF_TYPES[s.type], area(roof.totalArea))],
    ['Покрытие', covering],
    trimRow(internal,'Карнизная планка','Нижний край скатов',find('eave-trim'),roof.mainEaveLength),
    trimRow(internal,'Торцевая планка','Боковые края скатов',find('verge-trim'),roof.mainVergeLength),
    trimRow(internal,'Планка конька','Стык скатов',find('ridge'),find('ridge-work')?.qty),
    ['Облицовка фронтонов',roof.gableFinish==='roof' && roof.mainGableArea>0 && find('cover') && join(covering,area(roof.mainGableArea))],
    ['Добавка к длине кровли', internal && find('ridge') && calculation.inputs.links?.roofRidgeFromPlan && calculation.inputs.formulas.roofRidgeExtra>0 && runningMetres(calculation.inputs.formulas.roofRidgeExtra)+' по настройке расчёта конька'],
    ['Высота конька', ['gable', 'hip'].includes(s.shape) && s.ridgeHeight > 0 && mm(s.ridgeHeight) + ' мм'],
    ['Карнизный свес', s.shape === 'gable' && overhang(['overhangFirstM','overhangSecondM'], 'eaveOverhang')],
    ['Торцевой свес', s.shape === 'gable' && overhang(['overhangFrontM','overhangBackM'], 'gableOverhang')],
    ['СИП скатов', find('sip-panel') && join(roofPanelThickness(project) + ' мм', family(project.settings.sip.ceilingPanelFamily))],
    ['Уклон', roof.flatSlopePercent > 0 && s.shape === 'flat' && formatNumber(roof.flatSlopePercent, 2) + ' %'],
    ['Ориентация СИП', find('sip-panel') && ({x:'Вдоль ската', y:'Поперёк ската'}[project.settings.productionCutting?.roofDirection] || 'Автоматически')],
    ['Каркас СИП', find('sip-frame') && join(size(find('sip-frame')) && profile(size(find('sip-frame'))), roof.sipFrameStep && 'шаг ' + mm(roof.sipFrameStep) + ' мм')],
    ['Стропила', r && roof.mainColdSlopeArea > 0 && find('rafters') && join(
      { layered:'Наслонные', hanging:'Висячие', truss:'Фермы' }[r.system], r.section && profile(r.section), r.step && 'шаг ' + mm(r.step) + ' мм')],
    ['Мауэрлат', find('mauerlat-timber') && profile(roof.mauerlatProfile)],
    ['Обрешётка', find('lath') && roof.lathStep > 0 && 'Шаг ' + mm(roof.lathStep) + ' мм'],
    ['Фронтоны', join(find('gable-sip-panel') && 'СИП ' + project.settings.sip.wallThickness + ' мм', find('gable-frame') && 'Каркас')],
    ['Утепление', find('open-rafter-insulation') && join('Минвата ' + mm(calculation.inputs.formulas.rafterInsulationThicknessM) + ' мм', area(roof.insulatedRafterArea))],
    ['Плёнки', join(find('membrane') && 'Гидроветрозащита', find('open-rafter-vapor') && 'Пароизоляция')],
    ['Водоотведение', find('gutter') && 'Водосток ' + formatNumber(roof.gutterLength, 2) + ' м'],
    ['Снегозадержатели', find('snow-guard-kits') && 'Включены'],
  ];
}

function platformGroups(project, calculation, lines, roofLines, add, internal) {
  const settings = project.settings.terrace;
  const has = key => lines.some(l => l.id === 'terrace:' + key);
  const counters = {};
  if (lines.some(line=>line.id.startsWith('terrace:balcony-'))) {
    for (const b of calculation.terrace?.balconies||[]) {
      add(b.id,b.name,'extensions',[
        ['Размер',mm(b.w)+' × '+mm(b.h)+' мм · '+area(b.w*b.h)],
        ['Отметка пола', b.deckHeightMm+' мм'],
        ['Настил',has('balcony-deck') && profile(settings.deckBoard)],
        ['Рама и лаги',has('balcony-frame-board') && profile(PLATFORM_FRAME_PROFILE)],
        ['Наружные стойки',b.posts.length ? b.posts.length+' шт. · '+profile(b.posts[0].profile) : 'Общие опоры'],
        ['Ограждение',has('balcony-railing-work') && b.railingSettings.heightMm+' мм · '+formatNumber(b.railing.runs.reduce((sum,r)=>sum+r.lengthMm,0)/1000,2)+' м'],
      ]);
    }
  }
  for (const t of project.plan.platforms.filter(t => t.include !== false)) {
    const prefix = 'roof:platform-' + t.id + '-';
    const ownRoof = roofLines.filter(l => l.id.startsWith(prefix));
    const result = calculation.roof.terraceRoofs?.find(e => e.platform.id === t.id)?.result;
    const posts = ownRoof.some(l => l.id.startsWith(prefix + 'posts'));
    const shared = t.roof?.mode === 'shared' && result && roofLines.length;
    const deck = platformDeckEnabled(t, settings) && has('deck');
    const joists = t.joistsEnabled !== false && has('frame-board');
    const stairs = has('steps') ? platformStairs(t) : [];
    const railing = t.railings?.length && lines.some(l => l.id.startsWith('terrace:railing-material-'));
    if (!deck && !joists && !stairs.length && !railing && !shared && !ownRoof.length && !lines.some(l => l.kind === 'labor')) continue;
    const title = t.kind === 'porch' ? 'Крыльцо' : 'Терраса';
    const number = counters[title] = (counters[title] || 0) + 1;
    add('platform-' + t.id, title + (number > 1 ? ' ' + number : ''), 'extensions', [
      ['Размер', mm(t.w) + ' × ' + mm(t.h) + ' мм'],
      ['Настил', deck ? (settings?.deckBoard === '28x145' ? 'Строганая доска 28×145 мм' : 'Доска 45×145 мм') : 'Нет'],
      ['Лаги', joists ? join(PLATFORM_FRAME_PROFILE + ' мм', 'шаг ' + (t.joistSpacingMm || 500) + ' мм') : 'Нет'],
      ...[['eave-trim','Карнизная планка'],['verge-trim','Торцевая планка'],['ridge','Планка конька']].map(([key,title])=>
        trimRow(internal,title,'Кровля площадки',ownRoof.find(l=>l.id===prefix+key),ownRoof.find(l=>l.id===prefix+key+'-work')?.qty)),
      ['Кровля', shared ? 'Общая с домом' : ownRoof.length && join(ROOF_TYPES[t.roof?.mode] || 'Отдельная',
        ownRoof.some(l => l.id === prefix + 'cover') && ROOF_COVERINGS[project.settings.roof.covering])],
      ['Столбы', posts && result && join(result.postCount + ' шт.', result.postSection && profile(result.postSection))],
      ...stairs.map((s,i)=>[stairs.length===1?'Лестница':'Лестница №'+(i+1), join(s.steps+' ступ.', 'ширина '+mm(s.stairWidth)+' мм', 'глубина '+mm(s.depth)+' мм', s.area.toLocaleString('ru-RU',{maximumFractionDigits:6})+' м²')]),
      ['Ограждение', railing && 'Высота ' + (t.railingSettings?.heightMm || 950) + ' мм'],
    ]);
  }
}

function openingRows(project, calculation, lines) {
  const openings = calculation.metrics.floorPlans.flatMap(({ plan }) => plan.openings || []).filter(o => o.includeInEstimate !== false);
  const products = new Map((project.windowProducts || []).map(p => ['openings:window-product-' + p.id, p]));
  const counts = new Map();
  for (const line of lines) {
    const index = line.id.match(/^openings:opening-(\d+)$/)?.[1];
    const product = products.get(line.id);
    const o = product ? openings.find(o => o.id === product.openingId) : openings[index];
    if (!o && !product) continue;
    const title = product?.kind==='door' ? 'Стеклянные двери ПВХ' : product || o.type === 'window'
      ? o?.windowType === 'panoramic' ? 'Панорамные окна' : 'Окна'
      : o.doorType === 'garage' ? (o.garageDoorType === 'roller-shutter' ? 'Роллетные ворота' : 'Секционные ворота') + (o.garageDrive==='electric'?' · электропривод':o.garageDrive==='manual'?' · ручной подъём':'')
      : o.entranceDoorType === 'thermal-break' ? 'Двери с терморазрывом' : 'Входные двери';
    counts.set(title, (counts.get(title) || 0) + (product ? Number(line.qty) : 1));
  }
  return [
    ...Array.from(counts, ([title, count]) => [title, count + ' шт.']),
    ['Монтаж', lines.some(l => l.kind === 'labor' && /:work-|:window-installation-|монтаж/i.test(l.id + ' ' + l.name)) ? 'Включён' : 'Не включён'],
  ];
}

// Keep identical room finishes together. The detailed room breakdown remains in the estimate.
function finishRows(data) {
  const finishes = new Map();
  for (const block of data.blocks || []) {
    const value = block.text || block.paragraphs?.join(' ');
    if (!value) continue;
    if (!finishes.has(value)) finishes.set(value, []);
    finishes.get(value).push(block.title);
  }
  return Array.from(finishes, ([value, rooms]) => [rooms.join(', '), value]);
}

// Read the final project values before presentation-only estimate grouping.
export function buildEstimateParameters(project, calculation, options = project.settings.print || {}, {internal = false} = {}) {
  const assembly=includesKitAssembly(calculation.sections||[],options);
  const sections = (calculation.sections || []).map(section => ({
    ...section, lines: section.lines.filter(l => Number(l.qty) > 0 && (!l.autoCabin||assembly) && isClientLineIncluded(section, l, options)),
  })).filter(section => section.lines.length);
  const groups = [];
  const exclusions = [];
  if (options.includeLabor === false) exclusions.push(['Монтаж', 'Исключён']);
  if (options.includeAccessories === false) exclusions.push(['Крепёж и расходники', 'Исключены']);
  if (options.excludedEstimateLayers?.length) {
    for (const stage of estimateLayerStages(calculation)) {
      const off = stage.layers.filter(l => options.excludedEstimateLayers.includes(l.id));
      if (off.length) exclusions.push([stage.title, off.length === stage.layers.length ? 'Весь раздел' : off.map(l => l.title).join(', ')]);
    }
  }
  function add(key, title, target, pairs) {
    const rows = pairs.filter(([, value]) => value).map(([label, value]) => [
      label, String(value).replace(/(\d) (мм|м²|м|шт\.|%)(?= |$)/g, '$1\u00a0$2'),
    ]);
    if (rows.length) groups.push({ key, title, target, rows });
  }
  if (sections.length) add('excluded', 'Исключено из сметы', 'scope', exclusions);
  const linesFor = key => sections.find(s => s.key === key)?.lines || [];
  for (const section of sections) {
    const { key, lines } = section;
    const find = id => lines.find(l => l.id === key + ':' + id);
    const before = groups.length;
    if (key === 'foundation') add(key, 'Фундамент и обвязка', key, foundationRows(calculation.foundation, find, project.settings.piles, internal));
    else if (key === 'sip') {
      const { rows, partitions } = sipRows(project, calculation, section, lines, internal);
      add(key, 'СИП-конструкции', key, rows);
      add('partitions', 'Перегородки', 'partitions', partitions);
    } else if (key === 'roof') add(key, 'Кровля', key, roofRows(project, calculation, find, internal));
    else if (key === 'openings') add(key, 'Окна, двери и ворота', key, openingRows(project, calculation, lines));
    else if (key === 'terrace') platformGroups(project, calculation, lines, linesFor('roof'), add, internal);
    else {
      const data = scopeDescription(key, project, calculation, lines.length, lines);
      if (key === 'engineering') {
        add(key, 'Инженерия', key, data.systems);
      } else if (key === 'delivery') add(key, 'Доставка', key, [
          find('total') ? ['Расчёт','Доставка материалов одной суммой'] : ['Маршрут',data.summary],
          ...lines.filter(l=>['delivery:cabin','delivery:cabinTrip','delivery:waste'].includes(l.id))
          .map(l=>[l.name,l.qty+' '+l.unit])]);
      else if (key === 'external' || key === 'internal') {
        const supplied = lines.some(l => l.kind !== 'labor');
        add(key, section.title, key, supplied ? [
          ['Отделка', !data.blocks?.length && data.summary], ...finishRows(data),
          ['Отделка фронтонов', key==='external' && calculation.exterior?.gableArea>0 && join('В составе фасада',area(calculation.exterior.gableArea))],
          ...(key==='external'?facadeTrims(lines,calculation.exterior?.trim,internal):[]),
          ['Дополнительно', key === 'external' && data.details],
          ['Межкомнатные двери', key === 'internal' && calculation.inputs.internal.doors > 0 && calculation.inputs.internal.doors + ' шт.'],
        ] : [['Учтено', coverage(lines)]]);
      }
    }
    if (groups.length === before) add(key, section.title, 'scope', [['Учтено', coverage(lines)]]);
  }
  if (project.services.terrace && !linesFor('terrace').length) {
    platformGroups(project, calculation, linesFor('terrace'), linesFor('roof'), add, internal);
  }
  return groups;
}
