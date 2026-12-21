import { Cable, Droplets, Fan, Flame, Layers3, Waves } from 'lucide-react';
import { DEFAULT_ENGINEERING, ELECTRIC_BOILER_POWERS, ENGINEERING_STAGES, GAS_BOILER_POWERS, HEATING_BOILERS, VENTILATION_SOLUTIONS } from '../calculations/engineering-model.js';
import { NumberField, SelectField, Stat, Toggle } from './ui.jsx';
import { formatMoney, formatNumber } from '../utils/format.js';

const WATER_SOURCES = [
  { value: 'well', label: 'Колодец с погружным насосом' },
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

export function EngineeringEditor({ project, calculation, commit, focus }) {
  const detailed = project.settings.engineering?.assemblyVersion === 1;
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
  if (!detailed) return <><div className="internal-upgrade engineering-upgrade"><Layers3/><div><strong>Базовая комплектация инженерии</strong><p>Монтаж воздуховодов и решёток включён. Подробный режим добавит стадии, щит, колодец с насосом, канализацию и три схемы вентиляции.</p></div><button className="button primary" onClick={() => commit(next => { next.settings.engineering = { ...DEFAULT_ENGINEERING, ...next.settings.engineering, assemblyVersion: 1 }; return next; })}>Перейти на подробный расчёт</button></div>{ventilationWork}</>;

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
      {project.services.engineeringElectric ? <><StageChoice value={effective.electricStage} onChange={value => set('electricStage', value)}/><StageNote stage={effective.electricStage} subject="розетки, выключатели и светильники"/><Toggle label="Количества из площади плана" checked={effective.electricAuto} onChange={value => set('electricAuto', value)}/><div className="form-grid four"><NumberField label="Кабельные трассы" value={effective.cableRoute} suffix="м" onChange={value => set('cableRoute', value, 'electric')}/><NumberField label="Подготовка розеток" value={effective.socketPoints} suffix="шт" step={1} onChange={value => set('socketPoints', value, 'electric')}/><NumberField label="Выключатели" value={effective.switchPoints} suffix="шт" step={1} onChange={value => set('switchPoints', value, 'electric')}/><NumberField label="Точки света" value={effective.lightPoints} suffix="шт" step={1} onChange={value => set('lightPoints', value, 'electric')}/><NumberField label="Силовые точки" value={effective.powerPoints} suffix="шт" step={1} onChange={value => set('powerPoints', value, 'electric')}/><NumberField label="Группы в щите" value={effective.electricCircuits} suffix="шт" step={1} onChange={value => set('electricCircuits', value, 'electric')}/></div><div className="engineering-toggles"><Toggle label="Щит и защита" checked={effective.electricPanel} onChange={value => set('electricPanel', value)}/><Toggle label="Контур заземления" checked={effective.electricGrounding} onChange={value => set('electricGrounding', value)}/></div></> : null}
    </section>}

    {(!focus||focus==='engineeringPlumbing')&&<section className={`engineering-block ${project.services.engineeringPlumbing ? 'enabled' : ''}`}>
      <header><div><Droplets/><span><strong>Водоснабжение</strong><small>Колодец, насос, автоматика, зимний ввод и разводка</small></span></div><Toggle label="Включить" checked={project.services.engineeringPlumbing} onChange={value => service('engineeringPlumbing', value)}/></header>
      {project.services.engineeringPlumbing ? <><div className="form-grid"><StageChoice value={effective.waterStage} onChange={value => set('waterStage', value)}/><SelectField label="Источник воды" value={effective.waterSource} options={WATER_SOURCES} onChange={value => set('waterSource', value)}/></div><StageNote stage={effective.waterStage} subject="сантехприборы"/><WaterVolumes {...{effective,calculation,commit,lines}}/><div className="form-grid four">{effective.waterSource === 'well' ? <><NumberField label="Кольца КС 10.9" value={effective.wellRings} suffix="шт" step={1} onChange={value => set('wellRings', value)}/><NumberField label="Колодец — дом" value={effective.wellRoute} suffix="м" onChange={value => set('wellRoute', value)}/></> : null}</div>{effective.waterSource === 'well' ? <><div className="well-ring-price"><span>Одно кольцо с работой</span><strong>5 000 ₽ материал + 5 500 ₽ работа = 10 500 ₽</strong></div><div className="engineering-toggles"><Toggle label="Погружной насос 55/50" checked={effective.wellPump} onChange={value => set('wellPump', value)}/><Toggle label="Автоматика БРА" checked={effective.wellAutomation} onChange={value => set('wellAutomation', value)}/><Toggle label="Утепление и греющий кабель" checked={effective.frostProtection} onChange={value => set('frostProtection', value)}/><Toggle label="Магистральный фильтр" checked={effective.waterFilter} onChange={value => set('waterFilter', value)}/></div></> : null}</> : null}
    </section>}

    {(!focus||focus==='engineeringSewerage')&&<section className={`engineering-block ${project.services.engineeringSewerage ? 'enabled' : ''}`}>
      <header><div><Waves/><span><strong>Канализация</strong><small>Внутренние выводы, наружная трасса, фановый стояк и очистка</small></span></div><Toggle label="Включить" checked={project.services.engineeringSewerage} onChange={value => service('engineeringSewerage', value)}/></header>
      {project.services.engineeringSewerage ? <><div className="form-grid"><StageChoice value={effective.sewerStage} onChange={value => set('sewerStage', value)}/><SelectField label="Точка сброса" value={effective.sewerSystem} options={SEWER_SYSTEMS} onChange={value => set('sewerSystem', value)}/></div><StageNote stage={effective.sewerStage} subject="сантехприборы"/><Toggle label="Внутренние трассы из плана" checked={effective.sewerAuto} onChange={value => set('sewerAuto', value)}/><div className="form-grid four"><NumberField label="Внутренняя канализация" value={effective.sewerLength} suffix="м" onChange={value => set('sewerLength', value, 'sewer')}/><NumberField label="Точки слива" value={effective.sewerPoints} suffix="шт" step={1} onChange={value => set('sewerPoints', value, 'sewer')}/><NumberField label="Наружная трасса" value={effective.externalSewerLength} suffix="м" onChange={value => set('externalSewerLength', value)}/>{effective.sewerSystem === 'rings' ? <NumberField label="Кольца септика" value={effective.septicRings} suffix="шт" step={1} onChange={value => set('septicRings', value)}/> : null}</div>{effective.sewerSystem === 'rings' ? <div className="well-ring-price"><span>Одно кольцо септика с работой</span><strong>5 000 ₽ материал + 5 500 ₽ работа = 10 500 ₽</strong></div> : null}<Toggle label="Фановый стояк через кровлю" checked={effective.fanStack} onChange={value => set('fanStack', value)}/></> : null}
    </section>}

    {(!focus||focus==='engineeringVentilation')&&<section className={`engineering-block ${project.services.engineeringVentilation ? 'enabled' : ''}`}>
      <header><div><Fan/><span><strong>Вентиляция SIP-дома</strong><small>Постоянный приток, вытяжка мокрых зон и переток между комнатами</small></span></div><Toggle label="Включить" checked={project.services.engineeringVentilation} onChange={value => service('engineeringVentilation', value)}/></header>
      {project.services.engineeringVentilation ? <><div className="form-grid"><StageChoice value={effective.ventilationStage} onChange={value => set('ventilationStage', value)}/><SelectField label="Решение" value={effective.ventilationSolution} options={VENTILATION_SOLUTIONS} onChange={value => set('ventilationSolution', value)}/></div><StageNote stage={effective.ventilationStage} subject="клапаны, вентиляторы или рекуператоры"/><Toggle label="Количества из площади и мокрых комнат" checked={effective.ventilationAuto} onChange={value => set('ventilationAuto', value)}/><div className="form-grid four"><NumberField label="Воздуховоды" value={effective.ventDuct} suffix="м" onChange={value => set('ventDuct', value, 'ventilation')}/><NumberField label="Приточные точки" value={effective.supplyDevices} suffix="шт" step={1} onChange={value => set('supplyDevices', value, 'ventilation')}/><NumberField label="Вытяжные вентиляторы" value={effective.extractFans} suffix="шт" step={1} onChange={value => set('extractFans', value, 'ventilation')}/><NumberField label="Обычные решётки" value={effective.ventGrilles} suffix="шт" step={1} onChange={value => set('ventGrilles', value, 'ventilation')}/><NumberField label="Проходки на кровле" value={effective.roofPassages} suffix="шт" step={1} onChange={value => set('roofPassages', value, 'ventilation')}/><NumberField label="Переточные решётки" value={effective.transferGrilles} suffix="шт" step={1} onChange={value => set('transferGrilles', value, 'ventilation')}/></div><div className="ventilation-options"><article><strong>КИВ + вытяжка</strong><span>Самый доступный вариант. Даёт приток в жилые комнаты и принудительную вытяжку из санузлов.</span></article><article><strong>Комнатные рекуператоры</strong><span>Меньше теплопотерь, нет большой сети воздуховодов. Вытяжка мокрых зон остаётся.</span></article><article><strong>Общий приток</strong><span>Одна установка с фильтром и подогревом, разводка по комнатам и отдельная вытяжка.</span></article></div></> : null}
    </section>}
    {(!focus||focus==='engineeringHeating')&&<section className={`engineering-block ${project.services.engineeringHeating ? 'enabled' : ''}`}>
      <header><div><Flame/><span><strong>Отопление и водяной тёплый пол</strong><small>Гидроизоляция → сетка → PEX на хомутах → опрессовка → полусухая стяжка</small></span></div><Toggle label="Включить" checked={project.services.engineeringHeating === true} onChange={value => service('engineeringHeating', value)}/></header>
      {project.services.engineeringHeating ? <>
        <div className="form-grid"><StageChoice value={effective.heatingStage} onChange={value => set('heatingStage', value)}/><SelectField label="Тип котла" value={effective.heatingBoilerType} options={HEATING_BOILERS} onChange={value => set('heatingBoilerType', value)}/></div>
        <StageNote stage={effective.heatingStage} subject={effective.heatingBoilerType === 'none' ? "термостаты и автоматика контуров" : "котёл, автоматика, коллекторы и пусконаладка"}/>
        <Toggle label="Площадь тёплого пола из плана" checked={effective.heatingAuto} onChange={value => set('heatingAuto', value)}/>
        <div className="form-grid four">
          <NumberField label="Площадь укладки" value={effective.heatingArea} suffix="м²" min={0} step={1} onChange={value => set('heatingArea', value, 'heating')}/>
          <NumberField label="Шаг трубы" value={effective.heatingPipeStepMm} suffix="мм" min={100} max={300} step={25} onChange={value => set('heatingPipeStepMm', value)}/>
          <NumberField label="Максимальная длина контура" value={effective.heatingMaxLoopLength} suffix="м" min={50} max={120} step={5} onChange={value => set('heatingMaxLoopLength', value)}/>
          <NumberField label="Толщина полусухой стяжки" value={effective.screedThicknessMm} suffix="мм" min={50} max={150} step={10} onChange={value => set('screedThicknessMm', value)}/>
          {effective.heatingBoilerType !== 'none' ? <SelectField label="Мощность котла" value={String(effective.heatingBoilerPowerKw)} options={effective.heatingBoilerType === 'gas' ? GAS_BOILER_POWERS : ELECTRIC_BOILER_POWERS} onChange={value => set('heatingBoilerPowerKw', Number(value))}/> : null}
          <NumberField label="Комнатные термостаты" value={effective.heatingRoomThermostats} suffix="шт" min={0} step={1} onChange={value => set('heatingRoomThermostats', value)}/>
        </div>
        <div className="engineering-toggles"><Toggle label="Водяной тёплый пол" checked={effective.underfloorHeating !== false} onChange={value => set('underfloorHeating', value)}/><Toggle label="Гидроизоляция под сеткой" checked={effective.heatingWaterproofing !== false} onChange={value => set('heatingWaterproofing', value)}/><Toggle label="Сварная сетка" checked={effective.heatingMesh !== false} onChange={value => set('heatingMesh', value)}/></div>
        <div className="heating-assembly-note"><strong>Состав слоя</strong><span>Плёнка с нахлёстом и заводом на стены → сварная сетка → труба из сшитого полиэтилена, закреплённая хомутами → опрессовка → полусухая стяжка {effective.screedThicknessMm} мм.</span><small>Толщина задаётся как общая толщина слоя. Покрытие, утеплитель и несущая способность основания проверяются отдельно.</small></div>
        <p className="internal-source-note">Цена стяжки — предварительный ориентир Московской области на 16.09.2026: база 840 ₽/м² при 50 мм и площади 101–150 м², плюс 55 ₽/м² за каждые следующие 10 мм. Для небольших площадей действует минимальный заказ, а точная цена подтверждается замером.</p>
      </> : null}
    </section>}
    {(!focus||focus==='engineeringVentilation')&&ventilationWork}
    {calculation.engineering?.warnings?.length ? <aside className="engineering-warnings">{calculation.engineering.warnings.map(item => <p key={item}>{item}</p>)}</aside> : null}
    <p className="internal-source-note">Бюджетные цены помечены в прайс-листе как ориентировочные. Конкретные модели, трассы, расходы воздуха и защита подтверждаются проектом.</p>
  </div>;
}
