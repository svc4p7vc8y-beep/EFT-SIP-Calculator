import { sectionIcons } from './navigation-icons.jsx';
import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  DoorOpen,
  HardHat,
  Home,
  Layers3,
  PanelTop,
  Ruler,
  Trees,
} from "lucide-react";
import { planIssues } from "../planner/geometry.js";
import { formatNumber } from "../utils/format.js";
import { roofAxisLabel } from "../../calculations/roof-orientation.js";

const ROOF_TYPES = {
  cold: "Холодная",
  sip: "Тёплая SIP",
  combo: "Комбинированная",
};
const ROOF_SHAPES = { flat: "Плоская", gable: "Двускатная", hip: "Вальмовая", tiered: "Два односкатных уровня" };
const PANEL_FAMILIES = { pps: "PPS", "mineral-wool": "минвата", "csp-pps": "CSP PPS" };
const CONNECTOR_TYPES = {
  thermal: "Термобрус",
  "board-pack": "Клеёный пакет досок",
  "board-kit": "Комплект для пакета досок",
  solid: "Брус естественной влажности",
};

function SummaryValue({ label, value, tone }) {
  return (
    <div className={`summary-value ${tone || ""}`} aria-label={`${label}: ${value}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SummarySection({ title, icon: Icon, target, onNavigate, open, onToggle, children }) {
  return (
    <section className={`summary-section summary-section-${target} ${open ? "open" : ""}`}>
      <button
        className="summary-section-title"
        onClick={onToggle}
        aria-expanded={open}
      >
        <Icon />
        <strong>{title}</strong>
        <ChevronRight />
      </button>
      {open ? (
        <div className="summary-section-body">
          {children}
          <button className="summary-open-calculator" onClick={() => onNavigate(target)}>
            Открыть раздел <ChevronRight />
          </button>
        </div>
      ) : null}
    </section>
  );
}

function openingLabel(opening) {
  if (opening.type === "window") return "Окно";
  if (opening.doorType === "garage") return "Гаражные ворота";
  if (opening.doorType === "interior") return "Межкомнатная дверь";
  return "Входная дверь";
}

function SectionMaterials({ calculation, sectionKey }) {
  const section = calculation.sections?.find((item) => item.key === sectionKey);
  const lines = section?.lines || [];
  const money = (value) => `${formatNumber(value, 0)} ₽`;
  return (
    <details className="summary-estimate-materials">
      <summary>Позиции: {section?.title || sectionKey} · {lines.length}<strong>{money(lines.reduce((total, line) => total + Number(line.qty || 0) * Number(line.price || 0), 0))}</strong></summary>
      {lines.length ? lines.map((line) => (
        <div key={line.id} className="summary-estimate-row">
          <span>{line.name}<small>{line.catalogId || 'Своя позиция'} · {line.kind === 'labor' ? 'работа' : 'материал'}</small></span>
          <strong>{formatNumber(line.qty, Number(line.qty) % 1 ? 2 : 0)} {line.unit}<small>{line.pricePending || !(Number(line.price) > 0) ? 'Цена не назначена' : `${money(line.price)} / ${line.unit} · ${money(Number(line.qty) * Number(line.price))}`}</small></strong>
        </div>
      )) : <p className="summary-detail">Позиций в этом разделе пока нет.</p>}
    </details>
  );
}

export default function ProjectSummarySidebar({
  project,
  calculation,
  onNavigate,
  onOpenSettings,
}) {
  const [openSections, setOpenSections] = useState(() => new Set(['home']));
  const toggleSection = (key) => setOpenSections((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const { plan } = project;
  const contourMissing = plan.house?.contourDefined === false;
  const { metrics, foundation, roof } = calculation;
  const activeStandard = project.settings.residentialStandards?.profiles?.find((item) => item.id === project.settings.residentialStandards?.activeId);
  const issues = [plan,...(project.upperFloors||[])].flatMap((p,i)=>planIssues(p).map(issue=>({...issue,message:`${i+1} этаж: ${issue.message}`})));
  const openings = [plan, ...(project.upperFloors || [])].flatMap((floorPlan, index) => (floorPlan.openings || []).map((item) => ({ ...item, floor: index + 1 })));
  const windows = openings.filter((item) => item.type === "window").length;
  const doors = openings.filter(
    (item) => item.type === "door" && item.doorType !== "garage",
  ).length;
  const garage = openings.filter((item) => item.doorType === "garage").length;
  const activeEngineering = [
    project.services.engineeringElectric && "Электрика",
    project.services.engineeringPlumbing && (calculation.sections.some(section => section.lines.some(line => line.id === 'engineering:borehole'))
      ? "Водоснабжение со скважиной (справочно)" : "Водоснабжение"),
    project.services.engineeringSewerage && "Канализация",
    project.services.engineeringVentilation && "Вентиляция",
    project.services.engineeringHeating && "Отопление",
  ].filter(Boolean);
  const activeScope = [
    project.services.foundation && "фундамент",
    project.services.sipFloor && "SIP-пол",
    project.services.sipWalls && (project.plan.coldWallIndices?.length?"Наружные стены":"SIP-стены"),
    project.services.sipCeiling && "SIP-потолок",
    project.services.partitions && "перегородки",
    project.services.roof && "кровля",
    project.services.terrace && "терраса",
    project.services.openings && "проёмы",
    project.services.delivery && "доставка",
  ].filter(Boolean);
  const sipConsumables = calculation.sip?.consumables;
  const structuralFastener = sipConsumables?.mode === "node"
    ? `${sipConsumables.totals?.structuralCount || 0} шт`
    : `${formatNumber((sipConsumables?.rows || []).reduce((sum, row) => sum + (Number(row.structuralKg) || 0), 0), 2)} кг`;

  return (
    <aside
      className="project-summary-sidebar"
      aria-label="Сводная ведомость проекта"
    >
      <header className="project-summary-header">
        <h2>Контрольная ведомость</h2>
        <small>№ {project.meta?.projectNum || "—"}</small>
      </header>
      <div className={`summary-health ${issues.length || contourMissing ? "warning" : "ok"}`}>
        {issues.length || contourMissing ? <AlertTriangle /> : <CheckCircle2 />}
        <span>
          <strong>
            {contourMissing
              ? "Контур дома не задан"
              : issues.length
              ? `${issues.length} несостыковок`
              : "Геометрия без выявленных конфликтов"}
          </strong>
          <small>
            {contourMissing
              ? "Нарисуйте и замкните внешний контур"
              : issues.length
              ? "Проверьте замечания плана"
              : "Это не допуск в производство. Проверки — в раскрое."}
          </small>
        </span>
      </div>
      <button
        className="summary-customer"
        onClick={() => onOpenSettings('project')}
      >
        <span>
          <strong>{project.meta?.customer || "Заказчик не указан"}</strong>
          <small>{project.meta?.address || "Адрес объекта не указан"}</small>
        </span>
        <ChevronRight />
      </button>

      <SummarySection
        title="Дом и помещения"
        icon={sectionIcons.plan}
        target="plan"
        onNavigate={onNavigate}
        open={openSections.has('home')}
        onToggle={() => toggleSection('home')}
      >
        <div className="summary-grid">
          <SummaryValue label="Стандарт" value={activeStandard?.name || 'Не выбран'} />
          <SummaryValue
            label="Габариты"
            value={`${formatNumber(plan.house.w)} × ${formatNumber(plan.house.h)} м`}
          />
          <SummaryValue label="Этажи" value={`${project.meta?.floors || 1}`} />
          <SummaryValue
            label="Высота стен"
            value={`${formatNumber(plan.wallHeight)} м`}
          />
          <SummaryValue
            label="Пол 1 этажа"
            value={`${formatNumber(metrics.floorArea)} м²`}
          />
          {(project.meta?.floors || 1) > 1 ? (
            <>
              <SummaryValue
                label="Пол 2 этажа"
                value={`${formatNumber(metrics.secondFloorArea)} м²`}
              />
              <SummaryValue
                label="Лестничный проём"
                value={`${formatNumber(metrics.secondFloorOpeningArea)} м² · на обоих планах`}
              />
            </>
          ) : null}
          <SummaryValue
            label="Помещения"
            value={`${formatNumber(metrics.roomArea)} м²`}
          />
          <SummaryValue
            label="Без комнат"
            value={`${formatNumber(metrics.unassignedArea)} м²`}
            tone={metrics.unassignedArea > 1 ? "attention" : ""}
          />
        </div>
      </SummarySection>

      <SummarySection
        title="Стены и SIP"
        icon={sectionIcons.sip}
        target="sip"
        onNavigate={onNavigate}
        open={openSections.has('sip')}
        onToggle={() => toggleSection('sip')}
      >
        <div className="summary-grid">
          <SummaryValue
            label="Наружные"
            value={`${formatNumber(metrics.exteriorWallNetArea)} м²`}
          />
          <SummaryValue
            label="Перегородки 1 эт."
            value={`${formatNumber(metrics.firstFloorPartitionLength)} м`}
          />
          {(project.meta?.floors || 1) > 1 ? (
            <SummaryValue
              label="Перегородки 2 эт."
              value={`${formatNumber(metrics.secondFloorPartitionLength)} м`}
              tone={
                metrics.secondFloorPartitionLength > 0 &&
                !project.services.partitions
                  ? "attention"
                  : ""
              }
            />
          ) : null}
          <SummaryValue
            label={plan.coldWallIndices?.length?'Каркас + ОСБ':'Наружная панель'}
            value={plan.coldWallIndices?.length?plan.coldWallIndices.length+' стен.':Math.round(plan.wallThickness*1000)+' мм'}
          />
          <SummaryValue
            label="Перегородка"
            value={`${Math.round(plan.partitionThickness * 1000)} мм`}
          />
        </div>
        <p className="summary-detail">
          SIP: пол {PANEL_FAMILIES[project.settings.sip.floorPanelFamily] || "PPS"} {project.settings.sip.floorThickness}, стены{" "}
          {plan.coldWallIndices?.length?'по схеме наружных стен':(PANEL_FAMILIES[project.settings.sip.wallPanelFamily] || 'PPS')+' '+project.settings.sip.wallThickness}, потолок{" "}
          {PANEL_FAMILIES[project.settings.sip.ceilingPanelFamily] || "PPS"} {project.settings.sip.ceilingThickness} мм
        </p>
        {(project.meta?.floors || 1) > 1 ? (
          <p className="summary-detail">
            Пол 2 этажа: {PANEL_FAMILIES[project.settings.sip.secondFloorPanelFamily] || "PPS"}{" "}
            {project.settings.sip.secondFloorThickness || "224"} мм ·{" "}
            {Number(project.settings.sip.secondFloorPanelWidth || 1.25) <= 0.625
              ? "усиленный, модуль 625 мм"
              : "стандарт, модуль 1250 мм"}
          </p>
        ) : null}
        <p className="summary-detail">Перегородки: {project.settings.sip.partitionType === "sip" ? `${PANEL_FAMILIES[project.settings.sip.partitionPanelFamily] || "PPS"} ${project.settings.sip.partitionThickness || "124"} мм` : `каркасные · доска ${(project.settings.sip.partitionFrameSection || "50x100").replace("x", "×")} мм`}</p>
        <p className="summary-detail">
          Шаг раскладки: пол{" "}
          {Math.round(
            Number(project.settings.sip.floorPanelWidth || 1.25) * 1000,
          )}{" "}
          мм · потолок{" "}
          {Math.round(
            Number(project.settings.sip.ceilingPanelWidth || 1.25) * 1000,
          )}{" "}
          мм
        </p>
        <p className="summary-detail">
          {CONNECTOR_TYPES[project.settings.sip.connectorType] || "Термобрус"}
        </p>
        <details className="summary-breakdown" aria-label="Полный раскрой SIP">
          <summary>Раскрой и соединения SIP</summary><h3>Раскрой SIP-панелей</h3>
          {(calculation.sip?.cutting || []).map((row) => (
            <div className="summary-material-card" key={row.key}>
              <header><strong>{row.label}</strong><b>{row.panels} пан.</b></header>
              <dl>
                <div><dt>Чистая площадь</dt><dd>{formatNumber(row.area)} м²</dd></div>
                <div><dt>Раскладка</dt><dd>{Math.round(row.layoutWidth * 1000)} мм</dd></div>
                <div><dt>Закупка</dt><dd>{formatNumber(row.purchasedArea)} м²</dd></div>
                <div><dt>Остаток</dt><dd>{formatNumber(row.offcutArea)} м²</dd></div>
                <div><dt>Резка</dt><dd>{formatNumber(row.cutMeters)} м</dd></div>
              </dl>
            </div>
          ))}
          <h3>Соединения и крепёж</h3>
          {(calculation.sip?.joinery?.rows || []).map((row) => (
            <div className="summary-material-line" key={row.key}>
              <span>{row.label}</span>
              <strong>{formatNumber(row.jointLength)} м стыков · {formatNumber(row.endBoardLength)} м торцов</strong>
            </div>
          ))}
          <div className="summary-material-line accent">
            <span>Пеноклей / крепёж</span>
            <strong>
              {sipConsumables?.totals?.foamUnits || 0} бал. · крепёж {structuralFastener}
            </strong>
          </div>
        </details>
        <SectionMaterials calculation={calculation} sectionKey="sip" />
      </SummarySection>

      <SummarySection
        title={foundation.bindingOnly?'Без свай · обвязка':project.settings.piles?.pileType === 'concreteBlock' ? 'Бетонные блоки и обвязка' : 'Сваи и обвязка'}
        icon={sectionIcons.piles}
        target="piles"
        onNavigate={onNavigate}
        open={openSections.has('piles')}
        onToggle={() => toggleSection('piles')}
      >
        <div className="summary-grid">
          <SummaryValue
            label={foundation.bindingOnly?'Готовые опоры':project.settings.piles?.pileType === 'concreteBlock' ? 'Всего блоков' : 'Всего свай'}
            value={`${foundation.totalBlocks ?? foundation.totalPiles} шт`}
          />
          <SummaryValue
            label="Обвязка"
            value={`${formatNumber(foundation.bindingLength)} м`}
          />
          <SummaryValue
            label="Доски 6 м"
            value={`${foundation.boardCount} шт`}
          />
          <SummaryValue
            label="Объём доски"
            value={`${formatNumber(foundation.boardVolume, 3)} м³`}
          />
          <SummaryValue
            label="Шаг не более"
            value={`${formatNumber(project.settings.piles.spacing)} м`}
          />
          <SummaryValue
            label="Общие опоры с террасой"
            value={`${foundation.sharedPiles} шт`}
          />
        </div>
        <SectionMaterials calculation={calculation} sectionKey="foundation" />
      </SummarySection>

      <SummarySection
        title="Кровля"
        icon={sectionIcons.roof}
        target="roof"
        onNavigate={onNavigate}
        open={openSections.has('roof')}
        onToggle={() => toggleSection('roof')}
      >
        <div className="summary-grid">
          <SummaryValue
            label="Форма"
            value={ROOF_SHAPES[project.settings.roof.shape || "gable"]}
          />
          <SummaryValue
            label="Тип"
            value={ROOF_TYPES[project.settings.roof.type] || "—"}
          />
          <SummaryValue
            label="Направление"
            value={`Конёк ${roofAxisLabel(project.settings.roof.ridgeAxis)}`}
          />
          <SummaryValue
            label="Покрытие"
            value={project.settings.roof.covering === "slate" ? "Шифер волновой" : project.settings.roof.covering === "metal-tile" ? "Металлочерепица" : project.settings.roof.covering === "soft" ? "Мягкая + OSB" : project.settings.roof.covering === "profile-st15" ? "Профлист ST15" : "Профлист С-21"}
          />
          <SummaryValue
            label="Стропила"
            value={(
              roof.rafterStructure?.section ||
              project.settings.roof.rafterSection ||
              "50x150"
            ).replace("x", "×")}
          />
          <SummaryValue
            label="Чистый шаг"
            value={`${formatNumber(roof.rafterStructure?.step || 0.6)} м`}
          />
          <SummaryValue
            label="Пар"
            value={`${roof.rafterStructure?.pairCount || 0} шт`}
          />
          <SummaryValue
            label="Обрешётка"
            value={`${formatNumber(roof.lathStep || 0.35, 2)} м`}
          />
          <SummaryValue
            label="Доски 6 м"
            value={`${roof.rafterBoardCount || 0} шт`}
          />
          <SummaryValue
            label="Мауэрлат"
            value={`${formatNumber(roof.mauerlatLength)} м · ${roof.mauerlatBoardCount || 0} шт ${roof.mauerlatProfile}`}
          />
          <SummaryValue
            label="Крепёж каркаса"
            value={`${roof.framingNailCount || 0} шт`}
          />
          <SummaryValue
            label="Крепёж обрешётки"
            value={`${roof.lathNailCount || 0} шт`}
          />
          <SummaryValue
            label="Водосток"
            value={
              project.settings.roof.includeGutter === true
                ? `${formatNumber(roof.gutterLength)} м`
                : "нет"
            }
          />
          <SummaryValue
            label="Скаты"
            value={`${formatNumber((roof.coldSlopeArea || 0) + (roof.warmSlopeArea || 0))} м²`}
          />
          <SummaryValue
            label={project.settings.roof.shape === "flat" && roof.flatSlopeMode === "structural" ? "Зашивка перепада" : "Фронтоны"}
            value={`${formatNumber(roof.gableArea)} м²`}
          />
          <SummaryValue
            label="Столбы террас"
            value={`${roof.terracePostCount || 0} шт`}
          />
          <SummaryValue
            label="Всего"
            value={`${formatNumber(roof.totalArea)} м²`}
          />
          <SummaryValue
            label="Коэффициенты"
            value={project.settings.roof.shape === "hip" ? "+25% мат. / +50% раб." : "базовые"}
          />
        </div>
        <p className="summary-detail">
          {project.settings.roof.shape === "flat"
            ? `Плоская кровля: длина ${formatNumber(project.settings.roof.ridgeLength)} м`
            : project.settings.roof.shape === 'tiered'
              ? `Два односкатных уровня: верхний ${formatNumber(roof.geometry?.upperArea || 0)} м², нижний ${formatNumber(roof.geometry?.lowerArea || 0)} м², стык ${formatNumber(roof.geometry?.junctionLength || 0)} м. Опоры и узел примыкания — по проекту.`
            : `Конёк ${roofAxisLabel(project.settings.roof.ridgeAxis)}: высота ${formatNumber(project.settings.roof.ridgeHeight)} м · длина ${formatNumber(project.settings.roof.ridgeLength)} м · ${roof.rafterStructure?.system === "layered" ? "наслонная система" : roof.rafterStructure?.system === "truss" ? "стропильные фермы" : "висячая система"}`}
        </p>
        <SectionMaterials calculation={calculation} sectionKey="roof" />
      </SummarySection>

      <SummarySection
        title="Террасы и крыльцо"
        icon={sectionIcons.terrace}
        target="terrace"
        onNavigate={onNavigate}
        open={openSections.has('terrace')}
        onToggle={() => toggleSection('terrace')}
      >
        <div className="summary-grid">
          <SummaryValue
            label="Площадок"
            value={`${plan.platforms?.length || 0} шт`}
          />
          <SummaryValue
            label="Площадь"
            value={`${formatNumber(metrics.platformArea)} м²`}
          />
        </div>
        {(plan.platforms || []).map((platform) => (
          <p className="summary-detail" key={platform.id}>
            {platform.kind === "porch" ? "Крыльцо" : "Терраса"}{" "}
            {formatNumber(platform.w)} × {formatNumber(platform.h)} м ·{" "}
            {platform.roof?.mode === "none"
              ? "без кровли"
              : platform.roof?.mode === "warm"
                ? "тёплая кровля"
                : "холодная кровля"}
          </p>
        ))}
        <SectionMaterials calculation={calculation} sectionKey="terrace" />
      </SummarySection>

      <SummarySection
        title="Окна, двери, ворота"
        icon={sectionIcons.openings}
        target="openings"
        onNavigate={onNavigate}
        open={openSections.has('openings')}
        onToggle={() => toggleSection('openings')}
      >
        <div className="summary-grid three">
          <SummaryValue label="Окна" value={`${windows}`} />
          <SummaryValue label="Двери" value={`${doors}`} />
          <SummaryValue label="Ворота" value={`${garage}`} />
        </div>
        {activeStandard ? <p className="summary-detail">По стандарту: окна {windows}/{activeStandard.openings.windows}, двери {doors}/{activeStandard.openings.doors}. Размещение проёмов проверяйте на плане.</p> : null}
        <div className="summary-openings">
          {openings.length ? (
            openings.map((opening, index) => (
              <div key={opening.id}>
                <span>
                  {index + 1}. {openingLabel(opening)} · {opening.floor} эт.
                </span>
                <strong>
                  {Math.round(opening.width * 1000)} ×{" "}
                  {Math.round(opening.height * 1000)}
                </strong>
              </div>
            ))
          ) : (
            <p>Проёмы не заданы</p>
          )}
        </div>
        <SectionMaterials calculation={calculation} sectionKey="openings" />
      </SummarySection>

      <SummarySection
        title="Комплектация"
        icon={DoorOpen}
        target="plan"
        onNavigate={() => onOpenSettings('scope')}
        open={openSections.has('scope')}
        onToggle={() => toggleSection('scope')}
      >
        <p className="summary-detail">
          В расчёте:{" "}
          {activeScope.length ? activeScope.join(", ") : "разделы не выбраны"}
        </p>
        <p className="summary-detail">
          Инженерия:{" "}
          {activeEngineering.length
            ? activeEngineering.join(", ")
            : "не выбрана"}
        </p>
        <p className="summary-detail">
          Отделка:{" "}
          {project.services.internalFinish ? "внутренняя" : "без внутренней"} ·{" "}
          {project.services.externalFinish ? "наружная" : "без наружной"}
        </p>
        <p className="summary-detail">
          {!project.services.delivery?'Доставка выключена':project.settings.delivery.allIn?'Доставка материалов одной суммой':
            `Доставка · ${formatNumber(project.settings.delivery.distance)} км · ${project.settings.delivery.trips} рейс.`}
          {calculation.lines.some(l=>l.id==='delivery:cabin'||l.id==='delivery:cabinTrip')?' · Бытовка отдельно':''}
          {calculation.lines.some(l=>l.id==='delivery:waste')?' · Вывоз мусора отдельно':''}
        </p>
        {['engineering', 'internal', 'external', 'delivery'].map((key) => <SectionMaterials key={key} calculation={calculation} sectionKey={key} />)}
      </SummarySection>
      {(calculation.sections || []).some((section) => section.custom) ? <SummarySection
        title="Свои группы сметы"
        icon={Layers3}
        target="estimate"
        onNavigate={onNavigate}
        open={openSections.has('custom')}
        onToggle={() => toggleSection('custom')}
      >
        {calculation.sections.filter((section) => section.custom).map((section) => <SectionMaterials key={section.key} calculation={calculation} sectionKey={section.key} />)}
      </SummarySection> : null}
    </aside>
  );
}
