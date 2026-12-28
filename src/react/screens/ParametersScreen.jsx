import SupportLayout from './SupportLayout.jsx';
import PlatformStairsEditor from '../components/PlatformStairsEditor.jsx';
import {changePartitionBoards,projectBoardFamily} from '../planner/partition-boards.js';
import SharedBinding from './SharedBinding.jsx';
import { newGate } from '../data/garage-gates.js';
import GarageGateControls from '../components/GarageGateControls.jsx';
import WindowHeaderControls from '../components/WindowHeaderControls.jsx';
import BlockInstallation from '../components/BlockInstallation.jsx';
import { SawIcon } from "../components/navigation-icons.jsx";
import ParameterBrowser, { ParameterGroup } from '../components/ParameterBrowser.jsx';
import { ArrowLeftRight, Blocks, Grid3X3, Cable, Columns3, Droplets, Fan, FileText, Hammer, Layers, PaintRoller, Printer, Ruler, Settings2, Snowflake, Thermometer, Triangle, Zap } from 'lucide-react';
import { parameterScope, setScopeSection, setScopeService } from '../state/parameter-scope.js';
import { sectionIcons } from '../components/navigation-icons.jsx';
import { toolIcons } from '../components/ProjectIcons.jsx';
import {LATH_OVERHANG_FIELDS} from '../calculations/roof-lath-overhang.js';
import PlatformBuildControls from './PlatformBuildControls.jsx';
import {roofPanelThickness} from '../calculations/roof-panel-settings.js';
import OpeningSketch from '../components/OpeningSketch.jsx';
import {HORIZONTAL_LAYOUT_DIRECTIONS} from '../calculations/surface-orientation.js';
import { OVERHANG_FIELDS, roofOverhangValue, resetSeparateOverhangs } from '../calculations/roof-overhangs.js';
import { buildingTypeOptions } from '../data/building-types.js';
import {flatSlopeAngle, setFlatSlopeAngle, flatWallDrop,setFlatWallDrop} from '../calculations/flat-wall-height.js';
import { lazy, Suspense, useMemo, useState } from "react";
import UpperFloorControls from '../components/UpperFloorControls.jsx';
import OpeningMiniPlan from '../components/OpeningMiniPlan.jsx';
import { synchronizeWallThickness } from '../state/wall-thickness.js';
import { Building2, DoorOpen, HousePlus, Layers3, LayoutGrid, ListChecks, PanelsTopLeft, Truck, Wrench } from "lucide-react";
import { calculateTerraceRoof, resolveTerracePlatform } from "../../calculations/terrace-model.js";
import { calculateProject } from "../calculations/estimate-engine.js";
import { roofRafterControlValues } from "../calculations/roof-control-values.js";
import {roofControlVisibility} from '../calculations/roof-control-visibility.js';
import {ROOF_FORM_OPTIONS,roofFormPatch,roofFormValue} from '../calculations/roof-form.js';
import { SIP_JOINERY_TYPES } from "../calculations/sip-joinery.js";
import { SCREW_PILE_KITS } from "../data/foundation-kits.js";
import {EngineeringOptions, FinishOptions, ParameterTools} from '../components/ParameterServices.jsx';
import DeliveryVolume from '../components/DeliveryVolume.jsx';
import DeliveryExtras from '../components/DeliveryExtras.jsx';
import InsideSlabEditor from '../components/InsideSlabEditor.jsx';
import FoundationSlabEditor from '../components/FoundationSlabEditor.jsx';
import StructuralEnginePanel from '../components/StructuralEnginePanel.jsx';
import ResidentialPresetDialog from '../components/ResidentialPresetDialog.jsx';
import { useProject } from "../state/ProjectContext.jsx";
import FlatRoofAssemblyFields from '../components/FlatRoofAssemblyFields.jsx';
import {
  Field,
  NumberField,
  SelectField,
  Toggle,
} from "../components/ui.jsx";
import { formatNumber } from "../utils/format.js";
import AdditionFloors from './AdditionFloors.jsx';
import {changeAdditionFloor} from '../calculations/addition-floors.js';
import ExteriorWallTypes from './ExteriorWallTypes.jsx';
import { resizeProjectHouse } from "../planner/geometry.js";
import { ensureProjectFloorCount } from "../state/project-model.js";
import { normalizeProductionCutting } from '../state/production-cutting.js';
import { applyResidentialStandard } from '../state/residential-preset.js';
import {
  releasePlanLinkedQuantityOverrides, releaseAdditionQuantities,
  scopeEstimateOverrideToCurrentCatalog,
} from "../state/estimate-edits.js";

const thicknesses = ["124", "174", "224"].map((value) => ({
  value,
  label: `${value} мм`,
}));
const panelFamilies = [
  { value: "pps", label: "PPS" },
  { value: "mineral-wool", label: "Минвата" },
  { value: "csp-pps", label: "CSP PPS" },
];
import RoofLathing, { ROOF_OPTIONS } from '../components/RoofLathing.jsx';
import { updateRoofLathing } from '../calculations/roof-lathing.js';
const sectionAppearance = {
  project: { icon: Building2, color: 'indigo' },
  house: { icon: sectionIcons.plan, color: 'green' },
  scope: { icon: ListChecks, color: 'slate' },
  foundation: { icon: sectionIcons.piles, color: 'amber' },
  sip: { icon: sectionIcons.sip, color: 'teal' },
  partitions: { icon: toolIcons.wall, color: 'green' },
  roof: { icon: sectionIcons.roof, color: 'terracotta' },
  extensions: { icon: sectionIcons.terrace, color: 'violet' },
  openings: { icon: sectionIcons.openings, color: 'sky' },
  engineering: { icon: sectionIcons.engineering, color: 'blue' },
  external: {icon: HousePlus, color:'terracotta'},
  internal: {icon: PaintRoller, color:'violet'},
  print: {icon: Printer, color:'indigo'},
  delivery: { icon: sectionIcons.delivery, color: 'olive' },
  production: { icon: SawIcon, color: 'teal' },
};

const serviceIcons = {
  foundation: sectionIcons.piles, sipFloor: Layers, sipSecondFloor: Layers3,
  sipWalls: sectionIcons.sip, sipCeiling: PanelsTopLeft, partitions: toolIcons.wall,
  roof: sectionIcons.roof, terrace: sectionIcons.terrace, windows: sectionIcons.openings,
  doors: DoorOpen, delivery: Truck, engineeringElectric: Zap, engineeringPlumbing: Droplets,
  engineeringSewerage: Wrench, engineeringVentilation: Fan, engineeringHeating: Thermometer,
  internalFinish: PaintRoller, externalFinish: HousePlus,
};

// ParameterBrowser reads section metadata and mounts only the current page.
function Section({children}) { return children; }

const WindowReplacement = lazy(()=>import('./WindowReplacement.jsx'));
const ParameterTemplates = lazy(()=>import('../components/ParameterTemplates.jsx'));

function AutoLink({ label, checked, onChange, hint }) {
  return (
    <div className="parameter-auto-link">
      <Toggle label={label} checked={checked} onChange={onChange} hint={hint} />
    </div>
  );
}

export default function PlanParameters({ onDrawRectangle, drawingContour, planOpeningId='', onOpenFoundation, onOpenFasteners, openStudio, studioFloor = 1, estimatePreview, suppliedCalculation = null, activeSection = '', navigationKey, onSectionChange, editingPartitions = false, partitionDraftOpen = false, wallBuilder = null, partitionPlanControls = null, roofPlanControls = null, productionPlanControls = null }) {
  const [focus,setFocus] = useState(null);
  const focusedOpeningId=focus?.planId===planOpeningId?focus.id:planOpeningId;
  const setFocusedOpeningId=id=>setFocus({planId:planOpeningId,id});
  const { project, commit, checkpoint,undo,redo,canUndo,canRedo } = useProject();
  const [presetOpen, setPresetOpen] = useState(false);
  const calculation = useMemo(() => suppliedCalculation || calculateProject(project), [project, suppliedCalculation]);
  const rafterControls = roofRafterControlValues(project.settings.roof, calculation.roof);
  const roofVisibility = roofControlVisibility(project.settings.roof);
  const sipRoofDirection = {
    path: 'settings.productionCutting.roofDirection', label: 'Ориентация панелей СИП-кровли',
    type: 'select', options: [
      {value:'auto', label:'Автоматически'},
      {value:'x', label:'Вдоль ската'},
      {value:'y', label:'Поперёк ската'},
    ],
  };
  const { metrics, inputs } = calculation;
  const links = project.settings.links;
  const floorCount = Math.max(
    1,
    Math.min(2, Number(project.meta?.floors) || 1),
  );
  const floorPlans = useMemo(
    () => [
      project.plan,
      ...(project.upperFloors || []).slice(0, floorCount - 1),
    ],
    [project.plan, project.upperFloors, floorCount],
  );
  const totalRoomCount = floorPlans.reduce(
    (sum, floorPlan) => sum + (floorPlan.rooms || []).length,
    0,
  );
  const floorRooms = floorPlans.flatMap((floorPlan, floorIndex) =>
    (floorPlan.rooms || []).map((room) => ({
      room,
      floor: floorIndex + 1,
    })),
  );
  const floorOpenings = floorPlans.flatMap((floorPlan, floorIndex) =>
    (floorPlan.openings || []).map((opening) => ({
      opening,
      floor: floorIndex + 1,
    })),
  );
  const currentOpening = floorOpenings.find(({ opening }) => opening.id === focusedOpeningId)?.opening
    || floorOpenings[0]?.opening;
  const family=useMemo(()=>projectBoardFamily(project),[project]);
  const chooseBoards=kind=>{
    if(kind===family)return;
    const label=kind==='planed'?'строганую 45×95, 45×145 и 45×195':'обрезную 50×100, 50×150 и 50×200';
    if(!window.confirm('Поменять доску всех каркасных перегородок на '+label+' мм на всех этажах? Сохранится назначение стен. Размеры в свету, раскрой и смета пересчитаются.'))return;
    try{
      const changed=changePartitionBoards(structuredClone(project),kind);
      commit(next=>{
        next.settings.sip.partitionFrameSection=changed.settings.sip.partitionFrameSection;
        next.plan=changed.plan;next.upperFloors=changed.upperFloors;
        releasePlanLinkedQuantityOverrides(next);
        return next;
      });
    }catch(error){window.alert(error.message)}
  };
  const [platformId, setPlatformId] = useState('');
  const currentPlatform = project.plan.platforms.find(item => item.id === platformId) || project.plan.platforms[0];
  const read = (path) =>
    path.split(".").reduce((value, key) => value?.[key], project);
  const write = (path, value, disableLink) =>
    commit((next) => {
      if(path==='settings.piles.pileType'){
        next.settings.piles.bindingOnly=value==='bindingOnly';
        if(next.settings.piles.bindingOnly){
          if(!['screw','reinforcedConcrete'].includes(next.settings.piles.pileType))next.settings.piles.pileType='screw';
          return next;
        }
      }
      if (path === "meta.floors") {
        ensureProjectFloorCount(next, value);
        releasePlanLinkedQuantityOverrides(next);
        return next;
      }
      if (path === "plan.house.w" || path === "plan.house.h") {
        resizeProjectHouse(
          next,
          path === "plan.house.w" ? value : next.plan.house.w,
          path === "plan.house.h" ? value : next.plan.house.h,
        );
        releasePlanLinkedQuantityOverrides(next);
        return next;
      }
      if (path === "plan.wallHeight") {
        next.plan.wallHeight = value;
        releasePlanLinkedQuantityOverrides(next);
        return next;
      }
      if (path === "plan.wallThickness") {
        const millimeters = Number(value) || 174;
        next.settings.sip.wallThickness = String(millimeters);
        synchronizeWallThickness(next, 'wallThickness');
        return next;
      }
      if (path === "plan.partitionThickness") {
        const millimeters = Number(value) || 100;
        next.plan.partitionThickness = millimeters / 1000;
        (next.upperFloors || []).forEach((floorPlan) => {
          floorPlan.partitionThickness = millimeters / 1000;
        });
        if ([124, 174, 224].includes(millimeters)) {
          next.settings.sip.partitionThickness = String(millimeters);
          next.settings.sip.partitionType = "sip";
        }
        if ([100, 150, 200].includes(millimeters)) {
          next.settings.sip.partitionType = "frame";
          next.settings.sip.partitionFrameSection = "50x"+millimeters;
        }
        if([95,145,195].includes(millimeters)){next.settings.sip.partitionType='frame';next.settings.sip.partitionFrameSection=`45x${millimeters}`;}
        synchronizeWallThickness(next, 'partitionType');
        return next;
      }
      const sipLineByPath = {
        "settings.sip.floorPanelFamily": "sip:panel-floor",
        "settings.sip.floorThickness": "sip:panel-floor",
        "settings.sip.secondFloorPanelFamily": "sip:panel-secondFloor",
        "settings.sip.secondFloorThickness": "sip:panel-secondFloor",
        "settings.sip.wallPanelFamily": "sip:panel-walls",
        "settings.sip.wallThickness": "sip:panel-walls",
        "settings.sip.ceilingPanelFamily": "sip:panel-ceiling",
        "settings.sip.ceilingThickness": "sip:panel-ceiling",
        "settings.sip.partitionPanelFamily": "sip:panel-partitions",
        "settings.sip.partitionThickness": "sip:panel-partitions",
      };
      if(path==='settings.roof.sipPanelThickness')for(const id of ['roof:sip-panel','roof:sip-frame'])scopeEstimateOverrideToCurrentCatalog(next,calculation.lines.find(line=>line.id===id));
      if (sipLineByPath[path]) {
        scopeEstimateOverrideToCurrentCatalog(
          next,
          calculation.lines.find((line) => line.id === sipLineByPath[path]),
        );
      }
      if(path==='settings.roof.flatSlopeAngleDeg'){setFlatSlopeAngle(next,value);releasePlanLinkedQuantityOverrides(next);return next;}
      if(path==='settings.roof.flatWallDropM'){setFlatWallDrop(next,value);releasePlanLinkedQuantityOverrides(next);return next;}
      const keys = path.split(".");
      let target = next;
      keys.slice(0, -1).forEach((key) => {
        target = target[key];
      });
      if (path === 'settings.roof.shape') Object.assign(next.settings.roof,roofFormPatch(next.settings.roof,value));
      else if (path === 'settings.roof.covering' || path === 'settings.roof.lathStep') {
        if (path === 'settings.roof.covering') for (const line of calculation.lines) if (/^roof:.*cover(-work)?$/.test(line.id)) scopeEstimateOverrideToCurrentCatalog(next, line);
        updateRoofLathing(target,keys.at(-1),value);
      } else target[keys.at(-1)] = value;
      if(path==='settings.roof.eaveOverhang'||path==='settings.roof.gableOverhang')resetSeparateOverhangs(next.settings.roof,keys.at(-1));
      if((path==='settings.roof.flatSlopeMode'&&value==='structural')||(path==='settings.roof.flatSlopePercent'&&next.settings.roof.flatSlopeMode==='structural'))next.settings.roof.flatWallHeightReference='high';
      if (path.startsWith('settings.productionCutting.')) next.settings.productionCutting = normalizeProductionCutting(next.settings.productionCutting);
      if (path === "settings.roof.includeCovering") {
        next.settings.roof.showRoofCover = value;
        next.settings.roof.showLath = value;
        if (!value) next.settings.roof.showCounterLath = false;
      }
      if (path.startsWith('settings.sip.')) synchronizeWallThickness(next,keys.at(-1));
      if (path.startsWith("settings.roof.") && !path.includes(".show"))
        releasePlanLinkedQuantityOverrides(next);
      if (disableLink) next.settings.links[disableLink] = false;
      return next;
    });
  const updateEntity = (list, id, path, value, floorIndex = 0) =>
    commit((next) => {
      const floorPlan =
        floorIndex === 0 ? next.plan : next.upperFloors?.[floorIndex - 1];
      const item = floorPlan?.[list]?.find((candidate) => candidate.id === id);
      if (!item) return next;
      if (typeof path === 'function') {
        path(item);
        releasePlanLinkedQuantityOverrides(next,o=>o.section==="terrace");
        return next;
      }
      const keys = path.split(".");
      let target = item;
      keys.slice(0, -1).forEach((key) => {
        target = target[key];
      });
      target[keys.at(-1)] = value;
      releasePlanLinkedQuantityOverrides(next);
      return next;
    });
  const fields = (definitions, columns = "four") => definitions.some(Boolean) && (
    <div className={`form-grid ${columns}`}>
      {definitions.filter(Boolean).map((field) => {
        const value = field.value ?? read(field.path);
        const onChange = (next) =>
          write(
            field.path,
            field.integer ? Math.round(next) : next,
            field.disableLink,
          );
        return field.type === "select" ? (
          <SelectField
            key={field.path}
            label={field.label}
            value={value}
            options={field.options}
            disabled={field.disabled}
            onChange={onChange}
          />
        ) : (
          <NumberField
            key={field.path}
            label={field.label}
            value={value}
            suffix={field.suffix}
            min={field.min ?? 0}
            max={field.max}
            step={field.step ?? 0.1}
            disabled={field.disabled}
            hint={field.hint}
            onChange={onChange}
          />
        );
      })}
    </div>
  );
  const {services} = project;
  const concreteBlocks = project.settings.piles.pileType === 'concreteBlock';
  const concreteBaseAvailable = !services.foundation && (services.sipFloor || services.sipWalls);
  const scopeLink = message => <div className="parameter-context">
    <span>{message}</span>
    <button type="button" onClick={()=>onSectionChange('scope')}>Состав расчёта</button>
  </div>;
  const { groups:serviceGroups, sections:scopeSections, switches, enabled:serviceEnabled, available:serviceAvailable,
    included:enabledServiceCount, total:serviceCount } = parameterScope(services, floorCount, project.settings.pausedSections);
  const renderService = ([key, label]) => <Toggle key={key} icon={serviceIcons[key]} label={label}
    checked={serviceEnabled(key)} onChange={value => commit(next => setScopeService(next, key, value))}/>;
  const activeEngineering = scopeSections.engineering.included;
  const enabledSip = [
    ['sipFloor', 'Пол', 'floorThickness'], ['sipSecondFloor','Перекрытие','secondFloorThickness'],
    ['sipWalls','Стены','wallThickness'], ['sipCeiling','Потолок','ceilingThickness']
  ].filter(([key]) => serviceAvailable(key) && serviceEnabled(key));
  const engineeringFields = project.settings.engineering.assemblyVersion === 1 ? [] : [
    ['engineeringElectric','cableRoute','Кабельные трассы','м'],
    ['engineeringElectric','electricPoints','Электроточки','шт'],
    ['engineeringPlumbing','waterPipe','Водопровод','м'],
    ['engineeringPlumbing','waterPoints','Точки воды','шт'],
    ['engineeringSewerage','sewerLength','Канализация','м'],
    ['engineeringSewerage','sewerPoints','Точки канализации','шт'],
    ['engineeringVentilation','ventDuct','Воздуховоды','м'],
    ['engineeringVentilation','ventGrilles','Решётки','шт']
  ].filter(([key])=>serviceEnabled(key)).map(([, ...field])=>field);
  const checklist = [
    {
      id: "project",
      title: "Проект и заказчик",
      ready: Boolean(
        project.meta.projectNum &&
        project.meta.date &&
        project.meta.customer &&
        project.meta.address,
      ),
      note:
        project.meta.customer && project.meta.address
          ? "карточка заполнена"
          : "нужны заказчик и адрес",
    },
    {
      id: "house",
      title: "Дом и помещения",
      ready:
        project.plan.house.w > 0 &&
        project.plan.house.h > 0 &&
        project.plan.wallHeight > 0,
      note: `${floorCount} эт. · ${formatNumber(metrics.totalFloorArea)} м² · ${totalRoomCount} пом.`,
    },
    {
      id: "scope",
      title: "Состав расчёта",
      ready: enabledServiceCount > 0,
      note: `Включено ${enabledServiceCount} из ${serviceCount}`,
    },
    {
      id: "foundation",
      title: "Фундамент",
      ready:
        !project.services.foundation || (project.settings.piles.pileType === 'slab'
          ? calculation.foundation.slab?.active === true
          : calculation.foundation.totalPiles > 0),
      note: project.services.foundation
        ? project.settings.piles.pileType === 'slab'
          ? `${formatNumber(calculation.foundation.slab?.areaM2 || 0)} м² · ${formatNumber(calculation.foundation.slab?.concreteOrderM3 || 0, 3)} м³ бетона`
          : calculation.foundation.bindingOnly?'Без свай · обвязка '+formatNumber(calculation.foundation.bindingLength)+' м'
          : `${calculation.foundation.totalBlocks ?? calculation.foundation.totalPiles} ${concreteBlocks ? 'бл.' : 'свай'} · ${calculation.foundation.boardCount} досок`
        : calculation.foundation.concreteBase?.active ? "Обвязка по бетону" : "Вне сметы",
    },
    {
      id: "sip",
      title: "SIP-конструкции",
      ready: enabledSip.every(([, ,key])=>project.settings.sip[key]),
      note: enabledSip.map(([,label,key])=>label+' '+project.settings.sip[key]).join(' · ') || 'Панели отключены',
    },
    {
      id: "partitions",
      title: "Перегородки",
      ready: !services.partitions || Boolean(project.settings.sip.partitionType),
      note: !services.partitions ? "Вне сметы" : project.settings.sip.partitionType === "sip" ? `SIP · ${project.settings.sip.partitionThickness} мм` : `каркас · ${project.settings.sip.partitionFrameSection}`,
    },
    {
      id: "roof",
      title: "Кровля",
      ready:
        !project.services.roof ||
        project.settings.roof.shape === "flat" ||
        project.settings.roof.shape === 'tiered' || project.settings.roof.ridgeHeight > 0,
      note: project.services.roof
        ? `${formatNumber(calculation.roof.totalArea)} м²`
        : "отключено",
    },
    {
      id: "extensions",
      title: "Террасы и крыльцо",
      ready: !project.services.terrace || project.plan.platforms.length > 0,
      note: !services.terrace ? "Вне сметы" : project.plan.platforms.length
        ? `Площадок · ${project.plan.platforms.length} · ${formatNumber(metrics.platformArea)} м²`
        : "площадок нет",
    },
    {
      id: "openings",
      title: "Окна, двери и ворота",
      ready: (!serviceEnabled('windows') && !serviceEnabled('doors')) ||
        floorOpenings.some(({opening})=>serviceEnabled(opening.type==='window'?'windows':'doors')),
      note: !serviceEnabled('windows') && !serviceEnabled('doors') ? 'Вне сметы' : scopeSections.openings.state === 'partial'
        ? serviceEnabled('windows') ? 'Только окна' : 'Только двери и ворота'
        : `${floorOpenings.length} шт. · ${formatNumber(metrics.totalOpeningsArea)} м²`,
    },
    {id:'engineering',title:'Инженерия',ready:true,
     note:activeEngineering===scopeSections.engineering.total?'Все системы':activeEngineering?'Системы в смете':'Вне сметы'},
    {id:'internal',title:'Внутренняя отделка',ready:true,note:!services.internalFinish?'Вне сметы':
      project.settings.internal.mode==='rooms'?'По комнатам · '+(calculation.internal?.rooms?.length||0):'По объёмам'},
    {id:'external',title:'Наружная отделка',ready:true,note:!services.externalFinish?'Вне сметы':
      project.settings.external.layoutMode==='walls'?'По стенам и участкам':'Общая площадь'},
    {id:'print',title:'Печать',ready:true,note:'Схемы и состав сметы'},
    {
      id: "delivery",
      title: "Доставка",
      ready: !project.services.delivery || (project.settings.delivery.allIn ? calculation.lines.some(l=>l.id==='delivery:total'&&l.price>0) : project.settings.delivery.trips > 0),
      note: project.services.delivery
        ? project.settings.delivery.allIn?'Общая доставка':`${formatNumber(project.settings.delivery.distance)} км · ${project.settings.delivery.trips} рейс.`
        : "отключено",
    },
    { id: 'production', title: 'Производство и раскрой', ready: true, note: `Мин. деталь ${project.settings.productionCutting.minPanelWidthMm} мм` },
  ].map(item => ({ ...item, scope:scopeSections[item.id], resumeCount:switches[item.id]?.resume.length }));

  return (
    <div className="screen parameters-master-screen parameters-embedded">
      <div className="parameters-master-layout">
        <ParameterBrowser key={navigationKey} appearance={sectionAppearance} items={checklist} active={activeSection}
          project={project} calculation={calculation} estimatePreview={estimatePreview}
          tools={<ParameterTools key={activeSection} active={activeSection} calculation={calculation} title={checklist.find(item=>item.id===activeSection)?.title}/>}
          onScopeChange={(id, value, options) => commit(next => setScopeSection(next, id, value, options))}
          renderServices={id => serviceGroups.flatMap(([,items]) => items.filter(([, , section])=>section===id)).map(renderService)}
          onChange={onSectionChange} onPreset={() => setPresetOpen('templates')}>
          <Section
            id="project"
            number="01"
            title="Проект и заказчик"
            description="Данные для файла, сметы и коммерческого предложения."
          >
            <div className="form-grid three">
              <Field label="Название проекта" className="span-2">
                <input
                  value={project.meta.projectName || ''}
                  onChange={(event) => write('meta.projectName', event.target.value)}
                />
              </Field>
              <Field label="Описание проекта" className="span-2">
                <textarea rows={3} maxLength={2000} value={project.meta.projectDescription || ''} onChange={(event) => write('meta.projectDescription', event.target.value)} placeholder="Кратко опишите состав, пожелания и особенности проекта" />
              </Field>
              <Field label="Номер проекта">
                <input
                  value={project.meta.projectNum}
                  onChange={(event) =>
                    write("meta.projectNum", event.target.value)
                  }
                />
              </Field>
              <Field label="Заказчик">
                <input
                  value={project.meta.customer}
                  onChange={(event) =>
                    write("meta.customer", event.target.value)
                  }
                />
              </Field>
              <Field label="Телефон заказчика">
                <input type="tel" value={project.meta.phone || ''} onChange={(event) => write("meta.phone", event.target.value)} />
              </Field>
              <Field label="Почта заказчика">
                <input type="email" value={project.meta.email || ''} onChange={(event) => write("meta.email", event.target.value)} />
              </Field>
              <SelectField
                label="Тип строения"
                value={project.meta.buildingType || "Жилой дом"}
                onChange={(value) => write("meta.buildingType", value)}
                options={buildingTypeOptions(project.meta.buildingType)}
              />
              <Field label="Дата">
                <input
                  type="date"
                  value={project.meta.date}
                  onChange={(event) => write("meta.date", event.target.value)}
                />
              </Field>
              <Field label="Адрес" className="span-2">
                <input
                  value={project.meta.address}
                  onChange={(event) =>
                    write("meta.address", event.target.value)
                  }
                />
              </Field>
              <Field label="Автор / менеджер">
                <input
                  value={project.meta.author}
                  onChange={(event) => write("meta.author", event.target.value)}
                />
              </Field>
              <NumberField
                label="Этажей"
                value={project.meta.floors || 1}
                suffix="шт"
                min={1}
                max={2}
                step={1}
                onChange={(value) => write("meta.floors", Math.round(value))}
              />
            </div>
          </Section>
          <Section
            id="house"
            number="02"
            title="Дом и помещения"
            description="Габариты, стены и режим потолка. Форма рисуется на плане."
          >
            {fields([
              { path: "plan.house.w", label: "Длина", suffix: "м", min: 3, step: 0.01 },
              { path: "plan.house.h", label: "Ширина", suffix: "м", min: 3, step: 0.01 },
              {
                path: "plan.wallHeight",
                label: "Высота стен",
                suffix: "м",
                min: 2,
              },
              {
                path: "plan.wallThickness",
                label: "Наружная стена",
                type: "select",
                value: String(Math.round(project.plan.wallThickness * 1000)),
                options: thicknesses,
              },
            ])}
            {onDrawRectangle && <div className="new-project-dimensions">
              <small>{drawingContour
                ? 'Завершите или отмените рисование контура на плане.'
                : 'Контур ещё не задан. Проверьте наружные размеры выше или нарисуйте стены на плане.'}</small>
              <button type="button" className="button primary" disabled={drawingContour} onClick={onDrawRectangle}>
                Построить контур {project.plan.house.w.toLocaleString('ru-RU')} × {project.plan.house.h.toLocaleString('ru-RU')} м
              </button>
            </div>}
            <ExteriorWallTypes plan={floorPlans[studioFloor-1]} floor={studioFloor} enabled={services.sipWalls}
              estimate={calculation.sip.cold} onChange={indices=>commit(next=>{
                const target=studioFloor===1?next.plan:next.upperFloors[studioFloor-2];
                target.coldWallIndices=indices;
                releasePlanLinkedQuantityOverrides(next);
                return next;
              })}/>
            {studioFloor===1&&<AdditionFloors project={project} calculation={calculation}
              onChange={(zone,patch)=>commit(next=>{
                changeAdditionFloor(next.plan,zone,patch);
                releaseAdditionQuantities(next,zone,patch);
                return next;
              })}/>}
            {floorCount > 1 && project.upperFloors?.[0] ? <UpperFloorControls
              plan={project.upperFloors[0]} onChange={patch => commit(next => {
              Object.assign(next.upperFloors[0], patch);
              releasePlanLinkedQuantityOverrides(next);
              return next;
            })} onWarmRoof={() => commit(next => {
              next.services.roof = true;
              next.settings.roof.type = 'sip';
              next.settings.roof.gableType = 'sip';
              releasePlanLinkedQuantityOverrides(next);
              return next;
            })} /> : null}
            {project.upperFloors?.[0]?.floorType === 'attic' && floorCount > 1 ? <p className="inspector-note">Текущая кровля: {project.services.roof ? project.settings.roof.type === 'sip' ? 'SIP, утеплённые скаты' : project.settings.roof.type === 'combo' ? 'комбинированная — проверьте тёплую часть' : 'холодная — для жилой мансарды необходимо утепление скатов' : 'не включена в смету'}. Отделка наклонного потолка: {calculation.metrics.atticRoofFinishArea == null ? 'ручной расчёт либо горизонтальный потолок' : `${formatNumber(calculation.metrics.atticRoofFinishArea)} м² без свесов`}. Лестничный проём: {formatNumber(metrics.secondFloorOpeningArea)} м² — задаётся на плане второго этажа.</p> : null}
            <div className="parameter-readouts">
              <div className="readout">
                <span>{metrics.sipFloorArea!=null?'СИП-пол':'Пол'}</span>
                <strong>{formatNumber(metrics.sipFloorArea==null?metrics.floorArea:services.sipFloor?metrics.sipFloorArea:0)} м²</strong>
              </div>
              <div className="readout">
                <span>Потолок</span>
                <strong>{formatNumber(metrics.ceilingArea)} м²</strong>
              </div>
              <div className="readout">
                <span>Второй свет</span>
                <strong>{formatNumber(metrics.openCeilingArea)} м²</strong>
              </div>
            </div>
            {floorRooms.length ? (
              <details className="parameter-entity-list">
                <summary>Помещения всех этажей</summary>
                {floorRooms.map(({ room, floor }) => (
                  <details key={`${floor}-${room.id}`}>
                    <summary>{room.name || 'Комната'} · {floor} этаж</summary>
                    <Field label={`Название · ${floor} этаж`}>
                      <input
                        value={room.name}
                        onChange={(event) =>
                          updateEntity(
                            "rooms",
                            room.id,
                            "name",
                            event.target.value,
                            floor - 1,
                          )
                        }
                      />
                    </Field>
                    <SelectField
                      label="Потолок"
                      value={room.ceilingMode || "flat"}
                      onChange={(value) =>
                        updateEntity(
                          "rooms",
                          room.id,
                          "ceilingMode",
                          value,
                          floor - 1,
                        )
                      }
                      options={[
                        { value: "flat", label: "Обычный SIP" },
                        { value: "open-rafter", label: "Второй свет" },
                      ]}
                    />
                    <Toggle
                      label="Учитывать"
                      checked={room.include !== false}
                      onChange={(value) =>
                        updateEntity(
                          "rooms",
                          room.id,
                          "include",
                          value,
                          floor - 1,
                        )
                      }
                    />
                    <Toggle
                      label="Несущие стены"
                      checked={room.bearing === true}
                      onChange={(value) =>
                        updateEntity(
                          "rooms",
                          room.id,
                          "bearing",
                          value,
                          floor - 1,
                        )
                      }
                    />
                  </details>
                ))}
              </details>
            ) : (
              <div className="parameter-info-note">
                Комнат нет. Пол и потолок считаются по полной площади.
              </div>
            )}
          </Section>
          <Section
            id="scope"
            number="03"
            title="Состав расчёта"
            description="Отключённый раздел сохраняет данные, но не входит в смету."
          >
            <div className="service-groups">
              {serviceGroups.map(([group, items]) => (
                <section key={group}>
                  <h3>{group}</h3>
                  {items.map(renderService)}
                </section>
              ))}
            </div>
          </Section>
          <Section
            id="foundation"
            number="04"
            title="Фундамент"
            description={project.settings.piles.pileType === 'slab'
              ? 'Контур плиты следует за наружным контуром дома; объёмы основания и отмостки считаются отдельно.'
              : concreteBlocks ? 'Размеры, монтаж блоков и обвязка. Точки опор задаются на плане.' : 'Шаг свай и сечение обвязки; ряды и линии рисуются на плане.'}
          >
            {(!services.foundation||calculation.foundation.bindingOnly)&&
              <div className="parameter-subgroup">
                {!services.foundation&&<button type="button" className={'button '+(calculation.foundation.bindingOnly?'primary':'secondary')} aria-pressed={!!calculation.foundation.bindingOnly}
                  onClick={()=>commit(next=>{
                    next.services.foundation=true;
                    if(!['screw','reinforcedConcrete'].includes(next.settings.piles.pileType))next.settings.piles.pileType='screw';
                    next.settings.piles.bindingOnly=!calculation.foundation.bindingOnly;return next;
                  })}>Без свай</button>}
                <p className="inspector-note">{calculation.foundation.bindingOnly?'Обвязка, крепёж и монтаж по готовым опорам. Сваи и разбивка осей в смету не входят. Сверьте схему с фактическими опорами.':'Рассчитать только обвязку по уже установленным сваям.'}</p>
              </div>}
            {!services.foundation && scopeLink(concreteBaseAvailable
              ? 'Фундамент исключён из сметы. Обвязка по готовому бетону настраивается отдельно.'
              : 'Для настройки основания включите фундамент, SIP-пол или SIP-стены.')}
            {concreteBaseAvailable && (<ParameterGroup title="Готовое бетонное основание" icon={Blocks} expanded>
                <Toggle label="Добавить комплект по бетону" checked={project.settings.piles.concreteBase?.enabled !== false} onChange={value => write('settings.piles.concreteBase.enabled', value)} />
                {project.settings.piles.concreteBase?.enabled !== false && <>
                {fields([
                  { path: 'settings.piles.concreteBase.length', label: 'Длина обвязки по бетону', suffix: 'м', min: 0, value: project.settings.piles.concreteBase?.length ?? calculation.foundation.concreteBase.perimeter },
                  { path: 'settings.piles.concreteBase.anchorSpacingM', label: 'Шаг анкеров', suffix: 'м', min: 0.3, max: 3 },
                  { path: 'settings.piles.concreteBase.anchorCount', label: 'Анкеров вручную', suffix: 'шт', min: 0, step: 1, integer: true, value: project.settings.piles.concreteBase?.anchorCount ?? calculation.foundation.concreteBase.anchorCount },
                ])}
                <button type="button" className="button secondary" onClick={() => commit(next => { next.settings.piles.concreteBase.length = null; next.settings.piles.concreteBase.anchorCount = null; return next; })}>Длину и анкеры считать по плану</button>
                </>}
            </ParameterGroup>)}
            {services.foundation && <>
            {fields([
              { path: 'settings.piles.pileType', label: 'Тип основания', type: 'select', value:calculation.foundation.bindingOnly?'bindingOnly':project.settings.piles.pileType, options: [
                { value: 'bindingOnly', label: 'Без свай' },
                { value: 'screw', label: 'Винтовые сваи' },
                { value: 'reinforcedConcrete', label: 'Забивные ЖБ сваи' },
                { value: 'concreteBlock', label: 'Бетонные блоки' },
                { value: 'slab', label: 'Фундаментная плита' },
              ] },
              project.settings.piles.pileType !== 'slab' && { path: 'settings.piles.bindingType', label: 'Конструкция обвязки', type: 'select', options: [
                { value: 'boards', label: 'Пакет досок' }, { value: 'timber', label: 'Цельный брус 150×150' },
              ] },
            ])}
            <InsideSlabEditor project={project} calculation={calculation} write={write} commit={commit}/>
            {project.settings.piles.pileType === 'slab' ? <FoundationSlabEditor
              settings={project.settings.foundation}
              result={calculation.foundation.slab}
              estimateLines={calculation.sections.find(section => section.key === 'foundation')?.lines || []}
              onChange={(path, value) => write(`settings.foundation.${path}`, value)}
            /> : null}
            {project.settings.piles.pileType !== 'slab' ? <>
              {onOpenFoundation && studioFloor===1 && <button type="button" className="button primary" onClick={onOpenFoundation}>Сваи и обвязка</button>}
            {['screw','reinforcedConcrete'].includes(project.settings.piles.pileType) && <>
              <SharedBinding project={project} calculation={calculation} commit={commit}/>
              {fields([{ path:'settings.piles.pileExposureMm', label:'Свая над землёй в 3D для клиента', suffix:'мм', min:10, step:50 }])}
              <p className="inspector-note">Высота от земли до низа обвязки. По умолчанию для показа принято 300 мм. Оголовки и лопасти условные. На смету и рабочие отметки это не влияет.</p>
            </>}
            {project.settings.piles.pileType === 'screw' && !calculation.foundation.bindingOnly ? <>
              {fields([{ path: 'settings.piles.screwPileVariant', label: 'Комплект винтовой сваи', type: 'select', options: [...SCREW_PILE_KITS, {value:'legacy',label:'Старая схема · раздельный расчёт'}] }])}
              <p className="inspector-note">Комплект включает сваю, монтаж, оголовок и пескобетон. Разбивка осей фундамента остаётся отдельной позицией по числу свай.</p>
            </> : null}
            {project.settings.piles.pileType === 'concreteBlock' ? <div className="parameter-subgroup"><strong>Фундаментный блок</strong>
              <BlockInstallation project={project} calculation={calculation} onRowsChange={value => write('settings.piles.blocksPerSupport', value)} onChange={value => write('settings.piles.blockInstallation', value)} />
              {fields([
              { path: 'settings.piles.blockDimensions.widthMm', label: 'Ширина блока', suffix: 'мм', min: 1, step: 1 },
              { path: 'settings.piles.blockDimensions.lengthMm', label: 'Длина блока', suffix: 'мм', min: 1, step: 1 },
              { path: 'settings.piles.blockDimensions.heightMm', label: 'Высота блока', suffix: 'мм', min: 1, step: 1 },
            ])}</div> : null}
            {fields([
              !onOpenFoundation && {
                path: "settings.piles.spacing",
                label: concreteBlocks ? "Предельный шаг блоков" : "Предельный шаг свай",
                suffix: "м",
                min: 0.5,
              },
              {
                path: "settings.piles.bindingBoardWidthMm",
                label: "Ширина доски",
                suffix: "мм",
                min: 25,
                step: 5,
              },
              {
                path: "settings.piles.bindingBoardHeightMm",
                label: "Высота доски",
                suffix: "мм",
                min: 50,
                step: 5,
              },
              {
                path: "settings.piles.bindingLayers",
                label: "Слоёв обвязки",
                suffix: "шт",
                min: 1,
                max: 6,
                step: 1,
                integer: true,
              },
              {
                path: "settings.piles.boardStockLength",
                label: "Длина доски",
                suffix: "м",
                value: 6,
                disabled: true,
                hint: "Расчётная модель обвязки сейчас использует доску 6 м",
              },
            ])}
            {onOpenFoundation ? <p className="inspector-note">{studioFloor===1?'Схема, шаг по X и Y, привязка и общие стороны с террасами настраиваются в окне «Сваи и обвязка».':'Для изменения схемы опор перейдите на первый этаж.'}</p> : <ParameterGroup title={concreteBlocks ? "Автоматическая схема блоков" : "Автоматическая схема свай"} icon={Grid3X3}>
              <p className="inspector-note">Эти настройки применяются к геометрии после команды «Перестроить» в инструменте свай. Сохранённые точки сами не перемещаются.</p>{fields([
                { path: 'settings.piles.autoLayoutMode', label: 'Расположение', type: 'select', options: [
                  { value: 'nodes', label: 'По узлам стен' }, { value: 'uniform', label: 'Равномерная сетка' }, { value: 'contour', label: 'По контуру' },
                ] },
                project.settings.piles.autoLayoutMode === 'uniform' && { path: 'settings.piles.autoRowSpacing', label: 'Шаг рядов', suffix: 'м', min: 0.5, max: 6 },
              ])}
                <Toggle label="Опоры под внутренними стенами" checked={project.settings.piles.autoIncludeInteriorWalls !== false} onChange={value => write('settings.piles.autoIncludeInteriorWalls', value)} />
                <Toggle label="Учитывать террасы и крыльца" checked={project.settings.piles.includePlatforms !== false} onChange={value => write('settings.piles.includePlatforms', value)} />
                <Toggle label={concreteBlocks ? "Обвязка следует за блоками" : "Обвязка следует за свайными рядами"} checked={project.settings.piles.autoSyncBinding !== false} onChange={value => write('settings.piles.autoSyncBinding', value)} />
            </ParameterGroup>}

            <div className="parameter-readouts">
              <div className="readout">
                <span>{calculation.foundation.bindingOnly?'Готовые опоры':concreteBlocks ? 'Блоки' : 'Сваи'}</span>
                <strong>{calculation.foundation.totalBlocks ?? calculation.foundation.totalPiles} шт</strong>
              </div>
              <div className="readout">
                <span>Обвязка</span>
                <strong>
                  {formatNumber(calculation.foundation.bindingLength)} м
                </strong>
              </div>
              <div className="readout">
                <span>Закупка</span>
                <strong>
                  {calculation.foundation.boardCount} досок ·{" "}
                  {formatNumber(calculation.foundation.boardVolume, 3)} м³
                </strong>
              </div>
            </div>
            </> : null}
            </>}
          </Section>
          <Section
            id="sip"
            number="05"
            title="SIP-конструкции"
            description="Тип и толщина панелей выбираются отдельно для пола, стен, потолка и SIP-перегородок."
          >
            <Toggle label="Огнебиозащита пиломатериалов" hint="Заводская обработка доски и бруса по объёму закупки. Без готовых клеёных изделий и чистовой облицовки. Ставка справочная." checked={!!project.settings.sip.timberTreatment} onChange={value=>write("settings.sip.timberTreatment",value)}/>
            {enabledSip.length < (floorCount>1?4:3) && scopeLink('Показаны только включённые SIP-конструкции.')}
            {services.sipFloor && (<ParameterGroup title="Пол" icon={Layers} expanded>
              {fields([
                {
                  path: "settings.sip.floorPanelFamily",
                  label: "Тип панели пола",
                  type: "select",
                  options: panelFamilies,
                },
                {
                  path: "settings.sip.floorThickness",
                  label: "Толщина пола",
                  type: "select",
                  options: thicknesses,
                },
                {
                  path: "settings.sip.floorPanelWidth",
                  label: "Раскладка пола",
                  type: "select",
                  options: [
                    { value: "1.25", label: "1250 мм" },
                    { value: "0.625", label: "625 мм · усиленная" },
                  ],
                },
              ])}
            </ParameterGroup>)}
            {floorCount > 1 && services.sipSecondFloor && (
              <ParameterGroup title="Межэтажное перекрытие" icon={Layers3}>
                {fields([
                  {
                    path: "settings.sip.secondFloorPanelFamily",
                    label: "Тип панели пола 2 этажа",
                    type: "select",
                    options: panelFamilies,
                  },
                  {
                    path: "settings.sip.secondFloorThickness",
                    label: "Толщина пола 2 этажа",
                    type: "select",
                    options: thicknesses,
                  },
                  {
                    path: "settings.sip.secondFloorPanelWidth",
                    label: "Конструктив пола 2 этажа",
                    type: "select",
                    options: [
                      { value: "1.25", label: "Стандарт · модуль 1250 мм" },
                      { value: "0.625", label: "Усиленный · модуль 625 мм" },
                    ],
                  },
                ])}
              </ParameterGroup>
            )}
            {services.sipWalls && (<ParameterGroup title="Наружные стены" icon={sectionIcons.sip} expanded>
              {fields([
                {
                  path: "settings.sip.wallPanelFamily",
                  label: "Тип панели стен",
                  type: "select",
                  options: panelFamilies,
                },
                {
                  path: "settings.sip.wallThickness",
                  label: "Толщина стен",
                  type: "select",
                  options: thicknesses,
                },
              ])}
            </ParameterGroup>)}
            {services.sipCeiling && (<ParameterGroup title="Потолок" icon={PanelsTopLeft}>
              {fields([
                {
                  path: "settings.sip.ceilingPanelFamily",
                  label: "Тип панели потолка",
                  type: "select",
                  options: panelFamilies,
                },
                {
                  path: "settings.sip.ceilingThickness",
                  label: "Толщина потолка",
                  type: "select",
                  options: thicknesses,
                },
                {
                  path: "settings.sip.ceilingPanelWidth",
                  label: "Раскладка потолка",
                  type: "select",
                  options: [
                    { value: "1.25", label: "1250 мм" },
                    { value: "0.625", label: "625 мм · усиленная" },
                  ],
                },
              ])}
            </ParameterGroup>)}
            <ParameterGroup title="Каркас и расходники" icon={Hammer}>
              {fields([
                {
                  path: "settings.sip.connectorType",
                  label: "Силовой каркас",
                  type: "select",
                  options: SIP_JOINERY_TYPES,
                },
                {
                  path: "settings.sip.wastePercent",
                  label: "Запас панелей",
                  suffix: "%",
                  step: 1,
                },
                {
                  path: "settings.sip.consumablesMode",
                  label: "Расходники",
                  type: "select",
                  options: [
                    { value: "node", label: "По швам и узлам" },
                    { value: "quick", label: "Быстрый расчёт" },
                  ],
                },
                project.settings.sip.consumablesMode !== "quick" && {
                  path: "settings.sip.foamScope",
                  label: "Пеноклей",
                  type: "select",
                  options: [
                    { value: "joints-and-edges", label: "Стыки и торцы" },
                    { value: "joints", label: "Только стыки" },
                  ],
                },
              ])}
              <button type="button" className="button secondary" onClick={onOpenFasteners}>Метизы по узлам</button>
            </ParameterGroup>
            <div className="parameter-readouts">
              {services.sipSecondFloor && floorCount > 1 ? (
                <>
                <div className="readout">
                  <span>Пол 2 этажа</span>
                  <strong>{formatNumber(metrics.secondFloorArea)} м²</strong>
                </div>
                <div className="readout">
                  <span>Лестничный проём · оба этажа</span>
                  <strong>{formatNumber(metrics.secondFloorOpeningArea)} м²</strong>
                </div>
                <div className="readout">
                  <span>Панели пола 2 этажа</span>
                  <strong>
                    {calculation.sip.cutting.find((row) => row.key === "secondFloor")?.panels || 0} шт
                  </strong>
                </div>
                </>
              ) : null}
                {services.sipCeiling && (<div className="readout">
                  <span>Цена панели потолка</span>
                  <strong>
                    {formatNumber(
                      calculation.lines.find((line) => line.id === "sip:panel-ceiling")?.price || 0,
                    )} ₽/шт
                  </strong>
                </div>)}
            </div>
          </Section>
          <Section
            id="partitions"
            number="06"
            title="Перегородки"
            description="Построение, несущие участки, доски каркаса и примыкание к потолку."
            active={activeSection === 'partitions'}
          >
            {!services.partitions && scopeLink('Перегородки остаются на плане. В смету они не включены.')}
            {wallBuilder}
            <div className="partition-board-family">
              <strong>Доски всех каркасных перегородок</strong>
              {partitionDraftOpen&&<small>Сначала примените изменения на плане.</small>}
              <div className="pg-choices">
                <button type="button" disabled={partitionDraftOpen} aria-pressed={family==='cut'} onClick={()=>chooseBoards('cut')}>Обрезная<br/>50 мм</button>
                <button type="button" disabled={partitionDraftOpen} aria-pressed={family==='planed'} onClick={()=>chooseBoards('planed')}>Строганая<br/>45 мм</button>
              </div>
              <small>{family==='mixed'?'Сейчас доски разные. ':''}Новые перегородки · {family==='planed'||(family==='mixed'&&project.settings.sip.partitionFrameSection?.startsWith('45'))?'45×95 / 45×145':'50×100 / 50×150'} мм, обычная / несущая. SIP остаётся без изменений.</small>
            </div>
            {partitionPlanControls && <ParameterGroup title="Выбранные участки на плане" icon={toolIcons.wall} expanded={editingPartitions}>
              {partitionPlanControls}
            </ParameterGroup>}
            {fields([
              {
                path: "plan.partitionThickness",
                label: "Толщина на плане",
                type: "select",
                value: String(Math.round(project.plan.partitionThickness * 1000)),
                options: [
                  { value: "100", label: "100 мм · каркасная" },
                  { value: "150", label: "150 мм · каркасная 50×150" },
                  { value: "200", label: "200 мм · каркасная 50×200" },
                  {value:"95",label:"95 мм · строганая 45×95"},{value:"145",label:"145 мм · строганая 45×145"},{value:"195",label:"195 мм · строганая 45×195"},
                  ...thicknesses,
                ],
              },
              {
                path: "settings.sip.partitionType",
                label: "Тип перегородок",
                type: "select",
                options: [
                  { value: "frame", label: "Каркасные" },
                  { value: "sip", label: "SIP-панели" },
                ],
              },
              {path:'settings.sip.partitionTopMode',type:'select',label:'Верх перегородок',value:project.settings.sip.partitionTopMode||'auto',options:[{value:'auto',label:'Примыкание к потолку / SIP-кровле'},{value:'manual',label:'По заданной высоте перегородки'}]},
              project.settings.sip.partitionType === "sip" && { path: "settings.sip.partitionPanelFamily", label: "Тип панели перегородок", type: "select", options: panelFamilies },
              project.settings.sip.partitionType === "sip" && { path: "settings.sip.partitionThickness", label: "Толщина перегородок", type: "select", options: thicknesses },
              project.settings.sip.partitionType !== "sip" && {
                path: "settings.sip.partitionFrameSection",
                label: "Доска каркаса перегородок",
                type: "select",
                options: [
                  { value: "50x100", label: "50×100 мм" },
                  { value: "50x150", label: "50×150 мм" },
                  { value: "50x200", label: "50×200 мм" },
                  {value:"45x95",label:"45×95 мм · сухая строганая"},{value:"45x145",label:"45×145 мм · сухая строганая"},{value:"45x195",label:"45×195 мм · сухая строганая"},
                ],
              },
              project.settings.sip.partitionType !== 'sip' && { path: 'settings.sip.partitionCalculationMode', label: 'Расчёт каркаса', type: 'select', options: [
                { value: 'linear', label: 'По стойкам и обвязкам' }, { value: 'area', label: 'По площади · быстрый' },
              ] },
            ])}
          </Section>
          <Section
            id="roof"
            number="07"
            title="Кровля"
            description="Форма, покрытие, свесы, стропильная система, обрешётка, фронтоны, доборы и слои."
          >
            {!services.roof ? scopeLink('Кровля отключена. Настройки сохранены.') : <>
            {fields([
              {
                path: "settings.roof.shape",
                label: "Форма",
                type: "select",
                value:roofFormValue(project.settings.roof),
                options: ROOF_FORM_OPTIONS,
              },
            ])}
            {fields([
              {
                path: "settings.roof.type",
                label: "Тип",
                type: "select",
                options: [
                  { value: "cold", label: "Холодная" },
                  { value: "sip", label: "Тёплая SIP" },
                  { value: "combo", label: "Комбинированная" },
                ],
              },
              roofVisibility.showSipFrame && sipRoofDirection,
              roofVisibility.showSipFrame && {path:'settings.roof.sipPanelThickness',label:'Толщина SIP-панелей кровли',type:'select',value:String(roofPanelThickness(project)),options:thicknesses},
              roofVisibility.showSipFrame && {
                path: "settings.roof.sipFrameMode",
                label: "Каркас SIP-кровли",
                type: "select",
                options: [
                  { value: "standard", label: "Обычный · шаг 1250 мм" },
                  { value: "reinforced", label: "Усиленный · шаг 625 мм" },
                ],
              },
              project.settings.roof.shape !== "flat" && {
                path: "settings.roof.ridgeAxis",
                label: project.settings.roof.shape === 'tiered' ? 'Направление линии стыка' : "Направление конька",
                type: "select",
                options: [
                  { value: "x", label: "Вдоль длины дома" },
                  { value: "y", label: "Вдоль ширины дома" },
                ],
              },
              ['gable','hip'].includes(project.settings.roof.shape) && {
                path: "settings.roof.ridgeHeight",
                label: "Высота конька",
                suffix: "м",
                min: 0.1,
              },
              project.settings.roof.type === "combo" && {
                path: "settings.roof.warmPercent",
                label: "Тёплая часть",
                suffix: "%",
                max: 100,
                step: 5,
              },
            ])}
            {project.settings.roof.shape === 'flat' ? <FlatRoofAssemblyFields roof={project.settings.roof} onChange={(key,value)=>write(`settings.roof.${key}`,value)}/> : null}
            {fields([
              project.settings.roof.shape === "flat" && {
                path: "settings.roof.flatSlopeMode",
                label: "Формирование уклона",
                type: "select",
                options: [
                  { value: "none", label: "Без уклона" },
                  { value: "tapered", label: "Разуклонка поверх основания" },
                  { value: "structural", label: "Перепад высоты стен" },
                ],
              },
              project.settings.roof.shape === "flat" && project.settings.roof.flatSlopeMode !== "none" && {
                path: "settings.roof.flatSlopeDirection",
                label: "Направление уклона",
                type: "select",
                options: [
                  { value: "front", label: "К фасаду" },
                  { value: "back", label: "К задней стороне" },
                  { value: "left", label: "Влево" },
                  { value: "right", label: "Вправо" },
                ],
              },
              project.settings.roof.shape === "flat" && project.settings.roof.flatSlopeMode !== "none" && {
                path: "settings.roof.flatSlopePercent",
                label: "Уклон",
                suffix: "%",
                min: 0,
                max: 100,
                step: 0.5,
              },
              project.settings.roof.shape === 'flat' && project.settings.roof.flatSlopeMode !== 'none' && {path:'settings.roof.flatWallDropM',label:project.settings.roof.flatSlopeMode==='structural'?'Перепад высоты стен':'Перепад высот кровли',value:flatWallDrop(project),suffix:'м',min:0,step:.01},
              project.settings.roof.shape === 'flat' && project.settings.roof.flatSlopeMode !== 'none' && {path:'settings.roof.flatSlopeAngleDeg',label:'Угол наклона',value:flatSlopeAngle(project),suffix:'°',min:0,max:45,step:.1},
              project.settings.roof.shape === 'flat' && project.settings.roof.flatSlopeMode === 'structural' && {path:'settings.roof.flatWallHeightReference',type:'select',label:'Заданная высота стены',value:project.settings.roof.flatWallHeightReference||'low',options:[{value:'high',label:'По высокому краю · подрезка целых панелей'},{value:'low',label:'По низкому краю · наращивание сверху'}]},
              project.settings.roof.shape === "flat" && project.settings.roof.type === "cold" && {
                path: "settings.roof.flatFrameDepthMm",
                label: "Глубина каркаса с нижним поясом",
                suffix: "мм",
                min: 200,
                max: 1200,
                step: 10,
              },
            ])}
            <div className="parameter-auto-link">
              <Toggle
                label="Учитывать кровельное покрытие"
                hint={project.settings.roof.includeCovering !== false ? "Покрытие, обрешётка и контробрешётка входят в смету" : "Остаются SIP-панели, каркас и раскрой"}
                checked={project.settings.roof.includeCovering !== false}
                onChange={(value) => write("settings.roof.includeCovering", value)}
              />
            </div>
            {fields([
              project.settings.roof.includeCovering !== false && (project.settings.roof.shape !== 'flat' || project.settings.roof.flatCoverSystem !== 'bitumen') && {
                path: "settings.roof.covering",
                label: "Кровельное покрытие",
                type: "select",
                options: ROOF_OPTIONS,
              },
              {
                path: "settings.roof.wastePercent",
                label: "Запас",
                suffix: "%",
                step: 1,
              },
            ])}
            <RoofLathing roof={project.settings.roof} result={calculation.roof} onChange={(key,value) => write('settings.roof.' + key,value)} />
            <SupportLayout {...{project,calculation,commit}}/>
            <ParameterGroup title="Длина и свесы" icon={ArrowLeftRight}>
              <AutoLink
                label={project.settings.roof.shape==='flat'?'Длина кровли из плана':'Длина конька из плана'}
                checked={links.roofRidgeFromPlan !== false}
                onChange={(value) =>
                  write("settings.links.roofRidgeFromPlan", value)
                }
                hint={`Сейчас ${formatNumber(inputs.roof.ridgeLength)} м`}
              />
              {fields([
                {
                  path: "settings.roof.ridgeLength",
                  label: project.settings.roof.shape==='flat'?'Длина кровли':'Длина конька',
                  suffix: "м",
                  value: inputs.roof.ridgeLength,
                  disabled: links.roofRidgeFromPlan !== false,
                  disableLink: "roofRidgeFromPlan",
                },
                {
                  path: "settings.roof.eaveOverhang",
                  label: "Карнизный свес",
                  suffix: "м",
                  max: 2,
                  step: 0.05,
                },
                roofVisibility.showGableOverhang && {
                  path: "settings.roof.gableOverhang",
                  label: "Торцевой свес",
                  suffix: "м",
                  max: 2,
                  step: 0.05,
                },
                ...OVERHANG_FIELDS.map(([key,label,fallback])=>({path:'settings.roof.'+key,label,value:roofOverhangValue(project.settings.roof,key,fallback),suffix:'м',min:0,max:2,step:.05})),
                ...LATH_OVERHANG_FIELDS.map(([key,label])=>({path:'settings.roof.'+key,label,value:Number(project.settings.roof[key])||0,suffix:'м',min:0,max:2,step:.05})),
              ])}
            </ParameterGroup>
            {roofPlanControls && (
              <ParameterGroup title="Прогоны и опорные фермы" icon={Columns3}>
                {roofPlanControls}
              </ParameterGroup>
            )}
            <ParameterGroup title="Стропила и обрешётка" icon={Triangle}>
              {fields([
                roofVisibility.showRafterStructure && {
                  path: "settings.roof.structureMode",
                  label: "Режим",
                  type: "select",
                  options: [
                    { value: "auto", label: "Автоматически" },
                    { value: "manual", label: "Ручной" },
                  ],
                },
                roofVisibility.showRafterSystem && {
                  path: "settings.roof.rafterSystem",
                  label: "Стропильная система",
                  type: "select",
                  value: rafterControls.system,
                  disabled: project.settings.roof.structureMode === "auto",
                  options: [
                    { value: "hanging", label: "Висячая" },
                    { value: "layered", label: "Наслонная" },
                    { value: "truss", label: "Ферма" },
                  ],
                },
                roofVisibility.showRafterDimensions && {
                  path: "settings.roof.rafterStep",
                  label: "Шаг стропил",
                  value: rafterControls.step,
                  disabled: project.settings.roof.structureMode === "auto",
                  suffix: "м",
                  min: 0.3,
                  max: 1.2,
                  step: 0.05,
                },
                roofVisibility.showRafterDimensions && {
                  path: "settings.roof.rafterSection",
                  label: "Доска стропил",
                  type: "select",
                  value: rafterControls.section,
                  disabled: project.settings.roof.structureMode === "auto",
                  options: [
                    { value: "50x100", label: "50×100 мм" },
                    { value: "50x150", label: "50×150 мм" },
                    { value: "50x200", label: "50×200 мм" },
                  ],
                },
              ])}
              {project.settings.roof.shape === 'gable' && project.settings.roof.type === 'cold' && calculation.roof.rafterStructure?.system === 'hanging' ? <div className="parameter-subgroup"><strong>Висячие стропила</strong>
                <Toggle label="Ригели висячих пар" checked={project.settings.roof.hangingRiegelEnabled !== false} onChange={value => write('settings.roof.hangingRiegelEnabled', value)} />
                {project.settings.roof.hangingRiegelEnabled !== false ? <NumberField label="Высота ригеля · % подъёма конька" value={project.settings.roof.hangingRiegelHeightPercent ?? 50} suffix="%" min={10} max={90} step={5} onChange={value => write('settings.roof.hangingRiegelHeightPercent', value)} /> : null}
                <p className="inspector-note">Положение ригеля эскизное. Сечение и узел крепления подтверждаются расчётом.</p>
              </div> : null}
              {project.settings.roof.shape === 'gable' && project.settings.roof.type === 'cold' && calculation.roof.rafterStructure?.system === 'layered' ? <div className="parameter-subgroup"><strong>Наслонные стропила</strong>
                <Toggle label="Опорные рамы" checked={project.settings.roof.layeredFrameEnabled !== false} onChange={value => write('settings.roof.layeredFrameEnabled', value)} />
                {project.settings.roof.layeredFrameEnabled !== false ? <>
                  <SelectField label="Расположение прогонов" value={project.settings.roof.layeredFrameMode || 'auto'} options={[{ value: 'auto', label: 'Автоматически' }, { value: 'manual', label: 'Вручную' }]} onChange={value => write('settings.roof.layeredFrameMode', value)} />
                  {project.settings.roof.layeredFrameMode === 'manual' ? <>
                    <SelectField label="Количество прогонов" value={String(project.settings.roof.layeredFrameCount || 2)} options={[1, 2, 3].map(value => ({ value: String(value), label: `${value} шт` }))} onChange={value => write('settings.roof.layeredFrameCount', Number(value))} />
                    {Array.from({ length: Number(project.settings.roof.layeredFrameCount) || 2 }, (_, index) => {
                      const count = Number(project.settings.roof.layeredFrameCount) || 2;
                      const current = project.settings.roof.layeredFramePositions;
                      return <NumberField key={index} label={`Прогон ${index + 1} · от края ширины`} value={(current?.length === count ? current[index] : undefined) ?? Math.round((index + 1) * 100 / (count + 1))} suffix="%" min={5} max={95} step={1} onChange={value => {
                        const positions = Array.from({ length: count }, (_, item) => current?.length === count ? current[item] : Math.round((item + 1) * 100 / (count + 1)));
                        positions[index] = value;
                        write('settings.roof.layeredFramePositions', positions);
                      }} />;
                    })}
                  </> : null}
                  <SelectField label="Шаг стоек" value={project.settings.roof.layeredFramePostSpacingMode || 'auto'} options={[{ value: 'auto', label: 'Автоматически' }, { value: 'manual', label: 'Вручную' }]} onChange={value => write('settings.roof.layeredFramePostSpacingMode', value)} />
                  {project.settings.roof.layeredFramePostSpacingMode === 'manual' ? <NumberField label="Максимальный шаг стоек" value={(project.settings.roof.layeredFramePostSpacingMm || 1000) / 1000} suffix="м" min={1} max={6} step={0.1} onChange={value => write('settings.roof.layeredFramePostSpacingMm', Math.round(value * 1000))} /> : null}
                </> : null}
                <p className="inspector-note">Опирание, соединения и сечения проверяются конструктором.</p>
              </div> : null}
              <WindowHeaderControls result={calculation.roof.windowHeaders} />
            </ParameterGroup>
            {(roofVisibility.showMauerlat || roofVisibility.showRafterSupport) && (
              <ParameterGroup title="Мауэрлат и крепление" icon={Hammer}>
                {fields([
                  roofVisibility.showMauerlat && {
                    path: "settings.roof.mauerlatLayout",
                    label: "Схема мауэрлата",
                    type: "select",
                    options: [
                      { value: "perimeter", label: "Весь наружный периметр" },
                      { value: "supports", label: "Только опорные стены" },
                      { value: "none", label: "Не учитывать" },
                    ],
                  },
                  roofVisibility.showMauerlat && {
                    path: "settings.roof.mauerlatProfile",
                    label: "Сечение мауэрлата · плашмя",
                    type: "select",
                    options: [
                      { value: "100x150", label: "Брус 100 × 150 мм" },
                      { value: "50x150", label: "Доска 50 × 150 мм" },
                    ],
                  },
                  roofVisibility.showMauerlat && {
                    path: "settings.roof.mauerlatFastener",
                    label: "Крепление мауэрлата",
                    type: "select",
                    options: [
                      { value: "sip-screws", label: "Саморезы · SIP" },
                      { value: "anchors", label: "Анкеры · армопояс" },
                      { value: "none", label: "Не учитывать" },
                    ],
                  },
                  roofVisibility.showRafterSupport && {
                    path: "settings.roof.rafterSupportConnection",
                    label: "Опора стропил",
                    type: "select",
                    options: [
                      { value: "nails", label: "Гвоздевой узел по СП" },
                      { value: "angles", label: "Усиленные уголки" },
                    ],
                  },
                ])}
              </ParameterGroup>
            )}
            {(project.settings.roof.shape === "gable" || (project.settings.roof.shape === "flat" && project.settings.roof.flatSlopeMode === "structural")) && (
              <ParameterGroup title="Фронтоны и торцы" icon={HousePlus}>
                {project.settings.roof.shape === 'gable' && <p className="inspector-note">
                  Здесь выбирается конструкция фронтонов. Облицовка настраивается в разделе «Внешняя отделка».
                </p>}
                {fields([
                  {
                    path: "settings.roof.gableType",
                    label: project.settings.roof.shape === "flat" ? "Треугольные торцы" : "Фронтоны",
                    type: "select",
                    options: [
                      { value: "auto", label: "По типу кровли" },
                      { value: "cold", label: "Каркасные · 50×150 + ОСБ" },
                      { value: "sip", label: "Из SIP-панелей" },
                      { value: "none", label: "Нет" },
                    ],
                  },
                  {
                    path: "settings.roof.gableCount",
                    label: project.settings.roof.shape === "flat" ? "Торцов" : "Фронтонов",
                    suffix: "шт",
                    max: 2,
                    step: 1,
                    integer: true,
                  },
                ])}
                {project.settings.roof.shape === 'gable' && project.settings.roof.type === 'combo' && project.settings.roof.gableType !== 'none' ? <div className="parameter-subgroup"><strong>Фронтоны комбинированной кровли</strong>{['first', 'second'].slice(0, project.settings.roof.gableCount ?? 2).map((side, index) => <SelectField key={side} label={`Фронтон ${index + 1}`} value={project.settings.roof.gableSideTypes?.[side] || 'auto'} options={[
                  { value: 'auto', label: 'По общему выбору' }, { value: 'sip', label: 'SIP-панели' }, { value: 'frame', label: 'Каркас 50×150 мм + OSB' },
                ]} onChange={value => write('settings.roof.gableSideTypes', { ...project.settings.roof.gableSideTypes, [side]: value })} />)}</div> : null}
              </ParameterGroup>
            )}
            <ParameterGroup title="Доборы и снегозадержатели" icon={Snowflake}>
              <div className="parameter-subgroup"><strong>Снегозадержатели</strong>
                {['flat', 'hip'].includes(project.settings.roof.shape) ? <p className="inspector-note">Для плоской и вальмовой кровли этот расчёт не применяется.</p> : null}
                <SelectField label="Скаты" value={project.settings.roof.snowGuards?.mode || 'none'} disabled={['flat', 'hip'].includes(project.settings.roof.shape)} options={[{ value: 'none', label: 'Не учитывать' }, { value: 'first', label: 'Первый скат' }, { value: 'second', label: 'Второй скат' }, { value: 'both', label: 'Оба ската' }]} onChange={mode => write('settings.roof.snowGuards', { ...project.settings.roof.snowGuards, mode })} />
                {!['flat', 'hip'].includes(project.settings.roof.shape) && ['first', 'both'].includes(project.settings.roof.snowGuards?.mode) ? <NumberField label="Длина первого ската" value={calculation.roof.snowGuards?.firstLength ?? 0} suffix="м" min={0} step={0.1} onChange={firstLength => write('settings.roof.snowGuards', { ...project.settings.roof.snowGuards, firstLength })} /> : null}
                {!['flat', 'hip'].includes(project.settings.roof.shape) && ['second', 'both'].includes(project.settings.roof.snowGuards?.mode) ? <NumberField label="Длина второго ската" value={calculation.roof.snowGuards?.secondLength ?? 0} suffix="м" min={0} step={0.1} onChange={secondLength => write('settings.roof.snowGuards', { ...project.settings.roof.snowGuards, secondLength })} /> : null}
                {!['flat', 'hip'].includes(project.settings.roof.shape) && project.settings.roof.snowGuards?.mode !== 'none' ? <details><summary>Цены снегозадержателей</summary>
                  <NumberField label="Комплект 3 м" value={calculation.roof.snowGuards?.materialPrice ?? 0} suffix="₽/компл" min={0} disabled={Boolean(project.sharedPriceCatalog)} onChange={materialPrice => write('settings.roof.snowGuards', { ...project.settings.roof.snowGuards, materialPrice })} />
                  <NumberField label="Монтаж" value={calculation.roof.snowGuards?.laborPrice ?? 0} suffix="₽/м" min={0} disabled={Boolean(project.sharedPriceCatalog)} onChange={laborPrice => write('settings.roof.snowGuards', { ...project.settings.roof.snowGuards, laborPrice })} />
                  <button type="button" className="button secondary" onClick={() => write('settings.roof.snowGuards', { ...project.settings.roof.snowGuards, materialPrice: null, laborPrice: null })}>Вернуть цены прайса</button>
                </details> : null}
              </div>
              {roofVisibility.showMainAccessories ? <div className="toggle-grid parameter-roof-toggles">
                {[
                  roofVisibility.showEaveTrim && ["includeEaveTrim", "Карнизные планки"],
                  roofVisibility.showVergeTrim && ["includeVergeTrim", "Торцевые планки"],
                  roofVisibility.showRidgeSeal && ["includeRidgeSeal", "Уплотнитель конька"],
                  roofVisibility.showGutter && ["includeGutter", "Водосток"],
                ].filter(Boolean).map(([key, label]) => (
                  <Toggle
                    key={key}
                    label={label}
                    checked={project.settings.roof[key] === true}
                    onChange={(value) => write(`settings.roof.${key}`, value)}
                  />
                ))}
              </div> : null}
            </ParameterGroup>
            {calculation.roof.layeredRidgeLength > 0 ? <div className="roof-cost-warning"><strong>Наслонная система: опоры — по проекту</strong><span>В смете учтены верхний и нижний ряды конькового прогона 100×50 мм и монтаж обоих рядов. Стойки, опирание и несущая способность прогона определяются конструктором и в автоматическую смету не включены. Количество и цену можно изменить в ведомости проекта.</span></div> : null}
            <ParameterGroup title="Расчёт конструкций" icon={Settings2}>
              <StructuralEnginePanel project={project} calculation={calculation} onChange={(path, value, invalidateLoads = false) => commit(next => {
                const keys = path.split('.');
                let target = next.settings.structuralEngine;
                keys.slice(0, -1).forEach(key => { target = target[key]; });
                target[keys.at(-1)] = value;
                if (invalidateLoads) next.settings.structuralEngine.inputsConfirmed = false;
                return next;
              })} />
            </ParameterGroup>
            </>}
          </Section>
          <Section
            id="extensions"
            number="08"
            title="Террасы и крыльцо"
            description="Ступени, фундамент, обвязка, кровля, свесы, фронтоны и столбы каждой площадки."
          >
            {fields([{ path: 'settings.terrace.deckBoard', label: 'Доска настила', type: 'select', options: [{value:'none',label:'Нет · без настила'}, {value:'45x145',label:'45×145 мм · существующая'}, {value:'28x145',label:'28×145 мм · строганая'}] }])}
            {!services.terrace && scopeLink('Площадки остаются на плане. В смету они не включены.')}
            {project.plan.platforms.length ? (
              <div className="parameter-platform-list">
                {project.plan.platforms.length > 1 && <div className="entity-picker">
                  {project.plan.platforms.map((item, index) => (
                    <button type="button" key={item.id} aria-pressed={item === currentPlatform} onClick={() => setPlatformId(item.id)}>
                      {item.kind === 'porch' ? <toolIcons.porch /> : <toolIcons.terrace />}
                      {index + 1}. {item.kind === 'porch' ? 'Крыльцо' : 'Терраса'}
                    </button>
                  ))}
                </div>}
                {project.plan.platforms.map((platform, index) => currentPlatform === platform ? (
                  <PlatformEditor calculation={calculation}
                    key={platform.id}
                    platform={platform}
                    index={index}
                    project={project}
                    update={updateEntity}
                  />
                ) : null)}
              </div>
            ) : (
              <div className="parameter-info-note">
                Добавьте террасу или крыльцо на плане — здесь появятся все их
                параметры.
              </div>
            )}
          </Section>
          <Section
            id="openings"
            number="09"
            title="Окна, двери и ворота"
            description="Размеры, включение в смету и вычеты SIP."
          >
            {(!serviceEnabled('windows') || !serviceEnabled('doors')) && scopeLink(
              (!serviceEnabled('windows') && !serviceEnabled('doors') ? 'Окна и двери' : serviceEnabled('windows') ? 'Двери и ворота' : 'Окна') +
              ' исключены из сметы. Проёмы остаются на плане.')}
            {openStudio&&<button type="button" className="button primary" onClick={()=>{
              const windows=floorOpenings.filter(({opening})=>opening.type==='window'&&opening.outer!==false);
              const row=windows.find(({opening})=>opening.id===focusedOpeningId)||windows.find(({floor})=>floor===studioFloor);
              openStudio(row?{openingId:row.opening.id,initialFloor:row.floor}:{});
            }}><PanelsTopLeft size={19}/>Конструктор окон и фасадов</button>}
            {floorOpenings.length ? (
              <div className="parameter-opening-list">
                <OpeningMiniPlan plans={floorPlans} selectedId={currentOpening?.id} onSelect={opening => {
                  setFocusedOpeningId(opening.id);
                }} />
                <div className="entity-picker">
                  {floorOpenings.map(({ opening, floor }, index) => (
                    <button type="button" key={floor + opening.id} aria-pressed={opening === currentOpening}
                      onClick={() => setFocusedOpeningId(opening.id)} title={`${floor} этаж · ${Math.round(opening.width*1000)} × ${Math.round(opening.height*1000)} мм`}>
                      {opening.type === 'window' ? <toolIcons.window /> : <toolIcons.door />}{index + 1}
                    </button>
                  ))}
                </div>
                {floorOpenings.map(({ opening, floor }, index) => currentOpening === opening ? (
                  <OpeningEditor
                    key={`${floor}-${opening.id}`}
                    opening={opening}
                    product={project.windowProducts?.find(p=>p.openingId===opening.id)||floorPlans[floor-1]?.facades?.find(f=>f.id===opening.facadeId)?.windowOverrides?.[opening.facadeWindowKey]?.productTemplate}
                    index={index}
                    floor={floor}
                    calculation={calculation}
                    focused={focusedOpeningId === opening.id}
                    commit={commit}
                    update={updateEntity}
                  />
                ) : null)}
              </div>
            ) : (
              <div className="parameter-info-note">
                Проёмов нет. Добавьте их на плане.
              </div>
            )}
          </Section>
          <Section id="engineering" title="Инженерия">
            <EngineeringOptions {...{project,calculation,commit}} route={
              services.engineeringElectric && (<SelectField label="Новые электрические трассы через комнату"
                value={project.placement?.defaultRouteSurface || 'ceiling'}
                options={[{ value: 'ceiling', label: 'По потолку' }, { value: 'floor', label: 'По полу' }]}
                onChange={value => commit(next => {
                  next.placement = { ...(next.placement || {}), defaultRouteSurface: value };
                  return next;
                })}
                hint="Для отдельных линий и участков плоскость можно изменить на плане. Существующие трассы сохраняют свой путь." />)
            } volumes={engineeringFields.length>0&&<ParameterGroup title="Объёмы из плана" icon={Cable}>
              <LinkedGroup
                title="Инженерия из плана"
                group="engineering"
                link="engineeringFromPlan"
                data={inputs.engineering}
                project={project}
                write={write}
                fields={fields}
                definitions={engineeringFields}
              />
            </ParameterGroup>}/>
          </Section>
          <Section id="internal" title="Внутренняя отделка">
            <FinishOptions kind="internal" {...{project,calculation,commit,write}} volumes={
              <ParameterGroup title="Объёмы из плана" icon={PaintRoller}>
              <LinkedGroup
                title="Внутренняя отделка из плана"
                group="internal"
                link="internalFinishFromPlan"
                data={inputs.internal}
                project={project}
                write={write}
                fields={fields}
                definitions={[
                  ["wallArea", "Стены", "м²"],
                  ["ceilingArea", "Потолок", "м²"],
                  ["laminateArea", "Ламинат", "м²"],
                  ["tileArea", "Плитка", "м²"],
                  ["doors", "Двери", "шт"],
                ]}
              />
              </ParameterGroup>}/>
          </Section>
          <Section id="external" title="Наружная отделка">
            <FinishOptions kind="external" {...{project,calculation,commit,write,undo,redo,canUndo,canRedo}} volumes={
             project.settings.external.assemblyVersion===0&&<ParameterGroup title="Объёмы из плана" icon={HousePlus}>
              <p className="exterior-note">Чтобы назначить материалы стенам и участкам, включите полный расчёт. Площадь фасада заменит введённые вручную объёмы. Действие можно отменить.</p>
              <button type="button" onClick={()=>commit(next=>{next.settings.external.assemblyVersion=1;next.settings.external.layoutMode='walls';return next;})}>Перейти к отделке по стенам и участкам</button>
              <LinkedGroup
                title="Наружная отделка из плана"
                group="external"
                link="externalFinishFromPlan"
                data={inputs.external}
                project={project}
                write={write}
                fields={fields}
                definitions={[
                  ["facadeArea", "Фасад", "м²"],
                  ["windArea", "Ветрозащита", "м²"],
                  ["insulationArea", "Утепление", "м²"],
                  ["metalArea", "Профлист", "м²"],
                  ["soffitArea", "Подшива свесов", "м²"],
                ]}
              />
              <div className="parameter-subgroup">
                <strong>Дополнительно по фасаду</strong>
                {fields([
                  {
                    path: "settings.external.woodArea",
                    label: "Деревянная отделка",
                    suffix: "м²",
                  },
                  {
                    path: "settings.external.cornerLength",
                    label: "Наружные углы",
                    suffix: "м",
                  },
                ])}
              </div>
             </ParameterGroup>}/>
          </Section>
          <Section id="delivery" title="Доставка">
           <div className="service-pane">
            <Toggle label="Включить доставку в смету" checked={services.delivery} onChange={value=>write('services.delivery',value)}/>
            {services.delivery ? <>
            <DeliveryExtras {...{project,calculation,commit}}/>
            {!project.settings.delivery.allIn&&<>
            <ParameterGroup title="Маршрут и груз" icon={Truck} expanded>
            {fields([
              {
                path: "settings.delivery.distance",
                label: "Расстояние",
                suffix: "км",
              },
              {
                path: "settings.delivery.trips",
                label: "Рейсов",
                suffix: "шт",
                min: 1,
                step: 1,
                integer: true,
              },
            ])}
            <AutoLink
              label="Объём груза из плана"
              checked={links.deliveryVolumeFromPlan !== false}
              onChange={(value) =>
                write("settings.links.deliveryVolumeFromPlan", value)
              }
              hint={`Сейчас ${formatNumber(inputs.delivery.cargoVolume)} м³`}
            />
            {fields([
              {
                path: "settings.delivery.cargoVolume",
                label: "Объём груза",
                suffix: "м³",
                value: inputs.delivery.cargoVolume,
                disabled: links.deliveryVolumeFromPlan !== false,
                disableLink: "deliveryVolumeFromPlan",
              },
            ])}
            </ParameterGroup>
            <ParameterGroup title="Тарифы и разгрузка" icon={Settings2} expanded>
              {project.sharedPriceCatalog&&<p className="inspector-note">Тарифы из общего прайса. Изменить их можно в прайс-листе.</p>}
              {fields([
                ['baseTrip','База рейса','₽','MAT-088',100],
                ['perKm','Километр','₽/км','MAT-089',1],
                ['unloadingPerM3','Разгрузка','₽/м³','MAT-093',10],
              ].map(([key,label,suffix,id,step])=>({
                path:'settings.delivery.'+key,label,suffix,step,disabled:!!project.sharedPriceCatalog,
                value:project.sharedPriceCatalog?Number(project.priceMat.find(row=>row.id===id)?.price)||0:project.settings.delivery[key]
              })))}
            </ParameterGroup>
            <ParameterGroup title="Объёмы по категориям" icon={Layers3}>
              <DeliveryVolume project={project} calculation={calculation} onChange={volumeGroups => write('settings.delivery.volumeGroups', volumeGroups)} />
            </ParameterGroup>
            </>}
            </>:<p className="inspector-note">Маршрут и тарифы сохранены. Доставка в смету не включена.</p>}
            <button type="button" className="button secondary" onClick={()=>onSectionChange('print')}><Printer size={16}/>Печать сметы и схем</button>
           </div>
          </Section>
          <Section id="print" title="Печать">
            <ParameterGroup title="Печатные схемы" icon={Printer}>
                <div className="toggle-grid">
                  {[
                    ["includePlan", "План дома", true],
                    ["separatePlanSheets", "Каждый этаж отдельным листом", true],
                    ["includeRoof", "Крыша на контуре", false],
                    ["separatePileSheet", "Свайное поле отдельным листом", false],
                    ["separateRoofSheet", "Крыша отдельным листом", true],
                    ["showContour", "Контур дома", true],
                    ["showRooms", "Комнаты", true],
                    ["showOpenings", "Окна и двери", true],
                    ["showPlatforms", "Пристройки", true],
                    ["showPiles", "Сваи", true],
                    ["showBinding", "Обвязка", true],
                    ["showDimensions", "Размеры", true],
                  ].map(([key, label, defaultOn]) => (
                    <Toggle
                      key={key}
                      label={label}
                      checked={
                        defaultOn
                          ? project.settings.print[key] !== false
                          : project.settings.print[key] === true
                      }
                      onChange={(value) => write(`settings.print.${key}`, value)}
                    />
                  ))}
                </div>
            </ParameterGroup>
            <ParameterGroup title="Состав печатной сметы" icon={FileText}>
              <div className="toggle-grid">
                {[
                  ['includeLabor', 'Включить работы', true],
                  ['includeAccessories', 'Крепёж и сопутствующие товары', true],
                  ['compactAccessories', 'Сгруппировать монтажные комплекты', true],
                  ['maximumCompact', 'Максимально компактно', false],
                  ['superCompact', 'Сверхкомпактная таблица', false],
                ].map(([key, label, defaultOn]) => <Toggle key={key} label={label} checked={defaultOn ? project.settings.print[key] !== false : project.settings.print[key] === true} onChange={value => write(`settings.print.${key}`, value)} />)}
              </div>
            </ParameterGroup>
          </Section>
          <Section id="production" number="12" title="Производство и раскрой" description="Общие настройки деталировки. Индивидуальные панели и узлы остаются в рабочем чертеже.">
            <p className="inspector-note">Размеры и допуски изменяют производственную деталировку. Проверьте их по рабочему проекту перед выпуском в работу.</p>
            <SelectField label="Длина закупаемых SIP-панелей" value={project.settings.sip.panelStockMode==='mixed'?'mixed':String(project.settings.formulas.panelLength||2.5)} options={[{value:'2.5',label:'2500 × 1250 мм'},{value:'2.8',label:'2800 × 1250 мм · PPS'},{value:'mixed',label:'Комбинированный · 2500 / 2800 мм'}]} onChange={value=>commit(next=>{next.settings.sip.panelStockMode=value==='mixed'?'mixed':'fixed';if(value!=='mixed'){next.settings.formulas.panelLength=Number(value);next.settings.formulas.panelArea=Number(value)*(Number(next.settings.formulas.panelWidth)||1.25);}return next;})} />
            {fields([
              { path: 'settings.productionCutting.minPanelWidthMm', label: 'Минимальная ширина детали SIP', suffix: 'мм', min: 1, max: 1250, step: 10 },
              { path: 'settings.productionCutting.frameStepMm', label: 'Шаг силового каркаса', suffix: 'мм', min: 100, max: 2500, step: 1 },
            ])}
            <Toggle label="Шахматная раскладка пола и потолка" checked={project.settings.productionCutting.staggered !== false} onChange={value => write('settings.productionCutting.staggered', value)} />
            <Toggle label="Поворот заготовок на 90°" checked={project.settings.productionCutting.allowRotation === true} onChange={value => write('settings.productionCutting.allowRotation', value)} />
            {productionPlanControls && (
              <ParameterGroup title="План и раскладка" icon={LayoutGrid}>
                {productionPlanControls}
              </ParameterGroup>
            )}
            <ParameterGroup title="Ориентация панелей и стыки" icon={Layers3}>
              {fields([
                ...['floor','interfloor','ceiling'].map((kind,index)=>({path:`settings.productionCutting.${kind}Direction`,label:['Ориентация пола','Ориентация межэтажного перекрытия','Ориентация потолка'][index],type:'select',options:HORIZONTAL_LAYOUT_DIRECTIONS})),
                services.roof && (roofVisibility.showSipFrame || calculation.roof.warmSlopeArea > 0) && sipRoofDirection,
                { path: 'settings.productionCutting.wallPanelMode', label: 'Раскладка стен', type: 'select', options: [{ value: 'full', label: 'Целые панели у проёмов' }, { value: 'grid', label: 'По шагу каркаса' }] },
              ])}
              <SelectField label="Проём потолка второго света у наружной стены" value={project.settings.productionCutting.ceilingVoidBoundary||'outer-wall'} onChange={value=>write('settings.productionCutting.ceilingVoidBoundary',value)} options={[{value:'outer-wall',label:'До наружной границы стены'},{value:'room',label:'По контуру комнаты'}]}/>
              <Toggle label="Привязка потолка к несущим стенам" checked={project.settings.productionCutting.ceilingBearingAlignment !== false} onChange={value => write('settings.productionCutting.ceilingBearingAlignment', value)} />
              {project.settings.sip.panelStockMode==='mixed'||calculation.sip.stockSelection?<p className="inspector-note">{project.settings.sip.panelStockMode==='mixed'?'Подбор PPS по фактическим деталям раскроя: сравниваются варианты упаковки в 2500 и 2800 мм по стоимости панелей.':'Локальные толщины SIP учтены по фактическим деталям раскроя.'} Ручная геометрия сохраняется. {calculation.sip.stockSelection?.status==='incomplete'?'Подбор не завершён: устраните ошибки раскроя; в смете пока предварительное количество панелей.':'Закупка объединена по толщине и формату с сохранением запаса проекта.'}</p>:null}
              <Toggle label="Стыки SIP по примыканиям перегородок" checked={project.settings.productionCutting.partitionSipAlignment !== false} onChange={value => write('settings.productionCutting.partitionSipAlignment', value)} />
              <Toggle label="Стыки пола вдоль перегородок" checked={project.settings.productionCutting.floorPartitionAlignment === true} onChange={value => write('settings.productionCutting.floorPartitionAlignment', value)} />
              <Toggle label="Показывать пристройки в раскрое" checked={project.settings.productionCutting.showPlatforms !== false} onChange={value => write('settings.productionCutting.showPlatforms', value)} />
            </ParameterGroup>
            <ParameterGroup title="Детали каркаса и проёмы" icon={Ruler}>
              {fields([
                { path: 'settings.productionCutting.profileMode', label: 'Сечения деталей', type: 'select', options: [{ value: 'saved', label: 'Сохранённые в проекте' }, { value: 'estimate', label: 'Из расчётной сметы' }] },
                { path: 'settings.productionCutting.windowSillMm', label: 'Низ окна по умолчанию', suffix: 'мм', min: 0, max: 30000, step: 1 },
                { path: 'settings.productionCutting.stockLengthMm', label: 'Длина хлыста', suffix: 'мм', min: 500, max: 15000, step: 1 },
                { path: 'settings.productionCutting.splineWidthMm', label: 'Ширина шпонки', suffix: 'мм', min: 20, max: 300, step: 1 },
                { path: 'settings.productionCutting.edgeWidthMm', label: 'Толщина торцевой доски', suffix: 'мм', min: 20, max: 300, step: 1 },
                { path: 'settings.productionCutting.rafterGeometry', label: 'Геометрия стропил', type: 'select', options: [{ value: 'wallSlope', label: 'По уклону стен' }, { value: 'estimate', label: 'По сметной модели' }] },
              ])}
              <Toggle label="Деталировка каркаса перегородок в смете" checked={project.settings.productionCutting.detailedFrameEstimate !== false} onChange={value => write('settings.productionCutting.detailedFrameEstimate', value)} />
            </ParameterGroup>
          </Section>
        </ParameterBrowser>
      </div>
      {presetOpen==='templates' ? <Suspense fallback={<p role="status">Загружаю шаблоны…</p>}>
        <ParameterTemplates project={project} calculation={calculation} onClose={()=>setPresetOpen(false)} onLegacy={()=>setPresetOpen('legacy')}/>
      </Suspense> : null}
      {presetOpen==='legacy' ? <ResidentialPresetDialog
        project={project}
        onClose={() => setPresetOpen(false)}
        onSave={(standards) => { checkpoint(); commit((next) => { next.settings.residentialStandards = standards; return next; }); }}
        onApply={(profile, standards, options) => { checkpoint(); commit((next) => applyResidentialStandard(next, profile, standards, options)); setPresetOpen(false); }}
      /> : null}
    </div>
  );
}

function PlatformEditor({ platform, index, project, update, calculation }) {
  const set = (path, value) => update("platforms", platform.id, path, value);
  const effective = resolveTerracePlatform(platform, project.settings.roof, project.plan.house).roof;
  const shared = platform.roof.mode === 'shared';
  const inherited = platform.roof.shape === 'continuation' && !['none', 'shared'].includes(platform.roof.mode) && platform.roof.inheritMainRoof !== false;
  const roof = calculateTerraceRoof(platform, project.plan.house, {
    mainRoof: project.settings.roof,
    wallPanelThickness: Number(project.settings.sip.wallThickness),
  });
  return (
    <article><PlatformBuildControls platformId={platform.id}/>
      <header>
        <div>
          <span>Площадка {index + 1}</span>
          <strong>
            {platform.kind === "porch" ? "Крыльцо" : "Терраса"} ·{" "}
            {formatNumber(platform.w * platform.h)} м²
          </strong>
        </div>
        <Toggle
          label="Учитывать"
          checked={platform.include !== false}
          onChange={(value) => set("include", value)}
        />
      </header>
      <div className="form-grid four">
        <SelectField
          label="Тип"
          value={platform.kind}
          onChange={(value) => set("kind", value)}
          options={[
            { value: "terrace", label: "Терраса" },
            { value: "porch", label: "Крыльцо" },
          ]}
        />
        <NumberField label="Отметка настила относительно пола дома" value={platform.deckHeightMm??0} suffix="мм" min={-5000} max={5000} step={10} onChange={value=>set("deckHeightMm",value)} />
        {[
          ["w", "Ширина", "м"],
          ["h", "Глубина", "м"],
        ].map(([key, label, suffix]) => (
          <NumberField
            key={key}
            label={label}
            value={platform[key] || 0}
            suffix={suffix}
            min={0}
            step={0.01}
            onChange={value=>set(key,value)}
          />
        ))}
      </div>
      <PlatformStairsEditor calculation={calculation} platform={platform} house={project.plan.house} change={set}/>
      <ParameterGroup title="Сваи и обвязка" icon={sectionIcons.piles}>
        <SelectField
          label="Сваи"
          value={platform.foundation.mode}
          onChange={(value) => set("foundation.mode", value)}
          options={[
            { value: "shared", label: "Общие с домом" },
            { value: "separate", label: "Отдельные" },
            { value: "none", label: "Нет" },
          ]}
        />
        <SelectField
          label="Обвязка"
          value={platform.binding.mode}
          onChange={(value) => set("binding.mode", value)}
          options={[
            { value: "shared", label: "Общая с домом" },
            { value: "separate", label: "Отдельная" },
            { value: "none", label: "Нет" },
          ]}
        />
      </ParameterGroup>
      <ParameterGroup title="Кровля и столбы" icon={sectionIcons.roof}>
        <div className="form-grid four">
          <SelectField
            label="Кровля"
            value={effective.mode}
            onChange={(value) => set("roof.mode", value)}
            options={[
              { value: "none", label: "Нет" },
              { value: "shared", label: "Под общей кровлей" },
              { value: "cold", label: "Холодная" },
              { value: "warm", label: "Тёплая SIP" },
            ]}
          />
          {shared ? <p>Площадка входит в общий контур автоматической двускатной или вальмовой крыши одноэтажного дома, если примыкает по стороне. Опоры задаются отдельно.</p> : null}
          {!shared && effective.mode !== "none" ? (
            <>
              <SelectField
                label="Форма кровли"
                value={platform.roof.shape}
                onChange={(value) => set("roof.shape", value)}
                options={[
                  { value: "shed", label: "Односкатная" },
                  { value: "continuation", label: "Продолжение ската" },
                  { value: "gable", label: "Двускатная" },
                ]}
              />
              <SelectField
                label="Площадь"
                value={platform.roof.areaMode}
                onChange={(value) => set("roof.areaMode", value)}
                options={[
                  { value: "auto", label: "По геометрии" },
                  { value: "manual", label: "Вручную" },
                ]}
              />
              {platform.roof.shape === 'continuation' ? <Toggle label="Параметры основной кровли" checked={inherited} onChange={(value) => set('roof.inheritMainRoof', value)} hint="Тип, свесы, шаг стропил и высота конька. Выключите для ручной настройки террасы." /> : null}
              {platform.roof.areaMode === "manual" ? (
                <NumberField
                  label="Ручная площадь"
                  value={platform.roof.manualArea}
                  suffix="м²"
                  onChange={(value) => set("roof.manualArea", value)}
                />
              ) : null}
              {[
                ["frontOverhang", "Фронтальный свес"],
                ["sideOverhang", "Боковой свес"],
                ["highHeight", "Высокая сторона"],
                ["lowHeight", "Низкая сторона"],
              ].filter(([key]) => !inherited || !['highHeight', 'lowHeight'].includes(key)).map(([key, label]) => (
                <NumberField
                  key={key}
                  label={label}
                  value={effective[key]}
                  suffix="м"
                  step={0.05}
                  onChange={(value) => set(`roof.${key}`, value)}
                  disabled={inherited}
                />
              ))}
              {platform.roof.shape === "gable" ? (
                <>
                  <NumberField
                    label="Высота конька"
                    value={platform.roof.ridgeHeight}
                    suffix="м"
                    onChange={(value) => set("roof.ridgeHeight", value)}
                  />
                  <SelectField
                    label="Фронтоны"
                    value={platform.roof.gableType}
                    onChange={(value) => set("roof.gableType", value)}
                    options={[
                      { value: "auto", label: "По типу" },
                      { value: "cold", label: "Каркасные · 50×150 + ОСБ" },
                      { value: "sip", label: "Из SIP-панелей" },
                      { value: "none", label: "Нет" },
                    ]}
                  />
                  {platform.roof.gableType !== 'none' && (<NumberField
                    label="Фронтонов"
                    value={platform.roof.gableCount}
                    suffix="шт"
                    max={2}
                    step={1}
                    onChange={(value) =>
                      set("roof.gableCount", Math.round(value))
                    }
                  />)}
                </>
              ) : null}
              <SelectField
                label="Сечение столбов"
                value={platform.roof.postSection}
                onChange={(value) => set("roof.postSection", value)}
                options={[
                  { value: "auto", label: "Авто" },
                  { value: "100x100", label: "100×100 мм" },
                  { value: "150x100", label: "150×100 мм" },
                ]}
              />
              <NumberField
                label="Запас"
                value={effective.wastePercent}
                suffix="%"
                step={1}
                onChange={(value) => set("roof.wastePercent", value)}
                disabled={inherited}
              />
              <div className="readout">
                <span>Кровля</span>
                <strong>{formatNumber(roof.netArea)} м²</strong>
              </div>
              <div className="readout">
                <span>Опоры</span>
                <strong>
                  {roof.postCount} шт · {roof.postSection.replace("x", "×")}
                </strong>
              </div>
            </>
          ) : null}
        </div>
      </ParameterGroup>
    </article>
  );
}

function OpeningEditor({ opening, calculation, product, index, floor, commit, update, focused }) {
  const kind =
    opening.type === "window" ? "window" : opening.doorType || "entrance";
  const changeKind = (value) =>
    commit((next) => {
      const floorPlan =
        floor === 1 ? next.plan : next.upperFloors?.[floor - 2];
      const item = floorPlan?.openings?.find(
        (candidate) => candidate.id === opening.id,
      );
      if (!item) return next;
      item.type = value === "window" ? "window" : "door";
      if (value === 'garage' && item.doorType !== 'garage' && !item.garageDoorType) {
        Object.assign(item,newGate());
      }
      if (value !== "window") item.doorType = value;
      item.outer = value !== "interior";
      return next;
    });
  return (
    <article id={`opening-card-${opening.id}`} className={focused ? 'opening-card-focused' : ''}>
      <header>
        <strong>
          {index + 1}.{" "}
          {kind === "window"
            ? "Окно"
            : kind === "garage"
              ? "Гаражные ворота"
              : kind === "interior"
                ? "Межкомнатная дверь"
                : "Входная дверь"}
          {` · ${floor} этаж`}
        </strong>
        <span>{formatNumber(opening.width * opening.height, 2)} м²</span>
      </header>
      <OpeningSketch opening={opening} product={product} index={index}/>
      {kind==='window'&&<Suspense fallback={null}><WindowReplacement opening={opening} calculation={calculation} showSketch={false}/></Suspense>}
      <div className="form-grid four">
        <SelectField
          label="Изделие"
          value={kind}
          onChange={changeKind}
          options={[
            { value: "window", label: "Окно" },
            { value: "entrance", label: "Входная дверь" },
            { value: "interior", label: "Межкомнатная дверь" },
            { value: "garage", label: "Гаражные ворота" },
          ]}
        />
        <NumberField
          label="Ширина"
          value={opening.width}
          suffix="м"
          min={0.2}
          step={0.05}
          onChange={(value) =>
            update("openings", opening.id, "width", value, floor - 1)
          }
        />
        <NumberField
          label="Высота"
          value={opening.height}
          suffix="м"
          min={0.2}
          step={0.05}
          onChange={(value) =>
            update("openings", opening.id, "height", value, floor - 1)
          }
        />
        <Toggle
          label="Изделие в смете"
          checked={opening.includeInEstimate !== false}
          onChange={(value) =>
            update(
              "openings",
              opening.id,
              "includeInEstimate",
              value,
              floor - 1,
            )
          }
        />
        <Toggle
          label={kind==='interior'?'Учитывать проём в каркасе и раскрое':'Вычитать проём из SIP и раскроя'}
          checked={opening.subtractFromSip !== false}
          onChange={(value) =>
            update(
              "openings",
              opening.id,
              "subtractFromSip",
              value,
              floor - 1,
            )
          }
        />
      </div>
      {kind==='garage' && <GarageGateControls opening={opening} change={patch=>commit(next=>{
        const plan=floor===1 ? next.plan : next.upperFloors?.[floor-2];
        const gate=plan?.openings?.find(o=>o.id===opening.id);
        if (gate) Object.assign(gate,patch);
        return next;
      })}/>}
    </article>
  );
}

function LinkedGroup({
  title,
  group,
  link,
  data,
  project,
  write,
  fields,
  definitions,
}) {
  const automatic = project.settings.links[link] !== false;
  const editor = fields(
    definitions.map(([key, label, suffix]) => ({
      path: `settings.${group}.${key}`,
      label,
      suffix,
      value: data[key],
      disabled: automatic,
      disableLink: link,
      step: suffix === "шт" ? 1 : 0.1,
    })),
  );
  return (
    <div className="parameter-subgroup">
      <AutoLink
        label={title}
        checked={automatic}
        onChange={(value) => write(`settings.links.${link}`, value)}
      />
      {editor}
    </div>
  );
}
