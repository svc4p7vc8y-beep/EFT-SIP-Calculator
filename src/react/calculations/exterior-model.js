import {projectSoffit} from './roof-soffit.js';
import {normalizeWallFinishes,facadeFinishLayout} from './facade-finish-layout.js';
import { calculatePlanMetrics } from '../../calculations/plan-metrics.js';

export const EXTERIOR_TYPES = [
  { value: 'siding', label: 'Виниловый сайдинг' }, { value: 'wood', label: 'Имитация бруса' },
  { value: 'metal', label: 'Профлист С-21' }, { value: 'metal-st15', label: 'Профлист ST-15' }, { value: 'brick', label: 'Панели под кирпич' },
  { value: 'bitumen', label: 'Битумная фасадная плитка (HAUBERK)' },
];
export const DEFAULT_EXTERIOR = {
  layoutMode:'global',wallFinishes:{},gableFinishMode:'auto',
  sidingTone: 'light', openingTone: 'auto', assemblyVersion: 1, cladding: 'siding', shares: { siding: 50, wood: 50, metal: 0, 'metal-st15': 0, brick: 0, bitumen: 0 },
  legacyMetalType: 'metal',
  reserve: 10, insulationEnabled: true, windEnabled: true, counterEnabled: true, crossBattens: 'auto',
  insulationSpacing: 0.6, battenSpacing: 0.4, membraneRollArea: 70, insulationPackageVolume: 0.3,
  sidingPanelArea: 0.84, brickPanelArea: 0.44, bitumenPackageArea: 2,
  woodThickness: 16, woodWidth: 145, woodWorkingWidth: 135, woodLength: 6,
  painting: false, paintCoats: 2, paintConsumption: 0.12, primerConsumption: 0.1,
  trimsEnabled: true, trimMaterial: 'auto', trimAuto: true, outerCornerLength: 0, innerCornerLength: 0,
  openingTrimLength: 0, sillLength: 0, startLength: 0, finishLength: 0, jointLength: 0,
  ventilationMesh: true, fastenersPerM2: 10, bitumenNailsPerM2: 40, tapePerM2: 1,
  soffitEnabled: false, soffitAuto: true, soffitTerraces: true, soffitAlongRafters: true, soffitType: 'soffit', soffitPaint: false,
  soffitArea: 0, soffitTrimLength: 0,
  outdoorEnabled: false, lights: 0, sockets: 0, lightingLine: 0, socketLine: 0, boxes: 0, circuits: 0,
  accessEnabled: false,
  plinthEnabled: false, plinthAuto: true, plinthPerimeter: 0, plinthHeight: .6,
  plinthMaterial: 'metal', plinthRows: 2, plinthVerticalLength: 0,
  plinthExtraPiles: 0, plinthTrims: true, plinthCoating: true,
};
const n = value => Math.max(0, Number(value) || 0);
const r = (value, digits = 3) => Number(value.toFixed(digits));
const ceilPack = (qty, pack) => qty > 0 ? Math.ceil((qty - 1e-9) / pack) * pack : 0;
export function normalizeExterior(raw = {}) {
  const result = { ...DEFAULT_EXTERIOR, ...raw, shares: { ...DEFAULT_EXTERIOR.shares, ...raw.shares } };
  if (![...EXTERIOR_TYPES.map(item => item.value), 'combined'].includes(result.cladding)) result.cladding = 'siding';
  if (!['metal','metal-st15','brick'].includes(result.plinthMaterial)) result.plinthMaterial = 'metal';
  if (!['metal','metal-st15'].includes(result.legacyMetalType)) result.legacyMetalType = 'metal';
  if (!['soffit','wood','metal','metal-st15'].includes(result.soffitType)) result.soffitType = 'soffit';
  result.layoutMode=raw.layoutMode==='walls'?'walls':'global';
  result.wallFinishes=normalizeWallFinishes(raw.wallFinishes);
  return result;
}
function corners(plan) {
  const p = plan.house?.points;
  if (!Array.isArray(p) || p.length < 3) return { outer: 4, inner: 0 };
  let area = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; area += a.x * b.y - b.x * a.y; });
  let outer = 0, inner = 0;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], c = p[(i + 2) % p.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-8) return;
    if (cross * area > 0) outer++; else inner++;
  });
  return { outer, inner };
}
export function exteriorGeometry(project, metrics, roof = {}) {
  const floors = [project.plan, ...(project.upperFloors || []).slice(0, Math.max(0, (Number(project.meta?.floors) || 1) - 1))];
  let outerCornerLength = 0, innerCornerLength = 0, openingTrimLength = 0, sillLength = 0, groundDoors = 0;
  floors.forEach((plan, floor) => {
    const c = corners(plan), h = n(plan.wallHeight);
    outerCornerLength += c.outer * h; innerCornerLength += c.inner * h;
    (plan.openings || []).filter(o => o.outer && o.include !== false).forEach(o => {
      openingTrimLength += 2 * n(o.height) + n(o.width);
      if (o.type === 'window') sillLength += n(o.width);
      else if (floor === 0) groundDoors += n(o.width);
    });
  });
  const bottom = calculatePlanMetrics(floors[0]), top = calculatePlanMetrics(floors.at(-1));
  const g = roof.geometry || {};
  const roofW = n(g.roofSpan), roofL = n(g.roofLength);
  // Older reports may contain only dimensions. Prefer the actual installed surfaces.
  let soffitLayout=null;
  if(project.settings.external?.soffitEnabled && project.services.roof!==false){
    try { soffitLayout=projectSoffit(project,metrics,roof); }
    catch { /* The warning below keeps a failed roof from blocking the rest of the estimate. */ }
  }
  const wallW = n(project.plan.house?.w), wallL = n(project.plan.house?.h);
  const soffitArea = soffitLayout?.area ?? Math.max(0, roofW * roofL - wallW * wallL);
  const soffitTrimLength = soffitLayout?.trim ?? (soffitArea ? 2 * (roofW + roofL + wallW + wallL) : 0);
  return { facadeArea: metrics.exteriorWallNetArea, plinthPerimeter: bottom.perimeter, plinthCorners: corners(floors[0]).outer + corners(floors[0]).inner, outerCornerLength, innerCornerLength, openingTrimLength, sillLength,
    startLength: Math.max(0, bottom.perimeter - groundDoors), finishLength: top.perimeter, soffitLayout, soffitArea, soffitTrimLength };
}
// The roof and facade share one owner for the external gable skin.
export function gableFinishMode(project, links) {
  const { gableFinishMode: mode, layoutMode, facadeArea } = project.settings.external;
  if (!project.services.externalFinish || mode === 'none') return 'none';
  // Zero manual area also allows an estimate for soffits or lighting alone.
  if (mode !== 'roof' && mode !== 'facade' && layoutMode !== 'walls' &&
      !links.externalFinishFromPlan && !n(facadeArea)) return 'none';
  // Roofing is an explicit cladding choice, never a fallback for disabled walls.
  return mode === 'roof' ? 'roof' : 'facade';
}

export function calculateExterior(project, metrics, roof = {}, linked = {}, ends = [], measured = {}) {
  const s = normalizeExterior(project.settings.external), auto = {...exteriorGeometry(project, metrics, roof),...measured};
  const layout=s.layoutMode==='walls'?facadeFinishLayout(project,metrics.floorPlans?.map(f=>f.plan)):null;
  const wallArea=layout?layout.area:n(linked.facadeArea ?? s.facadeArea), reserve=1+n(s.reserve)/100;
  const gables=ends.map(end=>({...end,material:layout?s.wallFinishes?.[end.wallId]?.material:s.cladding}))
    .filter(end=>end.material==='combined'||EXTERIOR_TYPES.some(t=>t.value===end.material));
  const gableArea=gables.reduce((sum,end)=>sum+end.area,0);
  const area=wallArea+gableArea;
  const areas=Object.fromEntries(EXTERIOR_TYPES.map(({value})=>[value,layout
    ?layout.areas[value]+gables.reduce((sum,end)=>sum+(end.material===value?end.area:0),0)
    :area*(s.cladding==='combined'?n(s.shares[value])/100:Number(s.cladding===value))]));
  const fractions=Object.fromEntries(EXTERIOR_TYPES.map(({value})=>[value,area?areas[value]/area:0]));
  const trim = Object.fromEntries(['outerCornerLength', 'innerCornerLength', 'openingTrimLength', 'sillLength', 'startLength', 'finishLength', 'jointLength'].map(key => [key, n(s.trimAuto && key !== 'jointLength' ? auto[key] : s[key])]));
  const soffitArea = s.soffitEnabled ? n(s.soffitAuto ? auto.soffitArea : s.soffitArea) : 0;
  const soffitTrimLength = soffitArea ? n(s.soffitAuto ? auto.soffitTrimLength : s.soffitTrimLength) : 0;
  const warnings = [];
  if(roof.gableFinishWarning)warnings.push(roof.gableFinishWarning);
  if(gables.length<ends.length)warnings.push('У части фронтонов нет материала. Назначьте отделку основной стене под фронтоном.');
  if(layout?.unassignedArea>.001)warnings.push(`Без отделки: ${r(layout.unassignedArea)} м². Назначьте материал стене или участку, чтобы включить эту площадь в смету.`);
  if(layout?.staleWallIds.length)warnings.push(`Стены удалены или изменён контур: ${layout.staleWallIds.join(', ')}. Проверьте назначения отделки.`);
  if (s.soffitEnabled && s.soffitAuto && !roof.geometry) warnings.push('Для автоматической подшивки включите расчёт кровли или задайте площадь вручную.');
  const sum = Object.values(fractions).reduce((a,b) => a+b,0);
  if (!layout && Math.abs(sum - 1) > 0.0001) warnings.push(`Доли комбинированной отделки составляют ${r(sum * 100)}%, должно быть 100%.`);
  if (!s.counterEnabled && area) warnings.push('Вентиляционная контробрешётка отключена: подтвердите допустимость выбранной фасадной системы.');
  if (s.insulationEnabled && !s.windEnabled && area) warnings.push('Утепление включено без ветровлагозащиты: проверьте проектный узел.');
  if (n(s.woodWorkingWidth) > n(s.woodWidth)) warnings.push('Рабочая ширина имитации не может превышать полную ширину доски.');
  if (project.plan.house?.points?.length > 4 || (project.plan.rooms || []).some(room => room.extension)) warnings.push('Для сложного контура проверьте вручную углы и доборы.');
  if (s.soffitEnabled && s.soffitAuto && roof.geometry && !auto.soffitLayout) warnings.push('Не удалось определить участки подшивки. Площадь оценена по габаритам кровли, проверьте вручную.');
  if (s.outdoorEnabled && (n(s.lights) + n(s.sockets)) > 0 && n(s.circuits) === 0) warnings.push('Защита наружных электрических групп не включена: подтвердите, что она учтена в щите.');
  const catalog = new Map([...project.priceMat, ...project.priceLab].map(item => [item.id, item]));
  const lines = [];
  const add = (id, key, qty, group, name, unit) => {
    if (!(qty > 0) || !project.services.externalFinish) return;
    const item = catalog.get(id);
    if (!item) warnings.push(`Нет позиции прайса ${id}.`);
    lines.push({ id: `external:${key}`, section: 'external', catalogId: id, name: name || item?.name || id,
      kind: item?.kind || (id.includes('LAB') ? 'labor' : 'material'), unit: unit || item?.unit || 'шт', qty: r(qty, /м[³3]/.test(unit || item?.unit || '') ? 6 : 3), price: n(item?.price), source: 'exterior-assembly', estimateGroup: group });
  };
  const timber = (key, length, width, thickness, id, group, name) => {
    const boards = Math.ceil(Math.max(0, length * reserve - 1e-9) / 6);
    add(id, key, boards * 6 * width * thickness, group, `${name} · ${boards} шт × 6 м`, 'м³');
  };
  const insulationArea = s.insulationEnabled ? area : 0;
  const base = 'Утепление и основание фасада';
  if (insulationArea) {
    add('MAT-100', 'insulation', ceilPack(insulationArea * .05 * reserve, Math.max(.001,n(s.insulationPackageVolume))), base);
    add('LAB-055', 'insulation-work', insulationArea, base);
    timber('insulation-frame', insulationArea / Math.max(.1,n(s.insulationSpacing)), .05,.05,'MAT-096',base,'Каркас утепления 50×50 мм');
    add('EXT-LAB-FRAME', 'insulation-frame-work', insulationArea, base);
  }
  if (s.windEnabled && area) {
    add('MAT-097','wind',Math.ceil(area * reserve / Math.max(1,n(s.membraneRollArea))),base);
    add('LAB-048','wind-work',area,base);
    add('EXT-MAT-TAPE','membrane-tape',area * n(s.tapePerM2) * reserve,base);
  }
  if (s.counterEnabled && area) {
    timber('counter', area / Math.max(.1,n(s.battenSpacing)) + trim.openingTrimLength + trim.sillLength,.05,.05,'MAT-096',base,'Вентиляционная контробрешётка 50×50 мм');
    add('LAB-050','counter-work',area,base);
  }
  const crossArea = s.crossBattens === 'on' ? area : s.crossBattens === 'off' ? 0 : areas.metal + areas['metal-st15'];
  if(crossArea) {
    timber('cross-battens',crossArea / Math.max(.1,n(s.battenSpacing)),.1,.025,'MAT-098',base,'Поперечная обрешётка 100×25 мм');
    add('LAB-051','cross-battens-work',crossArea,base);
  }
  if (area && s.ventilationMesh && s.counterEnabled) add('EXT-MAT-MESH','vent-mesh',(trim.startLength + trim.finishLength) * reserve,base);
  if (area && (s.insulationEnabled || s.counterEnabled || crossArea)) add('EXT-MAT-SCREW','frame-fasteners',Math.ceil(area * n(s.fastenersPerM2) * reserve),base,'Крепёж основания фасада (уточнить длину по узлу)');
  const wood = (a,key,group) => {
    const length = Math.max(.1,n(s.woodLength)), width = Math.max(.001,n(s.woodWidth)/1000), working = Math.max(.001,Math.min(n(s.woodWorkingWidth),n(s.woodWidth))/1000);
    const count = Math.ceil(a * reserve / (working * length) - 1e-9);
    add('MAT-105',key,count * length * width * n(s.woodThickness)/1000,group,`Имитация бруса ${s.woodThickness}×${s.woodWidth}×${length * 1000} мм · ${count} досок`, 'м³');
  };
  const paint = (a,key,group) => {
    if(!a) return;
    add('EXT-MAT-PRIMER',`${key}-primer`,a * n(s.primerConsumption) * reserve,group);
    add('EXT-LAB-PRIMER',`${key}-primer-work`,a,group);
    add('MAT-107',`${key}-paint`,a * n(s.paintConsumption) * Math.ceil(n(s.paintCoats)) * reserve,group);
    add('LAB-066',`${key}-paint-work`,a * Math.ceil(n(s.paintCoats)),group,'Окраска деревянной отделки · площадь × число слоёв');
  };
  EXTERIOR_TYPES.forEach(type => {
    const a = areas[type.value], group = `Облицовка · ${type.label}`;
    if (!a) return;
    const key = type.value;
    if (key === 'siding') { add('EXT-MAT-SIDING',key,Math.ceil(a * reserve / Math.max(.01,n(s.sidingPanelArea))),group,`Виниловый сайдинг · панель ${s.sidingPanelArea} м²`); add('EXT-LAB-SIDING',`${key}-work`,a,group); }
    if (key === 'brick') { add('EXT-MAT-BRICK',key,Math.ceil(a * reserve / Math.max(.01,n(s.brickPanelArea))),group,`Полимерная панель под кирпич · ${s.brickPanelArea} м²`); add('EXT-LAB-BRICK',`${key}-work`,a,group); }
    if (key === 'wood') { wood(a,key,group); add('LAB-049',`${key}-work`,a,group); if (s.painting) paint(a,'wood',group); }
    if (key === 'metal' || key === 'metal-st15') { add(key === 'metal-st15' ? 'MAT-245' : 'MAT-041',key,a * reserve,group); add('LAB-054',`${key}-work`,a,group); }
    if (key === 'bitumen') {
      add('EXT-MAT-BITUMEN',key,ceilPack(a * reserve,Math.max(.01,n(s.bitumenPackageArea))),group);
      add('EXT-LAB-BITUMEN',`${key}-work`,a,group);
      add('MAT-111','facade-osb',Math.ceil(a * reserve / 3.125),group);
      add('LAB-065','facade-osb-work',a,group);
      add('EXT-MAT-NAIL','bitumen-nails',Math.ceil(a * n(s.bitumenNailsPerM2) * reserve),group);
    }
    add('EXT-MAT-SCREW',`${key}-fasteners`,Math.ceil(a * n(s.fastenersPerM2) * reserve),group, key === 'bitumen' ? 'Крепёж основания ОСП фасада' : undefined);
  });
  if (s.trimsEnabled && area) {
    // Combined facade can choose one trim family or allocate by surface share.
    const trimShares = s.trimMaterial === 'auto' ? {
      PVC: fractions.siding + fractions.brick, WOOD: fractions.wood, METAL: fractions.metal + fractions['metal-st15'], BITUMEN: fractions.bitumen,
    } : { [s.trimMaterial]: 1 };
    const group = 'Углы, проёмы и доборы';
    Object.entries(trimShares).forEach(([family, share]) => {
      if(!share) return;
      add(`EXT-MAT-${family}-CORNER`,`${family}-corners`,ceilPack((trim.outerCornerLength + trim.innerCornerLength) * share * reserve, family === 'PVC' ? 3 : 2),group);
      for (const [key,label] of [['openingTrimLength','Обрамления окон и дверей'],['startLength','Стартовая планка'],['finishLength','Финишная планка'],['jointLength','Соединительные планки']])
        add(`EXT-MAT-${family}-TRIM`,`${family}-${key}`,ceilPack(trim[key] * share * reserve, family === 'PVC' ? 3 : 2),group,`${label} · ${family === 'PVC' ? 'ПВХ' : family === 'WOOD' ? 'дерево' : family === 'BITUMEN' ? 'с гранулятом' : 'металл'}`);
    });
    add('EXT-MAT-SILL','sills',ceilPack(trim.sillLength * reserve,2),group);
    add('LAB-052','trims-work',Object.values(trim).reduce((a,b)=>a+b,0),group);
  }
  if (soffitArea) {
    const group = 'Подшивка свесов';
    if(s.soffitType === 'wood') wood(soffitArea,'soffit-wood',group);
    else add(s.soffitType === 'metal-st15' ? 'MAT-245' : s.soffitType === 'metal' ? 'MAT-041' : 'EXT-MAT-SOFFIT','soffit',soffitArea * reserve,group);
    add('LAB-053','soffit-work',soffitArea,group);
    timber('soffit-frame',soffitArea / Math.max(.1,n(s.battenSpacing)),.05,.05,'MAT-096',group,'Каркас подшивы 50×50 мм');
    add('LAB-050','soffit-frame-work',soffitArea,group);
    add('EXT-MAT-METAL-TRIM','soffit-trim',ceilPack(soffitTrimLength * reserve,2),group,'Профили примыкания подшивы (подобрать под материал)');
    add('LAB-052','soffit-trim-work',soffitTrimLength,group);
    add('EXT-MAT-SCREW','soffit-fasteners',Math.ceil(soffitArea * n(s.fastenersPerM2) * reserve),group);
    if (s.soffitType !== 'soffit') add('EXT-MAT-MESH','soffit-mesh',soffitTrimLength / 2 * reserve,group);
    if(s.soffitType === 'wood' && s.soffitPaint) paint(soffitArea,'soffit',group);
  }
  if(s.outdoorEnabled) {
    const group = 'Наружное освещение и розетки', lights = Math.ceil(n(s.lights)), sockets = Math.ceil(n(s.sockets)), length = n(s.lightingLine) + n(s.socketLine);
    add('EXT-MAT-LIGHT','lights',lights,group); add('LAB-074','lights-work',lights,group);
    add('EXT-MAT-SOCKET','sockets',sockets,group); add('LAB-079','sockets-work',sockets,group);
    add('EXT-MAT-PAD','electric-pads',lights + sockets,group);
    add('MAT-125','light-cable',n(s.lightingLine) * reserve,group); add('MAT-126','socket-cable',n(s.socketLine) * reserve,group);
    add('EXT-MAT-CONDUIT','conduit',length * reserve,group); add('LAB-072','electric-route-work',length,group);
    add('MAT-134','conduit-clips',Math.ceil(length / .5 * reserve),group);
    add('EXT-MAT-BOX','electric-boxes',Math.ceil(n(s.boxes)),group); add('LAB-073','electric-boxes-work',Math.ceil(n(s.boxes)),group);
    add('EXT-MAT-RCD','circuit-protection',Math.ceil(n(s.circuits)),group); add('EXT-LAB-RCD','circuit-protection-work',Math.ceil(n(s.circuits)),group);
  }
  if(s.accessEnabled && area) add('EXT-LAB-ACCESS','access',1,'Организация работ');
  const plinthPerimeter = n(s.plinthAuto ? auto.plinthPerimeter : s.plinthPerimeter);
  const plinthArea = s.plinthEnabled ? plinthPerimeter * n(s.plinthHeight) : 0;
  const plinthTubeLength = plinthArea ? plinthPerimeter * Math.ceil(n(s.plinthRows)) + n(s.plinthVerticalLength) : 0;
  const plinthTubePurchase = ceilPack(plinthTubeLength * reserve, 6);
  const extraPiles = plinthArea ? Math.ceil(n(s.plinthExtraPiles)) : 0;
  if (plinthArea) {
    const group = 'Отделка цоколя', family = s.plinthMaterial === 'brick' ? 'PVC' : 'METAL';
    add('EXT-MAT-PLINTH-TUBE','plinth-tube',plinthTubePurchase,group,`Труба профильная 50×25×2 мм · ${plinthTubePurchase / 6} шт × 6 м`);
    add('EXT-LAB-PLINTH-FRAME','plinth-frame-work',plinthTubeLength,group);
    if (s.plinthCoating) {
      add('EXT-MAT-PLINTH-COATING','plinth-coating',plinthTubeLength,group);
      add('EXT-LAB-PLINTH-COATING','plinth-coating-work',plinthTubeLength,group);
    }
    if (s.plinthMaterial === 'brick') {
      add('EXT-MAT-BRICK','plinth-cover',Math.ceil(plinthArea * reserve / Math.max(.01,n(s.brickPanelArea))),group);
      add('EXT-LAB-BRICK','plinth-cover-work',plinthArea,group);
    } else {
      add(s.plinthMaterial === 'metal-st15' ? 'MAT-245' : 'MAT-041','plinth-cover',plinthArea * reserve,group);
      add('LAB-054','plinth-cover-work',plinthArea,group);
    }
    add('EXT-MAT-SCREW','plinth-fasteners',Math.ceil(plinthArea * n(s.fastenersPerM2) * reserve),group,'Крепёж облицовки цоколя к металлическому каркасу');
    if(s.plinthTrims) {
      add(`EXT-MAT-${family}-CORNER`,'plinth-corners',ceilPack(auto.plinthCorners * n(s.plinthHeight) * reserve,family === 'PVC' ? 3 : 2),group);
      add(`EXT-MAT-${family}-TRIM`,'plinth-start',ceilPack(plinthPerimeter * reserve,family === 'PVC' ? 3 : 2),group,'Стартовый профиль цоколя');
      add('EXT-MAT-SILL','plinth-top',ceilPack(plinthPerimeter * reserve,2),group,'Верхний отлив цоколя');
      add('LAB-052','plinth-trim-work',2 * plinthPerimeter + auto.plinthCorners * n(s.plinthHeight),group);
    }
    // Existing foundation piles remain in foundation. Only explicit extra supports are added here.
    add('MAT-001','plinth-extra-piles',extraPiles,group,'Дополнительные сваи цоколя 108 мм × 2,5 м (сверх свайного поля)');
    add('LAB-004','plinth-extra-piles-work',extraPiles,group);
    if (!project.services.foundation) warnings.push('Цоколь опирается на существующие сваи; фундамент сейчас выключен в смете.');
  }
  return { settings: s, layout, auto, gableFinish:roof.gableFinish, wallArea, gables, gableArea, area, areas, trim, soffitArea, soffitTrimLength, plinthPerimeter, plinthArea, plinthTubeLength, plinthTubePurchase, extraPiles, lines, warnings };
}
