import { Cable, Droplets, Fan, Flame, Layers3, Waves } from 'lucide-react';
import { DEFAULT_ENGINEERING, EXTERNAL_SEWER_HINT, ELECTRIC_BOILER_POWERS, ENGINEERING_STAGES, GAS_BOILER_POWERS, HEATING_BOILERS, VENTILATION_SOLUTIONS } from '../calculations/engineering-model.js';
import { SYSTEM_VOLUMES } from '../calculations/engineering-sources.js';
import { NumberField, SelectField, Stat, Toggle } from './ui.jsx';
import { formatMoney, formatNumber } from '../utils/format.js';
import { changeEstimateLine } from '../state/estimate-edits.js';

const WATER_SOURCES = [
  { value: 'well', label: 'Колодец с погружным насосом' },
  { value: 'borehole', label: 'Скважина (справочно)' },
  { value: 'central', label: 'Центральный ввод / готовая точка' },
];
const SEWER_SYSTEMS = [
  { value: 'rings', label: 'Септик из колец КС 10.9' },
  { value: 'bio', label: 'Бюджетная станция биоочистки до 5 человек' },
  { value: 'central', label: 'Подключение к готовой сети' },
];

function subsystemTotal(lines, prefix) {
  return (lines || []).filter(line => line.estimateGroup?.startsWith(prefix)).reduce((sum, line) => sum + line.qty * line.price, 0);
}

function StageNote({ stage, subject }) {
  if (stage === 'rough') return <p className="engineering-stage-note rough"><strong>Черновая:</strong> считаются трассы, закладные и подготовка. Оборудование и финальные {subject} не устанавливаются.</p>;
  if (stage === 'prefinish') return <p className="engineering-stage-note prefinish"><strong>Предчистовая:</strong> трассы и точки готовы к финишному монтажу, но в смету не входят: {subject}.</p>;
  return <p className="engineering-stage-note complete"><strong>Полная:</strong> добавлены {subject}, подключение и пусконаладка.</p>;
}

function StageChoice({value,onChange}){
 const selected=ENGINEERING_STAGES.find(s=>s.value===value);
 return <div className="service-stage">
  <strong>Стадия готовности</strong>
  <div role="group" aria-label="Стадия готовности">
   {ENGINEERING_STAGES.map(item=><button type="button" key={item.value} aria-pressed={value===item.value} onClick={()=>onChange(item.value)}>{item.label.split(' · ')[0]}</button>)}
  </div>
  <small>{selected?.label.split(' · ')[1]}</small>
 </div>;
}

const systemLabels = {
  electric: ['Кабельные трассы', {socketPoints:'Подготовка розеток', switchPoints:'Выключатели', lightPoints:'Точки света', powerPoints:'Силовые точки', electricCircuits:'Группы в щите'}],
  sewer: ['Внутренняя канализация', {sewerPoints:'Точки слива'}],
  ventilation: ['Воздуховоды', {ventGrilles:'Решётки', supplyDevices:'Приточные точки', extractFans:'Вытяжные вентиляторы', roofPassages:'Проходки на кровле', transferGrilles:'Переточные решётки'}],
};
const fmtLength = value => Number(value).toLocaleString('ru-RU', {maximumFractionDigits:3});

function SystemVolumes({id, effective, calculation, commit, lines}) {
  const source = calculation.inputs.systems[id];
  const {mode, routes, pointMode, warnings} = source;
  const {length} = SYSTEM_VOLUMES[id];
  const [label, fields] = systemLabels[id];
  const update = patch => commit(next => { Object.assign(next.settings.engineering, patch); return next; });
  const switchMode = target => {
    if (mode === target) return;
    update({ [id+'PointsAuto']: pointMode !== 'manual', [id+'Auto']: target !== 'manual', [id+'FromRoutes']: target === 'routes',
      ...(target === 'manual' ? {[length]:effective[length]} : {}) });
  };
  const quantity = (...ids) => fmtLength(lines.reduce((sum,line) => sum + (ids.includes(line.catalogId) ? line.qty : 0),0));
  const automatic = pointMode !== 'manual';
  const pointHint = pointMode === 'placed' ? 'По расставленным элементам · ' + source.points + ' шт.'
    : pointMode === 'manual' ? 'Заданы вручную' : id === 'electric' ? 'Оценка по площади помещений' : 'По названиям мокрых помещений · ' + calculation.inputs.wetRooms;
  return <div className="service-stage water-volumes">
    <strong>{label}</strong>
    <div role="group" aria-label={'Источник длины · ' + label}>
      {Object.entries({plan:'По плану',routes:'По трассам',manual:'Вручную'}).map(([key,title]) =>
        <button type="button" key={key} aria-pressed={mode === key} disabled={key === 'routes' && !routes.count && mode !== key}
          onClick={() => switchMode(key)}>{title}</button>)}
    </div>
    {mode === 'manual' ? <NumberField label={label} suffix="м" step={0.001} value={effective[length]}
      onChange={value => update({[length]:value})}/> : <small>{source.formula} = {fmtLength(source.length)} м</small>}
    {mode === 'routes' && <small>Проверьте полноту схемы. Учтены перепады высот.{id === 'electric' && ' Запас и концы кабеля взяты из ведомости электрики.'}</small>}
    {mode !== 'routes' && <small>{routes.count ? 'На схеме · ' + fmtLength(routes.length) + ' м' : 'На активных этажах нет трасс.'}</small>}
    {id === 'electric' && mode !== 'routes' && effective.powerPoints > 0 && effective.cableRoute > 0 &&
      <small>Для силовых точек отдельно добавлен кабель 3×4 по 8 м на точку с запасом.</small>}
    {id === 'ventilation' && pointMode === 'placed' &&
      <small>Решётки и диффузоры взяты со схемы. Оборудование и проходки рассчитаны по помещениям.</small>}
    {id==="electric" && !automatic && <Toggle label="Отдельная линия на каждую силовую точку" checked={!!effective.dedicatedPowerLines} onChange={value=>update({dedicatedPowerLines:value})}/>}
    {warnings.map(text => <small role="status" key={text}>{text}</small>)}
    <p className="inspector-note">{id === 'electric'
      ? 'Монтаж ' + quantity('LAB-072') + ' м · кабель к закупке ' + quantity('MAT-125','MAT-126','MAT-127') + ' м'
      : id === 'ventilation' ? 'Монтаж ' + quantity('LAB-103') + ' м · воздуховоды к закупке ' + quantity('MAT-166','MAT-167') + ' м'
      : 'Трубы к закупке · Ø50 ' + quantity('ENG-MAT-SEWER50') + ' м · Ø110 ' + quantity('MAT-158') + ' м с учётом наружной трассы'}</p>
    <Toggle label={id === 'ventilation' ? 'Решётки и оборудование автоматически' : 'Точки автоматически'} checked={automatic} hint={pointHint}
      onChange={value => update({[id+'PointsAuto']:value, ...(!value ? Object.fromEntries(Object.keys(fields).map(k=>[k,effective[k]])) : {})})}/>
    <div className="form-grid four system-points">
      {Object.entries(fields).map(([key,title]) => <NumberField key={key} label={title} value={effective[key]} suffix="шт" step={1}
        disabled={automatic} onChange={value => update({[key]:value})}/>)}
    </div>
  </div>;
}

function ExternalSewer({effective,calculation,commit}) {
  const setLength = value => commit(next => {
    Object.assign(next.settings.engineering, {externalSewerLength:value, externalSewerConfirmed:true});
    return next;
  });
  return <div className="service-stage">
    <NumberField label="Наружная трасса" value={effective.externalSewerLength} suffix="м" onChange={setLength}/>
    {effective.sewerStage === 'rough' && <small>Наружная трасса учитывается с предчистовой стадии.</small>}
    {!effective.externalSewerLength && !effective.externalSewerConfirmed && <>
      <small role="status">{EXTERNAL_SEWER_HINT}</small>
      {calculation.engineering.pendingExternal && <button type="button" onClick={()=>setLength(10)}>Подтвердить прежние 10 м</button>}
      <button type="button" onClick={()=>setLength(0)}>Без наружной трассы</button>
    </>}
  </div>;
}

function WaterVolumes({effective, calculation, commit, lines}) {
  const { waterRoutes, formulas, wetRooms } = calculation.inputs;
  const mode = !effective.waterAuto ? 'manual' : effective.waterFromRoutes ? 'routes' : 'area';
  const update = patch => commit(next => {
    Object.assign(next.settings.engineering, {
      waterAuto: effective.waterAuto, waterPointsAuto: effective.waterPointsAuto, ...patch,
    });
    return next;
  });
  const switchMode = id => {
    if (mode === id) return;
    update({ waterAuto: id !== 'manual', waterFromRoutes: id === 'routes',
      ...(id === 'manual' ? {waterPipe: effective.waterPipe} : {}) });
  };
  const quantity = id => lines.find(line => line.catalogId === id)?.qty || 0;
  const fmt = number => Number(number).toLocaleString('ru-RU', {maximumFractionDigits: 3});
  return <div className="service-stage water-volumes">
    <strong>Длина труб водоснабжения</strong>
    <div role="group" aria-label="Источник длины труб">
      {Object.entries({area:'По площади',routes:'По трассам',manual:'Вручную'}).map(([id,label]) =>
        <button type="button" key={id} aria-pressed={id === mode} disabled={id === 'routes' && !waterRoutes?.length && mode !== id} onClick={() => switchMode(id)}>{label}</button>)}
    </div>
    {mode === 'area' && <small>Ориентир по помещениям · {fmt(calculation.metrics.roomArea)} м² × {fmt(formulas.waterPipeMetersPerM2)} м/м² = {fmt(effective.waterPipe)} м</small>}
    {mode === 'routes' && <small>ХВС, ГВС и рециркуляция с учётом высот · {waterRoutes.count} трасс · {fmt(effective.waterPipe)} м. Проверьте полноту схемы.</small>}
    {mode === 'manual' && <NumberField label="Внутренняя разводка" value={effective.waterPipe} step={0.001} suffix="м" onChange={waterPipe => update({waterPipe})}/>}
    {waterRoutes?.warning && (mode === 'routes' || !waterRoutes.length) && <small role="status">{waterRoutes.warning}</small>}
    <p className="inspector-note">В смете · монтаж {fmt(quantity('LAB-089'))} м · труба {fmt(quantity('MAT-159'))} м с запасом {fmt((effective.reserve - 1) * 100)}%</p>
    <Toggle label="Точки воды по помещениям" checked={effective.waterPointsAuto}
      hint={effective.waterPointsAuto ? `Мокрых помещений по названию · ${wetRooms} × ${fmt(formulas.waterPointsPerWetRoom)} = ${effective.waterPoints} шт.` : 'Количество задаётся вручную'}
      onChange={waterPointsAuto => update({waterPointsAuto, waterPoints: effective.waterPoints})}/>
    {!effective.waterPointsAuto && <NumberField label="Точки воды" value={effective.waterPoints} suffix="шт" step={1} onChange={waterPoints => update({waterPoints})}/>}
  </div>;
}

function BoreholePrice({project, lines, commit}) {
  const line = lines.find(row => row.id === 'engineering:borehole');
  const edit = project.estimateOverrides?.find(row => row.lineId === 'engineering:borehole');
  const update = (patch) => commit(next => {
    const override = next.estimateOverrides?.find(row => row.lineId === 'engineering:borehole');
    if (patch) changeEstimateLine(next, line, patch);
    else if (override) {
      delete override.price;
      delete override.excluded;
      if (!['qty','name','kind','unit'].some(key => override[key] !== undefined))
        next.estimateOverrides = next.estimateOverrides.filter(row => row !== override);
    }
    return next;
  });
  if (!line) return <button className="button" type="button" onClick={()=>update(null)}>Вернуть скважину в смету</button>;
  return <div className="borehole-price">
    <NumberField label="Скважина (справочно)" suffix="₽" min={0} step={1000} value={line.price}
      onChange={price=>update({price})}/>
    <small>Отдельная сумма на любой стадии. Изменение цены действует только в этом проекте.</small>
    {line.price <= 0 && <small role="status">Укажите стоимость скважины.</small>}
    {edit?.price != null && <button className="button" type="button" onClick={()=>update(null)}>Вернуть цену из прайса</button>}
  </div>;
}

function WaterEquipment({effective:s,set,borehole}) {
  if (s.waterStage==='rough') return null;
  const flag=(key,label)=><Toggle label={label} checked={!!s[key]} onChange={value=>set(key,value)}/>;
  return <div className="service-stage water-volumes">
    {borehole && <>
      {flag('boreholeEntry','Ввод от скважины и оборудование')}
      {s.boreholeEntry && <>
        <NumberField label="Скважина — дом" suffix="м" value={s.wellRoute} min={0} step={.5} onChange={value=>set('wellRoute',value)}/>
        {flag('frostProtection','Теплоизоляция и греющий кабель')}
        {flag('wellPump','Скважинный насос с подключением')}
        {flag('wellAutomation','Автоматика насоса с монтажом')}
        <small>Цены оборудования справочные. Насос подбирается по паспорту скважины.</small>
      </>}
    </>}
    {s.waterSource!=='well' && flag('mainFilter','Магистральный фильтр с монтажом')}
    {s.waterSource!=='well' && s.mainFilter && <small>Базовая фильтрация. Дополнительную водоподготовку подбирают по анализу воды.</small>}
    {s.waterStage==='complete' && <>
      {flag('storageHeater','Накопительный бойлер 80 л с монтажом')}
      {flag('sanitaryFixtures','Раковина с тумбой, унитаз и смесители')}
      {s.sanitaryFixtures && <>
        <NumberField label="Смесители" value={s.mixerCount??2} suffix="шт" min={0} step={1} onChange={v=>set('mixerCount',Math.round(v))}/>
        <small>Подключение считается по точкам. Душевая кабина выбирается в отделке санузла.</small>
      </>}
    </>}
  </div>;
}

export function EngineeringEditor({ project, calculation, commit, focus }) {
  const detailed = project.settings.engineering?.assemblyVersion === 1;
  const inlineWarnings = new Set();
  for (const [id, {service}] of Object.entries(SYSTEM_VOLUMES)) {
    if ((focus && focus !== service) || !project.services[service]) continue;
    for (const warning of calculation.inputs?.systems?.[id]?.warnings || []) inlineWarnings.add(warning);
    if (id === 'sewer') inlineWarnings.add(EXTERNAL_SEWER_HINT);
  }
  const otherWarnings = (calculation.engineering?.warnings || []).filter(warning => !inlineWarnings.has(warning));
  const effective = calculation.engineering?.settings || { ...DEFAULT_ENGINEERING, ...project.settings.engineering };
  const lines = calculation.sections.find(section => section.key === 'engineering')?.lines || [];
  const set = (key, value, manualGroup) => commit(next => {
    next.settings.engineering = { ...DEFAULT_ENGINEERING, ...next.settings.engineering, [key]: value };
    if (manualGroup) next.settings.engineering[`${manualGroup}Auto`] = false;
    return next;
  });
  const service = (key, value) => commit(next => { next.services[key] = value; return next; });
  const ventilationLabor = lines.filter(line => line.kind === 'labor' && (line.estimateGroup?.startsWith('Вентиляция') || line.id === 'engineering:vent-work'));
  const ventilationWork = project.services.engineeringVentilation ? <details className="ventilation-labor-summary"><summary>Монтаж вентиляции · {formatMoney(ventilationLabor.reduce((sum, line) => sum + line.qty * line.price, 0))}</summary><ul>{ventilationLabor.map(line => <li key={line.id}>{line.name}: {formatNumber(line.qty)} {line.unit} × {formatMoney(line.price)} = {formatMoney(line.qty * line.price)}</li>)}</ul><p>Количество и цену можно изменить в ведомости. Базовые ставки: воздуховоды 400 ₽/м, решётки 800 ₽/шт. <a href="https://frostsystems.ru/montazh-ventilyacii" target="_blank" rel="noreferrer">Рыночные ориентиры монтажа</a>; окончательная стоимость зависит от трасс и доступа.</p></details> : null;
  const borehole = effective.waterSource === 'borehole';
  const boreholePrice = borehole && <BoreholePrice {...{project,lines,commit}}/>;
  if (!detailed) return <>
    {project.services.engineeringPlumbing && <>
      <Toggle label="Скважина (справочно)" checked={borehole} onChange={on=>set('waterSource',on?'borehole':'central')}/>
      {boreholePrice}
    </>}
    <div className="internal-upgrade engineering-upgrade"><Layers3/><div><strong>Базовая комплектация инженерии</strong><p>Монтаж воздуховодов и решёток включён. Подробный режим добавит стадии, щит, колодец с насосом, канализацию и три схемы вентиляции.</p></div><button className="button primary" onClick={() => commit(next => { next.settings.engineering = { ...DEFAULT_ENGINEERING, ...next.settings.engineering, assemblyVersion: 1 }; return next; })}>Перейти на подробный расчёт</button></div>{ventilationWork}</>;

  return <div className="engineering-editor">
    {!focus&&<section className="engineering-overview">
      <Stat label="Электрика" value={project.services.engineeringElectric ? formatMoney(subsystemTotal(lines, 'Электрика')) : 'не включена'}/>
      <Stat label="Водоснабжение" value={project.services.engineeringPlumbing ? formatMoney(subsystemTotal(lines, 'Водоснабжение')) : 'не включено'}/>
      <Stat label="Канализация" value={project.services.engineeringSewerage ? formatMoney(subsystemTotal(lines, 'Канализация')) : 'не включена'}/>
      <Stat label="Вентиляция" value={project.services.engineeringVentilation ? formatMoney(subsystemTotal(lines, 'Вентиляция')) : 'не включена'}/>
      <Stat label="Отопление" value={project.services.engineeringHeating ? formatMoney(subsystemTotal(lines, 'Отопление')) : 'не включено'}/>
    </section>}
    {(!focus||focus==='common')&&<details className="internal-global" open><summary>Общие параметры</summary><div className="form-grid"><NumberField label="Запас линейных материалов" value={Math.round((effective.reserve - 1) * 100)} suffix="%" step={1} onChange={value => set('reserve', 1 + value / 100)}/><Toggle label="Схемы и разметка" checked={effective.includeDesign !== false} onChange={value => set('includeDesign', value)}/></div><p>Каждая система имеет свою стадию. Предчистовая комплектация оставляет готовые точки, но не добавляет финальные приборы.</p></details>}

    {(!focus||focus==='engineeringElectric')&&<section className={`engineering-block ${project.services.engineeringElectric ? 'enabled' : ''}`}>
      <header><div><Cable/><span><strong>Электрика</strong><small>Розетки, свет, силовые линии, щит и защита</small></span></div><Toggle label="Включить" checked={project.services.engineeringElectric} onChange={value => service('engineeringElectric', value)}/></header>
      {project.services.engineeringElectric ? <><StageChoice value={effective.electricStage} onChange={value => set('electricStage', value)}/><StageNote stage={effective.electricStage} subject="розетки, выключатели и светильники"/><SystemVolumes id="electric" {...{effective,calculation,commit,lines}}/><div className="engineering-toggles"><Toggle label="Щит и защита" checked={effective.electricPanel} onChange={value => set('electricPanel', value)}/><Toggle label="Контур заземления" checked={effective.electricGrounding} onChange={value => set('electricGrounding', value)}/></div></> : null}
    </section>}

    {(!focus||focus==='engineeringPlumbing')&&<section className={`engineering-block ${project.services.engineeringPlumbing ? 'enabled' : ''}`}>
      <header><div><Droplets/><span><strong>Водоснабжение</strong><small>Скважина, колодец или готовый ввод и разводка</small></span></div><Toggle label="Включить" checked={project.services.engineeringPlumbing} onChange={value => service('engineeringPlumbing', value)}/></header>
      {project.services.engineeringPlumbing ? <><div className="form-grid"><StageChoice value={effective.waterStage} onChange={value => set('waterStage', value)}/><SelectField label="Источник воды" value={effective.waterSource} options={WATER_SOURCES} onChange={value => set('waterSource', value)}/></div>
        {boreholePrice}
        <WaterEquipment {...{effective,set,borehole}}/>
        <StageNote stage={effective.waterStage} subject="сантехприборы"/><WaterVolumes {...{effective,calculation,commit,lines}}/><div className="form-grid four">{effective.waterSource === 'well' ? <><NumberField label="Кольца КС 10.9" value={effective.wellRings} suffix="шт" step={1} onChange={value => set('wellRings', value)}/><NumberField label="Колодец — дом" value={effective.wellRoute} suffix="м" onChange={value => set('wellRoute', value)}/></> : null}</div>{effective.waterSource === 'well' ? <><div className="well-ring-price"><span>Одно кольцо с работой</span><strong>5 000 ₽ материал + 5 500 ₽ работа = 10 500 ₽</strong></div><div className="engineering-toggles"><Toggle label="Погружной насос 55/50" checked={effective.wellPump} onChange={value => set('wellPump', value)}/><Toggle label="Автоматика БРА" checked={effective.wellAutomation} onChange={value => set('wellAutomation', value)}/><Toggle label="Утепление и греющий кабель" checked={effective.frostProtection} onChange={value => set('frostProtection', value)}/><Toggle label="Магистральный фильтр" checked={effective.waterFilter} onChange={value => set('waterFilter', value)}/></div></> : null}</> : null}
    </section>}

    {(!focus||focus==='engineeringSewerage')&&<section className={`engineering-block ${project.services.engineeringSewerage ? 'enabled' : ''}`}>
      <header><div><Waves/><span><strong>Канализация</strong><small>Внутренние выводы, наружная трасса, фановый стояк и очистка</small></span></div><Toggle label="Включить" checked={project.services.engineeringSewerage} onChange={value => service('engineeringSewerage', value)}/></header>
      {project.services.engineeringSewerage ? <><div className="form-grid"><StageChoice value={effective.sewerStage} onChange={value => set('sewerStage', value)}/><SelectField label="Точка сброса" value={effective.sewerSystem} options={SEWER_SYSTEMS} onChange={value => set('sewerSystem', value)}/></div><StageNote stage={effective.sewerStage} subject="сантехприборы"/><SystemVolumes id="sewer" {...{effective,calculation,commit,lines}}/><ExternalSewer {...{effective,calculation,commit}}/><div className="form-grid four">{effective.sewerSystem === 'rings' ? <NumberField label="Кольца септика" value={effective.septicRings} suffix="шт" step={1} onChange={value => set('septicRings', value)}/> : null}</div>{effective.sewerSystem === 'rings' ? <div className="well-ring-price"><span>Одно кольцо септика с работой</span><strong>5 000 ₽ материал + 5 500 ₽ работа = 10 500 ₽</strong></div> : null}<Toggle label="Фановый стояк через кровлю" checked={effective.fanStack} onChange={value => set('fanStack', value)}/></> : null}
    </section>}

    {(!focus||focus==='engineeringVentilation')&&<section className={`engineering-block ${project.services.engineeringVentilation ? 'enabled' : ''}`}>
      <header><div><Fan/><span><strong>Вентиляция SIP-дома</strong><small>Постоянный приток, вытяжка мокрых зон и переток между комнатами</small></span></div><Toggle label="Включить" checked={project.services.engineeringVentilation} onChange={value => service('engineeringVentilation', value)}/></header>
      {project.services.engineeringVentilation ? <><div className="form-grid"><StageChoice value={effective.ventilationStage} onChange={value => set('ventilationStage', value)}/><SelectField label="Решение" value={effective.ventilationSolution} options={VENTILATION_SOLUTIONS} onChange={value => set('ventilationSolution', value)}/></div><StageNote stage={effective.ventilationStage} subject="клапаны, вентиляторы или рекуператоры"/><SystemVolumes id="ventilation" {...{effective,calculation,commit,lines}}/><div className="ventilation-options"><article><strong>КИВ + вытяжка</strong><span>Самый доступный вариант. Даёт приток в жилые комнаты и принудительную вытяжку из санузлов.</span></article><article><strong>Комнатные рекуператоры</strong><span>Меньше теплопотерь, нет большой сети воздуховодов. Вытяжка мокрых зон остаётся.</span></article><article><strong>Общий приток</strong><span>Одна установка с фильтром и подогревом, разводка по комнатам и отдельная вытяжка.</span></article></div></> : null}
    </section>}
    {(!focus||focus==='engineeringHeating')&&<section className={`engineering-block ${project.services.engineeringHeating ? 'enabled' : ''}`}>
      <header><div><Flame/><span><strong>Отопление и водяной тёплый пол</strong><small>{effective.underfloorHeating?'Котёл, контуры и стяжка':'Без тёплого пола и стяжки'}</small></span></div><Toggle label="Включить" checked={project.services.engineeringHeating === true} onChange={value => service('engineeringHeating', value)}/></header>
      {project.services.engineeringHeating ? <>
        <div className="form-grid"><StageChoice value={effective.heatingStage} onChange={value => set('heatingStage', value)}/><SelectField label="Тип котла" value={effective.heatingBoilerType} options={HEATING_BOILERS} onChange={value => set('heatingBoilerType', value)}/></div>
        <StageNote stage={effective.heatingStage} subject={!effective.underfloorHeating ? (effective.heatingBoilerType==='none'?'схема отопления':'котёл и автоматика') : effective.heatingBoilerType === 'none' ? "термостаты и автоматика контуров" : "котёл, автоматика, коллекторы и пусконаладка"}/>
        <Toggle label="Водяной тёплый пол" checked={!!effective.underfloorHeating} onChange={value=>set("underfloorHeating",value)}/>
        {effective.underfloorHeating && <Toggle label="Площадь тёплого пола из плана" checked={effective.heatingAuto} onChange={value => set('heatingAuto', value)}/>}
        <div className="form-grid four">
          {effective.underfloorHeating && <NumberField label="Площадь укладки" value={effective.heatingArea} suffix="м²" min={0} step={1} onChange={value => set('heatingArea', value, 'heating')}/>}
          {effective.underfloorHeating && <NumberField label="Шаг трубы" value={effective.heatingPipeStepMm} suffix="мм" min={100} max={300} step={25} onChange={value => set('heatingPipeStepMm', value)}/>}
          {effective.underfloorHeating && <NumberField label="Максимальная длина контура" value={effective.heatingMaxLoopLength} suffix="м" min={50} max={120} step={5} onChange={value => set('heatingMaxLoopLength', value)}/>}
          {effective.underfloorHeating && <NumberField label="Толщина полусухой стяжки" value={effective.screedThicknessMm} suffix="мм" min={50} max={150} step={10} onChange={value => set('screedThicknessMm', value)}/>}
          {effective.heatingBoilerType !== 'none' ? <SelectField label="Мощность котла" value={String(effective.heatingBoilerPowerKw)} options={effective.heatingBoilerType === 'gas' ? GAS_BOILER_POWERS : ELECTRIC_BOILER_POWERS} onChange={value => set('heatingBoilerPowerKw', Number(value))}/> : null}
          {effective.underfloorHeating && <NumberField label="Комнатные термостаты" value={effective.heatingRoomThermostats} suffix="шт" min={0} step={1} onChange={value => set('heatingRoomThermostats', value)}/>}
        </div>
        {effective.underfloorHeating && <><div className="engineering-toggles"><Toggle label="Гидроизоляция под трубой" checked={!!effective.heatingWaterproofing} onChange={value => set('heatingWaterproofing', value)}/><Toggle label="Сварная сетка" checked={!!effective.heatingMesh} onChange={value => set('heatingMesh', value)}/></div>
        <div className="heating-assembly-note"><strong>Состав слоя</strong><span>{effective.heatingWaterproofing && 'Плёнка → '}{effective.heatingMesh && 'сварная сетка → '}труба PEX → опрессовка → полусухая стяжка {effective.screedThicknessMm} мм.</span><small>Толщина задаётся как общая толщина слоя. Покрытие, утеплитель и несущая способность основания проверяются отдельно.</small></div>
        <p className="internal-source-note">Цена стяжки — предварительный ориентир Московской области на 16.09.2026: база 840 ₽/м² при 50 мм и площади 101–150 м², плюс 55 ₽/м² за каждые следующие 10 мм. Для небольших площадей действует минимальный заказ, а точная цена подтверждается замером.</p><p className="internal-source-note">Смета не подтверждает допустимую нагрузку стяжки на перекрытие и фундамент.</p></>}
      </> : null}
    </section>}
    {(!focus||focus==='engineeringVentilation')&&ventilationWork}
    {otherWarnings.length ? <aside className="engineering-warnings">{otherWarnings.map(item => <p key={item}>{item}</p>)}</aside> : null}
    <p className="internal-source-note">Бюджетные цены помечены в прайс-листе как ориентировочные. Конкретные модели, трассы, расходы воздуха и защита подтверждаются проектом.</p>
  </div>;
}
