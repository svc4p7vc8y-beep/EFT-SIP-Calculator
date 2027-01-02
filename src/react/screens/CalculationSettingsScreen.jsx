import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, CircleDollarSign, RotateCcw, Unplug } from 'lucide-react';
import { calculationFlowRows, DEFAULT_FORMULAS } from '../calculations/calculation-links.js';
import { calculateProject } from '../calculations/estimate-engine.js';
import {
  calculateAdjustedPrice,
  setCommonPriceAdjustment,
  createDefaultPriceAdjustments,
  normalizePriceAdjustments,
  PRICE_ADJUSTMENT_GROUPS,
} from '../calculations/price-adjustments.js';
import { NumberField, Panel, ResizableHeader, ScreenHeader, Stat, Toggle } from '../components/ui.jsx';
import { useProject } from '../state/ProjectContext.jsx';
import { formatMoney, formatNumber } from '../utils/format.js';

const LINK_FIELDS = [
  ['roofRidgeFromPlan', 'Кровля из габаритов дома', 'Длина конька меняется вместе с шириной дома'],
  ['engineeringFromPlan', 'Инженерия из площади', 'Трассы и точки зависят от площади и мокрых помещений'],
  ['internalFinishFromPlan', 'Внутренняя отделка из плана', 'Стены, полы и двери берутся из геометрии'],
  ['externalFinishFromPlan', 'Фасад из наружных стен', 'Фасад, мембрана и утепление следуют за стенами'],
  ['deliveryVolumeFromPlan', 'Объём доставки из площадей', 'Груз оценивается по дому и пристройкам']
];

const FORMULA_GROUPS = [
  ['Связи с планом', [
    ['roofRidgeExtra', 'Добавка к длине конька', 'м'], ['cableMetersPerM2', 'Кабель на 1 м² дома', 'м'],
    ['electricPointsPerM2', 'Электроточек на 1 м²', 'шт'], ['waterPipeMetersPerM2', 'Водопровод на 1 м²', 'м'],
    ['waterPointsPerWetRoom', 'Точек воды на мокрую комнату', 'шт'], ['sewerMetersPerWetRoom', 'Канализации на мокрую комнату', 'м'],
    ['sewerPointsPerWetRoom', 'Точек канализации на мокрую комнату', 'шт'], ['ventMetersPerWetRoom', 'Вентиляции на мокрую комнату', 'м'],
    ['ventGrillesPerWetRoom', 'Решёток на мокрую комнату', 'шт'],
    ['cargoM3PerM2', 'Груза на 1 м² дома', 'м³'], ['terraceCargoM3PerM2', 'Груза на 1 м² террасы', 'м³'],
    ['internalPartitionFaces', 'Сторон отделки перегородки', 'сторон'], ['laminateShare', 'Доля пола под ламинат', 'коэф.'], ['tileShare', 'Доля пола под плитку', 'коэф.']
  ]],
  ['СИП и крепёж', [
    ['panelArea', 'Площадь одной СИП-панели', 'м²'], ['panelWidth', 'Ширина СИП-панели', 'м'],
    ['panelLength', 'Длина СИП-панели', 'м'], ['sipTimberReservePercent', 'Запас бруса и торцевой доски', '%'],
    ['sipTimberStockLength', 'Складская длина бруса и торцевой доски', 'м'],
    ['partitionBoardM3PerM2', 'Доска перегородок на 1 м²', 'м³'],
    ['partitionStudClearSpacingM', 'Чистый шаг стоек перегородок', 'м'], ['partitionTopPlateLayers', 'Слоёв верхней обвязки перегородок', 'шт'],
    ['partitionOpeningExtraStuds', 'Дополнительных стоек на проём', 'шт'], ['partitionBoardStockLengthM', 'Складская длина доски перегородок', 'м'],
    ['foamUnitsPerJointMeter', 'Пеноклея на 1 м шва', 'баллона'], ['sipSeamScrewSpacingM', 'Шаг саморезов 3,8×41', 'м'],
    ['sipPanelSupportScrews', 'Саморезов 3,8×41 на панель к основанию', 'шт'], ['sipEdgeScrewSpacingM', 'Шаг саморезов 4,2×75', 'м'],
    ['sipBindingScrewSpacingM', 'Шаг конструкционных саморезов нижней/верхней обвязки', 'м'], ['sipCornerScrewSpacingM', 'Шаг конструкционных саморезов вертикальных углов', 'м'],
    ['sipSupportBoardScrewSpacingM', 'Шаг саморезов 6×120 опорного бруса пола/потолка', 'м'],
    ['sipEntranceOpeningFastenerMultiplier', 'Усиление крепежа входного проёма', 'коэф.'], ['sipGarageOpeningFastenerMultiplier', 'Усиление крепежа ворот', 'коэф.'],
    ['sipUniversalScrewsPerTNode', 'Саморезов 6×120 на Т-узел', 'шт'], ['sipUniversalScrewKgEach', 'Масса одного самореза 6×120', 'кг'],
    ['sipSealStaplesPerMeter', 'Скоб T53 на 1 м уплотнителя', 'шт'], ['sipSealStaplesPerPack', 'Скоб T53 в упаковке', 'шт'],
    ['sipRoofSupportPointsPerPanel', 'Точек опирания одной панели SIP-кровли', 'шт'], ['sipRidgePlateScrews', 'Саморезов на коньковую пластину', 'шт'],
    ['sipSeamScrewKgEach', 'Масса одного самореза 3,8×41', 'кг'],
    ['sipEdgeScrewKgEach', 'Масса одного самореза 4,2×75', 'кг'], ['sipStructuralScrewKg124', 'Масса одного 8×180', 'кг'],
    ['sipStructuralScrewKg174', 'Масса одного 8×220', 'кг'], ['sipStructuralScrewKg224', 'Масса одного 8×280', 'кг'], ['sipStructuralScrewKg320', 'Масса одного 8×320', 'кг'],
    ['foamUnitsPerPanel', 'Быстрый режим: баллонов на панель', 'шт'], ['structuralFastenerKgPerM2', 'Быстрый режим: конструкционного крепежа на 1 м²', 'кг'],
    ['seamScrewKgPerM2', 'Быстрый режим: саморезов шва на 1 м²', 'кг'], ['spiralPackPerPanels', 'Быстрый режим: панелей на упаковку', 'шт']
  ]],
  ['Фундамент, кровля, терраса', [
    ['pileConcreteM3', 'Пескобетона на сваю', 'м³'], ['pileScrewKg', 'Саморезов обвязки на сваю', 'кг'],
    ['pileLagScrews', 'Глухарей на сваю', 'шт'], ['hangingRafterReserve', 'Коэффициент висячей системы', 'коэф.'], ['layeredRafterReserve', 'Коэффициент наслонной системы', 'коэф.'], ['trussRafterReserve', 'Коэффициент стропильной фермы', 'коэф.'],
    ['bindingPackScrewSpacingM', 'Шаг 6×120 для сборки пакета досок обвязки', 'м'],
    ['gableBoardM3PerM2', 'Доски каркаса на 1 м² фронтона', 'м³'], ['lathM3PerM2', 'Обрешётки на 1 м² кровли', 'м³'], ['roofScrewsPerM2', 'Кровельных саморезов на 1 м²', 'шт'],
    ['roofFramingNailKgEach', 'Масса гвоздя стропильного узла', 'кг'], ['roofLathNailKgEach', 'Масса крепежа обрешётки', 'кг'],
    ['roofRafterSupportNails', 'Гвоздей на опору стропила', 'шт'], ['roofRafterRidgeNails', 'Гвоздей на соединение у конька', 'шт'], ['roofRafterTieNails', 'Гвоздей на узел затяжки', 'шт'],
    ['roofAngleNailsPerBracket', 'Гвоздей на усиленный уголок', 'шт'], ['roofLathNailsPerCrossing', 'Крепежей на пересечение обрешётки', 'шт'], ['roofTrussPlatesPerFrame', 'Соединительных пластин на ферму', 'шт'],
    ['ridgeReserve', 'Запас планки конька', 'коэф.'], ['mauerlatReserve', 'Запас мауэрлата', 'коэф.'], ['mauerlatAnchorSpacing', 'Шаг анкеров мауэрлата', 'м'], ['mauerlatScrewSpacing', 'Шаг саморезов мауэрлата', 'м'], ['mauerlatScrewRows', 'Рядов саморезов мауэрлата', 'шт'],
    ['ridgeBeamReserve', 'Запас коньковой доски', 'коэф.'], ['roofTrimReserve', 'Запас карнизных и ветровых планок', 'коэф.'], ['gutterBracketSpacing', 'Шаг кронштейнов жёлоба', 'м'], ['gutterOutletSpacing', 'Макс. длина жёлоба на один выпуск', 'м'], ['downpipeClampSpacing', 'Шаг хомутов водосточной трубы', 'м'], ['rafterInsulationThicknessM', 'Толщина минваты второго света', 'м'],
    ['vaporBarrierRollArea', 'Площадь рулона пароизоляции', 'м²'], ['terraceRoofPostSpacing', 'Предельный шаг столбов кровли террасы', 'м'], ['terraceFrameBoardM3PerM2', 'Каркаса на 1 м² террасы', 'м³'],
    ['terraceDeckReserve', 'Запас настила террасы', 'коэф.'], ['terraceScrewKgPerM2', 'Саморезов на 1 м² террасы', 'кг']
  ]]
];

export default function CalculationSettingsScreen({ embedded = false, suppliedCalculation = null }) {
  const { project, commit } = useProject();
  const calculation = useMemo(() => suppliedCalculation || calculateProject(project), [project, suppliedCalculation]);
  const flows = useMemo(() => embedded ? [] : calculationFlowRows(project, calculation), [project, calculation, embedded]);
  const priced = calculation.lines.filter((line) => line.catalogId && line.price > 0);
  const missing = calculation.lines.filter((line) => !line.catalogId || line.price <= 0);
  const priceAdjustments = normalizePriceAdjustments(project.settings.priceAdjustments);
  const adjustedPrice = useMemo(() => calculateAdjustedPrice(project, calculation), [project, calculation]);
  const sectionTotals = Object.fromEntries(adjustedPrice.groups.map(group => [group.key, group]));
  const generalTotals = adjustedPrice.groups.reduce((totals, group) => ({
    base: { materials: totals.base.materials + group.base.materials, labor: totals.base.labor + group.base.labor },
    adjusted: { materials: totals.adjusted.materials + group.adjusted.materials, labor: totals.adjusted.labor + group.adjusted.labor },
  }), { base: { materials: 0, labor: 0 }, adjusted: { materials: 0, labor: 0 } });
  const adjustmentRows = [{ key: 'general', label: 'Общая скидка / наценка' }, ...PRICE_ADJUSTMENT_GROUPS];
  const adjustmentGrid = <div className="price-adjustment-grid">{adjustmentRows.map(({ key, label }) => {
    const totals = key === 'general' ? generalTotals : sectionTotals[key] || { base: { materials: 0, labor: 0 }, adjusted: { materials: 0, labor: 0 } };
    const changed = totals.base.materials !== totals.adjusted.materials || totals.base.labor !== totals.adjusted.labor;
    return <article key={key} className={key === 'general' ? 'price-adjustment-general' : ''}>
      <div className="price-adjustment-group"><strong>{label}</strong>
        <small>База: материалы {formatMoney(totals.base.materials)} · работы {formatMoney(totals.base.labor)}</small>
        <small className={changed ? 'price-adjustment-changed' : 'price-adjustment-unchanged'}>Изменённые цены: материалы {formatMoney(totals.adjusted.materials)} · работы {formatMoney(totals.adjusted.labor)}</small>
      </div>
      <NumberField label={key === 'general' ? 'Материалы и работы' : 'Весь раздел'} value={priceAdjustments[key].common} min={-100} max={500} step={1} suffix="%" onChange={value => { if(priceAdjustments[key].common===value&&priceAdjustments[key].materials===value&&priceAdjustments[key].labor===value)return; commit(next => { next.settings.priceAdjustments = setCommonPriceAdjustment(next.settings.priceAdjustments, key, value); return next; }); }} />
      <NumberField label={key === 'general' ? 'Все материалы' : 'Материалы'} value={priceAdjustments[key].materials} min={-100} max={500} step={1} suffix="%" onChange={value => updatePriceAdjustment(key, 'materials', value)} />
      <NumberField label={key === 'general' ? 'Все работы' : 'Работы'} value={priceAdjustments[key].labor} min={-100} max={500} step={1} suffix="%" onChange={value => updatePriceAdjustment(key, 'labor', value)} />
    </article>;
  })}</div>;
  const activeLinks = LINK_FIELDS.filter(([key]) => key !== 'engineeringFromPlan' || project.settings.engineering.assemblyVersion !== 1);
  const updateLink = (key, value) => commit((next) => { next.settings.links[key] = value; return next; });
  const updateFormula = (key, value) => commit((next) => {
    if(key==='roofRidgeExtra'&&Number(next.settings.formulas[key])===Number(value))return next;
    next.settings.formulas[key] = Math.max(0, value);
    if(key==='roofRidgeExtra')next.settings.roof.keepRidgeExtra=Number(value)===1;
    return next;
  });
  const updatePriceAdjustment = (section, kind, value) => {
    const percent = Math.max(-100, Math.min(500, Number(value) || 0));
    // NumericInput also confirms its value on blur; avoid a duplicate undo step.
    if (priceAdjustments[section][kind] === percent) return;
    commit((next) => {
      next.settings.priceAdjustments = normalizePriceAdjustments(next.settings.priceAdjustments);
      next.settings.priceAdjustments[section][kind] = percent;
      return next;
    });
  };
  const resetFormulas = () => commit((next) => { next.settings.formulas = structuredClone(DEFAULT_FORMULAS); return next; });
  const resetPriceAdjustments = () => commit((next) => { next.settings.priceAdjustments = createDefaultPriceAdjustments(); return next; });
  if (embedded) return <div className="calculation-settings-embedded" aria-label="Расчётные параметры проекта">
    <p className="inspector-note">Изменения этих значений влияют на расчёт проекта. Сохранённые ручные переопределения и общий прайс не заменяются.</p>
    <details className="parameter-subgroup"><summary>Автоматические связи с планом</summary>
      {activeLinks.map(([key, label, hint]) => <Toggle key={key} label={label} hint={hint} checked={project.settings.links[key]} onChange={value => updateLink(key, value)} />)}
    </details>
    <details className="parameter-subgroup"><summary>Скидка и наценка</summary>
      <p className="inspector-note">Минус — скидка, плюс — наценка. Общий процент применяется после процента раздела. Результат учитывается в смете, печати и PDF; общий прайс не меняется.</p>
      {adjustmentGrid}
      <button type="button" className="button secondary" onClick={resetPriceAdjustments}>Обнулить скидку и наценку</button>
    </details>
    {FORMULA_GROUPS.map(([group, definitions]) => <details key={group} className="parameter-subgroup"><summary>{group}</summary><div className="form-grid formula-grid">{definitions.map(([key, label, unit]) => <NumberField key={key} label={key==='roofRidgeExtra'&&calculation.roof.ridgeAdjustment?label+' (по стропилам применено 0 м)':label} value={project.settings.formulas[key]} suffix={unit} min={0} step={project.settings.formulas[key] < 0.1 ? .001 : .1} onChange={value => updateFormula(key, value)} />)}</div></details>)}
    <button type="button" className="button secondary" onClick={resetFormulas}>Восстановить исходные коэффициенты</button>
  </div>;
  return <div className="screen calculation-settings-screen"><ScreenHeader title="Настройки расчёта" actions={<button className="button secondary" onClick={resetFormulas}><RotateCcw />Исходные коэффициенты</button>} />
    <div className="stats-row"><Stat label="Автоматические связи" value={`${activeLinks.filter(([key]) => calculation.inputs.links[key]).length} из ${activeLinks.length}`} tone="accent" /><Stat label="Расчётных строк" value={`${calculation.lines.length} шт`} /><Stat label="Связано с прайсом" value={`${priced.length} шт`} /><Stat label="Требует цены" value={`${missing.length} шт`} tone={missing.length ? 'danger' : ''} /><Stat label="Итого сметы" value={formatMoney(calculation.totals.total)} /></div>
    <Panel className="price-adjustment-panel" title="Скидка и наценка" description="Общие проценты применяются после процентов раздела. Изменённые цены учитываются в смете, печати, PDF и экспорте; общий прайс не меняется.">
      <div className="price-adjustment-toolbar"><div><CircleDollarSign /><span><strong>Минус — скидка, плюс — наценка</strong><small>«Весь раздел» задаёт оба процента; затем материалы и работы можно менять отдельно. Например: −10% по разделу и −5% общих дают −14,5%.</small></span></div><button className="button secondary compact-button" type="button" onClick={resetPriceAdjustments}><RotateCcw />Обнулить</button></div>
      {adjustmentGrid}
    </Panel>
    <Panel title="Структурная схема" description="Каждая строка показывает источник, применённую формулу, текущий результат и потребителей"><div className="calculation-flow">{flows.map((row) => <article key={`${row.group}-${row.target}`}><span className="flow-group">{row.group}</span><div><small>Источник</small><strong>{row.source}</strong></div><ArrowRight /><div><small>Формула</small><code>{row.formula}</code></div><ArrowRight /><div className="flow-result"><small>Результат</small><strong>{formatNumber(row.result, 3)} {row.unit}</strong></div><ArrowRight /><div><small>Передаётся</small><span>{row.target}</span></div>{row.auto === false ? <i className="manual"><Unplug />Вручную</i> : <i><CheckCircle2 />Связано</i>}</article>)}</div></Panel>
    <div className="two-column-layout settings-columns"><Panel title="Автоматические связи" description="Отключите связь, если хотите вводить величину вручную в соответствующем калькуляторе">{activeLinks.map(([key, label, hint]) => <Toggle key={key} label={label} hint={hint} checked={project.settings.links[key]} onChange={(value) => updateLink(key, value)} />)}</Panel><Panel title="Контроль прайса" description="Расчётная строка должна найти номенклатуру и цену"><div className={`price-link-status ${missing.length ? 'warning' : 'ok'}`}>{missing.length ? <Unplug /> : <CircleDollarSign />}<div><strong>{missing.length ? `Не найдено или без цены: ${missing.length}` : 'Все расчётные строки имеют цену'}</strong><span>{missing.length ? missing.slice(0, 6).map((line) => line.name).join(' · ') : `Материалы ${formatMoney(calculation.totals.materials)}, работы ${formatMoney(calculation.totals.labor)}`}</span></div></div><div className="price-link-list">{calculation.sections.map((section) => { const sectionMissing = section.lines.filter((line) => !line.catalogId || line.price <= 0).length; return <div key={section.key}><span>{section.title}</span><strong className={sectionMissing ? 'bad' : ''}>{section.lines.length - sectionMissing}/{section.lines.length}</strong></div>; })}</div></Panel></div>
    <Panel title="Полная расчётная ведомость" description="Все количества после формул и точная позиция прайса, из которой взята цена. Ширину колонок можно менять за правую границу заголовка."><div className="table-wrap formula-ledger"><table className="data-table resizable-table"><thead><tr>{['Раздел', 'Номенклатура', 'Источник', 'ID прайса', 'Количество', 'Цена', 'Сумма'].map(label => <ResizableHeader key={label}>{label}</ResizableHeader>)}</tr></thead><tbody>{calculation.lines.map((line) => <tr key={line.id}><td>{line.section}</td><td>{line.name}</td><td>{line.source}</td><td><code>{line.catalogId || 'НЕ НАЙДЕНО'}</code></td><td>{formatNumber(line.qty, 3)} {line.unit}</td><td>{formatMoney(line.price)}</td><td>{formatMoney(line.qty * line.price)}</td></tr>)}</tbody></table></div></Panel>
    {FORMULA_GROUPS.map(([group, fields]) => <Panel key={group} title={group}><div className="form-grid four formula-grid">{fields.map(([key, label, unit]) => <NumberField key={key} label={key==='roofRidgeExtra'&&calculation.roof.ridgeAdjustment?label+' (по стропилам применено 0 м)':label} value={project.settings.formulas[key]} suffix={unit} min={0} step={project.settings.formulas[key] < 0.1 ? .001 : .1} onChange={(value) => updateFormula(key, value)} />)}</div></Panel>)}
  </div>;
}
