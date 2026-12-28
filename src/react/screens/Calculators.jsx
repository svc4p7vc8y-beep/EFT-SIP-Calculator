import {platformStairs} from '../../calculations/platform-stairs.js';
import BlockInstallation from '../components/BlockInstallation.jsx';
import {LATH_OVERHANG_FIELDS} from '../calculations/roof-lath-overhang.js';
import PlatformBuildControls from './PlatformBuildControls.jsx';
import {roofPanelThickness} from '../calculations/roof-panel-settings.js';
import { OVERHANG_FIELDS, roofOverhangValue, resetSeparateOverhangs } from '../calculations/roof-overhangs.js';
import {flatSlopeAngle, setFlatSlopeAngle, flatWallDrop,setFlatWallDrop} from '../calculations/flat-wall-height.js';
import { lazy, Suspense, useMemo } from "react";
import { DraftText } from './CuttingControls.jsx';
import DeliveryVolume from '../components/DeliveryVolume.jsx';
import DeliveryExtras from '../components/DeliveryExtras.jsx';
import { synchronizeWallThickness } from '../state/wall-thickness.js';
import { calculateTerraceRoof } from "../../calculations/terrace-model.js";
import { useProject } from "../state/ProjectContext.jsx";
import { calculateProject } from "../calculations/estimate-engine.js";
import { roofControlVisibility } from "../calculations/roof-control-visibility.js";
import {ROOF_FORM_OPTIONS,roofFormPatch,roofFormValue} from '../calculations/roof-form.js';
import FlatRoofAssemblyFields from '../components/FlatRoofAssemblyFields.jsx';
import { calculateSnowGuards, SNOW_GUARD_SOURCE } from '../calculations/snow-guards.js';
import { SIP_JOINERY_TYPES } from "../calculations/sip-joinery.js";
import { SCREW_PILE_KITS, screwPileKit } from "../data/foundation-kits.js";
import { ExteriorEditor } from '../components/ExteriorEditor.jsx';
import { InternalEditor } from '../components/InternalEditor.jsx';
import { EngineeringEditor } from '../components/EngineeringEditor.jsx';
import { TieredRoofEditor } from '../components/TieredRoofEditor.jsx';
import {
  NumberField,
  Panel,
  EditableEstimateTable,
  PreviewTable,
  ScreenHeader,
  SelectField,
  Stat,
  Toggle,
} from "../components/ui.jsx";
import { formatNumber } from "../utils/format.js";
const WindowConfigurator = lazy(() => import('./WindowConfigurator.jsx'));
import {
  addEstimateLine,
  changeEstimateLine,
  removeEstimateLine,
  releasePlanLinkedQuantityOverrides,
  resetEstimateLine,
  resetEstimateSection,
  scopeEstimateOverrideToCurrentCatalog,
} from "../state/estimate-edits.js";

const TITLES = {
  piles: [
    "Свайное поле и обвязка",
    "Дом и пристройки считаются как единая геометрия без повторяющихся свай",
  ],
  sip: [
    "СИП-конструкции",
    "Пол, наружные стены, потолок, перегородки, проёмы и раскрой",
  ],
  roof: [
    "Кровля",
    "Основная крыша и кровли террас считаются отдельно, затем объединяются в ведомость",
  ],
  terrace: [
    "Терраса и крыльцо",
    "Настил, каркас, ступени и конструктивные параметры каждой площадки",
  ],
  openings: ["Окна и входные двери", "Межкомнатные двери учитываются только во внутренней отделке"],
  engineering: [
    "Инженерные системы",
    "Электрика, водоснабжение, канализация и вентиляция",
  ],
  finishing: [
    "Отделка",
    "Внутренняя и наружная комплектация с точными площадями",
  ],
  internal: ['Внутренняя отделка', 'Отделка помещений, межкомнатные двери и монтаж'],
  external: ['Внешняя отделка', 'Фасад, цоколь, подшивка и наружное освещение'],
  delivery: [
    "Доставка и логистика",
    "Рейсы, расстояние, объём и погрузочно-разгрузочные работы",
  ],
};
const PANEL_FAMILIES = [
  { value: "pps", label: "PPS" },
  { value: "mineral-wool", label: "Минвата" },
  { value: "csp-pps", label: "CSP PPS" },
];
const PANEL_THICKNESSES = ["124", "174", "224"].map((value) => ({
  value,
  label: `${value} мм`,
}));
import RoofLathing, { ROOF_OPTIONS } from '../components/RoofLathing.jsx';
import { updateRoofLathing } from '../calculations/roof-lathing.js';

export function SectionResult({ calculation, sectionKey }) {
  const { project, commit } = useProject();
  const section = calculation.sections.find((item) => item.key === sectionKey);
  const lines = section?.lines || [];
  const hiddenCount = (project.estimateOverrides || []).filter(
    (item) => item.section === sectionKey && item.excluded,
  ).length;
  return (
    <EditableEstimateTable
      lines={lines}
      hiddenCount={hiddenCount}
      grouped={sectionKey === "engineering"}
      onChangeLine={(line, changes) =>
        commit((next) => {
          changeEstimateLine(next, line, changes);
          return next;
        })
      }
      onRemoveLine={(line) =>
        commit((next) => {
          removeEstimateLine(next, line);
          return next;
        })
      }
      onResetLine={(line) =>
        commit((next) => {
          resetEstimateLine(next, line.id);
          return next;
        })
      }
      onAddLine={() =>
        commit((next) => {
          addEstimateLine(next, sectionKey);
          return next;
        })
      }
      onResetSection={() =>
        commit((next) => {
          resetEstimateSection(next, sectionKey);
          return next;
        })
      }
    />
  );
}

function RafterSystemPreview({ calculation, roofSettings }) {
  const roof = calculation.roof;
  const structure = roof.rafterStructure || {};
  const flat = roof.mainRoofShape === "flat";
  const flatSlopeDirection = roof.flatSlopeDirection || "back";
  const flatSlopePercent = Math.max(0, Number(roof.flatSlopePercent) || 0);
  const flatHasSlope = flat && flatSlopePercent > 0;
  const flatFallsToStart = ["front", "left"].includes(flatSlopeDirection);
  const flatStartY = flatHasSlope ? (flatFallsToStart ? 128 : 54) : 92;
  const flatEndY = flatHasSlope ? (flatFallsToStart ? 54 : 128) : 92;
  const flatDirectionLabels = {
    front: "к фасаду",
    back: "к задней стороне",
    left: "влево",
    right: "вправо",
  };
  const flatArrow = {
    front: { x1: 529, y1: 55, x2: 529, y2: 169 },
    back: { x1: 529, y1: 169, x2: 529, y2: 55 },
    left: { x1: 663, y1: 112, x2: 395, y2: 112 },
    right: { x1: 395, y1: 112, x2: 663, y2: 112 },
  }[flatSlopeDirection];
  const count = Math.max(2, structure.pairCount || 2);
  const planRafters = Array.from(
    { length: count },
    (_, index) => 370 + index * (318 / Math.max(1, count - 1)),
  );
  const layered = structure.system === "layered";
  const truss = structure.system === "truss";
  const systemLabel = layered
    ? "Наслонная"
    : truss
      ? "Стропильная ферма"
      : structure.system === "flat"
        ? "Балки плоской кровли"
        : "Висячая";
  return (
    <div className="rafter-scheme">
      <svg
        viewBox="0 0 760 220"
        role="img"
        aria-label="Схема стропильной системы"
      >
        <defs>
          <marker
            id="flat-roof-slope-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
        </defs>
        <g className="roof-scheme-house">
          <rect x="45" y="135" width="250" height="52" />
          {flat ? (
            <>
              <polygon
                className="roof-scheme-flat-infill"
                points={`45,135 45,${flatStartY} 295,${flatEndY} 295,135`}
              />
              <line
                className="roof-scheme-flat-plane"
                x1="35"
                y1={flatStartY}
                x2="305"
                y2={flatEndY}
              />
              <line
                className="roof-scheme-support"
                x1="45"
                y1={flatStartY}
                x2="45"
                y2="135"
              />
              <line
                className="roof-scheme-support"
                x1="295"
                y1={flatEndY}
                x2="295"
                y2="135"
              />
            </>
          ) : (
            <>
              <line x1="35" y1="135" x2="170" y2="38" />
              <line x1="170" y1="38" x2="305" y2="135" />
              <rect className="roof-scheme-mauerlat" x="48" y="127" width="18" height="8" />
              <rect className="roof-scheme-mauerlat" x="274" y="127" width="18" height="8" />
              <rect className="roof-scheme-ridge-block" x="166" y="32" width="8" height="14" />
            </>
          )}
          {!flat && layered ? (
            <>
              {(roof.layeredFrame?.fractions || []).map((fraction, i) => {
                const x = 35 + 270 * fraction;
                const y = 135 - 97 * (1 - Math.abs(2 * fraction - 1));
                return <g key={i}>
                  <rect className="roof-scheme-mauerlat" x={x - 12} y="127" width="24" height="8" />
                  <line className="roof-scheme-support" x1={x} y1={y + 8} x2={x} y2="127" />
                  <line className="roof-scheme-support" x1={x - 13} y1={y + 8} x2={x + 13} y2={y + 8} />
                </g>;
              })}
            </>
          ) : !flat && truss ? (
            <>
              <line
                className="roof-scheme-support"
                x1="48"
                y1="127"
                x2="292"
                y2="127"
              />
              <line
                className="roof-scheme-support"
                x1="170"
                y1="42"
                x2="170"
                y2="127"
              />
              <line
                className="roof-scheme-support"
                x1="105"
                y1="85"
                x2="170"
                y2="127"
              />
              <line
                className="roof-scheme-support"
                x1="235"
                y1="85"
                x2="170"
                y2="127"
              />
            </>
          ) : !flat && roof.hangingRiegel?.count > 0 && roofSettings.hangingRiegelEnabled !== false ? (
            <line
              className="roof-scheme-support"
              x1={35 + 135 * (roof.hangingRiegel?.heightPercent ?? 50) / 100}
              y1={135 - 97 * (roof.hangingRiegel?.heightPercent ?? 50) / 100}
              x2={305 - 135 * (roof.hangingRiegel?.heightPercent ?? 50) / 100}
              y2={135 - 97 * (roof.hangingRiegel?.heightPercent ?? 50) / 100}
            />
          ) : null}
          <text x="170" y="207" textAnchor="middle">
            {flat
              ? `Плоская кровля · ${flatHasSlope ? `уклон ${formatNumber(flatSlopePercent)}% ${flatDirectionLabels[flatSlopeDirection]}` : "без уклона"}`
              : layered
              ? `Наслонная · ${roof.layeredFrame?.fractions?.length || 0} прогон(а) со стойками и лежнями`
              : truss
                ? "Стропильная ферма · пояс и решётка"
                : roof.hangingRiegel?.count > 0
                  ? `Висячая система · ригель на ${roof.hangingRiegel.heightPercent}% подъёма`
                  : "Висячая система · ригель отключён"}
          </text>
        </g>
        <g className="roof-scheme-plan">
          <rect x="370" y="38" width="318" height="149" />
          {!flat ? (
            <>
              <line className="roof-scheme-mauerlat-line" x1="374" y1="45" x2="684" y2="45" />
              <line className="roof-scheme-mauerlat-line" x1="374" y1="180" x2="684" y2="180" />
              <line className="roof-scheme-ridge" x1="370" y1="112" x2="688" y2="112" />
            </>
          ) : flatHasSlope ? (
            <line
              className="roof-scheme-slope-arrow"
              x1={flatArrow.x1}
              y1={flatArrow.y1}
              x2={flatArrow.x2}
              y2={flatArrow.y2}
              markerEnd="url(#flat-roof-slope-arrow)"
            />
          ) : null}
          {planRafters.map((x) => (
            <line key={x} x1={x} y1="38" x2={x} y2="187" />
          ))}
          {layered ? (roof.layeredFrame?.fractions || []).map((fraction, i) =>
            <line key={`purlin-${i}`} className="roof-scheme-support" x1="370" y1={45 + 135 * fraction} x2="688" y2={45 + 135 * fraction} />) : null}
          <text x="529" y="207" textAnchor="middle">
            {structure.pairCount || 0} {flat ? "балок" : "пар"} · шаг{" "}
            {formatNumber(structure.step || 0.6)} м
          </text>
        </g>
      </svg>
      <div className="rafter-scheme-summary">
        <div>
          <span>Система</span>
          <strong>{systemLabel}</strong>
        </div>
        <div>
          <span>{flat ? "Балки" : "Стропильные ноги"}</span>
          <strong>
            {structure.legCount || 0} шт · {formatNumber(roof.rafterLegLength)}{" "}
            м
          </strong>
        </div>
        <div>
          <span>Закупка</span>
          <strong>{roof.rafterBoardCount || 0} досок × 6 м</strong>
        </div>
        <div>
          <span>Конёк</span>
          <strong>
            {roof.mainRoofShape === "flat"
              ? "не применяется"
              : `${formatNumber(roof.ridgeBeamLength)} м · всегда включён`}
          </strong>
        </div>
      </div>
      <p className="inspector-note">
        Схема служит для расчёта комплектации. Несущую способность и узлы
        крепления необходимо подтвердить конструктивным проектом.
      </p>
    </div>
  );
}

function RoofConstructionPanels({
  project,
  calculation,
  setSetting,
  setPlatformRoof,
}) {
  const isFlatRoof = project.settings.roof.shape === "flat";
  const isTieredRoof = project.settings.roof.shape === 'tiered';
  const roofVisibility = roofControlVisibility(project.settings.roof);
  const hasFlatSlope = isFlatRoof && (project.settings.roof.flatSlopeMode || "none") !== "none";
  const hasStructuralFlatGables = hasFlatSlope && project.settings.roof.flatSlopeMode === "structural";
  const snowSettings = project.settings.roof.snowGuards || {};
  const snow = calculation.roof.snowGuards || calculateSnowGuards(project.settings.roof, calculation.roof.geometry?.roofLength, [...project.priceMat, ...project.priceLab]);
  const updateSnow = (patch) => setSetting('roof', 'snowGuards', { ...snowSettings, ...patch });
  const roofStructureTitle = isFlatRoof
    ? hasStructuralFlatGables
      ? roofVisibility.showRafterStructure
        ? "Балки и зашивка перепада высот"
        : "Зашивка перепада высот"
      : roofVisibility.showRafterStructure
        ? "Балки плоской кровли"
        : "Обрешётка"
      : roofVisibility.showRafterStructure
        ? isTieredRoof ? 'Стропила двух уровней и фронтоны' : "Стропильная система и фронтоны"
        : roofVisibility.showSipFrame
          ? "Каркас SIP-кровли и фронтоны"
          : "Фронтоны";
  return (
    <>
      <Panel
        title="Основная кровля"
        description="Все параметры основной крыши собраны здесь: форма и размеры, покрытие, стропильная система, фронтоны и доборные элементы. Кровли террас и крыльца настраиваются отдельно ниже."
      >
        {project.settings.roof.shape === "hip" ? (
          <div className="roof-cost-warning" role="note">
            <strong>! Вальмовая кровля — повышенная сложность</strong>
            <span>
              Материалы основной крыши увеличены на 25%, стоимость работ — на
              50%. Прайс-лист и кровли террас не изменяются.
            </span>
          </div>
        ) : null}
        <section className="roof-main-section">
          <h3>Форма, покрытие и размеры</h3>
          <div className="form-grid four">
            <SelectField
              label="Форма основной кровли"
              value={roofFormValue(project.settings.roof)}
              onChange={(value) => setSetting("roof", "shape", value)}
              options={ROOF_FORM_OPTIONS}
            />
            {!isFlatRoof ? (
              <SelectField
                label={isTieredRoof ? 'Направление линии раздела уровней' : 'Направление конька'}
                value={project.settings.roof.ridgeAxis === "y" ? "y" : "x"}
                onChange={(value) => setSetting("roof", "ridgeAxis", value)}
                options={[
                  { value: "x", label: "Вдоль длины дома" },
                  { value: "y", label: "Вдоль ширины дома" },
                ]}
              />
            ) : null}
            <Toggle
              label="Учитывать кровельное покрытие"
              hint={project.settings.roof.includeCovering !== false ? "Покрытие, обрешётка и контробрешётка входят в смету" : "Остаются SIP-панели, каркас и раскрой"}
              checked={project.settings.roof.includeCovering !== false}
              onChange={(value) => {
                setSetting("roof", "includeCovering", value);
                setSetting("roof", "showRoofCover", value);
                setSetting("roof", "showLath", value);
                if (!value) setSetting("roof", "showCounterLath", false);
              }}
            />
            {project.settings.roof.includeCovering !== false && (!isFlatRoof || project.settings.roof.flatCoverSystem !== 'bitumen') ? <SelectField
              label="Кровельное покрытие"
              value={project.settings.roof.covering || "profile"}
              onChange={(value) => setSetting("roof", "covering", value)}
              options={ROOF_OPTIONS}
            /> : <div className="readout"><span>Кровельное покрытие</span><strong>{project.settings.roof.includeCovering === false?'Не учитывается':'Рулонная система плоской кровли'}</strong></div>}
            <SelectField
              label="Тип кровли"
              value={project.settings.roof.type}
              onChange={(value) => setSetting("roof", "type", value)}
              options={[
                { value: "cold", label: "Холодная" },
                { value: "sip", label: "Тёплая СИП" },
                { value: "combo", label: "Комбинированная" },
              ]}
            />
            {isFlatRoof ? (
              <SelectField
                label="Как формируется уклон"
                value={project.settings.roof.flatSlopeMode || "none"}
                onChange={(value) => setSetting("roof", "flatSlopeMode", value)}
                options={[
                  { value: "none", label: "Без уклона" },
                  { value: "tapered", label: "Разуклонка поверх основания" },
                  { value: "structural", label: "Перепад высоты стен" },
                ]}
              />
            ) : null}
            {hasFlatSlope ? (
              <>
                <SelectField
                  label="Направление уклона"
                  value={project.settings.roof.flatSlopeDirection || "back"}
                  onChange={(value) => setSetting("roof", "flatSlopeDirection", value)}
                  options={[
                    { value: "front", label: "К фасаду" },
                    { value: "back", label: "К задней стороне" },
                    { value: "left", label: "Влево" },
                    { value: "right", label: "Вправо" },
                  ]}
                />
                <NumberField
                  label="Уклон"
                  value={project.settings.roof.flatSlopePercent ?? 3}
                  suffix="%"
                  min={0}
                  max={100}
                  step={0.5}
                  onChange={(value) => setSetting("roof", "flatSlopePercent", value)}
                />
                <NumberField label={project.settings.roof.flatSlopeMode==='structural'?'Перепад высоты стен':'Перепад высот кровли'} value={flatWallDrop(project)} suffix="м" min={0} step={.01} onChange={value=>setSetting('roof','flatWallDropM',value)}/>
                <NumberField label="Угол наклона" value={flatSlopeAngle(project)} suffix="°" min={0} max={45} step={.1} onChange={value=>setSetting('roof','flatSlopeAngleDeg',value)}/>

                {project.settings.roof.flatSlopeMode==='structural'?<SelectField label="Заданная высота стены" value={project.settings.roof.flatWallHeightReference||'low'} onChange={value=>setSetting('roof','flatWallHeightReference',value)} options={[{value:'high',label:'По высокому краю · подрезка панелей'},{value:'low',label:'По низкому краю · наращивание'}]}/>:null}
              </>
            ) : null}
            {isFlatRoof ? <FlatRoofAssemblyFields roof={project.settings.roof} onChange={(key, value) => setSetting('roof', key, value)}/> : null}
            {!isFlatRoof && !isTieredRoof ? (
              <NumberField
                label="Высота конька"
                value={project.settings.roof.ridgeHeight}
                suffix="м"
                onChange={(value) =>
                  setSetting("roof", "ridgeHeight", value)
                }
              />
            ) : null}
            <NumberField
              label={
                isFlatRoof || isTieredRoof
                  ? "Длина кровли"
                  : "Длина конька"
              }
              value={project.settings.roof.ridgeLength}
              suffix="м"
              onChange={(value) => setSetting("roof", "ridgeLength", value)}
            />
            <NumberField
              label="Запас покрытия"
              value={project.settings.roof.wastePercent}
              suffix="%"
              step={1}
              onChange={(value) => setSetting("roof", "wastePercent", value)}
            />
            <NumberField
              label="Карнизный свес · слева и справа"
              value={project.settings.roof.eaveOverhang ?? 0.5}
              suffix="м"
              min={0}
              max={2}
              step={0.05}
              onChange={(value) => setSetting("roof", "eaveOverhang", value)}
            />
            {roofVisibility.showGableOverhang ? (
              <NumberField
                label={isFlatRoof ? "Свес по длине кровли" : "Торцевой свес · спереди и сзади"}
                value={project.settings.roof.gableOverhang ?? 0.3}
                suffix="м"
                min={0}
                max={2}
                step={0.05}
                onChange={(value) => setSetting("roof", "gableOverhang", value)}
              />
            ) : null}
            {OVERHANG_FIELDS.map(([key,label,fallback])=><NumberField key={key} label={label} value={roofOverhangValue(project.settings.roof,key,fallback)} suffix="м" min={0} max={2} step={.05} onChange={value=>setSetting('roof',key,value)}/>)}
            {LATH_OVERHANG_FIELDS.map(([key,label])=><NumberField key={key} label={label} value={Number(project.settings.roof[key])||0} suffix="м" min={0} max={2} step={.05} onChange={value=>{if(Number(project.settings.roof[key]||0)!==Number(value))setSetting('roof',key,value);}}/>)}
            <p style={{gridColumn:'1 / -1'}}>Дополнительный вынос от конструктивного края: удлиняет обрешётку и покрытие. Стропила, SIP-панели и основной свес сохраняются. Опорная стропила остаётся на границе здания.</p>
            {(calculation.roof.lathExtensionIssues||[]).map(text=><p role="alert" key={text}>{text}</p>)}
            <div className="readout">
              <span>Конструктивный габарит · без выноса обрешётки</span>
              <strong>
                {formatNumber(calculation.roof.geometry?.roofLength)} ×{" "}
                {formatNumber(calculation.roof.geometry?.roofSpan)} м
              </strong>
              {calculation.roof.lathExtensionArea>0?<small>Дополнительно: {formatNumber(calculation.roof.lathExtensionArea,3)} м² покрытия; {formatNumber(calculation.roof.lathExtensionLength,2)} пог. м обрешётки</small>:null}
            </div>
            {project.settings.roof.type === "combo" && !isTieredRoof ? (
              <NumberField
                label="Тёплая часть"
                value={project.settings.roof.warmPercent}
                suffix="%"
                max={100}
                step={5}
                onChange={(value) => setSetting("roof", "warmPercent", value)}
              />
            ) : null}
          </div>
          {isTieredRoof ? <TieredRoofEditor project={project} calculation={calculation} setSetting={setSetting} /> : null}
        </section>
        <section className="roof-main-section">
          <h3>{roofStructureTitle}</h3>
        <div className="form-grid four">
          {roofVisibility.showRafterStructure ? <SelectField
            label="Режим расчёта"
            value={project.settings.roof.structureMode || "auto"}
            onChange={(value) => setSetting("roof", "structureMode", value)}
            options={[
              { value: "auto", label: "Автоматически по плану" },
              { value: "manual", label: "Ручная настройка" },
            ]}
          /> : null}
          {roofVisibility.showRafterSystem ? <SelectField
            label="Тип стропильной системы"
            value={
              (project.settings.roof.structureMode || "auto") === "auto"
                ? calculation.roof.rafterStructure.system
                : project.settings.roof.rafterSystem || "hanging"
            }
            disabled={
              (project.settings.roof.structureMode || "auto") === "auto"
            }
            onChange={(value) => setSetting("roof", "rafterSystem", value)}
            options={[
              { value: "hanging", label: "Висячая · без внутренней опоры" },
              { value: "layered", label: "Наслонная · с опорой" },
              { value: "truss", label: "Стропильная ферма" },
            ]}
          /> : null}
          {roofVisibility.showRafterDimensions ? <NumberField
            label="Чистый шаг между стропилами"
            value={
              (project.settings.roof.structureMode || "auto") === "auto"
                ? calculation.roof.rafterStructure.step
                : project.settings.roof.rafterStep
            }
            suffix="м"
            min={0.3}
            max={1.2}
            step={0.05}
            disabled={
              (project.settings.roof.structureMode || "auto") === "auto"
            }
            onChange={(value) => setSetting("roof", "rafterStep", value)}
          /> : null}
          {roofVisibility.showRafterDimensions ? <SelectField
            label="Стропильная доска"
            value={
              (project.settings.roof.structureMode || "auto") === "auto"
                ? calculation.roof.rafterStructure.section
                : project.settings.roof.rafterSection || "50x150"
            }
            disabled={
              (project.settings.roof.structureMode || "auto") === "auto"
            }
            onChange={(value) => setSetting("roof", "rafterSection", value)}
            options={[
              { value: "50x100", label: "50×100 мм" },
              { value: "50x150", label: "50×150 мм" },
              { value: "50x200", label: "50×200 мм" },
            ]}
          /> : null}
          {roofVisibility.showRafterStructure && calculation.roof.mainRoofShape === "gable"
            && calculation.roof.rafterStructure.system === "hanging" && project.settings.roof.type === "cold" ? <>
            <Toggle
              label="Ригели висячих пар · 25×150 мм"
              checked={project.settings.roof.hangingRiegelEnabled !== false}
              onChange={(value) => setSetting("roof", "hangingRiegelEnabled", value)}
            />
            {project.settings.roof.hangingRiegelEnabled !== false ? <NumberField
              label="Высота ригеля · % подъёма конька"
              value={project.settings.roof.hangingRiegelHeightPercent ?? 50}
              suffix="%"
              min={10}
              max={90}
              step={5}
              onChange={(value) => setSetting("roof", "hangingRiegelHeightPercent", value)}
            /> : null}
            <p className="inspector-note roof-rigel-note">Ригель связывает пару стропил на выбранной высоте. Исходное положение 50% — эскизное; оно не подтверждает защиту стен от распора. Сечение, крепёж и путь нагрузки проверяются расчётом по проекту.</p>
          </> : null}
          {roofVisibility.showRafterStructure && calculation.roof.mainRoofShape === 'gable'
            && calculation.roof.rafterStructure.system === 'layered' && project.settings.roof.type === 'cold' ? <>
            <Toggle label="Опорные рамы наслонных стропил" checked={project.settings.roof.layeredFrameEnabled !== false}
              onChange={value => setSetting('roof', 'layeredFrameEnabled', value)}/>
            {project.settings.roof.layeredFrameEnabled !== false ? <>
              <SelectField label="Расположение прогонов" value={project.settings.roof.layeredFrameMode || 'auto'}
                onChange={value => setSetting('roof', 'layeredFrameMode', value)} options={[
                  {value:'auto',label:'Авто: до 6 м — 1; до 10 м — 2; больше — 3'},
                  {value:'manual',label:'Ручное расположение'},
                ]}/>
              {project.settings.roof.layeredFrameMode === 'manual' ? <>
                <SelectField label="Число прогонов" value={String(project.settings.roof.layeredFrameCount || 2)}
                  onChange={value => setSetting('roof', 'layeredFrameCount', Number(value))}
                  options={[1,2,3].map(value=>({value:String(value),label:`${value} шт`}))}/>
                {Array.from({length: Number(project.settings.roof.layeredFrameCount) || 2}, (_,i) => <NumberField
                  key={i} label={`Прогон ${i+1} · от края ширины`}
                  value={(project.settings.roof.layeredFramePositions?.length === Number(project.settings.roof.layeredFrameCount)
                    ? project.settings.roof.layeredFramePositions[i] : undefined) ?? Math.round((i+1)*100/((Number(project.settings.roof.layeredFrameCount)||2)+1))}
                  suffix="%" min={5} max={95} step={1}
                  onChange={value => {const count=Number(project.settings.roof.layeredFrameCount)||2;
                    const positions=Array.from({length:count},(_,j)=>project.settings.roof.layeredFramePositions?.length === count
                      ? project.settings.roof.layeredFramePositions[j] : Math.round((j+1)*100/(count+1)));
                    positions[i]=value; setSetting('roof','layeredFramePositions',positions);}}/>) }
              </> : null}
              <SelectField label="Шаг стоек" value={project.settings.roof.layeredFramePostSpacingMode || 'auto'}
                onChange={value=>setSetting('roof','layeredFramePostSpacingMode',value)} options={[
                  {value:'auto',label:'Автоматически · около 1 м'},
                  {value:'manual',label:'Задать вручную'},
                ]}/>
              {project.settings.roof.layeredFramePostSpacingMode === 'manual' ? <NumberField label="Макс. расстояние стоек" value={(project.settings.roof.layeredFramePostSpacingMm || 1000)/1000}
                suffix="м" min={1} max={6} step={0.1}
                onChange={value=>setSetting('roof','layeredFramePostSpacingMm',Math.round(value*1000))}/> : null}
              <p className="inspector-note">Прогон и стойки — доска 50×150 мм, лежень — как мауэрлат. Схема размещения проектная; опирание стоек, соединения и сечения требуют расчёта.</p>
            </> : null}
          </> : null}
          <RoofLathing roof={project.settings.roof} result={calculation.roof} onChange={(key,value) => setSetting("roof",key,value)} />
          <SelectField label="Толщина SIP-панелей кровли" value={String(roofPanelThickness(project))} onChange={value=>setSetting('roof','sipPanelThickness',value)} options={['124','174','224'].map(value=>({value,label:`${value} мм`}))}/>
          {roofVisibility.showSipFrame ? <SelectField
            label="Каркас SIP-кровли"
            value={project.settings.roof.sipFrameMode === "reinforced" ? "reinforced" : "standard"}
            onChange={(value) => setSetting("roof", "sipFrameMode", value)}
            options={[
              { value: "standard", label: "Обычный · шаг 1250 мм" },
              { value: "reinforced", label: "Усиленный · шаг 625 мм" },
            ]}
          /> : null}
          {project.settings.roof.shape === "gable" || hasStructuralFlatGables ? (
            <>
              <SelectField
                label={hasStructuralFlatGables ? "Зашивка перепада высот" : "Фронтоны основной крыши"}
                value={project.settings.roof.gableType || "auto"}
                onChange={(value) => setSetting("roof", "gableType", value)}
                options={[
                  { value: "auto", label: "По типу кровли" },
                  { value: "cold", label: "Каркасные · доска 50×150 + ОСБ" },
                  { value: "sip", label: "Из SIP-панелей" },
                  { value: "none", label: "Не учитывать" },
                ]}
              />
              <NumberField
                label={hasStructuralFlatGables ? "Количество боковых треугольников" : "Количество фронтонов"}
                value={project.settings.roof.gableCount ?? 2}
                suffix="шт"
                min={0}
                max={2}
                step={1}
                onChange={(value) =>
                  setSetting("roof", "gableCount", Math.round(value))
                }
              />
            </>
          ) : null}
          {project.settings.roof.shape === 'gable' && project.settings.roof.type === 'combo' && project.settings.roof.gableType !== 'none' && (project.settings.roof.gableCount ?? 2) > 0 ? <div className="tiered-gable-list">
            {['first', 'second'].slice(0, project.settings.roof.gableCount ?? 2).map((side, index) => <SelectField key={side} label={`Фронтон ${index + 1} · конструкция`} value={project.settings.roof.gableSideTypes?.[side] || 'auto'} options={[
              { value: 'auto', label: 'По общему выбору' }, { value: 'sip', label: 'SIP-панели' }, { value: 'frame', label: 'Каркас 50×150 мм + ОСБ' },
            ]} onChange={value => setSetting('roof', 'gableSideTypes', { ...project.settings.roof.gableSideTypes, [side]: value })} />)}
          </div> : null}
          {isFlatRoof ? (
            <p className="inspector-note">
              При разуклонке поверх основания дополнительная зашивка стен не возникает, а материал разуклонки задаётся вручную. При перепаде высоты стен калькулятор считает высокую сторону и выбранное количество боковых треугольников по правилам для каркаса или SIP. Значение «Не учитывать» исключает всю зашивку.
            </p>
          ) : null}
          <div className="readout">
            <span>{hasStructuralFlatGables ? "Зашивка перепада высот" : "Площадь фронтонов"}</span>
            <strong>
              {formatNumber(calculation.roof.gableArea)} м²
              {hasStructuralFlatGables
                ? ` · боковые ${formatNumber(calculation.roof.flatSideWallArea)} + высокая сторона ${formatNumber(calculation.roof.flatHighWallArea)}`
                : ""}
            </strong>
          </div>
          <div className="readout">
            <span>Столбы пристроек</span>
            <strong>{calculation.roof.terracePostCount} шт</strong>
          </div>
          {roofVisibility.showRafterStructure ? <div className="readout">
            <span>{isFlatRoof ? "Балки кровли" : "Стропильные пары"}</span>
            <strong>
              {calculation.roof.rafterStructure.pairCount} шт · модуль{" "}
              {formatNumber(calculation.roof.rafterStructure.module, 2)} м
            </strong>
          </div> : null}
          {calculation.roof.hangingRiegel?.count > 0 ? <div className="readout">
            <span>Ригели висячих пар 25×150 мм</span>
            <strong>{calculation.roof.hangingRiegel.count} шт × {formatNumber(calculation.roof.hangingRiegel.length)} м · высота {calculation.roof.hangingRiegel.heightPercent}%</strong>
          </div> : null}
          {calculation.roof.layeredFrame?.fractions?.length ? <div className="readout">
            <span>Опорные рамы наслонных стропил</span>
            <strong>{calculation.roof.layeredFrame.fractions.length} линии · прогоны / стойки 50×150 мм · лежень {calculation.roof.mauerlatProfile}</strong>
          </div> : null}
          {roofVisibility.showSipFrame ? <div className="readout">
            <span>Каркас SIP-кровли</span>
            <strong>{calculation.roof.mainSipFramePieces || 0} шт × 6 м · {formatNumber(calculation.roof.mainSipFramePurchaseLength)} м</strong>
          </div> : null}
          {project.settings.roof.includeCovering !== false ? <div className="readout">
            <span>Обрешётка</span>
            <strong>{calculation.roof.mainLathBoardCount} досок × 6 м</strong>
          </div> : null}
        </div>
        {roofVisibility.showRafterStructure && !isTieredRoof ? (
          <RafterSystemPreview calculation={calculation} roofSettings={project.settings.roof} />
        ) : null}
        </section>
        {roofVisibility.showMauerlat ? <section className="roof-main-section">
          <h3>{roofVisibility.showRafterSupport ? "Мауэрлат и крепёж стропильной системы" : "Мауэрлат и крепёж кровли"}</h3>
          <p className="roof-section-note">
            Мауэрлат лежит плашмя на краю потолка и считается шестиметровыми заготовками. Крепёж формируется по
            точкам опирания, узлам конька, затяжкам и пересечениям обрешётки.
          </p>
          <div className="form-grid four">
            <SelectField
              label="Сечение мауэрлата · плашмя"
              value={project.settings.roof.mauerlatProfile || "100x150"}
              onChange={(value) => setSetting("roof", "mauerlatProfile", value)}
              options={[
                { value: "100x150", label: "Брус 100 × 150 мм" },
                { value: "50x150", label: "Доска 50 × 150 мм" },
              ]}
            />
            <SelectField
              label="Схема мауэрлата"
              value={project.settings.roof.mauerlatLayout || "perimeter"}
              onChange={(value) => setSetting("roof", "mauerlatLayout", value)}
              options={[
                { value: "perimeter", label: "По всему наружному периметру" },
                { value: "supports", label: "Только под опорными стенами" },
                { value: "none", label: "Не учитывать" },
              ]}
            />
            <SelectField
              label="Крепление мауэрлата"
              value={project.settings.roof.mauerlatFastener || "sip-screws"}
              onChange={(value) => setSetting("roof", "mauerlatFastener", value)}
              options={[
                { value: "sip-screws", label: "Конструкционные саморезы · SIP" },
                { value: "anchors", label: "Анкер-шпильки · армопояс" },
                { value: "none", label: "Не учитывать" },
              ]}
            />
            {roofVisibility.showRafterSupport ? <SelectField
              label="Опора стропил"
              value={project.settings.roof.rafterSupportConnection || "nails"}
              onChange={(value) => setSetting("roof", "rafterSupportConnection", value)}
              options={[
                { value: "nails", label: "Гвоздевой узел по СП" },
                { value: "angles", label: "Усиленные уголки" },
              ]}
            /> : null}
            <div className="readout">
              <span>Мауэрлат {calculation.roof.mauerlatProfile}</span>
              <strong>
                {formatNumber(calculation.roof.mauerlatLength)} м · {calculation.roof.mauerlatBoardCount || 0} шт × 6 м
              </strong>
            </div>
            <div className="readout">
              <span>Крепление мауэрлата</span>
              <strong>
                {calculation.roof.mauerlatFastener === "anchors"
                  ? `${calculation.roof.mauerlatAnchors || 0} анкеров`
                  : calculation.roof.mauerlatFastener === "sip-screws"
                    ? `${calculation.roof.mauerlatScrewCount || 0} саморезов ${calculation.roof.mauerlatScrewSize || ""}`
                    : "не учитывается"}
              </strong>
            </div>
            {roofVisibility.showRafterSupport ? <div className="readout">
              <span>Опорные узлы стропил</span>
              <strong>
                {calculation.roof.rafterSupportNodeCount || 0} узлов
                {calculation.roof.rafterSupportBracketCount
                  ? ` · ${calculation.roof.rafterSupportBracketCount} уголков`
                  : ""}
              </strong>
            </div> : null}
            {roofVisibility.showRafterSupport ? <div className="readout">
              <span>Гвозди стропильных узлов</span>
              <strong>{calculation.roof.framingNailCount || 0} шт</strong>
            </div> : null}
            <div className="readout">
              <span>Крепёж обрешётки</span>
              <strong>
                {calculation.roof.lathNailCount || 0} шт · {calculation.roof.lathCrossingCount || 0} пересечений
              </strong>
            </div>
          </div>
          <p className="roof-section-note">
            Минимальные гвоздевые соединения взяты из таблиц 8.1–8.3 СП
            31-105-2002. Несущую способность уголков, саморезов и анкеров нужно
            подтвердить конструктивным проектом конкретного дома.
          </p>
        </section> : null}
        {roofVisibility.showMainAccessories ? <section className="roof-main-section">
          <h3>Доборные элементы</h3>
          <p className="roof-section-note">
            {isTieredRoof ? 'У двух односкатных уровней коньковой планки нет: вместо неё учитывается примыкание.' : 'Коньковая планка и её монтаж всегда входят в двускатную кровлю.'}
            Остальные элементы можно включать и выключать.
          </p>
          <div className="toggle-grid roof-accessory-grid">
            <Toggle
              label="Карнизные планки"
              hint={`${formatNumber(calculation.roof.mainEaveTrimPurchaseLength)} м с запасом`}
              checked={project.settings.roof.includeEaveTrim === true}
              onChange={(value) =>
                setSetting("roof", "includeEaveTrim", value)
              }
            />
            {roofVisibility.showVergeTrim ? <Toggle
              label="Торцевые (ветровые) планки"
              hint={`${formatNumber(calculation.roof.mainVergeTrimPurchaseLength)} м с запасом`}
              checked={project.settings.roof.includeVergeTrim === true}
              onChange={(value) =>
                setSetting("roof", "includeVergeTrim", value)
              }
            /> : null}
            {roofVisibility.showRidgeSeal ? <Toggle
              label="Уплотнитель под конёк"
              hint="Коньковая планка при этом остаётся"
              checked={project.settings.roof.includeRidgeSeal === true}
              onChange={(value) =>
                setSetting("roof", "includeRidgeSeal", value)
              }
            /> : null}
            <Toggle
              label="Водосточная система"
              hint={
                project.settings.roof.includeGutter === true
                  ? `${formatNumber(calculation.roof.gutterLength)} м жёлоба · ${calculation.roof.gutterOutlets} выпуска`
                  : "Жёлоба, трубы, крепёж и монтаж"
              }
              checked={project.settings.roof.includeGutter === true}
              onChange={(value) =>
                setSetting("roof", "includeGutter", value)
              }
            />
            {!isTieredRoof ? <div className="fixed-roof-accessory">
              <span>Коньковая планка</span>
              <strong>
                Обязательно · {formatNumber(calculation.roof.ridgeBeamLength)} м
              </strong>
            </div> : null}
          </div>
          {(project.settings.roof.shape === 'gable' || isTieredRoof) ? <div className="roof-snow-guards">
            <h4>Снегозадержатели</h4>
            <div className="form-grid four">
              <SelectField label="Стороны скатов" value={snow.mode} onChange={(mode) => updateSnow({ mode })} options={[
                { value: 'none', label: 'Не учитывать' },
                { value: 'first', label: isTieredRoof ? 'Верхний скат' : 'Первый скат' },
                { value: 'second', label: isTieredRoof ? 'Нижний скат' : 'Второй скат' },
                { value: 'both', label: 'Оба ската' },
              ]} />
              {(snow.mode === 'first' || snow.mode === 'both') ? <NumberField label={isTieredRoof ? 'Длина · верхний скат' : 'Длина · первый скат'} suffix="м" min={0} step={0.1} value={snow.firstLength} onChange={(firstLength) => updateSnow({ firstLength })} /> : null}
              {(snow.mode === 'second' || snow.mode === 'both') ? <NumberField label={isTieredRoof ? 'Длина · нижний скат' : 'Длина · второй скат'} suffix="м" min={0} step={0.1} value={snow.secondLength} onChange={(secondLength) => updateSnow({ secondLength })} /> : null}
              {snow.mode !== 'none' ? <div className="readout"><span>Закупка / монтаж</span><strong>{snow.kits} компл. × 3 м / {formatNumber(snow.totalLength)} м</strong></div> : null}
            </div>
            {snow.mode !== 'none' ? <details><summary>Цены и ручная настройка</summary><div className="form-grid three">
              <NumberField label="Комплект 3 м" suffix="₽/компл" min={0} disabled={Boolean(project.sharedPriceCatalog)} value={project.sharedPriceCatalog ? Number(project.priceMat.find(row=>row.id==='MAT-246')?.price)||0 : snow.materialPrice} onChange={(materialPrice) => updateSnow({ materialPrice })} />
              <NumberField label="Монтаж вместе с кровлей" suffix="₽/м" min={0} disabled={Boolean(project.sharedPriceCatalog)} value={project.sharedPriceCatalog ? Number(project.priceLab.find(row=>row.id==='LAB-037')?.price)||0 : snow.laborPrice} onChange={(laborPrice) => updateSnow({ laborPrice })} />
              <button type="button" className="button secondary" onClick={() => updateSnow({ materialPrice: null, laborPrice: null })}>Вернуть цены прайса</button>
            </div></details> : null}
            <p className="roof-section-note">По умолчанию длина каждой выбранной стороны равна длине кровли; задайте фактический участок вручную. Закупка округляется отдельно для каждой стороны до 3-метровых комплектов. <a href={SNOW_GUARD_SOURCE.material} target="_blank" rel="noreferrer">Комплект Grand Line — 4 351 ₽</a>; <a href={SNOW_GUARD_SOURCE.labor} target="_blank" rel="noreferrer">монтаж при устройстве кровли — от 550 ₽/м</a>. Крепление, снеговую нагрузку и число рядов подтвердить проектом; цена и наличие региональные.</p>
          </div> : null}
        </section> : null}
      </Panel>
      <Panel
        title="Настройка кровель террас и крыльца"
        description="Кровля каждой площадки включается здесь. Площадь, фронтоны, конёк и опорные столбы сразу переходят в общую ведомость кровли."
      >
        {calculation.roof.terraceRoofs.length ? (
          <div className="terrace-roof-editors">
            {calculation.roof.terraceRoofs.map(({ platform, result }) => (
              <article className="terrace-roof-editor" key={platform.id}>
                <header>
                  <div>
                    <strong>
                      {platform.kind === "porch" ? "Крыльцо" : "Терраса"} ·{" "}
                      {formatNumber(platform.w * platform.h)} м²
                    </strong>
                    <span>
                      {result.netArea
                        ? `Кровля ${formatNumber(result.netArea)} м²`
                        : "Кровля отключена"}
                    </span>
                  </div>
                  {result.postCount ? (
                    <small>
                      {result.postCount} столбов{" "}
                      {result.postSection.replace("x", "×")} мм
                    </small>
                  ) : null}
                </header>
                <div className="form-grid four">
                  <SelectField
                    label="Кровля"
                    value={platform.roof.mode}
                    onChange={(value) =>
                      setPlatformRoof(platform.id, "mode", value)
                    }
                    options={[
                      { value: "none", label: "Без кровли" },
                      { value: "shared", label: "Под общей кровлей" },
                      { value: "cold", label: "Холодная" },
                      { value: "warm", label: "Тёплая SIP" },
                    ]}
                  />
                  {platform.roof.mode === 'shared' ? <p>Площадь входит в основную кровлю при примыкании площадки по стороне.</p> : null}
                  {!['none', 'shared'].includes(platform.roof.mode) ? (
                    <>
                      <SelectField
                        label="Форма"
                        value={platform.roof.shape}
                        onChange={(value) =>
                          setPlatformRoof(platform.id, "shape", value)
                        }
                        options={[
                          { value: "shed", label: "Односкатная" },
                          {
                            value: "continuation",
                            label: "Продолжение основной",
                          },
                          { value: "gable", label: "Двускатная" },
                        ]}
                      />
                      <SelectField
                        label="Сечение столбов"
                        value={platform.roof.postSection || "auto"}
                        onChange={(value) =>
                          setPlatformRoof(platform.id, "postSection", value)
                        }
                        options={[
                          { value: "auto", label: "Автоматически" },
                          { value: "100x100", label: "100×100 мм" },
                          { value: "150x100", label: "150×100 мм" },
                        ]}
                      />
                      <NumberField
                        label="Запас покрытия"
                        value={platform.roof.wastePercent}
                        suffix="%"
                        step={1}
                        onChange={(value) =>
                          setPlatformRoof(platform.id, "wastePercent", value)
                        }
                      />
                      <NumberField
                        label="Свес спереди"
                        value={platform.roof.frontOverhang}
                        suffix="м"
                        step={0.05}
                        onChange={(value) =>
                          setPlatformRoof(platform.id, "frontOverhang", value)
                        }
                      />
                      <NumberField
                        label="Боковой свес"
                        value={platform.roof.sideOverhang}
                        suffix="м"
                        step={0.05}
                        onChange={(value) =>
                          setPlatformRoof(platform.id, "sideOverhang", value)
                        }
                      />
                      {platform.roof.shape === "gable" ? (
                        <>
                          <NumberField
                            label="Высота конька"
                            value={platform.roof.ridgeHeight}
                            suffix="м"
                            step={0.1}
                            onChange={(value) =>
                              setPlatformRoof(platform.id, "ridgeHeight", value)
                            }
                          />
                          <SelectField
                            label="Фронтон"
                            value={platform.roof.gableType || "auto"}
                            onChange={(value) =>
                              setPlatformRoof(platform.id, "gableType", value)
                            }
                            options={[
                              { value: "auto", label: "По типу кровли" },
                              { value: "cold", label: "Каркасный · 50×150 + ОСБ" },
                              { value: "sip", label: "Из SIP-панелей" },
                              { value: "none", label: "Без фронтона" },
                            ]}
                          />
                          <NumberField
                            label="Количество фронтонов"
                            value={platform.roof.gableCount ?? 1}
                            suffix="шт"
                            min={0}
                            max={2}
                            step={1}
                            onChange={(value) =>
                              setPlatformRoof(
                                platform.id,
                                "gableCount",
                                Math.round(value),
                              )
                            }
                          />
                        </>
                      ) : (
                        <>
                          <NumberField
                            label="Высота у стены"
                            value={platform.roof.highHeight}
                            suffix="м"
                            step={0.1}
                            onChange={(value) =>
                              setPlatformRoof(platform.id, "highHeight", value)
                            }
                          />
                          <NumberField
                            label="Высота края"
                            value={platform.roof.lowHeight}
                            suffix="м"
                            step={0.1}
                            onChange={(value) =>
                              setPlatformRoof(platform.id, "lowHeight", value)
                            }
                          />
                        </>
                      )}
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            Сначала добавьте террасу или крыльцо на плане дома.
          </div>
        )}
      </Panel>
    </>
  );
}

export default function Calculators({ type, onNavigate }) {
  const { project: sourceProject, commit } = useProject();
  const calculation = useMemo(
    () => calculateProject(sourceProject),
    [sourceProject],
  );
  const project = useMemo(
    () => ({
      ...sourceProject,
      settings: {
        ...sourceProject.settings,
        roof: {
          ...sourceProject.settings.roof,
          ridgeLength: calculation.inputs.roof.ridgeLength,
        },
        engineering: calculation.inputs.engineering,
        internal: {
          ...sourceProject.settings.internal,
          ...calculation.inputs.internal,
        },
        external: {
          ...sourceProject.settings.external,
          ...calculation.inputs.external,
        },
        delivery: {
          ...sourceProject.settings.delivery,
          cargoVolume: calculation.inputs.delivery.cargoVolume,
        },
      },
    }),
    [sourceProject, calculation.inputs],
  );
  const floorPlans = useMemo(() => {
    const floorCount = Math.max(
      1,
      Math.min(2, Number(sourceProject.meta?.floors) || 1),
    );
    return [
      sourceProject.plan,
      ...(sourceProject.upperFloors || []).slice(0, floorCount - 1),
    ];
  }, [sourceProject]);
  const floorOpenings = useMemo(
    () =>
      floorPlans.flatMap((floorPlan, floorIndex) =>
        (floorPlan.openings || []).map((opening) => ({
          opening,
          floor: floorIndex + 1,
        })),
      ),
    [floorPlans],
  );
  const setSetting = (group, key, value) =>
    commit((next) => {
      const sipLineBySetting = {
        floorPanelFamily: "sip:panel-floor",
        floorThickness: "sip:panel-floor",
        secondFloorPanelFamily: "sip:panel-secondFloor",
        secondFloorThickness: "sip:panel-secondFloor",
        wallPanelFamily: "sip:panel-walls",
        wallThickness: "sip:panel-walls",
        ceilingPanelFamily: "sip:panel-ceiling",
        ceilingThickness: "sip:panel-ceiling",
        partitionPanelFamily: "sip:panel-partitions",
        partitionThickness: "sip:panel-partitions",
      };
      if(group==='roof'&&key==='sipPanelThickness')for(const id of ['roof:sip-panel','roof:sip-frame'])scopeEstimateOverrideToCurrentCatalog(next,calculation.lines.find(line=>line.id===id));
      if (group === "sip" && sipLineBySetting[key]) {
        scopeEstimateOverrideToCurrentCatalog(
          next,
          calculation.lines.find((line) => line.id === sipLineBySetting[key]),
        );
      }
      if (group === 'internal' && next.settings.links.internalFinishFromPlan !== false) {
        Object.assign(next.settings.internal, calculation.inputs.internal);
      }
      if(group==='roof'&&key==='flatSlopeAngleDeg'){setFlatSlopeAngle(next,value);releasePlanLinkedQuantityOverrides(next);return next;}
      if(group==='roof'&&key==='flatWallDropM'){setFlatWallDrop(next,value);releasePlanLinkedQuantityOverrides(next);return next;}
      if (group === 'roof' && key === 'shape') Object.assign(next.settings.roof,roofFormPatch(next.settings.roof,value));
      else if (group === 'roof' && (key === 'covering' || key === 'lathStep')) {
        if (key === 'covering') for (const line of calculation.lines) if (/^roof:.*cover(-work)?$/.test(line.id)) scopeEstimateOverrideToCurrentCatalog(next, line);
        updateRoofLathing(next.settings.roof,key,value);
      } else next.settings[group][key] = value;
      if(group==='roof'&&['eaveOverhang','gableOverhang'].includes(key))resetSeparateOverhangs(next.settings.roof,key);
      if(group==='roof'&&((key==='flatSlopeMode'&&value==='structural')||(key==='flatSlopePercent'&&next.settings.roof.flatSlopeMode==='structural')))next.settings.roof.flatWallHeightReference='high';
      if (group === "sip") synchronizeWallThickness(next,key);
      if (group === "roof" && !key.startsWith("show"))
        releasePlanLinkedQuantityOverrides(next);
      if (group === "engineering")
        next.settings.links.engineeringFromPlan = false;
      if (group === "internal")
        next.settings.links.internalFinishFromPlan = false;
      if (group === "external")
        next.settings.links.externalFinishFromPlan = false;
      if (group === "roof" && key === "ridgeLength")
        next.settings.links.roofRidgeFromPlan = false;
      if (group === "delivery" && key === "cargoVolume")
        next.settings.links.deliveryVolumeFromPlan = false;
      return next;
    });
  const setService = (key, value) =>
    commit((next) => {
      next.services[key] = value;
      return next;
    });
  const setPlatformRoof = (platformId, key, value) =>
    commit((next) => {
      const platform = next.plan.platforms.find(
        (item) => item.id === platformId,
      );
      if (platform?.roof) platform.roof[key] = value;
      return next;
    });
  const [title, description] = TITLES[type] || TITLES.piles;
  return (
    <div className="screen">
      <ScreenHeader title={title} description={description} />
      {type === "piles" ? (
        <>
          {!project.services.foundation ? <Panel title="Готовое бетонное основание" description="Бетон уже выполнен заказчиком. Сваи и их монтаж не входят в предложение; отдельно считаются лежачий брус, отсечная гидроизоляция, анкеры и работа.">
            <div className="form-grid three">
              <Toggle label="Добавить комплект по бетону" checked={project.settings.piles.concreteBase?.enabled !== false} onChange={enabled => setSetting('piles', 'concreteBase', { ...project.settings.piles.concreteBase, enabled })} />
              <NumberField label="Длина обвязки по бетону" suffix="м" min={0} step={0.1} value={project.settings.piles.concreteBase?.length ?? calculation.foundation.concreteBase.perimeter} onChange={length => setSetting('piles', 'concreteBase', { ...project.settings.piles.concreteBase, length })} />
              <NumberField label="Расчётный шаг анкеров" suffix="м" min={0.3} max={3} step={0.1} value={project.settings.piles.concreteBase?.anchorSpacingM ?? 1.2} onChange={anchorSpacingM => setSetting('piles', 'concreteBase', { ...project.settings.piles.concreteBase, anchorSpacingM })} />
              <NumberField label="Количество анкеров" suffix="шт" min={0} step={1} value={project.settings.piles.concreteBase?.anchorCount ?? calculation.foundation.concreteBase.anchorCount} onChange={anchorCount => setSetting('piles', 'concreteBase', { ...project.settings.piles.concreteBase, anchorCount: Math.ceil(anchorCount) })} />
              <div className="readout"><span>Закупка</span><strong>{calculation.foundation.concreteBase.beamCount} брусьев × 6 м · {calculation.foundation.concreteBase.stripRolls} рул. гидроизоляции · {calculation.foundation.concreteBase.anchorCount} анкеров</strong></div>
              <button type="button" className="button secondary" onClick={() => setSetting('piles', 'concreteBase', { ...project.settings.piles.concreteBase, length: null, anchorCount: null })}>Вернуть длину и анкеры по плану</button>
            </div>
            <p className="inspector-note">Брус 100×150 укладывается широкой стороной на бетон. Длина по умолчанию — наружный контур дома, закупка бруса и полосы с запасом 10%; шаг 1,2 м — только сметное предположение. Тип анкера, глубину заделки, краевые расстояния и узел гидроизоляции подтвердить конструктивным проектом. <a href="https://tver.lemanapro.ru/product/otsechnaya-gidroizolyaciya-tehnonikol-200mm-h-20m-91058613/" target="_blank" rel="noreferrer">Полоса 200 мм × 20 м</a>, <a href="https://krepcom.ru/catalog/ankera/anker-klinovoy-12-kh200-8-8-ots.htm" target="_blank" rel="noreferrer">анкер М12×200</a>, <a href="https://stroytelstvo.ru/cena-dom-sip-paneli/" target="_blank" rel="noreferrer">ориентир работы</a>.</p>
          </Panel> : null}
          {project.services.foundation ? <div className="stats-row">
            <Stat
              label="Опоры дома"
              value={`${calculation.foundation.housePiles} шт`}
            />
            <Stat
              label="Опоры пристроек"
              value={`${calculation.foundation.platformPiles} шт`}
            />
            <Stat
              label="Общие опоры"
              value={`${calculation.foundation.sharedPiles} шт`}
              tone="accent"
            />
            <Stat
              label="Всего опор"
              value={`${calculation.foundation.totalPiles} шт`}
            />
            <Stat
              label="Обвязка"
              value={`${formatNumber(calculation.foundation.bindingLength)} м`}
            />
            <Stat
              label="Доски по 6 м"
              value={`${calculation.foundation.boardCount} шт`}
            />
            <Stat
              label="Объём доски"
              value={`${formatNumber(calculation.foundation.boardVolume, 3)} м³`}
            />
          </div> : null}
          <Panel title="Параметры основания">
            <div className="form-grid three">
              {project.services.foundation ? <>
              <label>Тип основания<select aria-label="Тип свай" value={project.settings.piles.pileType||'screw'} onChange={e=>setSetting('piles','pileType',e.target.value)}><option value="screw">Винтовые сваи</option><option value="reinforcedConcrete">Свая железобетонная забивная (С30.15)</option><option value="concreteBlock">Блок фундаментный бетонный</option></select></label>
              {['screw','reinforcedConcrete'].includes(project.settings.piles.pileType)&&<label><input type="checkbox" checked={!!project.settings.piles.bindingOnly} onChange={e=>setSetting('piles','bindingOnly',e.target.checked)}/> Без свай</label>}
              {project.settings.piles.pileType==='screw'&&!project.settings.piles.bindingOnly?<>
                <SelectField label="Комплект винтовой сваи" value={project.settings.piles.screwPileVariant||'legacy'} options={[...SCREW_PILE_KITS,{value:'legacy',label:'Старая схема · отдельные материалы и монтаж'}]} onChange={value=>setSetting('piles','screwPileVariant',value)}/>
                <p className="inspector-note">{screwPileKit(project.settings.piles.screwPileVariant)?.label || 'Старая схема'}: комплект включает сваю, установку, оголовок и пескобетон. Разбивка осей фундамента считается отдельно по количеству свай.</p>
              </>:null}
              {project.settings.piles.pileType === 'concreteBlock' && <div className="parameter-subgroup">
                <BlockInstallation project={project} calculation={calculation} onRowsChange={value => setSetting('piles', 'blocksPerSupport', value)} onChange={value => setSetting('piles', 'blockInstallation', value)} />
                {[['widthMm','Ширина блока'],['lengthMm','Длина блока'],['heightMm','Высота блока']].map(([key,label]) =>
                  <NumberField key={key} label={label} suffix="мм" step={1} value={project.settings.piles.blockDimensions[key]} min={1} max={10000}
                    onChange={value => setSetting('piles','blockDimensions',{...project.settings.piles.blockDimensions,[key]:value})}/>)}
                <p className="inspector-note">Крепление и отсечная гидроизоляция — по узлу проекта.</p>
              </div>}
              {project.settings.piles.pileType==='reinforcedConcrete'?<p className="inspector-note">Сечение 150×150 мм, длина 3 м. Цена в прайсе — {formatNumber(project.priceMat.find(item=>item.id==='MAT-JB-C30-15')?.price||0)} ₽/шт. с оголовком 200×200 с ушками, работой и установкой. Повторный монтаж не начисляется; обвязка отдельно. Длина и несущая способность подтверждаются по грунтам и проекту.</p>:null}
              <label>Конструкция обвязки<select value={project.settings.piles.bindingType||'boards'} onChange={e=>setSetting('piles','bindingType',e.target.value)}><option value="boards">Пакет досок · по умолчанию 3×50×150</option><option value="timber">Цельный брус 150×150</option></select></label>
              <NumberField
                label="Предельный шаг свай"
                value={project.settings.piles.spacing}
                suffix="м"
                min={0.5}
                onChange={(value) => setSetting("piles", "spacing", value)}
              />
              <NumberField
                label="Слоёв доски (для пакета)"
                value={project.settings.piles.bindingLayers || 3}
                suffix="шт"
                min={1}
                max={6}
                step={1}
                onChange={(value) =>
                  setSetting(
                    "piles",
                    "bindingLayers",
                    Math.max(1, Math.round(value)),
                  )
                }
              />
              <div className="readout">
                <span>Закупочная длина</span>
                <strong>
                  {formatNumber(calculation.foundation.purchaseBoardLength)} м ·{" "}
                  {calculation.foundation.boardCount} × 6 м
                </strong>
              </div>
              <div className="readout">
                <span>Запас / обрезки</span>
                <strong>
                  {formatNumber(calculation.foundation.boardWasteLength)} м
                </strong>
              </div>
              </> : null}
              <Toggle
                label="Включить в смету"
                checked={project.services.foundation}
                onChange={(value) => setService("foundation", value)}
              />
            </div>
          </Panel>
          <Panel title={project.services.foundation ? "Ведомость фундамента" : "Ведомость обвязки по бетону"}>
            <SectionResult calculation={calculation} sectionKey="foundation" />
          </Panel>
        </>
      ) : null}
      {type === "sip" ? (
        <>
          <div className="stats-row">
            <Stat
              label="Пол всего дома"
              value={`${formatNumber(calculation.metrics.floorArea)} м²`}
            />
            {(project.meta.floors || 1) > 1 ? (
              <Stat
                label="Пол 2 этажа"
                value={`${formatNumber(calculation.metrics.secondFloorArea)} м²`}
                tone="accent"
              />
            ) : null}
            <Stat
              label="Наружные стены"
              value={`${formatNumber(calculation.metrics.exteriorWallNetArea)} м²`}
            />
            <Stat
              label="СИП-потолок"
              value={`${formatNumber(calculation.metrics.ceilingArea)} м²`}
            />
            <Stat
              label="Цена панели потолка"
              value={`${formatNumber(calculation.lines.find((line) => line.id === "sip:panel-ceiling")?.price || 0)} ₽/шт`}
            />
            <Stat
              label="Соединительный брус · закупка"
              value={`${formatNumber(calculation.sip.joinery.totalJointPurchaseLength)} м`}
              tone="accent"
            />
            <Stat
              label="Торцевая доска · закупка"
              value={`${formatNumber(calculation.sip.joinery.totalEndBoardPurchaseLength)} м`}
            />
            <Stat
              label="Перегородки 1 этажа"
              value={`${formatNumber(calculation.metrics.firstFloorPartitionNetArea)} м²`}
              tone={
                calculation.metrics.firstFloorPartitionNetArea > 0 &&
                !project.services.partitions
                  ? "danger"
                  : ""
              }
            />
            {(project.meta.floors || 1) > 1 ? (
              <Stat
                label="Перегородки 2 этажа"
                value={`${formatNumber(calculation.metrics.secondFloorPartitionNetArea)} м²`}
                tone={
                  calculation.metrics.secondFloorPartitionNetArea > 0 &&
                  !project.services.partitions
                    ? "danger"
                    : "accent"
                }
              />
            ) : null}
            <Stat
              label={calculation.roof.flatSlopeMode === "structural" ? "SIP-зашивка перепада" : "SIP-фронтоны"}
              value={`${formatNumber(calculation.roof.warmGableArea)} м² · ${calculation.roof.gableSipCutting?.panels || 0} пан.`}
              tone={calculation.roof.warmGableArea ? "accent" : ""}
            />
          </div>
          {calculation.metrics.partitionNetArea > 0 &&
          !project.services.partitions ? (
            <div className="parameter-info-note">
              На планах есть перегородки площадью{" "}
              {formatNumber(calculation.metrics.partitionNetArea)} м², но раздел
              «Перегородки» отключён в составе расчёта. Геометрия сохранена, в
              ведомость и смету она не добавляется до включения раздела.
            </div>
          ) : null}
          <Panel
            title="Панели и силовой каркас"
            description="Для всех трёх вариантов используется одна расчётная длина стыков в погонных метрах. Тип каркаса меняет номенклатуру и цену, а размер автоматически выбирается по толщине SIP-панели."
          >
            <div className="form-grid four">
              <SelectField
                label="Тип панели пола"
                value={project.settings.sip.floorPanelFamily || "pps"}
                onChange={(value) => setSetting("sip", "floorPanelFamily", value)}
                options={PANEL_FAMILIES}
              />
              <SelectField
                label="Толщина пола"
                value={project.settings.sip.floorThickness}
                onChange={(value) => setSetting("sip", "floorThickness", value)}
                options={PANEL_THICKNESSES}
              />
              {(project.meta.floors || 1) > 1 ? (
                <>
                  <SelectField
                    label="Тип панели пола 2 этажа"
                    value={project.settings.sip.secondFloorPanelFamily || "pps"}
                    onChange={(value) =>
                      setSetting("sip", "secondFloorPanelFamily", value)
                    }
                    options={PANEL_FAMILIES}
                  />
                  <SelectField
                    label="Толщина пола 2 этажа"
                    value={project.settings.sip.secondFloorThickness || "224"}
                    onChange={(value) =>
                      setSetting("sip", "secondFloorThickness", value)
                    }
                    options={PANEL_THICKNESSES}
                  />
                  <SelectField
                    label="Конструктив пола 2 этажа"
                    value={project.settings.sip.secondFloorPanelWidth || "1.25"}
                    onChange={(value) =>
                      setSetting("sip", "secondFloorPanelWidth", value)
                    }
                    options={[
                      { value: "1.25", label: "1250 мм · стандарт" },
                      { value: "0.625", label: "625 мм · усиленный" },
                    ]}
                  />
                </>
              ) : null}
              <SelectField
                label="Тип панели стен"
                value={project.settings.sip.wallPanelFamily || "pps"}
                onChange={(value) => setSetting("sip", "wallPanelFamily", value)}
                options={PANEL_FAMILIES}
              />
              <SelectField
                label="Толщина стен"
                value={project.settings.sip.wallThickness}
                onChange={(value) => setSetting("sip", "wallThickness", value)}
                options={PANEL_THICKNESSES}
              />
              <SelectField
                label="Тип панели потолка"
                value={project.settings.sip.ceilingPanelFamily || "pps"}
                onChange={(value) => setSetting("sip", "ceilingPanelFamily", value)}
                options={PANEL_FAMILIES}
              />
              <SelectField
                label="Толщина потолка"
                value={project.settings.sip.ceilingThickness}
                onChange={(value) =>
                  setSetting("sip", "ceilingThickness", value)
                }
                options={PANEL_THICKNESSES}
              />
              <SelectField
                label="Тип перегородок"
                value={project.settings.sip.partitionType || "frame"}
                onChange={(value) => setSetting("sip", "partitionType", value)}
                options={[{ value: "frame", label: "Каркасные" }, { value: "sip", label: "SIP-панели" }]}
              />
              {project.settings.sip.partitionType === "sip" ? <>
                <SelectField label="Тип панели перегородок" value={project.settings.sip.partitionPanelFamily || "pps"} onChange={(value) => setSetting("sip", "partitionPanelFamily", value)} options={PANEL_FAMILIES} />
                <SelectField label="Толщина перегородок" value={project.settings.sip.partitionThickness || "124"} onChange={(value) => setSetting("sip", "partitionThickness", value)} options={PANEL_THICKNESSES} />
              </> : <>
                <DraftText label="Доска каркаса перегородок, мм · толщина × глубина" value={project.settings.sip.partitionFrameSection || '50x100'} placeholder="50×100 или строганая 45×145" onChange={value=>{if(/^\d+\s*[x×х]\s*\d+$/.test(value)&&value.split(/[x×х]/).every(n=>Number(n)>0))setSetting('sip','partitionFrameSection',value.replace(/\s/g,'').replace(/[×х]/g,'x'));}} />
                <SelectField label="Расчёт каркаса перегородок" value={project.settings.sip.partitionCalculationMode || "linear"} onChange={(value) => setSetting("sip", "partitionCalculationMode", value)} options={[{ value: "linear", label: "По стойкам и обвязкам · точный" }, { value: "area", label: "По площади · старый быстрый" }]} />
              </>}
              <SelectField
                label="Тип силового каркаса"
                value={project.settings.sip.connectorType || "thermal"}
                onChange={(value) => setSetting("sip", "connectorType", value)}
                options={SIP_JOINERY_TYPES}
              />
              <SelectField
                label="Раскладка панелей пола"
                value={project.settings.sip.floorPanelWidth || "1.25"}
                onChange={(value) =>
                  setSetting("sip", "floorPanelWidth", value)
                }
                options={[
                  { value: "1.25", label: "1250 × 2500 мм · стандарт" },
                  { value: "0.625", label: "625 × 2500 мм · усиленная" },
                ]}
              />
              <SelectField
                label="Шаг панелей потолка"
                value={project.settings.sip.ceilingPanelWidth || "1.25"}
                onChange={(value) =>
                  setSetting("sip", "ceilingPanelWidth", value)
                }
                options={[
                  { value: "1.25", label: "1250 мм · стандарт" },
                  { value: "0.625", label: "625 мм · усиленный" },
                ]}
              />
              <NumberField
                label="Дополнительный запас панелей"
                value={project.settings.sip.wastePercent}
                suffix="%"
                step={1}
                onChange={(value) => setSetting("sip", "wastePercent", value)}
              />
              <SelectField
                label="Расчёт пеноклея и крепежа"
                value={project.settings.sip.consumablesMode || "node"}
                onChange={(value) =>
                  setSetting("sip", "consumablesMode", value)
                }
                options={[
                  { value: "node", label: "По швам и узлам · подробный" },
                  { value: "quick", label: "По площади · старый быстрый" },
                ]}
              />
              {project.settings.sip.consumablesMode !== "quick" ? (
                <SelectField
                  label="Пеноклей наносится"
                  value={project.settings.sip.foamScope || "joints-and-edges"}
                  onChange={(value) => setSetting("sip", "foamScope", value)}
                  options={[
                    {
                      value: "joints-and-edges",
                      label: "Стыки и торцы панелей",
                    },
                    { value: "joints", label: "Только стыки панелей" },
                  ]}
                />
              ) : null}
            </div>
            <p className="panel-note">
              При шаге 625 мм каждая целая панель 1250 × 2500 мм распускается
              вдоль на две части. Покупное количество панелей не удваивается, а
              продольный рез и дополнительные стыки силового каркаса
              рассчитываются автоматически.
            </p>
            <div className="frame-type-guide">
              <article>
                <strong>1. Термобрус</strong>
                <span>95×95 · 95×145 · 95×195 мм</span>
                <small>Премиальный и самый дорогой вариант</small>
              </article>
              <article>
                <strong>2. Клеёный пакет досок</strong>
                <span>95×95 · 95×145 · 95×195 мм</span>
                <small>Средний вариант, цена 50% термобруса</small>
              </article>
              <article>
                <strong>3. Брус естественной влажности</strong>
                <span>100×100 · 100×150 · 100×200 мм</span>
                <small>
                  Экономичный вариант, цена доски пересчитана за 1 м.п.
                </small>
              </article>
            </div>
            <div className="toggle-grid">
              <Toggle
                label="СИП-пол"
                checked={project.services.sipFloor}
                onChange={(value) => setService("sipFloor", value)}
              />
              {(project.meta.floors || 1) > 1 ? (
                <Toggle
                  label="Пол 2 этажа"
                  checked={project.services.sipSecondFloor !== false}
                  onChange={(value) => setService("sipSecondFloor", value)}
                />
              ) : null}
              <Toggle
                label="Наружные стены"
                checked={project.services.sipWalls}
                onChange={(value) => setService("sipWalls", value)}
              />
              <Toggle
                label="СИП-потолок"
                checked={project.services.sipCeiling}
                onChange={(value) => setService("sipCeiling", value)}
              />
              <Toggle
                label={project.settings.sip.partitionType === "sip" ? "SIP-перегородки" : "Каркасные перегородки"}
                checked={project.services.partitions}
                onChange={(value) => setService("partitions", value)}
              />
            </div>
          </Panel>
          <Panel
            title="Расход пеноклея и крепежа"
            description={
              calculation.sip.consumables.mode === "node"
                ? "Количество считается по геометрии стыков и торцов. Конструкционные саморезы выводятся в штуках; цена за штуку пересчитывается из каталожной цены за килограмм через настраиваемую массу самореза."
                : "Сохранённый быстрый режим старых проектов: пеноклей считается от количества панелей, крепёж — от площади."
            }
          >
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  {calculation.sip.consumables.mode === "node" ? (
                    <tr>
                      <th>Конструкция</th>
                      <th>Обработано швов</th>
                      <th>Пеноклей</th>
                      <th>3,8×41</th>
                      <th>4,2×75</th>
                      <th>Уплотнитель / T53</th>
                      <th>6×120</th>
                      <th>Конструкционные</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>Конструкция</th>
                      <th>Пеноклей</th>
                      <th>Конструкционный крепёж</th>
                      <th>Крепёж шва</th>
                      <th>Спиральный крепёж</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {calculation.sip.consumables.rows.map((row) =>
                    calculation.sip.consumables.mode === "node" ? (
                      <tr key={row.key}>
                        <td>{row.label}</td>
                        <td>{formatNumber(row.foamLength)} м</td>
                        <td>{row.foamUnits} бал.</td>
                        <td>{row.seamCount} шт</td>
                        <td>{row.edgeCount} шт</td>
                        <td>
                          {formatNumber(row.sealLength)} м / {row.stapleCount} шт
                        </td>
                        <td>{row.universalScrewCount} шт</td>
                        <td>
                          {row.structuralSize} · {row.structuralCount} шт
                        </td>
                      </tr>
                    ) : (
                      <tr key={row.key}>
                        <td>{row.label}</td>
                        <td>{row.foamUnits} бал.</td>
                        <td>{formatNumber(row.structuralKg, 3)} кг</td>
                        <td>{formatNumber(row.seamKg, 3)} кг</td>
                        <td>{row.spiralPacks} уп.</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
            {calculation.sip.consumables.mode === "node" ? (
              <p className="panel-note">
                Нормы шага, масса крепежа и расход 0,035 баллона на метр
                доступны в ⚙ «Связи и формулы». Переключение режима сразу
                пересчитывает ведомость и смету. Саморезы 6×120 применяются
                только в Т-образных узлах SIP-перегородок; для каркасных
                перегородок или при отсутствии таких узлов значение 0 шт
                корректно.
              </p>
            ) : null}
          </Panel>
          <Panel
            title="Раскрой СИП-панелей"
            description={project.settings.sip.partitionType === "sip" ? "Пол, наружные стены, горизонтальный потолок, SIP-перегородки и тёплые SIP-фронтоны. Плоскости крыши считаются отдельно во вкладке «Кровля»." : "Пол, наружные стены, горизонтальный потолок и тёплые SIP-фронтоны. Плоскости крыши рассчитываются во вкладке «Кровля», каркасные конструкции не входят в раскрой панелей."}
          >
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Конструкция</th>
                    <th>Чистая площадь</th>
                    <th>Панели</th>
                    <th>Шаг</th>
                    <th>Куплено</th>
                    <th>Остаток</th>
                    <th>Рез</th>
                  </tr>
                </thead>
                <tbody>
                  {calculation.sip.cutting.map((row) => (
                    <tr key={row.key}>
                      <td>{row.label}</td>
                      <td>{formatNumber(row.area)} м²</td>
                      <td>{row.panels} шт</td>
                      <td>
                        {Math.round(row.layoutWidth * 1000)} мм
                        {row.splitCutMeters > 0
                          ? ` · продольный рез ${formatNumber(row.splitCutMeters)} м`
                          : ""}
                      </td>
                      <td>{formatNumber(row.purchasedArea)} м²</td>
                      <td>{formatNumber(row.offcutArea)} м²</td>
                      <td>{formatNumber(row.cutMeters)} м</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {calculation.roof.coldGableArea > 0 ? (
              <p className="panel-note">
                {calculation.roof.flatSlopeMode === "structural" ? "Каркасная зашивка перепада высот" : "Каркасные фронтоны"}: {formatNumber(calculation.roof.coldGableArea)} м². Для них считаются доска 50×150 мм, ОСБ, крепёж и монтаж; в раскрой СИП-панелей они не входят.
              </p>
            ) : null}
          </Panel>
          <Panel title="Ведомость СИП-конструкций и перегородок">
            <SectionResult calculation={calculation} sectionKey="sip" />
          </Panel>
        </>
      ) : null}
      {type === "roof" ? (
        <RoofConstructionPanels
          project={project}
          calculation={calculation}
          setSetting={setSetting}
          setPlatformRoof={setPlatformRoof}
        />
      ) : null}
      {type === "roof" ? (
        <>
          <div className="stats-row">
            <Stat
              label="Основная кровля"
              value={`${formatNumber(calculation.roof.geometry?.totalSlopeArea)} м²`}
            />
            <Stat
              label="Холодная / стропила"
              value={`${formatNumber(calculation.roof.coldArea)} м²`}
            />
            <Stat
              label="Тёплая СИП"
              value={`${formatNumber(calculation.roof.warmArea)} м²`}
            />
            <Stat
              label="СИП-панели кровли"
              value={`${calculation.roof.sipCutting?.panels || 0} шт`}
            />
            <Stat
              label={calculation.roof.flatSlopeMode === "structural" ? "Каркасная зашивка перепада" : "Каркасные фронтоны"}
              value={`${formatNumber(calculation.roof.coldGableArea)} м²`}
            />
            <Stat
              label={calculation.roof.flatSlopeMode === "structural" ? "SIP-зашивка перепада" : "СИП-фронтоны"}
              value={`${formatNumber(calculation.roof.warmGableArea)} м² · ${calculation.roof.gableSipCutting?.panels || 0} пан.`}
              tone={calculation.roof.warmGableArea ? "accent" : ""}
            />
            <Stat
              label="Утепление второго света"
              value={`${formatNumber(calculation.roof.insulatedRafterArea)} м²`}
              tone={calculation.roof.insulatedRafterArea ? "accent" : ""}
            />
            <Stat
              label={`Мауэрлат ${calculation.roof.mauerlatProfile}`}
              value={`${formatNumber(calculation.roof.mauerlatLength)} м.п. · ${calculation.roof.mauerlatBoardCount || 0} шт × 6 м`}
            />
            <Stat
              label="Крепёж мауэрлата"
              value={calculation.roof.mauerlatFastener === "anchors" ? `${calculation.roof.mauerlatAnchors || 0} анкеров` : calculation.roof.mauerlatFastener === "sip-screws" ? `${calculation.roof.mauerlatScrewCount || 0} саморезов` : "не учитывается"}
            />
            <Stat
              label="Крепёж стропил / обрешётки"
              value={`${calculation.roof.framingNailCount || 0} / ${calculation.roof.lathNailCount || 0} шт`}
            />
            <Stat
              label="Коньковая доска в стропилах"
              value={`${formatNumber(calculation.roof.ridgeBeamLength)} м.п.`}
            />
            <Stat
              label="Доборы свесов"
              value={`${formatNumber((project.settings.roof.includeEaveTrim === false ? 0 : calculation.roof.mainEaveLength || 0) + (project.settings.roof.includeVergeTrim === false ? 0 : calculation.roof.mainVergeLength || 0))} м.п.`}
            />
            <Stat
              label="Всего"
              value={`${formatNumber(calculation.roof.totalArea)} м²`}
            />
          </div>
          <Panel title="Кровли пристроек">
            {calculation.roof.terraceRoofs.map(({ platform, result }) => (
              <div className="calculation-row" key={platform.id}>
                <div>
                  <strong>
                    {platform.kind === "porch" ? "Крыльцо" : "Терраса"} ·{" "}
                    {formatNumber(platform.w * platform.h)} м²
                  </strong>
                  <span>
                    {platform.roof.mode === "shared"
                      ? calculation.roof.footprint?.included.includes(platform.id) ? "под общей кровлей" : "общая кровля недоступна"
                      : platform.roof.mode === "none"
                      ? "без кровли"
                      : platform.roof.mode === "cold"
                        ? "холодная"
                        : "тёплая СИП"}
                  </span>
                </div>
                <strong>
                  {platform.roof.mode === 'shared' ? '—' : <>{formatNumber(result.netArea)} м²{" "}
                  <small>
                    · с запасом {formatNumber(result.purchaseArea)} м²
                  </small></>}
                </strong>
              </div>
            ))}
          </Panel>
          <Panel
            title="Материалы кровли террас и крыльца"
            description="Каждая пристройка показана отдельными строками и этими же позициями входит в общую смету кровли."
          >
            {calculation.roof.extensionLines?.some(
              (line) => line.kind === "material",
            ) ? (
              <PreviewTable
                lines={calculation.roof.extensionLines.filter(
                  (line) => line.kind === "material",
                )}
              />
            ) : (
              <p className="inspector-note">
                На плане пока нет террасы или крыльца с включённой кровлей.
              </p>
            )}
          </Panel>
          <Panel title="Ведомость кровли">
            <SectionResult calculation={calculation} sectionKey="roof" />
          </Panel>
        </>
      ) : null}
      {type === "terrace" ? (
        <>
          <Panel title="Материал настила">
            <SelectField label="Террасная доска" value={project.settings.terrace?.deckBoard||'45x145'} options={[{value:'none',label:'Нет · без настила'},{value:'45x145',label:'45×145 мм · существующий материал'},{value:'28x145',label:'28×145 мм · строганая'}]} onChange={value=>setSetting('terrace','deckBoard',value)}/>
            {project.settings.terrace?.deckBoard==='28x145'?<p className="inspector-note">Длина закупки = площадь настила ÷ 0,145 м × запас; базовая цена 175 ₽/м.п. Расчёт без зазора между досками. Закупочную длину и цену можно поправить в ведомости.</p>:null}
          </Panel>
          <div className="stats-row">
            <Stat
              label="Площадок"
              value={`${project.plan.platforms.length} шт`}
            />
            <Stat
              label="Площадь настила"
              value={`${formatNumber(calculation.terrace.area)} м²`}
            />
            <Stat
              label="Ступеней"
              value={`${project.plan.platforms.filter(t=>t.include!==false).flatMap(platformStairs).reduce((sum, item) => sum + (item.steps || 0), 0)} шт`}
            />
            <Stat
              label="Сваи пристроек"
              value={`${calculation.foundation.platformPiles} шт`}
            />
          </div>
          <Panel title="Площадки проекта">
            {project.plan.platforms.map((platform) => {
              const result = calculation.roof.terraceRoofs.find(item => item.platform.id === platform.id)?.result || calculateTerraceRoof(platform, project.plan.house, { mainRoof: project.settings.roof });
              return (
                <div className="calculation-row" key={platform.id}>
                  <div>
                    <strong>
                      {platform.kind === "porch" ? "Крыльцо" : "Терраса"} ·{" "}
                      {formatNumber(platform.w * platform.h)} м²
                    </strong>
                    <span>
                      {platform.foundation.mode === "shared"
                        ? "общее свайное поле"
                        : platform.foundation.mode === "separate"
                          ? "отдельные сваи"
                          : "без свай"}{" "}
                      ·{" "}
                      {platform.binding.mode === "shared"
                        ? "общая обвязка"
                        : platform.binding.mode === "separate"
                          ? "отдельная обвязка"
                          : "без обвязки"}
                    </span><PlatformBuildControls platformId={platform.id}/>
                  </div>
                  <strong>
                    {platform.roof.mode === "shared"
                      ? calculation.roof.footprint?.included.includes(platform.id) ? "Под общей кровлей" : "Общая кровля недоступна"
                      : platform.roof.mode === "none"
                      ? "Без кровли"
                      : `${formatNumber(result.netArea)} м² кровли`}
                  </strong>
                </div>
              );
            })}
          </Panel>
          <Panel title="Ведомость террасы">
            <SectionResult calculation={calculation} sectionKey="terrace" />
          </Panel>
        </>
      ) : null}
      {type === "openings" ? (
        <>
          <Suspense fallback={<div className="empty-state">Загрузка конфигуратора окон…</div>}><WindowConfigurator /></Suspense>
          <div className="stats-row">
            <Stat
              label="Оконные изделия / проёмы без выбора"
              value={`${(sourceProject.windowProducts||[]).filter(item=>!item.openingId||floorOpenings.some(({opening})=>opening.id===item.openingId)).reduce((sum,item)=>sum+(Number(item.quantity)||0),0)+floorOpenings.filter(({opening})=>opening.type==='window'&&!(sourceProject.windowProducts||[]).some(item=>item.openingId===opening.id)).length} шт`}
            />
            <Stat
              label="Двери"
              value={`${floorOpenings.filter(({ opening }) => opening.type === "door" && opening.doorType !== "garage").length} шт`}
            />
            <Stat
              label="Гаражные ворота"
              value={`${floorOpenings.filter(({ opening }) => opening.type === "door" && opening.doorType === "garage").length} шт`}
            />
            <Stat
              label="Общая площадь"
              value={`${formatNumber(calculation.metrics.totalOpeningsArea)} м²`}
            />
          </div>
          <Panel title="Проёмы с плана">
            <div className="calculation-list">
              {floorOpenings.map(({ opening, floor }) => (
                <div className="calculation-row" key={`${floor}-${opening.id}`}>
                  <div>
                    <strong>
                      {opening.type === "window"
                        ? opening.windowType === "panoramic" ? "Панорамное / витражное окно" : "Окно ПВХ"
                        : opening.doorType === "garage"
                          ? (opening.garageDoorType === "roller-shutter" ? "Роллетные ворота" : "Секционные тёплые ворота") + (opening.garageDrive==='electric'?' · электропривод':opening.garageDrive==='manual'?' · ручной подъём':'')
                          : opening.doorType === "interior"
                            ? "Межкомнатная дверь"
                            : opening.entranceDoorType === "thermal-break" ? "Входная дверь с терморазрывом" : "Входная дверь"}
                      {(project.meta.floors || 1) > 1 ? ` · ${floor} этаж` : ""}
                    </strong>
                    <span>
                      {Math.round(opening.width * 1000)} ×{" "}
                      {Math.round(opening.height * 1000)} мм
                    </span>
                  </div>
                  <strong>
                    {formatNumber(opening.width * opening.height, 2)} м²
                  </strong>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Ведомость проёмов">
            <SectionResult calculation={calculation} sectionKey="openings" />
          </Panel>
        </>
      ) : null}
      {type === "engineering" ? (
        <>
          <Panel title="Комплектация инженерных систем" description="Для каждой системы можно отдельно выбрать черновую, предчистовую или полную готовность.">
            <EngineeringEditor project={sourceProject} calculation={calculation} commit={commit}/>
          </Panel>
          <Panel title="Ведомость инженерии">
            <SectionResult calculation={calculation} sectionKey="engineering" />
          </Panel>
        </>
      ) : null}
      {type === "internal" || type === "finishing" ? (
        <>
          <div>
            <Panel title="Внутренняя отделка">
              <Toggle
                label="Включить раздел"
                checked={project.services.internalFinish}
                onChange={(value) => setService("internalFinish", value)}
              />
              <InternalEditor project={sourceProject} calculation={calculation} commit={commit} onNavigate={onNavigate}/>
            </Panel>
          </div>
          <Panel title="Внутренняя ведомость">
            <SectionResult calculation={calculation} sectionKey="internal" />
          </Panel>
        </>
      ) : null}
      {type === "external" || type === "finishing" ? (
        <>
          <Panel title="Внешняя отделка">
            <ExteriorEditor project={sourceProject} calculation={calculation} commit={commit}/>
          </Panel>
          <Panel title="Наружная ведомость">
            <SectionResult calculation={calculation} sectionKey="external" />
          </Panel>
        </>
      ) : null}
      {type === "delivery" ? (
        <>
          <Panel title="Доставка и услуги">
            <Toggle label="Включить доставку в смету" checked={project.services.delivery} onChange={v=>setService('delivery',v)}/>
            {project.services.delivery&&<DeliveryExtras project={sourceProject} calculation={calculation} commit={commit}/>}
          </Panel>
          {project.services.delivery&&!project.settings.delivery.allIn&&<>
          <Panel title="Объём материалов по категориям"><DeliveryVolume project={sourceProject} calculation={calculation} onChange={value=>setSetting('delivery','volumeGroups',value)}/></Panel>
          <Panel title="Логистика">
            <div className="form-grid four">
              <NumberField
                label="Расстояние"
                value={project.settings.delivery.distance}
                suffix="км"
                onChange={(value) => setSetting("delivery", "distance", value)}
              />
              <NumberField
                label="Количество рейсов"
                value={project.settings.delivery.trips}
                suffix="рейс"
                step={1}
                onChange={(value) => setSetting("delivery", "trips", value)}
              />
              <NumberField
                label="Объём груза"
                value={project.settings.delivery.cargoVolume}
                suffix="м³"
                onChange={(value) =>
                  setSetting("delivery", "cargoVolume", value)
                }
              />
              <NumberField
                label="База рейса"
                disabled={Boolean(project.sharedPriceCatalog)}
                value={project.sharedPriceCatalog ? Number(project.priceMat.find(row=>row.id==='MAT-088')?.price)||0 : project.settings.delivery.baseTrip}
                suffix="₽"
                step={100}
                onChange={(value) => setSetting("delivery", "baseTrip", value)}
              />
              <NumberField
                label="Цена километра"
                disabled={Boolean(project.sharedPriceCatalog)}
                value={project.sharedPriceCatalog ? Number(project.priceMat.find(row=>row.id==='MAT-089')?.price)||0 : project.settings.delivery.perKm}
                suffix="₽"
                step={1}
                onChange={(value) => setSetting("delivery", "perKm", value)}
              />
              <NumberField
                label="Разгрузка"
                disabled={Boolean(project.sharedPriceCatalog)}
                value={project.sharedPriceCatalog ? Number(project.priceMat.find(row=>row.id==='MAT-093')?.price)||0 : project.settings.delivery.unloadingPerM3}
                suffix="₽/м³"
                step={10}
                onChange={(value) =>
                  setSetting("delivery", "unloadingPerM3", value)
                }
              />
            </div>
          </Panel>
          </>}
          <Panel title="Ведомость доставки">
            <SectionResult calculation={calculation} sectionKey="delivery" />
          </Panel>
        </>
      ) : null}
    </div>
  );
}
