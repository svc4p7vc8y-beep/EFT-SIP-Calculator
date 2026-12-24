import {PartitionEditor} from './PartitionEditor.jsx';
import {faceDepth,finishedRoom,wallAxis} from '../calculations/partition-layers.js';
import {movePartition,wallClearances,lineWithProfile} from '../planner/partition-editing.js';
import { newGate } from '../data/garage-gates.js';
import GarageGateControls from '../components/GarageGateControls.jsx';
import { PlanDivider, PlanMobileModel } from '../components/PlanMobileDock.jsx';
import { EstimateIcon, SectionsIcon } from '../components/WorkspaceIcons.jsx';
import { Box as CubeIcon, PencilLine } from 'lucide-react';
import { House as HouseIconUnified, Layers3 as LayerMenuIcon, PanelTop as ElevationIcon } from 'lucide-react';
import { rail,GroupStrip,ViewLayers,ReferenceLayer,bearingNodes,NodeStrip,Dock } from './PlanControls.jsx';
import { partitionOverlays } from '../planner/partition-overlays.js';
import { lineDistance as distanceToAxis } from '../planner/partition-workspace.js';
import { furnishedLabel } from '../planner/furnishing.js';
import PlanFurniture,{FurnitureLayer} from './PlanFurniture.jsx';
import './plan-unified.css';
const RepeatOpenings=lazy(()=>import('./RepeatOpenings.jsx'));
import ParameterChoices from '../components/ParameterChoices.jsx';
import { ChoiceRenderer } from '../components/ui.jsx';
import { navIcons, toolIcons } from '../components/ProjectIcons.jsx';
import '../styles/plan-estimate-dialog.css';
import {formatSavedAt} from '../utils/saved-at.js';
import {DesktopPlanViews, useDesktopViews} from '../components/DesktopPlanViews.jsx';
import Production3DWarnings from './Production3DWarnings.jsx';
import {repeatedWindowOpening,addRepeatedWindow} from '../state/repeat-window.js';
import PlatformBuildControls from './PlatformBuildControls.jsx';
import {followPiles,followPlatformLinks,relinkMovedCorners} from '../planner/platform-anchors.js';
import {addPlanOpening} from '../state/add-plan-opening.js';
import {PLAN_VIEW,adaptivePlanView,svgPan,beginPlanPinch,movePlanPinch} from '../planner/mobile-viewport.js';
import PileDimensions from './PileDimensions.jsx';
import {changeDistance,selectedSupport} from '../planner/foundation-distances.js';
import {fieldAxis,foundationGrid,moveFoundationRow,moveFoundationPile} from '../planner/foundation-editing.js';
import {addRailing,railingSelection,removeRailing,moveRailing,addStairRailing} from '../planner/railing-editing.js';
import {projectRailingLayouts} from '../calculations/platform-railings.js';
import RailingPlanLayer from '../components/RailingPlanLayer.jsx';
import FoundationGridLayer from '../components/FoundationGridLayer.jsx';
import FoundationGridDialog from './FoundationGridDialog.jsx';
import RailingInspector from './RailingInspector.jsx';
import {adjustedEstimateCalculation,calculateAdjustedPrice} from '../calculations/price-adjustments.js';
import {drawPlanRoofPurlin} from '../planner/roof-support-plan.js';
import {normalizeRoofEditor,roofEditablePlanGroups,snapRoofEditorPoint,roofGestureOperation} from '../planner/roof-support-editor.js';
import RoofSupportPlanLayer from '../components/RoofSupportPlanLayer.jsx';
import {planToolPhase,canEditPlanObject,planLayerTools,editRoofLine} from '../planner/layer-tools.js';
import WindowConstruction from '../components/WindowConstruction.jsx';
import { overhangEdgeOverrides, hasSeparateOverhangs } from '../calculations/roof-overhangs.js';
import {roofPlanLines,snapRoofLineOffset,saveRoofLines} from '../planner/roof-lines.js';
import {selectableBearingEdges,collinearBearingKeys,assignBearingEdges,assignPartitionProfiles,assignSipThickness,assignPartitionMaterial} from '../planner/bearing-selection.js';
import {PARTITION_BOARD_PROFILES,partitionProfileColor,partitionProfileLabel} from '../data/partition-profiles.js';
import {resizeRoomFromExterior} from '../planner/resize-room.js';
import {roofSupportPlanGroups,movePlanRoofGroup,removePlanRoofGroup} from '../planner/roof-support-plan.js';
import {windowSupportHeaders} from '../calculations/window-support-headers.js';

import {planLayerVisibility} from '../planner/plan-layer-visibility.js';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useId } from "react";
const PartitionWorkspace=lazy(()=>import('./PartitionWorkspace.jsx'));
const FramePlatformInspector=lazy(()=>import('./FramePlatformInspector.jsx'));
import { DraftText } from './CuttingControls.jsx';
import { createPortal } from 'react-dom';
import UpperFloorControls from '../components/UpperFloorControls.jsx';
import { roofOutline } from '../planner/roof-outline.js';
import { flatRoofFootprint } from '../calculations/flat-roof-assembly.js';
import { roomBearingEdges } from '../calculations/bearing-walls.js';
import { roleProfile } from '../planner/partition-boards.js';
import { preparePartitions, partitionRepairNote } from '../planner/partition-workspace.js';
import { rebuildWallRooms, addRoomWalls, wallDepth } from '../planner/wall-layout.js';
import {gapEndpoints} from '../planner/gap-endpoints.js';
import {resizeWallGap} from '../planner/wall-gap-handles.js';
import {limitDiagonalPartition} from '../planner/diagonal-partition.js';
import {projectFromPlanFile} from '../storage/plan-transfer.js';
import BearingRoomControls from './BearingRoomControls.jsx';
import { normalizeTieredRoof } from '../calculations/tiered-roof.js';
import { platformStairPlacement, movePlatformStairs } from '../../calculations/platform-stairs.js';
import { stairStepGeometry, stairOpeningPolygon, STAIR_TYPES, normalizeStairType } from '../planner/stair-steps.js';
import PlanLabelLeader from '../components/PlanLabelLeader.jsx';
import { floorOpenings as getFloorOpenings, replaceFloorOpening, floorOpeningSummary } from '../planner/floor-openings.js';
import { calculateClearAreas } from '../calculations/plan-clear-area.js';
import { openingLineGeometry, diagonalDoorSwing } from '../planner/opening-drawing.js';
import { planFrameBeam, framePlanSupportGroups } from '../calculations/plan-frame-beam.js';
import { guideFromOuterWall, moveTemporaryGuide, guideFromGuide } from '../planner/temporary-guides.js';
import { platformRoofFrame } from '../planner/platform-roof-frame.js';
import { roofLineIntervals } from '../calculations/roof-fabrication.js';
import { roofWorld } from '../calculations/roof-project.js';
import { isInteriorDoor } from '../calculations/opening-types.js';
import {
  AlertTriangle,
  AlignHorizontalSpaceAround,
  BrickWall,
  CircleDot,
  DoorOpen,
  Download,
  Fence,
  HousePlus,
  Layers3,
  SlidersHorizontal,
  Maximize2,
  MoreHorizontal,
  MessageSquareText,
  MousePointer2,
  PanelsTopLeft,
  Pentagon,
  Plus,
  Printer,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Share2,
  Sparkles,
  SquareDashed,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronDown,
  ClipboardList,
  Grid3X3,
  Box,
  Copy,
  Folder,
  FolderPlus,
  MoveRight,
  Hammer,
  Home,
  Check,
  Minus,
  Minimize2,
  Eye,
  EyeOff,
  Eraser,
} from "lucide-react";
import {
  calculatePlanMetrics,
  chooseDimensionSides,
  polygonArea,
} from "../../calculations/plan-metrics.js";
import { flatRoofSlopeDirection, resolveRoofAxes, roofAxisLabel } from "../../calculations/roof-orientation.js";
import {
  calculateTerraceRoof,
  normalizeTerracePlatform,
  resolveTerracePlatform,
} from "../../calculations/terrace-model.js";
import {
  calculateFoundation,
  pileOffsetAlongRow,
  pileRowPoints,
} from "../calculations/foundation-model.js";
import { calculateProject } from "../calculations/estimate-engine.js";
import { sectionAmount } from "../calculations/commercial-scope.js";
import { buildClientEstimate } from "../calculations/client-estimate.js";
import { attachedHouseContour, shiftPlanContents } from '../planner/attached-contour.js';
import { referenceBuildingContour, newHouseAtExistingCorner } from '../planner/existing-building.js';
import { roofControlVisibility } from "../calculations/roof-control-visibility.js";
import {ROOF_FORM_OPTIONS,roofFormPatch,roofFormValue} from '../calculations/roof-form.js';
import FlatRoofAssemblyFields from '../components/FlatRoofAssemblyFields.jsx';
import { RoomNameField } from "../components/RoomNameField.jsx";
import {
  Field,
  NumberField,
  ScreenHeader,
  SelectField,
  Stat,
  Toggle,
} from "../components/ui.jsx";
import {
  createCompactPlan,
  createDefaultPlan,
  createBlankPlan,
  createUpperFloorPlan,
  ensureProjectFloorCount,
} from "../state/project-model.js";
import { useProject } from "../state/ProjectContext.jsx";
import { useTeam } from "../cloud/TeamContext.jsx";
import { releasePlanLinkedQuantityOverrides } from "../state/estimate-edits.js";
const StructuralPlanLayer=lazy(()=>import('./StructuralPlanLayer.jsx'));
const WindowStudio=lazy(()=>import('./WindowStudio.jsx'));
const StructuralWallEditor=lazy(()=>import('./StructuralWallEditor.jsx'));
const PlanFullscreen3D=lazy(()=>import('./PlanFullscreen3D.jsx'));
const EstimatePrintScreen=lazy(()=>import('./EstimateScreen.jsx'));
const PlanEstimateDialog=lazy(()=>import('../components/PlanEstimateDialog.jsx'));
const ParametersPanel=lazy(()=>import('./ParametersScreen.jsx'));
const RoofMemberInspector=lazy(()=>import('./RoofMemberInspector.jsx'));
const Plan3DElementInspector=lazy(()=>import('./Plan3DElementInspector.jsx'));
const PlanRoofSupports=lazy(()=>import('./PlanRoofSupports.jsx'));
const WindowReplacement=lazy(()=>import('./WindowReplacement.jsx'));
const InlineWindowConfigurator=lazy(()=>import('./WindowConfigurator.jsx'));
import { formatMoney, formatNumber, uid } from "../utils/format.js";
import {
  downloadPlanTransfer,
  sharePlanTransfer,
} from "../storage/plan-transfer.js";
import {
  isSamePlanSelection,
  pointerDragged,
  planKeyboardCommand,
} from "../planner/interactions.js";
import {
  PLAN_LIBRARY_KEY,
  createPlanLibraryEntry,
  createPlanLibraryFolder,
  copyPlanLibraryEntry,
  deleteEmptyPlanLibraryFolder,
  movePlanLibraryEntry,
  readPlanLibrary,
  restorePlanLibraryEntry,
  restorePlanLibraryEntryFromTrash,
  trashPlanLibraryEntry,
  writePlanLibrary,
} from "../storage/plan-library.js";
import {
  allOpeningSegments,
  boundsOf,
  collectSnapAxes,
  dimensionOutsideHouse,
  fitFloorOpening,
  lineEndpoints,
  movePoints,
  nearestSegment,
  houseContourPoints,
  pileRowAlignment,
  planIssues,
  planSnapTolerances,
  projectOpeningToWall,
  rectanglePoints,
  roomPoints,
  roundCoord,
  shouldClosePolygon,
  moveConnectedWall,
  nudgePlanSelection,
  preservePlanAttachments,
  partitionRuns,
  resizeProjectHouse,
  resizePlanToHouse,
  resizePlatformCorner,
  snapPoint,
  snapPointDetails,
  unifiedWallSegments,
  withRoomBounds,
} from "../planner/geometry.js";

const VIEW = PLAN_VIEW;
const DRAW_TOOLS = new Set([
  "room",
  "extension",
  "wall",
  "dimension",
  "pileRow",
  "railing",
  "bindingLine",
  "terrace",
  "porch",
  "stairOpening",
  "roofAxis", "roofBeam", "roofTruss", "frameBeam",
]);
const TOOLS = [
  ["frameTerrace", "Столбы террасы", BrickWall],
  ["select", "Выбор", toolIcons.select],
  ["room", "Прямоугольная комната", toolIcons.room],
  ["polygon", "Комната свободной формы", toolIcons.polygon],
  ["houseContour", "Контур дома", toolIcons.houseContour],
  ["attachedContour", "Открытый контур пристройки", toolIcons.attachedContour],
  ["wall", "Перегородка", toolIcons.wall],
  ["partitionSketch", "Набросок от руки", PencilLine],
  ["bearingWall", "Доски / несущие", BrickWall],
  ["structuralFrame", "Каркас / развёртка", PanelsTopLeft],
  ["framePost", "Стойка", BrickWall], ["frameBeam", "Горизонтальная балка", Ruler], ["frameWindow", "Окно", PanelsTopLeft], ["frameDoor", "Дверь", DoorOpen],
  ["roofPan", "Переместить вид", MousePointer2], ["roofAxis", "Прогон", Ruler], ["roofTruss", "Ферма-прогон", BrickWall], ["roofTrussAuto", "Ферма автоматически", RotateCw], ["roofBeam", "Балка", Ruler], ["roofPost", "Стойка кровли", BrickWall], ["roofAuto", "Авторасстановка", RotateCw],
  ["gap", "Разрыв стены", toolIcons.gap],
  ["window", "Окно", toolIcons.window], ["repeatWindow", "Повторить окно", Copy],
  ["door", "Дверь / ворота", toolIcons.door],
  ["stairOpening", "Лестничный проём", toolIcons.stairOpening],
  ["dimension", "Размер", toolIcons.dimension],
  ["guide", "Временная направляющая", toolIcons.guide],
  ["annotation", "Надпись со стрелкой", toolIcons.annotation],
  ["foundationGrid", "Сваи и обвязка", toolIcons.foundationGrid],
  ["equalSpacing", "Равный шаг", AlignHorizontalSpaceAround],
  ["railing", "Ограждение", Fence],
  ["pile", "Отдельная свая", toolIcons.pile],
  ["pileRow", "Ряд свай", toolIcons.pileRow],
  ["bindingLine", "Обвязка", toolIcons.bindingLine],
  ["terrace", "Терраса", toolIcons.terrace],
  ["porch", "Крыльцо", toolIcons.porch],
  ["delete", "Удалить", toolIcons.delete],
];

function layoutFor(plan, view = VIEW, compact=false) {
  const sides = chooseDimensionSides(plan);
  const roomBounds = (plan.rooms || []).reduce(
    (result, room) => {
      const bounds = boundsOf(roomPoints(room));
      return {
        minX: Math.min(result.minX, bounds.x),
        minY: Math.min(result.minY, bounds.y),
        maxX: Math.max(result.maxX, bounds.x2),
        maxY: Math.max(result.maxY, bounds.y2),
      };
    },
    { ...sides.bounds },
  );
  const extraPoints = [
    ...(plan.dimensions || []).flatMap(item => [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }]),
    ...(plan.annotations || []).flatMap(item => [{ x: item.x, y: item.y }, { x: item.targetX, y: item.targetY }]),
    ...(plan.rooms || []).filter(room => Number.isFinite(Number(room.labelX)) && Number.isFinite(Number(room.labelY))).map(room => ({ x: Number(room.labelX), y: Number(room.labelY) })),
    ...(plan.existingBuilding?.points || []),
    ...getFloorOpenings(plan).filter(o=>Number.isFinite(Number(o.labelX))&&Number.isFinite(Number(o.labelY))).map(o=>({x:Number(o.labelX),y:Number(o.labelY)})),
  ];
  const bounds = extraPoints.reduce((result, point) => ({
    minX: Math.min(result.minX, Number(point.x) || 0),
    minY: Math.min(result.minY, Number(point.y) || 0),
    maxX: Math.max(result.maxX, Number(point.x) || 0),
    maxY: Math.max(result.maxY, Number(point.y) || 0),
  }), roomBounds);
  const margin = compact ? .65 : 1.5;
  const minX = Math.min(0, bounds.minX) - margin;
  const minY = Math.min(0, bounds.minY) - margin;
  const maxX = Math.max(plan.house.w, bounds.maxX) + margin;
  const maxY = Math.max(plan.house.h, bounds.maxY) + margin;
  const scale =
    Math.min((view.width-120) / (maxX - minX), (view.height-100) / (maxY - minY)) *
    Math.max(0.35, Math.min(20, (plan.zoom || 100) / 100));
  return {
    scale,
    ox: view.width / 2 - ((minX + maxX) / 2) * scale,
    oy: view.height / 2 - ((minY + maxY) / 2) * scale,
    sides,
  };
}

function previewPlan(source, gesture) {
  if (!gesture || gesture.kind === "draw" || ['roofSupport','roofAxis'].includes(gesture.type)) return source;
  const plan = structuredClone(source);
  const end = gesture.end;
  const dx = end.x - gesture.start.x;
  const dy = end.y - gesture.start.y;
  const axes = collectSnapAxes(
    plan,
    gesture.type === "room" ? gesture.id : null,
    gesture.type === "platform" ? gesture.id : null,
    { partitionFaces: gesture.type === 'room' },
  );
  if(gesture.kind==='platformStairs'){const item=plan.platforms.find(p=>p.id===gesture.id);if(item){const s=platformStairPlacement(item), old=s.offset, result=movePlatformStairs(item,{x:s.x+dx,y:s.y+dy},[],0);item.stairOffset=result.offset;for(const run of item.railings||[])if(run.stairAttached)for(const key of ['a','b'])run[key][s.vertical?1:0]+=result.offset-old;}return plan;}
  if(gesture.type==='railing')return moveRailing(plan,gesture.id,dx,dy,gesture.kind==='railingEndpoint'?gesture.index:undefined,end);
  if(gesture.kind==='freePile'){const [x,y]=gesture.id.split(':').map(Number);moveFoundationPile(plan,{x,y},end,gesture.pileSettings);return plan;}
  if(['pileRow','bindingLine'].includes(gesture.type)&&gesture.kind==='move')return moveFoundationRow(plan,gesture.id,dx,dy,gesture.type==='pileRow'?'pileRows':'bindingLines',gesture.pileSettings);
  const itemFor = (key) => plan[key].find((item) => item.id === gesture.id);
  if(gesture.kind==='gapEndpoint'){
    const gap=itemFor('wallGaps');
    if(gap)Object.assign(gap,resizeWallGap(plan,gap,gesture.index,end,gesture.snapTolerance));
    return plan;
  }
  if (gesture.kind === 'platformResize') {
    const item = itemFor('platforms');
    if (item) {
      const old={...item};
      Object.assign(item, resizePlatformCorner(item, gesture.index, end, axes));
      relinkMovedCorners(plan,item,old);
    }
    return plan;
  }
  if(gesture.kind==='rowPile'){
    const row=(plan.pileRows||[]).find(item=>item.id===gesture.rowId);
    if(row){
      const offset=pileOffsetAlongRow(row,gesture.index,end),from=pileRowPoints(row)[gesture.index];
      if(offset!=null){
        row.pileOffsets={...(row.pileOffsets||{}),[gesture.index]:offset};
        if(!followPiles(plan,[{from,to:pileRowPoints(row)[gesture.index]}]))return source;
      }
    }
    return plan;
  }
  if (gesture.kind === "vertex") {
    if (gesture.type === "houseContour") {
      if (plan.house.points?.[gesture.index]) {
        plan.house.points[gesture.index] = snapPoint(
          end,
          collectSnapAxes(plan),
        );
        const bounds = boundsOf(plan.house.points);
        plan.house.w = roundCoord(bounds.w);
        plan.house.h = roundCoord(bounds.h);
        try{followPlatformLinks(plan,houseContourPoints(source),houseContourPoints(plan))}catch{return source}
      }
      return plan;
    }
    const room = itemFor("rooms");
    if (room?.points?.[gesture.index]) {
      room.points[gesture.index] = snapPoint(end, axes);
      Object.assign(room, boundsOf(room.points));
    }
    return plan;
  }
  if (gesture.kind === "endpoint") {
    const key =
      gesture.type === "wall"
        ? "walls"
        : gesture.type === "dimension"
          ? "dimensions"
          : gesture.type === "bindingLine"
            ? "bindingLines"
            : "pileRows";
    const item = itemFor(key);
    let point = snapPoint(end, axes);
    if(item&&gesture.type==='wall')point=limitDiagonalPartition(gesture.index===0?{x:item.x2,y:item.y2}:{x:item.x1,y:item.y1},point);
    if (item) {
      item[`x${gesture.index + 1}`] = point.x;
      item[`y${gesture.index + 1}`] = point.y;
    }
    return plan;
  }
  if (gesture.type === "room") {
    const before=structuredClone(plan);
    const room = itemFor("rooms");
    room.points = movePoints(roomPoints(room), dx, dy, plan, axes);
    Object.assign(room, boundsOf(room.points));
    preservePlanAttachments(plan,before);
  } else if (gesture.type === "roomLabel") {
    const room = itemFor("rooms");
    if (room) {
      const bounds = boundsOf(roomPoints(room));
      room.labelX = roundCoord((Number.isFinite(Number(room.labelX)) ? Number(room.labelX) : bounds.x + bounds.w / 2) + dx);
      room.labelY = roundCoord((Number.isFinite(Number(room.labelY)) ? Number(room.labelY) : bounds.y + bounds.h / 2) + dy);
    }
  } else if (gesture.type === "annotation") {
    const item = itemFor("annotations");
    if (item) {
      if (gesture.kind === "annotationTarget") {
        item.targetX = roundCoord(end.x);
        item.targetY = roundCoord(end.y);
      } else {
        item.x = roundCoord(item.x + dx);
        item.y = roundCoord(item.y + dy);
      }
    }
  } else if (gesture.type === "platform") {
    const item = itemFor("platforms");
    const origin = snapPoint({ x: item.x + dx, y: item.y + dy }, axes);
    item.x = origin.x;
    item.y = origin.y;
    relinkMovedCorners(plan,item,source.platforms.find(t=>t.id===item.id));
  } else if (gesture.type === "opening") {
    const item = itemFor("openings");
    if (item)
      Object.assign(
        item,
        projectOpeningToWall(item, end, plan, {
          lockDoorType: item.doorType === "garage",
        }),
      );
  } else if (gesture.type === "pile") {
    const item = itemFor("piles");
    moveFoundationPile(plan,item,end,gesture.pileSettings);
  } else if (gesture.type === "gap") {
    const item = itemFor("wallGaps");
    const segment = nearestSegment(end, allOpeningSegments(plan));
    if (segment) {
      item.orientation = segment.axis;
      item.outer = segment.outer;
      item.x = segment.axis === "v" ? segment.fixed : segment.projected;
      item.y = segment.axis === "v" ? segment.projected : segment.fixed;
    }
  } else {
    const key =
      gesture.type === "wall"
        ? "walls"
        : gesture.type === "dimension"
          ? "dimensions"
          : gesture.type === "bindingLine"
            ? "bindingLines"
            : "pileRows";
    const item = itemFor(key);
    if (item && gesture.type === "wall") {
      const before=structuredClone(plan);
      moveConnectedWall(plan, gesture.id, dx, dy);
      preservePlanAttachments(plan,before);
    } else if (item) {
      const first = snapPoint({ x: item.x1 + dx, y: item.y1 + dy }, axes);
      const delta = { x: first.x - item.x1, y: first.y - item.y1 };
      item.x1 = first.x;
      item.y1 = first.y;
      item.x2 = roundCoord(item.x2 + delta.x);
      item.y2 = roundCoord(item.y2 + delta.y);
    }
  }
  return plan;
}

function stairGeometry(platform, p) {
  const steps = Math.max(0, Math.round(platform.steps) || 0);
  if (!steps) return null;
  const visibleSteps = 3;
  const depth = steps * (Number(platform.tread) || 0.3);
  const vertical =
    platform.stairSide === "left" || platform.stairSide === "right";
  const width = Math.min(
    Number(platform.stairWidth) || 1.2,
    vertical ? platform.h : platform.w,
  );
  const {x:cx,y:cy} = platformStairPlacement(platform);
  let points;
  if (platform.stairSide === "top")
    points = [
      [cx - width / 2, platform.y],
      [cx + width / 2, platform.y],
      [cx + width / 2, platform.y - depth],
      [cx - width / 2, platform.y - depth],
    ];
  else if (platform.stairSide === "left")
    points = [
      [platform.x, cy - width / 2],
      [platform.x, cy + width / 2],
      [platform.x - depth, cy + width / 2],
      [platform.x - depth, cy - width / 2],
    ];
  else if (platform.stairSide === "right")
    points = [
      [platform.x + platform.w, cy - width / 2],
      [platform.x + platform.w, cy + width / 2],
      [platform.x + platform.w + depth, cy + width / 2],
      [platform.x + platform.w + depth, cy - width / 2],
    ];
  else
    points = [
      [cx - width / 2, platform.y + platform.h],
      [cx + width / 2, platform.y + platform.h],
      [cx + width / 2, platform.y + platform.h + depth],
      [cx - width / 2, platform.y + platform.h + depth],
    ];
  const screen = points.map(([x, y]) => p(x, y));
  const dividers = Array.from({ length: visibleSteps - 1 }, (_, index) => {
    const ratio = (index + 1) / visibleSteps;
    if (vertical) {
      const x = screen[0].x + (screen[2].x - screen[0].x) * ratio;
      return { x1: x, y1: screen[0].y, x2: x, y2: screen[1].y };
    }
    const y = screen[0].y + (screen[2].y - screen[0].y) * ratio;
    return { x1: screen[0].x, y1: y, x2: screen[1].x, y2: y };
  });
  const center = {
    x: (screen[0].x + screen[2].x) / 2,
    y: (screen[0].y + screen[2].y) / 2,
  };
  const arrow = vertical
    ? {
        x1: center.x + (platform.stairSide === "left" ? 10 : -10),
        y1: center.y,
        x2: center.x + (platform.stairSide === "left" ? -10 : 10),
        y2: center.y,
      }
    : {
        x1: center.x,
        y1: center.y + (platform.stairSide === "top" ? 10 : -10),
        x2: center.x,
        y2: center.y + (platform.stairSide === "top" ? -10 : 10),
      };
  return {
    points: screen.map((point) => `${point.x},${point.y}`).join(" "),
    dividers,
    arrow,
  };
}

function TerraceStairs({ platform, p, onPointerDown, selected, interactive }) {
  const geometry = stairGeometry(platform, p);
  if (!geometry) return null;
  return (
    <g className="stairs" aria-label="Лестница террасы" onPointerDown={onPointerDown} style={{cursor:"grab",pointerEvents:interactive?"all":"none",touchAction:"none",userSelect:"none"}}><title>Перетащите лестницу вдоль края террасы. Привязка центра и краёв к опорам.</title>
      <polygon points={geometry.points} style={selected?{stroke:"#277a42",strokeWidth:4}:undefined} />
      {geometry.dividers.map((line, index) => (
        <line key={index} {...line} />
      ))}
      <line
        className="stair-direction"
        {...geometry.arrow}
        markerEnd="url(#planner-arrow)"
      />
    </g>
  );
}

function DoorLeaf({ opening, q, size, plan }) {
  if(opening.orientation==='d') {const geometry=diagonalDoorSwing(opening,q,size);return <g className="door-swing">{geometry.leaves.map((line,i)=><line key={i} {...line}/>)}{geometry.arcs.map((d,i)=><path key={i} d={d}/>)}</g>;}
  const left = opening.hinge === "left";
  if (opening.orientation === "h") {
    const hingeX = q.x + (left ? -size / 2 : size / 2);
    const closedX = q.x + (left ? size / 2 : -size / 2);
    const inward = opening.outer ? (opening.y < plan.house.h / 2 ? 1 : -1) : 1;
    const direction = opening.swing === "out" ? -inward : inward;
    const leafY = q.y + direction * size;
    return (
      <g className="door-swing">
        <line x1={hingeX} y1={q.y} x2={hingeX} y2={leafY} />
        <path
          d={`M ${closedX} ${q.y} A ${size} ${size} 0 0 ${left === direction > 0 ? 1 : 0} ${hingeX} ${leafY}`}
        />
      </g>
    );
  }
  const hingeY = q.y + (left ? -size / 2 : size / 2);
  const closedY = q.y + (left ? size / 2 : -size / 2);
  const inward = opening.outer ? (opening.x < plan.house.w / 2 ? 1 : -1) : 1;
  const direction = opening.swing === "out" ? -inward : inward;
  const leafX = q.x + direction * size;
  return (
    <g className="door-swing">
      <line x1={q.x} y1={hingeY} x2={leafX} y2={hingeY} />
      <path
        d={`M ${q.x} ${closedY} A ${size} ${size} 0 0 ${left === direction < 0 ? 1 : 0} ${leafX} ${hingeY}`}
      />
    </g>
  );
}

function GarageGate({ opening, q, size, plan }) {
  const offsets = [-0.25, 0, 0.25];
  const half = size / 2;
  if (opening.orientation === "v") {
    const inward = opening.outer ? (opening.x < plan.house.w / 2 ? 1 : -1) : 1;
    const direction = opening.swing === "out" ? -inward : inward;
    const leafX = q.x + direction * half;
    return (
      <g
        className="garage-gate"
        aria-label="Двустворчатое открывание гаражных ворот"
      >
        {offsets.map((offset) => (
          <line
            className="gate-mark"
            key={offset}
            x1={q.x - 6}
            y1={q.y + size * offset}
            x2={q.x + 6}
            y2={q.y + size * offset}
          />
        ))}
        <g className="door-swing garage-door-swing">
          <line x1={q.x} y1={q.y - half} x2={leafX} y2={q.y - half} />
          <line x1={q.x} y1={q.y + half} x2={leafX} y2={q.y + half} />
          <path
            d={`M ${q.x} ${q.y} A ${half} ${half} 0 0 ${direction > 0 ? 0 : 1} ${leafX} ${q.y - half}`}
          />
          <path
            d={`M ${q.x} ${q.y} A ${half} ${half} 0 0 ${direction > 0 ? 1 : 0} ${leafX} ${q.y + half}`}
          />
        </g>
      </g>
    );
  }
  const inward = opening.outer ? (opening.y < plan.house.h / 2 ? 1 : -1) : 1;
  const direction = opening.swing === "out" ? -inward : inward;
  const leafY = q.y + direction * half;
  return (
    <g
      className="garage-gate"
      aria-label="Двустворчатое открывание гаражных ворот"
    >
      {offsets.map((offset) => (
        <line
          className="gate-mark"
          key={offset}
          x1={q.x + size * offset}
          y1={q.y - 6}
          x2={q.x + size * offset}
          y2={q.y + 6}
        />
      ))}
      <g className="door-swing garage-door-swing">
        <line x1={q.x - half} y1={q.y} x2={q.x - half} y2={leafY} />
        <line x1={q.x + half} y1={q.y} x2={q.x + half} y2={leafY} />
        <path
          d={`M ${q.x} ${q.y} A ${half} ${half} 0 0 ${direction > 0 ? 1 : 0} ${q.x - half} ${leafY}`}
        />
        <path
          d={`M ${q.x} ${q.y} A ${half} ${half} 0 0 ${direction > 0 ? 0 : 1} ${q.x + half} ${leafY}`}
        />
      </g>
    </g>
  );
}

function DraftRoomDimensions({ start, end, p }) {
  const bounds = boundsOf(rectanglePoints(start, end));
  if (bounds.w < 0.01 && bounds.h < 0.01) return null;
  const topLeft = p(bounds.x, bounds.y);
  const bottomRight = p(bounds.x2, bounds.y2);
  const dimensionY = Math.min(topLeft.y, bottomRight.y) - 22;
  const dimensionX = Math.min(topLeft.x, bottomRight.x) - 22;
  const widthLabel = `${Math.round(bounds.w * 1000).toLocaleString("ru-RU")} мм`;
  const heightLabel = `${Math.round(bounds.h * 1000).toLocaleString("ru-RU")} мм`;
  const summary = `${formatNumber(bounds.w)} × ${formatNumber(bounds.h)} м · ${formatNumber(bounds.w * bounds.h)} м²`;
  return (
    <g className="draft-room-dimensions">
      <line
        x1={topLeft.x}
        y1={dimensionY}
        x2={bottomRight.x}
        y2={dimensionY}
        markerStart="url(#planner-arrow)"
        markerEnd="url(#planner-arrow)"
      />
      <line
        className="draft-extension"
        x1={topLeft.x}
        y1={topLeft.y}
        x2={topLeft.x}
        y2={dimensionY}
      />
      <line
        className="draft-extension"
        x1={bottomRight.x}
        y1={topLeft.y}
        x2={bottomRight.x}
        y2={dimensionY}
      />
      <text x={(topLeft.x + bottomRight.x) / 2} y={dimensionY - 7}>
        {widthLabel}
      </text>
      <line
        x1={dimensionX}
        y1={topLeft.y}
        x2={dimensionX}
        y2={bottomRight.y}
        markerStart="url(#planner-arrow)"
        markerEnd="url(#planner-arrow)"
      />
      <line
        className="draft-extension"
        x1={topLeft.x}
        y1={topLeft.y}
        x2={dimensionX}
        y2={topLeft.y}
      />
      <line
        className="draft-extension"
        x1={topLeft.x}
        y1={bottomRight.y}
        x2={dimensionX}
        y2={bottomRight.y}
      />
      <text
        transform={`translate(${dimensionX - 8} ${(topLeft.y + bottomRight.y) / 2}) rotate(-90)`}
      >
        {heightLabel}
      </text>
      {bounds.w >= 0.35 && bounds.h >= 0.35 ? (
        <text
          className="draft-room-summary"
          x={(topLeft.x + bottomRight.x) / 2}
          y={(topLeft.y + bottomRight.y) / 2}
        >
          {summary}
        </text>
      ) : null}
    </g>
  );
}

function TemporaryGuide({ guide, p, active, selected, onPointerDown, view = VIEW }) {
  const origin = p(guide.axis === 'x' ? guide.origin : 0, guide.axis === 'y' ? guide.origin : 0);
  const target = p(guide.axis === 'x' ? guide.target : 0, guide.axis === 'y' ? guide.target : 0);
  const anchor = p(guide.axis === 'x' ? 0 : guide.anchor, guide.axis === 'y' ? 0 : guide.anchor);
  const vertical = guide.axis === 'x';
  const distance = Math.round(Math.abs(guide.target - guide.origin) * 1000).toLocaleString('ru-RU');
  return <g className={`temporary-guide${selected?' selected':''}`} data-axis={guide.axis} data-distance-mm={Math.round(Math.abs(guide.target - guide.origin) * 1000)}>
    <line className="temporary-guide-line" x1={vertical ? target.x : 0} y1={vertical ? 0 : target.y} x2={vertical ? target.x : view.width} y2={vertical ? view.height : target.y} />
    <line className="temporary-guide-measure" x1={vertical ? origin.x : anchor.x} y1={vertical ? anchor.y : origin.y} x2={vertical ? target.x : anchor.x} y2={vertical ? anchor.y : target.y} />
    <text className="temporary-guide-distance" x={vertical ? (origin.x + target.x) / 2 : anchor.x + 15} y={vertical ? anchor.y - 10 : (origin.y + target.y) / 2}>{distance} мм</text>
    <line className="temporary-guide-hit" x1={vertical ? target.x : 0} y1={vertical ? 0 : target.y} x2={vertical ? target.x : view.width} y2={vertical ? view.height : target.y} style={{ pointerEvents: active ? 'stroke' : 'none' }} onPointerDown={active ? onPointerDown : undefined} />
    {active&&selected?<circle cx={vertical?target.x:anchor.x} cy={vertical?anchor.y:target.y} r="10" fill="#fff" stroke="#568b32" strokeWidth="3" pointerEvents="all" onPointerDown={event=>onPointerDown?.(event,true)}><title>Переместить направляющую</title></circle>:null}
  </g>;
}

function DraftPolygonEdge({ points, hoverPoint, p, house }) {
  if (!points.length || !hoverPoint) return null;
  const start = points.at(-1);
  const closing = shouldClosePolygon(points, hoverPoint);
  const target = closing ? points[0] : hoverPoint;
  const a = p(start.x, start.y);
  const b = p(target.x, target.y);
  const length = Math.hypot(target.x - start.x, target.y - start.y);
  if (length < 0.01) return null;
  const alignment = pileRowAlignment({
    x1: start.x,
    y1: start.y,
    x2: target.x,
    y2: target.y,
  });
  return (
    <g
      className={`polygon-hover-edge ${house ? "house-draft" : ""} guide-${alignment.state === "aligned" ? "aligned" : "off-axis"} ${closing ? "closing" : ""}`}
    >
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 8}>
        {Math.round(length * 1000).toLocaleString("ru-RU")} мм
      </text>
      {closing ? (
        <>
          <circle className="polygon-close-target" cx={b.x} cy={b.y} r="12" />
          <text className="polygon-close-label" x={b.x} y={b.y - 17}>
            Замкнуть
          </text>
        </>
      ) : null}
    </g>
  );
}

function PlatformRoofOverlay({ platform, house, p, mainRoof }) {
  const frame = platformRoofFrame(platform, house, platform.roof?.rafterStep ?? mainRoof?.rafterStep, mainRoof);
  if (!frame) return null;
  const { x1, y1, x2, y2 } = frame.bounds;
  const a = p(x1, y1), b = p(x2, y2);
  const line = ([start, end], index) => {
    const u = p(start.x, start.y), v = p(end.x, end.y);
    return <line key={index} x1={u.x} y1={u.y} x2={v.x} y2={v.y} />;
  };
  return <g className={frame.continuation ? 'platform-roof-continuation' : 'platform-roof-independent'} pointerEvents="none" aria-label={`Кровля ${platform.kind === 'porch' ? 'крыльца' : 'террасы'}`}>
    <title>Схема стропил, шаг не более {frame.step} м. Сечения и узлы требуют проверки конструктора.</title>
    <rect x={a.x} y={a.y} width={b.x-a.x} height={b.y-a.y} fill="none" stroke="#8d621f" strokeWidth="2" strokeDasharray="7 4" />
    {mainRoof?.showRafters !== false ? <g stroke={frame.continuation ? '#394a3d' : '#745230'} strokeWidth="2" data-platform-rafters={frame.rafters.length}>
      {frame.rafters.map(line)}
      {frame.ridge ? <g stroke="#476f62" strokeWidth="3">{line(frame.ridge, 'ridge')}</g> : null}
    </g> : null}
    {frame.continuation ? <path className="roof-overhang-outline" d={{top:`M ${a.x} ${b.y} L ${a.x} ${a.y} L ${b.x} ${a.y} L ${b.x} ${b.y}`,bottom:`M ${a.x} ${a.y} L ${a.x} ${b.y} L ${b.x} ${b.y} L ${b.x} ${a.y}`,left:`M ${b.x} ${a.y} L ${a.x} ${a.y} L ${a.x} ${b.y} L ${b.x} ${b.y}`,right:`M ${a.x} ${a.y} L ${b.x} ${a.y} L ${b.x} ${b.y} L ${a.x} ${b.y}`}[frame.attachmentSide]} /> : null}
  </g>;
}

function RoofPlanOverlay({ plan, roof, p, model }) {
  if (model) return <ContourRoofPlanOverlay plan={plan} roof={roof} model={model} p={p} />;
  if (roof.shape === 'tiered') return <TieredRoofPlanOverlay plan={plan} roof={roof} p={p} />;
  return <RectangularRoofPlanOverlay plan={plan} roof={roof} p={p} />;
}

function ContourRoofPlanOverlay({ plan, roof, model, p }) {
  const contour = houseContourPoints(plan);
  const faces = model.faces.filter(face => face.group === 'main');
  const ids = new Set(faces.map(face => face.id));
  const points = poly => poly.map(([x,y]) => { const q = p(x/1000,y/1000); return `${q.x},${q.y}`; }).join(' ');
  const segment = (a,b,key,props={}) => {
    const start = p(a[0]/1000,a[1]/1000), end = p(b[0]/1000,b[1]/1000);
    return <line key={key} x1={start.x} y1={start.y} x2={end.x} y2={end.y} {...props} />;
  };
  const lines = (lath, interval) => faces.flatMap(face => {
    const polygon = lath ? face.polygon.map(([x,y])=>[y,x]) : face.polygon;
    const axis = polygon.map(point=>point[0]), min = Math.min(...axis), max = Math.max(...axis);
    const result = [];
    for (let x = min + interval; x < max; x += interval) {
      for (const [a,b] of roofLineIntervals(polygon,x)) result.push(segment(
        roofWorld(face,lath?[a,x]:[x,a]), roofWorld(face,lath?[b,x]:[x,b]), `${face.id}-${result.length}`,
      ));
    }
    return result;
  });
  return <g className="roof-plan-overlay" pointerEvents="none" aria-label="Кровля по контуру: схема скатов">
    {roof.showRoofCover !== false ? faces.map(face=><polygon key={face.id} className="roof-cover-plane" points={points(face.vertices)} />) : null}
    {roof.showMauerlat !== false && roof.type !== 'sip' ? <polygon className="roof-mauerlat" points={points(contour.map(({x,y})=>[x*1000,y*1000]))} /> : null}
    {roof.showLath !== false ? <g className="roof-lath">{lines(true,Math.max(100,(Number(roof.lathStep)||.35)*1000))}</g> : null}
    {roof.showRafters !== false ? <g className="roof-rafters">{lines(false,Math.max(300,(Number(roof.rafterStep)||.6)*1000))}</g> : null}
    {model.edges.filter(edge=>edge.faces.every(id=>ids.has(id)) && edge.kind!=='joint').map(edge=>segment(edge.a,edge.b,edge.id,
      {className:edge.faces.length===1?'roof-overhang-outline':'roof-ridge',style:edge.kind==='valley'?{stroke:'#b45e22',strokeDasharray:'6 3'}:undefined,'data-roof-edge':edge.kind}))}
  </g>;
}

function TieredRoofPlanOverlay({ plan, roof, p }) {
  const bounds = boundsOf(houseContourPoints(plan));
  const { vertical } = resolveRoofAxes(plan, roof);
  const settings = normalizeTieredRoof(roof.tiered);
  const eave = Math.max(0, Number(roof.eaveOverhang) || 0);
  const gable = Math.max(0, Number(roof.gableOverhang) || 0);
  const x1 = bounds.x - (vertical ? eave : gable);
  const x2 = bounds.x2 + (vertical ? eave : gable);
  const y1 = bounds.y - (vertical ? gable : eave);
  const y2 = bounds.y2 + (vertical ? gable : eave);
  const split = vertical
    ? bounds.x + bounds.w * (settings.upperSide === 'first' ? settings.upperShare : 100 - settings.upperShare) / 100
    : bounds.y + bounds.h * (settings.upperSide === 'first' ? settings.upperShare : 100 - settings.upperShare) / 100;
  const at = (cross, along) => vertical ? p(cross, along) : p(along, cross);
  const crossStart = vertical ? x1 : y1;
  const crossEnd = vertical ? x2 : y2;
  const longStart = vertical ? y1 : x1;
  const longEnd = vertical ? y2 : x2;
  const upperFirst = settings.upperSide === 'first';
  const zones = [
    { key: upperFirst ? 'Верхний' : 'Нижний', start: crossStart, end: split },
    { key: upperFirst ? 'Нижний' : 'Верхний', start: split, end: crossEnd },
  ];
  const line = (a, b, key, className) => <line key={key} className={className} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
  const junctionA = at(split, longStart), junctionB = at(split, longEnd);
  const step = Math.max(0.3, Number(roof.rafterStep) || 0.6);
  const count = Math.max(1, Math.ceil((longEnd - longStart) / step));
  return <g className="roof-plan-overlay tiered" pointerEvents="none" aria-label="Два односкатных уровня кровли">
    <title>Схема двух односкатных уровней. Линия перепада и примыкания; несущие опоры проверяются по проекту.</title>
    {zones.map(zone => {
      const a = at(zone.start, longStart), b = at(zone.end, longEnd);
      return <g key={zone.key}>
        {roof.showRoofCover !== false ? <rect className="roof-cover-plane" x={Math.min(a.x,b.x)} y={Math.min(a.y,b.y)} width={Math.abs(b.x-a.x)} height={Math.abs(b.y-a.y)} fillOpacity={zone.key === 'Верхний' ? 0.58 : 0.3} /> : null}
        {roof.showRafters !== false ? <g className="roof-rafters">{Array.from({length:count+1},(_,index)=>{
          const along = longStart + (longEnd-longStart)*index/count;
          return line(at(zone.start,along),at(zone.end,along),index);
        })}</g> : null}
        <text className="roof-plan-tier-label" x={(a.x+b.x)/2} y={(a.y+b.y)/2}>{zone.key} скат</text>
      </g>;
    })}
    {line(junctionA,junctionB,'junction','roof-ridge roof-tier-junction')}
  </g>;
}

function RectangularRoofPlanOverlay({ plan, roof, p }) {
  const clipId = useId().replace(/:/g, '');
  const contour = houseContourPoints(plan);
  const bounds = boundsOf(contour);
  const overhang = Math.max(0, Number(roof.eaveOverhang) || 0);
  const shape = ["flat", "hip", "tiered"].includes(roof.shape) ? roof.shape : "gable";
  const flatSlopeDirection = flatRoofSlopeDirection(roof);
  const { vertical } = resolveRoofAxes(plan, { ...roof, flatSlopeDirection });
  const gableOverhang = Math.max(0, Number(roof.gableOverhang) || 0);
  const xOverhang =
    shape === "gable" ? (vertical ? overhang : gableOverhang) : overhang;
  const yOverhang =
    shape === "gable" ? (vertical ? gableOverhang : overhang) : overhang;
  const x1 = bounds.x - xOverhang;
  const y1 = bounds.y - yOverhang;
  const x2 = bounds.x2 + xOverhang;
  const y2 = bounds.y2 + yOverhang;
  const centerX = (x1 + x2) / 2;
  const centerY = (y1 + y2) / 2;
  const spanLength = vertical ? x2 - x1 : y2 - y1;
  const axisLength = vertical ? y2 - y1 : x2 - x1;
  const ridgeInset = Math.min(spanLength / 2, axisLength / 2);
  const ridgeA = vertical
    ? { x: centerX, y: shape === "hip" ? y1 + ridgeInset : y1 }
    : { x: shape === "hip" ? x1 + ridgeInset : x1, y: centerY };
  const ridgeB = vertical
    ? { x: centerX, y: shape === "hip" ? y2 - ridgeInset : y2 }
    : { x: shape === "hip" ? x2 - ridgeInset : x2, y: centerY };
  const roofRect = [p(x1, y1), p(x2, y1), p(x2, y2), p(x1, y2)];
  const hasParapet = shape === 'flat' && ['flashing','closed','open'].includes(roof.flatParapetMode);
  const outline = hasParapet
    ? flatRoofFootprint(contour.map(({x,y})=>[x*1000,y*1000]),roof).map(([x,y])=>p(x/1000,y/1000))
    : roofOutline(contour, xOverhang, yOverhang, overhangEdgeOverrides(contour,vertical?'y':'x',roof)).map(point => p(point.x, point.y));
  const outlinePoints = outline.map(point => `${point.x},${point.y}`).join(' ');
  const ridge = [p(ridgeA.x, ridgeA.y), p(ridgeB.x, ridgeB.y)];
  const arrowInset = Math.min(Math.max(0.3, Math.min(x2 - x1, y2 - y1) * 0.18), 1.5);
  const flatSlopeArrow = {
    front: [p(centerX, y2 - arrowInset), p(centerX, y1 + arrowInset)],
    back: [p(centerX, y1 + arrowInset), p(centerX, y2 - arrowInset)],
    left: [p(x2 - arrowInset, centerY), p(x1 + arrowInset, centerY)],
    right: [p(x1 + arrowInset, centerY), p(x2 - arrowInset, centerY)],
  }[flatSlopeDirection];
  const step = Math.max(0.3, Number(roof.rafterStep) || 0.6);
  const spacedValues = (start, end, spacing) => {
    const count = Math.max(1, Math.ceil(Math.max(0, end - start) / spacing));
    return Array.from(
      { length: count + 1 },
      (_, index) => start + ((end - start) * index) / count,
    );
  };
  let commonRafters = [];
  let jackRafters = [];
  if (shape === "hip") {
    if (vertical) {
      commonRafters = spacedValues(ridgeA.y, ridgeB.y, step).flatMap(
        (value, index) => {
          const center = p(centerX, value);
          const left = p(x1, value);
          const right = p(x2, value);
          return [
            <line
              key={`common-l-${index}`}
              x1={left.x}
              y1={left.y}
              x2={center.x}
              y2={center.y}
            />,
            <line
              key={`common-r-${index}`}
              x1={right.x}
              y1={right.y}
              x2={center.x}
              y2={center.y}
            />,
          ];
        },
      );
      const halfWidth = Math.max(0.001, (x2 - x1) / 2);
      jackRafters = spacedValues(x1, x2, step)
        .filter((value) => Math.abs(value - centerX) > 0.001)
        .flatMap((value, index) => {
          const ratio = Math.abs(value - centerX) / halfWidth;
          const topJoin = p(value, ridgeA.y - ratio * (ridgeA.y - y1));
          const bottomJoin = p(value, ridgeB.y + ratio * (y2 - ridgeB.y));
          const top = p(value, y1);
          const bottom = p(value, y2);
          return [
            <line
              key={`jack-t-${index}`}
              x1={top.x}
              y1={top.y}
              x2={topJoin.x}
              y2={topJoin.y}
            />,
            <line
              key={`jack-b-${index}`}
              x1={bottom.x}
              y1={bottom.y}
              x2={bottomJoin.x}
              y2={bottomJoin.y}
            />,
          ];
        });
      const topSideJacks = spacedValues(y1, ridgeA.y, step)
        .slice(1, -1)
        .flatMap((value, index) => {
          const ratio = (value - y1) / Math.max(0.001, ridgeA.y - y1);
          const left = p(x1, value);
          const leftJoin = p(x1 + ratio * (centerX - x1), value);
          const right = p(x2, value);
          const rightJoin = p(x2 - ratio * (x2 - centerX), value);
          return [
            <line
              key={`jack-top-left-${index}`}
              x1={left.x}
              y1={left.y}
              x2={leftJoin.x}
              y2={leftJoin.y}
            />,
            <line
              key={`jack-top-right-${index}`}
              x1={right.x}
              y1={right.y}
              x2={rightJoin.x}
              y2={rightJoin.y}
            />,
          ];
        });
      const bottomSideJacks = spacedValues(ridgeB.y, y2, step)
        .slice(1, -1)
        .flatMap((value, index) => {
          const ratio = (y2 - value) / Math.max(0.001, y2 - ridgeB.y);
          const left = p(x1, value);
          const leftJoin = p(x1 + ratio * (centerX - x1), value);
          const right = p(x2, value);
          const rightJoin = p(x2 - ratio * (x2 - centerX), value);
          return [
            <line
              key={`jack-bottom-left-${index}`}
              x1={left.x}
              y1={left.y}
              x2={leftJoin.x}
              y2={leftJoin.y}
            />,
            <line
              key={`jack-bottom-right-${index}`}
              x1={right.x}
              y1={right.y}
              x2={rightJoin.x}
              y2={rightJoin.y}
            />,
          ];
        });
      jackRafters = [...jackRafters, ...topSideJacks, ...bottomSideJacks];
    } else {
      commonRafters = spacedValues(ridgeA.x, ridgeB.x, step).flatMap(
        (value, index) => {
          const center = p(value, centerY);
          const top = p(value, y1);
          const bottom = p(value, y2);
          return [
            <line
              key={`common-t-${index}`}
              x1={top.x}
              y1={top.y}
              x2={center.x}
              y2={center.y}
            />,
            <line
              key={`common-b-${index}`}
              x1={bottom.x}
              y1={bottom.y}
              x2={center.x}
              y2={center.y}
            />,
          ];
        },
      );
      const halfHeight = Math.max(0.001, (y2 - y1) / 2);
      jackRafters = spacedValues(y1, y2, step)
        .filter((value) => Math.abs(value - centerY) > 0.001)
        .flatMap((value, index) => {
          const ratio = Math.abs(value - centerY) / halfHeight;
          const leftJoin = p(ridgeA.x - ratio * (ridgeA.x - x1), value);
          const rightJoin = p(ridgeB.x + ratio * (x2 - ridgeB.x), value);
          const left = p(x1, value);
          const right = p(x2, value);
          return [
            <line
              key={`jack-l-${index}`}
              x1={left.x}
              y1={left.y}
              x2={leftJoin.x}
              y2={leftJoin.y}
            />,
            <line
              key={`jack-r-${index}`}
              x1={right.x}
              y1={right.y}
              x2={rightJoin.x}
              y2={rightJoin.y}
            />,
          ];
        });
      const leftEaveJacks = spacedValues(x1, ridgeA.x, step)
        .slice(1, -1)
        .flatMap((value, index) => {
          const ratio = (value - x1) / Math.max(0.001, ridgeA.x - x1);
          const top = p(value, y1);
          const topJoin = p(value, y1 + ratio * (centerY - y1));
          const bottom = p(value, y2);
          const bottomJoin = p(value, y2 - ratio * (y2 - centerY));
          return [
            <line
              key={`jack-left-top-${index}`}
              x1={top.x}
              y1={top.y}
              x2={topJoin.x}
              y2={topJoin.y}
            />,
            <line
              key={`jack-left-bottom-${index}`}
              x1={bottom.x}
              y1={bottom.y}
              x2={bottomJoin.x}
              y2={bottomJoin.y}
            />,
          ];
        });
      const rightEaveJacks = spacedValues(ridgeB.x, x2, step)
        .slice(1, -1)
        .flatMap((value, index) => {
          const ratio = (x2 - value) / Math.max(0.001, x2 - ridgeB.x);
          const top = p(value, y1);
          const topJoin = p(value, y1 + ratio * (centerY - y1));
          const bottom = p(value, y2);
          const bottomJoin = p(value, y2 - ratio * (y2 - centerY));
          return [
            <line
              key={`jack-right-top-${index}`}
              x1={top.x}
              y1={top.y}
              x2={topJoin.x}
              y2={topJoin.y}
            />,
            <line
              key={`jack-right-bottom-${index}`}
              x1={bottom.x}
              y1={bottom.y}
              x2={bottomJoin.x}
              y2={bottomJoin.y}
            />,
          ];
        });
      jackRafters = [...jackRafters, ...leftEaveJacks, ...rightEaveJacks];
    }
  } else {
    const frameLength = vertical ? y2 - y1 : x2 - x1;
    commonRafters = spacedValues(
      vertical ? y1 : x1,
      vertical ? y2 : x2,
      step,
    ).map((value, index) => {
      const a = vertical ? p(x1, value) : p(value, y1);
      const b = vertical ? p(x2, value) : p(value, y2);
      return (
        <line key={`common-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      );
    });
  }
  const rafters = [...commonRafters, ...jackRafters];
  const lathStep = Math.max(0.1, Number(roof.lathStep) || 0.35);
  let laths = [];
  if (shape === "hip" && !vertical) {
    const topBottom = spacedValues(y1, y2, lathStep).map((value, index) => {
      const ratio = Math.abs(value - centerY) / Math.max(0.001, centerY - y1);
      const left = ridgeA.x - ratio * (ridgeA.x - x1);
      const right = ridgeB.x + ratio * (x2 - ridgeB.x);
      const a = p(left, value);
      const b = p(right, value);
      return <line key={`main-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
    });
    const sideLaths = [
      ...spacedValues(x1, ridgeA.x, lathStep)
        .slice(0, -1)
        .map((value, index) => {
          const ratio = (value - x1) / Math.max(0.001, ridgeA.x - x1);
          const a = p(value, y1 + ratio * (centerY - y1));
          const b = p(value, y2 - ratio * (y2 - centerY));
          return (
            <line key={`left-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          );
        }),
      ...spacedValues(ridgeB.x, x2, lathStep)
        .slice(1)
        .map((value, index) => {
          const ratio = (x2 - value) / Math.max(0.001, x2 - ridgeB.x);
          const a = p(value, y1 + ratio * (centerY - y1));
          const b = p(value, y2 - ratio * (y2 - centerY));
          return (
            <line key={`right-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          );
        }),
    ];
    laths = [...topBottom, ...sideLaths];
  } else if (shape === "hip" && vertical) {
    const leftRight = spacedValues(x1, x2, lathStep).map((value, index) => {
      const ratio = Math.abs(value - centerX) / Math.max(0.001, centerX - x1);
      const top = ridgeA.y - ratio * (ridgeA.y - y1);
      const bottom = ridgeB.y + ratio * (y2 - ridgeB.y);
      const a = p(value, top);
      const b = p(value, bottom);
      return <line key={`main-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
    });
    const endLaths = [
      ...spacedValues(y1, ridgeA.y, lathStep)
        .slice(0, -1)
        .map((value, index) => {
          const ratio = (value - y1) / Math.max(0.001, ridgeA.y - y1);
          const a = p(x1 + ratio * (centerX - x1), value);
          const b = p(x2 - ratio * (x2 - centerX), value);
          return (
            <line key={`top-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          );
        }),
      ...spacedValues(ridgeB.y, y2, lathStep)
        .slice(1)
        .map((value, index) => {
          const ratio = (y2 - value) / Math.max(0.001, y2 - ridgeB.y);
          const a = p(x1 + ratio * (centerX - x1), value);
          const b = p(x2 - ratio * (x2 - centerX), value);
          return (
            <line key={`bottom-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          );
        }),
    ];
    laths = [...leftRight, ...endLaths];
  } else {
    const acrossLength = vertical ? x2 - x1 : y2 - y1;
    laths = spacedValues(vertical ? x1 : y1, vertical ? x2 : y2, lathStep).map(
      (value, index) => {
        const a = vertical ? p(value, y1) : p(x1, value);
        const b = vertical ? p(value, y2) : p(x2, value);
        return <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      },
    );
  }
  const corners = roofRect;
  const hipConnections = vertical
    ? [
        [corners[0], ridge[0]],
        [corners[1], ridge[0]],
        [corners[2], ridge[1]],
        [corners[3], ridge[1]],
      ]
    : [
        [corners[0], ridge[0]],
        [corners[3], ridge[0]],
        [corners[1], ridge[1]],
        [corners[2], ridge[1]],
      ];
  return (
    <g
      className={`roof-plan-overlay roof-${shape}`}
      aria-label="План кровли сверху"
      clipPath={`url(#${clipId})`}
    >
      <defs><clipPath id={clipId}><polygon points={outlinePoints} /></clipPath></defs>
      {shape === "flat" ? (
        <defs>
          <marker
            id="roof-plan-slope-arrow"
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
      ) : null}
      {roof.showRoofCover !== false ? (
        <polygon
          className="roof-cover-plane"
          points={outlinePoints}
        />
      ) : null}
      {roof.showMauerlat !== false ? (
        <><polygon
          className="roof-mauerlat"
          points={contour
            .map((point) => {
              const q = p(point.x, point.y);
              return `${q.x},${q.y}`;
            })
            .join(" ")}
        />{shape === 'gable' && roof.type !== 'sip' && gableOverhang > 0 ? <g className="roof-mauerlat-extension" aria-label="Вынос мауэрлата под крайние стропильные пары">
          {(vertical ? [bounds.x + .075, bounds.x2 - .075] : [bounds.y + .075, bounds.y2 - .075]).flatMap((across, index) => {
            const ends = vertical ? [[y1, bounds.y + .075], [bounds.y2 - .075, y2]] : [[x1, bounds.x + .075], [bounds.x2 - .075, x2]];
            return ends.map(([start, end], endIndex) => {
              const a = vertical ? p(across, start) : p(start, across), b = vertical ? p(across, end) : p(end, across);
              return <line key={`${index}-${endIndex}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
            });
          })}
        </g> : null}</>
      ) : null}
      {roof.showRafters !== false ? (
        <g className="roof-structural-layer">
          <g
            className="roof-rafters roof-common-rafters"
            data-common-rafters={commonRafters.length}
            data-jack-rafters={jackRafters.length}
          >
            {commonRafters}
          </g>
          <g className="roof-rafters roof-jack-rafters">{jackRafters}</g>
          {shape !== "flat" ? (
            <line
              className="roof-ridge"
              x1={ridge[0].x}
              y1={ridge[0].y}
              x2={ridge[1].x}
              y2={ridge[1].y}
            />
          ) : null}
          {shape === "hip" ? (
            <g className="roof-hips">
              {hipConnections.map(([corner, ridgePoint], index) => (
                <line
                  key={index}
                  x1={corner.x}
                  y1={corner.y}
                  x2={ridgePoint.x}
                  y2={ridgePoint.y}
                />
              ))}
            </g>
          ) : null}
        </g>
      ) : null}
      {roof.showCounterLath === true ? (
        <g className="roof-counter-lath">{rafters}</g>
      ) : null}
      {roof.showLath !== false ? <g className="roof-lath">{laths}</g> : null}
      {shape === "flat" &&
      (roof.flatSlopeMode || "none") !== "none" &&
      Number(roof.flatSlopePercent) > 0 ? (
        <line
          className="roof-flat-slope-arrow"
          x1={flatSlopeArrow[0].x}
          y1={flatSlopeArrow[0].y}
          x2={flatSlopeArrow[1].x}
          y2={flatSlopeArrow[1].y}
          markerEnd="url(#roof-plan-slope-arrow)"
        />
      ) : null}
      <polygon
        className="roof-overhang-outline"
        points={outlinePoints}
      />
    </g>
  );
}

function RoofPlanCaption({ plan, roof, p, model }) {
  const bounds = boundsOf(houseContourPoints(plan));
  const shape = ["flat", "hip", "tiered"].includes(roof.shape) ? roof.shape : "gable";
  const caption = p(bounds.x + bounds.w / 2, bounds.y + 0.55);
  const label = shape === 'tiered' ? 'Два односкатных уровня' : model ? 'Кровля по контуру' :
    shape === "hip"
      ? "Вальмовая кровля"
      : shape === "flat"
        ? "Плоская кровля"
        : "Двускатная кровля";
  return (
    <g className="roof-plan-caption" pointerEvents="none">
      <rect
        x={caption.x - 103}
        y={caption.y - 23}
        width="206"
        height="30"
        rx="5"
      />
      <text x={caption.x} y={caption.y}>
        {label}
      </text>
    </g>
  );
}

function PlanCanvas({wallDraft,showFaces,desk,onShiftPartition,workbench,furnishings,onSize,
  balconies=[],
  frameProject,
  terraceEnabled=true,
  platformRoofResults,
  onMaterializeBinding,
  windowProducts=[],
  onOpenFrame,
  frameSelection,
  onSelectFrame,
  onFrameMessage,
  plan,
  minPanelWidthMm = 250,
  pileSettings,
  floorOpening,
  floorOpenings = [],
  stairPreset = {},
  commitFloorOpening,
  roof,
  roofModel,
  activeLayer = "plan",
  visibleLayers = { plan: true },
  tool,
  selected,
  setSelected,
  commitPlan,
  polygonDraft,
  setPolygonDraft,
  finishPolygon,
  issues,
  viewportZoom,
  onViewportZoom,
  viewportPan = { x: 0, y: 0 },
  onViewportPan,
  viewportRotation=0,onViewportRotation,
  wheelZoomEnabled = false,
  middlePanEnabled = false,
  onCreated,
  onSelected,
  onDistribute,
  floorKey = 1,
  sourceFocus = null,
  roofSupportGroups = [],
  roofEditor = {},
  roofAxes = [],
  onDrawRoofAxis,
  onDrawRoofPost,
  onMoveRoofAxis,
  onDeleteRoofAxis,
  bearingEdges = [],
  bearingSelection = [],
  onPickBearing,
  onMoveRoofSupport,
  onDeleteRoofSupport,
}) {
  const svgRef = useRef(null),cameraRef=useRef(null);
  const [view,setView]=useState(VIEW);
  const pendingTapRef=useRef(null);
  useLayoutEffect(()=>{
    const svg=svgRef.current;if(!svg)return;
    const measure=()=>{
      const {width,height}=svg.getBoundingClientRect();
      if(!width||!height)return;
      const adaptive=!!desk||window.matchMedia('(max-width:700px)').matches ||
        (svg.closest('.planner-shell[data-desktop]') && width/height<VIEW.width/VIEW.height);
      const next=adaptivePlanView(width,height,adaptive);
      setView(old=>Math.abs(old.width-next.width)<.5&&Math.abs(old.height-next.height)<.5?old:next);
    };
    const observer=new ResizeObserver(measure);observer.observe(svg);measure();
    window.addEventListener('resize',measure);
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);};
  },[]);
  const wallClipId=useId().replace(/:/g,'');
  const gestureRef = useRef(null);
  const activePointersRef = useRef(new Map());
  const pinchRef = useRef(null);
  const pinchConsumedRef = useRef(false);
  const pendingTouchSelectionRef = useRef(null);
  const panGestureRef = useRef(null);
  const [gesture, setGestureState] = useState(null);
  const [hoverSnap, setHoverSnap] = useState(null);
  const [dimensionStart, setDimensionStart] = useState(null);
  const [dimensionHover, setDimensionHover] = useState(null);
  const [temporaryGuides, setTemporaryGuides] = useState([]);
  const [selectedGuideId,setSelectedGuideId]=useState(null);
  useEffect(()=>setSelectedGuideId(null),[floorKey,tool]);
  useEffect(() => setTemporaryGuides([]), [floorKey]);
  const [isViewportPanning, setIsViewportPanning] = useState(false);
  const setGesture = (value) => {
    gestureRef.current =
      typeof value === "function" ? value(gestureRef.current) : value;
    setGestureState(gestureRef.current);
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!wheelZoomEnabled || !svg) return undefined;
    const handleWheel = (event) => {
      event.preventDefault();
      const currentZoom = viewportZoom ?? plan.zoom ?? 100;
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      onViewportZoom?.(
        Math.max(35, Math.min(2000, Math.round(currentZoom * factor))),
      );
    };
    svg.addEventListener("wheel", handleWheel, { passive: false });
    return () => svg.removeEventListener("wheel", handleWheel);
  }, [wheelZoomEnabled, viewportZoom, plan.zoom, onViewportZoom]);
  const shownPlan = useMemo(() => previewPlan(plan, gesture), [plan, gesture]);
  const pileSelection = gesture?.kind==='freePile'&&shownPlan.piles.some(p=>p.id==='moved-pile-'+gesture.id)
    ? {type:'pile',id:'moved-pile-'+gesture.id} : selected;
  const showPileDistances=activeLayer==='piles'&&visibleLayers.piles&&tool==='select'&&['pile','derivedPile','pileRow'].includes(pileSelection?.type);
  const shownIssues = useMemo(() => planIssues(shownPlan), [shownPlan]);
  const viewportRect=svgRef.current?.getBoundingClientRect();
  const warningScale=Math.max(view.width/(viewportRect?.width||view.width),view.height/(viewportRect?.height||view.height));
  const openingConflicts = shownIssues.filter(issue => issue.type === 'opening-overlap');
  const selectedPlatform = selected?.type === 'platform' ? (shownPlan.platforms || []).find(item => item.id === selected.id) : null;
  const [labelLayer,setLabelLayer]=useState(null);
  const foreground=node=>labelLayer?createPortal(node,labelLayer):node;
  const clearAreas=useMemo(()=>calculateClearAreas(shownPlan),[shownPlan]);
  const selectCreated = useCallback(
    (selection) => {
      if (onCreated) onCreated(selection);
      else setSelected(selection);
    },
    [onCreated, setSelected],
  );
  const selectExisting = useCallback(
    (selection) => {
      if (onSelected) onSelected(selection);
      else setSelected(selection);
    },
    [onSelected, setSelected],
  );
  // The viewport must stay fixed during a drag; otherwise an outside terrace
  // changes the fitted bounds and the object jumps away from the pointer.
  const layoutPlan = useMemo(
    () => ({ ...plan, floorOpenings, zoom: viewportZoom ?? plan.zoom }),
    [plan, floorOpenings, viewportZoom],
  );
  const layout = useMemo(() => {
    const base = layoutFor(layoutPlan,view,!!desk);
    return {
      ...base,
      ox: base.ox + (viewportPan?.x || 0),
      oy: base.oy + (viewportPan?.y || 0),
    };
  }, [layoutPlan, viewportPan, view,!!desk]);
  const foundation = useMemo(
    () =>
      calculateFoundation(shownPlan, pileSettings),
    [shownPlan,pileSettings],
  );
  const railingLayouts=useMemo(()=>frameProject?projectRailingLayouts({...frameProject,plan:shownPlan},platformRoofResults):[],[frameProject,shownPlan,platformRoofResults]);
  const unifiedWalls = useMemo(
    () => unifiedWallSegments(shownPlan),
    [shownPlan],
  );
  const issueRooms = useMemo(
    () => new Set(issues.flatMap((issue) => issue.roomIds || [])),
    [issues],
  );
  const p = useCallback(
    (x, y) => ({
      x: layout.ox + x * layout.scale,
      y: layout.oy + y * layout.scale,
    }),
    [layout],
  );
  const rawPlanPoint = (event) => {
    const svg = svgRef.current;
    const matrix = cameraRef.current?.getScreenCTM?.()||svg?.getScreenCTM?.();
    if (svg && matrix) {
      const screenPoint = svg.createSVGPoint();
      screenPoint.x = event.clientX;
      screenPoint.y = event.clientY;
      const viewPoint = screenPoint.matrixTransform(matrix.inverse());
      return {
        x: (viewPoint.x - layout.ox) / layout.scale,
        y: (viewPoint.y - layout.oy) / layout.scale,
      };
    }
    const rect = svg.getBoundingClientRect();
    return {
      x:
        (((event.clientX - rect.left) / rect.width) * view.width - layout.ox) /
        layout.scale,
      y:
        (((event.clientY - rect.top) / rect.height) * view.height - layout.oy) /
        layout.scale,
    };
  };
  const resolvePlanPoint = (event) => {
    const raw = rawPlanPoint(event);
    const current = gestureRef.current;
    if(current?.pilePointer){
      const {origin,start,points}=current.pilePointer;
      const tolerance=(event.pointerType==='touch'?6:4)*warningScale/layout.scale;
      const result={};
      for(const axis of ['x','y']){
        const delta=raw[axis]-start[axis];
        const value=origin[axis]+delta;
        const nearest=points.reduce((best,p)=>Math.abs(p[axis]-value)<Math.abs(best-value)?p[axis]:best,Infinity);
        result[axis]=roundCoord(!event.altKey&&Math.abs(delta)<tolerance?origin[axis]:
          !event.altKey&&Math.abs(nearest-value)<tolerance?nearest:value);
      }
      return {point:result,snap:null};
    }
    if(current?.kind==='platformStairs'){const platform=plan.platforms.find(p=>p.id===current.id);if(platform){const s=platformStairPlacement(platform),points=railingLayouts.filter(l=>l.platform.id===platform.id).flatMap(l=>[...(l.roofPosts||[]),...l.posts]).map(p=>({x:p.a[0]/1000,y:p.a[1]/1000}));const target={x:s.x+raw.x-current.start.x,y:s.y+raw.y-current.start.y},r=movePlatformStairs(platform,target,points,Math.min(.2,14/layout.scale));const axis=s.vertical?'y':'x',point={...raw,[axis]:current.start[axis]+r.offset-s.offset};return {point,snap:r.snapped?{kind:'point',displayPoint:{...target,[axis]:s[axis]+r.offset-s.offset}}:null};}}
    if(['roof','frame'].includes(activeLayer)&&(current?.type==='roofSupport'||['roofAxis','roofBeam','roofTruss','roofPost','frameBeam'].includes(tool))){
      const config=normalizeRoofEditor(roofEditor),excluded=[...(current?.ids||[current?.id])];
      if(current?.kind==='roofRotate')return {point:raw,snap:null};
      const source=roofSupportGroups.flatMap(g=>g.members);if(config.autoPosts)excluded.push(...source.filter(m=>m.editorAutoPost&&excluded.includes(m.parentPurlinId)).map(m=>m.id));
      const member=source.find(m=>m.id===current?.id);
      const center=member?{x:(Number(member.x1)+Number(member.x2))/2000,y:(Number(member.y1)+Number(member.y2))/2000}:null;
      const moving=current&&current.kind==='move'&&center;
      const target=moving?{x:(center.x+raw.x-current.start.x)*1000,y:(center.y+raw.y-current.start.y)*1000}:{x:raw.x*1000,y:raw.y*1000};
      const contour=houseContourPoints(plan),outer=contour.map((a,i)=>({a,b:contour[(i+1)%contour.length],key:`outer-${i}`,bearing:true}));
      const walls=[...outer,...bearingEdges.filter(e=>e.bearing)].map(e=>({id:e.key,a:{x:e.a.x*1000,y:e.a.y*1000},b:{x:e.b.x*1000,y:e.b.y*1000}}));
      const axes=[{a:{x:0,y:plan.house.h*500},b:{x:plan.house.w*1000,y:plan.house.h*500}},{a:{x:plan.house.w*500,y:0},b:{x:plan.house.w*500,y:plan.house.h*1000}}];
      const resolved=snapRoofEditorPoint(target,{items:source,walls,axes,excluded,tolerance:Math.min(200,Math.max(10,14/layout.scale*1000)),enabled:config.snap&&!event.altKey,grid:100});
      let point=moving?{x:raw.x+(resolved.point.x-target.x)/1000,y:raw.y+(resolved.point.y-target.y)/1000}:{x:resolved.point.x/1000,y:resolved.point.y/1000};
      if(current?.kind==='draw'&&current.start&&!event.altKey){const t=Math.min(.2,14/layout.scale),dx=Math.abs(point.x-current.start.x),dy=Math.abs(point.y-current.start.y);if(dx<t&&dy>t)point={...point,x:current.start.x};else if(dy<t&&dx>t)point={...point,y:current.start.y};}
      return {point,snap:resolved.snap?{...resolved.snap,kind:'point',displayPoint:{x:resolved.point.x/1000,y:resolved.point.y/1000}}:null};
    }
    const axes = collectSnapAxes(
      plan,
      current?.type === "room" ? current.id : null,
      current?.type === "platform" ? current.id : null,
      { partitionFaces: ['room', 'polygon', 'extension'].includes(tool) || current?.type === 'room' },
    );
    if(['railing','select'].includes(tool))for(const q of railingLayouts.flatMap(l=>[...(l.roofPosts||[]),...l.posts])){const point={x:q.a[0]/1000,y:q.a[1]/1000};axes.points.push(point);axes.xs.push(point.x);axes.ys.push(point.y);}
    if(['piles','binding'].includes(activeLayer)&&plan.foundationGrid?.enabled){const g=foundationGrid(plan);for(let i=0;i<=g.columns;i++)axes.xs.push(g.x+i*g.width/g.columns);for(let i=0;i<=g.rows;i++)axes.ys.push(g.y+i*g.height/g.rows);}
    for (const guide of temporaryGuides) {
      if (guide.axis === 'x') axes.xs.push(guide.target);
      else axes.ys.push(guide.target);
    }
    if (["polygon", "houseContour", "existingContour", "attachedContour"].includes(tool) && polygonDraft.length) {
      polygonDraft.forEach((point) => {
        axes.xs.push(point.x);
        axes.ys.push(point.y);
        axes.points.push(point);
      });
    }
    if (current?.kind === "draw" && current.start) {
      axes.xs.push(current.start.x);
      axes.ys.push(current.start.y);
    }
    if (current?.kind === "endpoint") {
      const key =
        current.type === "wall"
          ? "walls"
          : current.type === "dimension"
            ? "dimensions"
            : current.type === "bindingLine"
              ? "bindingLines"
              : "pileRows";
      const item = (plan[key] || []).find(
        (candidate) => candidate.id === current.id,
      );
      const other =
        current.index === 0
          ? { x: item?.x2, y: item?.y2 }
          : { x: item?.x1, y: item?.y1 };
      if (Number.isFinite(other.x) && Number.isFinite(other.y)) {
        axes.xs.push(other.x);
        axes.ys.push(other.y);
        axes.points.push(other);
      }
    }
    for(const q of [...(visibleLayers.roof?roofAxes.flatMap(l=>[l.a,l.b]):[]),...(visibleLayers.roof?roofSupportGroups.flatMap(g=>[g.a,g.b]):[]),...(visibleLayers.piles?foundation.points||[]:[])].filter(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.y))){axes.points.push(q);axes.xs.push(q.x);axes.ys.push(q.y);}
    const matrix = svgRef.current?.getScreenCTM?.();
    const screenScale = matrix ? Math.hypot(matrix.a, matrix.b) : 1;
    const resolved=snapPointDetails(raw, axes, planSnapTolerances(layout.scale, screenScale, event.pointerType === 'touch'));
    if(current?.type==='wall'&&['draw','endpoint'].includes(current.kind)){
      const item=(plan.walls||[]).find(w=>w.id===current.id);
      const anchor=current.kind==='draw'?current.start:current.index===0?{x:item?.x2,y:item?.y2}:{x:item?.x1,y:item?.y1};
      if(anchor){const point=limitDiagonalPartition(anchor,resolved.point);if(point.x!==resolved.point.x||point.y!==resolved.point.y)return {point,snap:null};}
    }
    return resolved;
  };
  const toPlan = (event) => resolvePlanPoint(event).point;
  const begin = (event, value) => {
    event.preventDefault();
    event.stopPropagation();
    window.getSelection?.()?.removeAllRanges();
    svgRef.current.setPointerCapture?.(event.pointerId);
    setGesture({
      ...value,
      pointerId: event.pointerId,
      clientStart: {x:event.clientX,y:event.clientY},
      start: value.pilePointer?.origin??(value.type==='roofSupport'?rawPlanPoint(event):toPlan(event)),
      end: value.pilePointer?.origin??(value.type==='roofSupport'?rawPlanPoint(event):toPlan(event)),
    });
  };
  const deleteObject = (type, id) =>
    type==='roofAxis'?onDeleteRoofAxis?.(id):type==='roofSupport'?onDeleteRoofSupport?.(id):commitPlan((next) => {
      if(type==='room'&&next.layoutMode==='walls'){
        window.alert('В режиме построения стенами комната определяется стенами. Для объединения комнат выберите и удалите разделяющую стену.');
        return;
      }
      if(type==='railing'){removeRailing(next,id);return;}
      if (type === "derivedPile") {
        const [x, y] = id.split(":").map(Number);
        next.excludedPiles = [...(next.excludedPiles || []), { x, y }];
        return;
      }
      if (type === "houseContour" || type === "outerDimensions") return;
      if (type === "roomLabel") {
        const room = (next.rooms || []).find(item => item.id === id);
        if (room) { delete room.labelX; delete room.labelY; }
        return;
      }
      const key =
        type === "room"
          ? "rooms"
          : type === "platform"
            ? "platforms"
            : type === "opening"
              ? "openings"
              : type === "wall"
                ? "walls"
                : type === "dimension"
                  ? "dimensions"
                  : type === "pileRow"
                    ? "pileRows"
                    : type === "bindingLine"
                      ? "bindingLines"
                      : type === "gap"
                      ? "wallGaps"
                      : type === "annotation"
                        ? "annotations"
                        : "piles";
      next[key] = (next[key] || []).filter((item) => item.id !== id);
    });
  const objectDown = (event, type, id, extra = {}) => {
    if(pinchConsumedRef.current)return;
    if(!canEditPlanObject(activeLayer,type)&&!(activeLayer==='frame'&&type==='roofSupport'&&roofSupportGroups.some(g=>g.id===id&&g.members.some(m=>m.editorLayer==='frame'))))return;
    if(event.button!==0)return;
    if (type === "floorOpening") {
      if (tool === "delete") {
        event.stopPropagation();
        commitFloorOpening?.({ id, x: 0, y: 0, width: 0, length: 0 });
        setSelected(null);
        return;
      }
      if (tool !== "select") return;
      event.stopPropagation();
      const part = extra.kind === 'stairLabel' ? 'label' : 'body';
      if (!isSamePlanSelection(selected, type, id, part)) {
        selectExisting({ type, id, part });
        return;
      }
      begin(event, { kind: extra.kind||"move", type: "floorOpening", id });
      return;
    }
    if (tool === "delete") {
      event.stopPropagation();
      deleteObject(type, id);
      setSelected(null);
      return;
    }
    if(tool==='select'&&['roofAxis','roofSupport'].includes(type)){
      event.stopPropagation();
      document.activeElement?.blur?.();
      if(activeLayer==='frame')onSelectFrame?.(null);
      const previous=selected?.type===type?selected.ids||[selected.id]:[];
      if(type==='roofSupport'&&(event.ctrlKey||event.metaKey)){
        const ids=previous.includes(id)?previous.filter(key=>key!==id):[...previous,id];
        selectExisting(ids.length?{type,id:ids.at(-1),ids}:null);return;
      }
      const ids=type==='roofSupport'&&previous.includes(id)?previous:[id];
      selectExisting({type,id,ids});begin(event,{kind:extra.kind||'move',type,id,ids,index:extra.index});return;
    }
    if (tool !== "select") return;
    if(activeLayer==='piles'&&['pile','derivedPile','pileRow'].includes(type)&&!extra.index&&extra.kind!=='endpoint'){
      if(event.shiftKey&&onDistribute&&['pile','derivedPile','pileRow'].includes(selected?.type)&&
          (type==='pileRow')===(selected.type==='pileRow')){
        event.stopPropagation();
        onDistribute([selected,{type,id}]);
        return;
      }
      selectExisting({type,id});
      const start=rawPlanPoint(event),origin=selectedSupport(plan,{type,id})||start;
      begin(event,{kind:extra.kind||'move',type,id,pileSettings,pilePointer:{origin,start,points:foundation.points}});
      return;
    }
    if(type==='room'&&plan.layoutMode==='walls'){
      event.stopPropagation();selectExisting({type,id});return;
    }
    if (event.pointerType === "touch") {
      event.stopPropagation();
      if (isSamePlanSelection(selected, type, id)) {
        begin(event, {
          kind: extra.kind || "move",
          type,
          id,
          index: extra.index,
          rowId: extra.rowId,pileSettings,
        });
        return;
      }
      pendingTouchSelectionRef.current = {
        type,
        id,
        pointerId: event.pointerId,
      };
      return;
    }
    if (!isSamePlanSelection(selected, type, id)) {
      event.stopPropagation();
      selectExisting({ type, id });
      return;
    }
    selectExisting({ type, id });
    begin(event, { kind: extra.kind || "move", type, id, index: extra.index, rowId: extra.rowId,pileSettings,snapTolerance:Math.max(.03,Math.min(.2,12/layout.scale)) });
  };
  const addAt = (point, type) => {
    if (type === "pile") {
      const id = uid("pile");
      commitPlan((next) => next.piles.push({ id, ...point, source: "manual" }));
      selectCreated({ type: "pile", id });
      return;
    }
    const segment = nearestSegment(point, allOpeningSegments(plan,{includeDiagonal:type==='door'}));
    if (!segment) return;
    const id = uid(type);
    const common = {
      id,
      orientation: segment.axis,
      outer: segment.outer,
      wallRef: segment.ref || '',
      x: segment.axis === 'd' ? point.x : segment.axis === "v" ? segment.fixed : segment.projected,
      y: segment.axis === 'd' ? point.y : segment.axis === "v" ? segment.projected : segment.fixed,
    };
    if (type === "gap") {
      const width=Math.min(1,segment.end-segment.start);
      const center=Math.max(segment.start+width/2,Math.min(segment.end-width/2,segment.projected));
      commitPlan((next) => next.wallGaps.push({ ...common, width, x:segment.axis==='v'?segment.fixed:center,y:segment.axis==='v'?center:segment.fixed }));
      selectCreated({ type: "gap", id });
    } else {
      const isGarage = type === "garage";
      const openingType = isGarage ? "door" : type==='repeatWindow'?'window':type;
      const draft = {
        ...common,
        type: openingType,
        width: type === "window" ? 1.2 : isGarage ? 2.5 : 0.86,
        height: type === "window" ? 1.2 : isGarage ? 2.2 : 2.05,
        doorType: isGarage ? "garage" : segment.outer ? "entrance" : "interior",
        ...(type === "window" ? { windowType: "standard" } : {}),
        ...(isGarage ? newGate() : {}),
        ...(openingType === "door" && !isGarage && segment.outer ? { entranceDoorType: "standard" } : {}),
        hinge: "right",
        swing: segment.outer ? "out" : "in",
      };
      let candidate=draft;
      if(type==='repeatWindow'){try{candidate=repeatedWindowOpening(frameProject,plan,common);}catch(error){onFrameMessage?.(error.message);return;}}
      const opening = projectOpeningToWall(candidate, point, plan, { lockDoorType: isGarage, endInset: (Number(plan.wallThickness)||.174)+(Number(minPanelWidthMm)||250)/1000 });
      commitPlan((next,project) => type==='repeatWindow'?addRepeatedWindow(project,next,opening):addPlanOpening(project,next,opening));
      selectCreated({ type: "opening", id });
    }
  };
  const deskTolerance = event => {
    const ctm=cameraRef.current?.getScreenCTM?.();
    const px=ctm?Math.hypot(ctm.a,ctm.b):1;
    return (event.pointerType==='touch'?22:13)/(px*layout.scale);
  };
  const pointerDownCapture = (event) => {
    const sizeKey=event.target.closest?.('[data-size]')?.dataset.size;
    if(sizeKey&&tool==='select'&&onSize){event.stopPropagation();event.preventDefault();onSize(sizeKey);return;}
    if(onShiftPartition&&event.shiftKey&&event.button===0&&tool==='select'&&activeLayer==='plan'){
      event.stopPropagation();event.preventDefault();onShiftPartition(rawPlanPoint(event));return;
    }
    if(event.target.closest?.('.pile-dimensions,.pile-distance-dialog'))return;
    // The framing overlay owns its own selection/drag gesture. Do not leave
    // its captured touch pointers in the room editor's pinch state.
    if(event.target.closest?.('.structural-plan-layer')&&event.pointerType!=='touch')return;
    if (middlePanEnabled && event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
      svgRef.current?.setPointerCapture?.(event.pointerId);
      panGestureRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        start: { ...(viewportPan || { x: 0, y: 0 }) },
        moved: true,
      };
      setIsViewportPanning(true);
      return;
    }
    if(event.pointerType==='touch')svgRef.current?.setPointerCapture?.(event.pointerId);
    activePointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (activePointersRef.current.size === 2) {
      desk?.cancel();
      pinchRef.current = beginPlanPinch([...activePointersRef.current.values()],viewportZoom ?? plan.zoom ?? 100,viewportPan,svgRef.current?.getScreenCTM?.(),view,viewportRotation);
      pendingTapRef.current=null;panGestureRef.current=null;
      pinchConsumedRef.current = true;
      pendingTouchSelectionRef.current = null;
      setGesture(null);
      setHoverSnap(null);
      svgRef.current?.dispatchEvent(new Event('eft:plan-pinch'));
      event.preventDefault();event.stopPropagation();
    }else if(event.button===0&&onShiftPartition&&event.target.closest?.('[data-open-partition]')){
      event.stopPropagation();event.preventDefault();
      svgRef.current?.setPointerCapture?.(event.pointerId);
      pendingTapRef.current={clientX:event.clientX,clientY:event.clientY,pointerId:event.pointerId,partitionPoint:rawPlanPoint(event)};
    }else if(desk&&event.button===0){
      event.preventDefault();event.stopPropagation();
      if(pinchConsumedRef.current)return;
      svgRef.current?.setPointerCapture?.(event.pointerId);
      if(!desk.down(event,rawPlanPoint(event),deskTolerance(event))){
        panGestureRef.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,start:{...viewportPan},moved:false};
      }
    }
  };
  const finishPointer = (event) => {
    activePointersRef.current.delete(event.pointerId);
    if (activePointersRef.current.size < 2) pinchRef.current = null;
    if (activePointersRef.current.size === 0) pinchConsumedRef.current = false;
  };
  const canvasDown = (event) => {
    if (event.button !== 0 || pinchConsumedRef.current) return;
    if(event.pointerType==='touch'&&!event.releasedTap&&['polygon','houseContour','existingContour','attachedContour','window','door','garage','gap','pile','dimension','annotation','roofPost'].includes(tool)){
      pendingTapRef.current={clientX:event.clientX,clientY:event.clientY,pointerId:event.pointerId,button:0};return;
    }
    const rawPoint = rawPlanPoint(event);
    const point = toPlan(event);
    if (tool === 'guide') {
      const wall = guideFromOuterWall(plan, rawPoint, Math.max(0.15, 18 / layout.scale));
      if (wall) begin(event, { kind: 'temporaryGuide', type: 'guide', guideBase: wall });
      return;
    }
    if(tool==='bearingWall')return;
    if(tool==='roofPost'){onDrawRoofPost?.(point);return;}
    if (tool === "select"||tool==='roofPan') {
      if(tool==='select')setSelected(null);
      if(tool==='select')onSelected?.(null);
      panGestureRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        start: { ...(viewportPan || { x: 0, y: 0 }) },
        moved: false,
      };
      return;
    }
    if (["polygon", "houseContour", "existingContour", "attachedContour"].includes(tool)) {
      if (tool!=="attachedContour" && shouldClosePolygon(polygonDraft, point)) {
        finishPolygon();
        return;
      }
      setPolygonDraft((current) => [...current, point]);
      return;
    }
    if (
      tool === "window" || tool === "repeatWindow" ||
      tool === "door" ||
      tool === "garage" ||
      tool === "gap"
    ) {
      addAt(rawPoint, tool);
      return;
    }
    if (tool === "pile") {
      addAt(point, tool);
      return;
    }
    if (tool === "dimension") {
      if (!dimensionStart) {
        setDimensionStart(point);
        setDimensionHover(point);
        return;
      }
      const distance = Math.hypot(
        point.x - dimensionStart.x,
        point.y - dimensionStart.y,
      );
      if (distance >= 0.03) {
        const id = uid("dimension");
        commitPlan((next) => {
          const horizontal = Math.abs(point.x - dimensionStart.x) >= Math.abs(point.y - dimensionStart.y);
          const sameSideCount = (next.dimensions || []).filter(item => {
            const itemHorizontal = Math.abs(item.x2 - item.x1) >= Math.abs(item.y2 - item.y1);
            if (itemHorizontal !== horizontal) return false;
            return horizontal ? ((item.y1 < 0) === (dimensionStart.y < next.house.h / 2)) : ((item.x1 < 0) === (dimensionStart.x < next.house.w / 2));
          }).length;
          next.dimensions.push(dimensionOutsideHouse({
            id,
            x1: dimensionStart.x,
            y1: dimensionStart.y,
            x2: point.x,
            y2: point.y,
            fontSize: 16,
          }, next.house, 0.8 + sameSideCount * 0.35));
        });
        selectCreated({ type: "dimension", id });
      }
      setDimensionStart(null);
      setDimensionHover(null);
      return;
    }
    if (tool === "annotation") {
      const id = uid("annotation");
      commitPlan(next => {
        next.annotations ||= [];
        next.annotations.push({ id, text: "Примечание", x: point.x, y: point.y, targetX: point.x + 1, targetY: point.y, fontSize: 18, showArrow: true });
      });
      selectCreated({ type: "annotation", id });
      return;
    }
    if (DRAW_TOOLS.has(tool)) begin(event, { kind: "draw", type: tool });
  };
  const pointerMove = (event) => {
    if (activePointersRef.current.has(event.pointerId))
      activePointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
    if (pinchRef.current && activePointersRef.current.size >= 2) {
      const camera=movePlanPinch(pinchRef.current,[...activePointersRef.current.values()]);
      onViewportZoom?.(camera.zoom);onViewportPan?.(camera.pan);onViewportRotation?.(camera.rotation);
      event.preventDefault();
      return;
    }
    if (
      panGestureRef.current &&
      panGestureRef.current.pointerId === event.pointerId &&
      !gestureRef.current
    ) {
      const dx = event.clientX - panGestureRef.current.x;
      const dy = event.clientY - panGestureRef.current.y;
      if (Math.hypot(dx, dy) > 4) panGestureRef.current.moved = true;
      if (panGestureRef.current.moved)
        onViewportPan?.(svgPan(panGestureRef.current.start,dx,dy,cameraRef.current?.getScreenCTM?.()||svgRef.current?.getScreenCTM?.()));
      event.preventDefault();
      return;
    }
    if(desk)return;
    const resolved = resolvePlanPoint(event);
    if (dimensionStart && tool === "dimension")
      setDimensionHover(resolved.point);
    setHoverSnap(resolved);
    if (!gestureRef.current || event.pointerId !== gestureRef.current.pointerId)
      return;
    setGesture((current) => ({ ...current, altKey:event.altKey, end: current.kind === 'temporaryGuide' ? rawPlanPoint(event) : resolved.point }));
  };
  const pointerUp = (event) => {
    const tap=pendingTapRef.current;
    if(tap?.pointerId===event.pointerId){
      pendingTapRef.current=null;
      if(tap.partitionPoint){
        finishPointer(event);
        onShiftPartition?.(tap.partitionPoint);
        return;
      }
      if(!pinchConsumedRef.current&&Math.hypot(event.clientX-tap.clientX,event.clientY-tap.clientY)<8)canvasDown({...tap,pointerType:'touch',releasedTap:true,preventDefault(){},stopPropagation(){}});
      finishPointer(event);return;
    }
    if (panGestureRef.current?.pointerId === event.pointerId) {
      panGestureRef.current = null;
      setIsViewportPanning(false);
      svgRef.current?.releasePointerCapture?.(event.pointerId);
    }
    if (pinchRef.current || pinchConsumedRef.current) {
      pendingTouchSelectionRef.current = null;
      finishPointer(event);
      return;
    }
    if (
      !gestureRef.current &&
      pendingTouchSelectionRef.current?.pointerId === event.pointerId
    ) {
      const target = pendingTouchSelectionRef.current;
      pendingTouchSelectionRef.current = null;
      selectExisting({ type: target.type, id: target.id });
      finishPointer(event);
      return;
    }
    const current = gestureRef.current;
    if (!current || event.pointerId !== current.pointerId) {
      finishPointer(event);
      return;
    }
    const finalGesture = { ...current, altKey:event.altKey, end: toPlan(event) };
    if(current.kind!=='draw'&&!pointerDragged(current.clientStart,event)){
      svgRef.current?.releasePointerCapture?.(event.pointerId);
      setGesture(null);finishPointer(event);return;
    }
    if (current.kind === 'temporaryGuide') {
      const nextGuide = moveTemporaryGuide(current.guideBase, rawPlanPoint(event));
      if (Math.abs(nextGuide.target - nextGuide.origin) >= 0.1) {
        setTemporaryGuides((items) => current.guideId
          ? items.map((item) => item.id === current.guideId ? { ...nextGuide, id: item.id } : item)
          : [...items, { ...nextGuide, id: uid('guide') }]);
      } else if (current.guideId && tool === 'guide') {
        setTemporaryGuides((items) => items.filter((item) => item.id !== current.guideId));
      }
      svgRef.current?.releasePointerCapture?.(event.pointerId);
      setGesture(null);
      finishPointer(event);
      return;
    }
    if (current.kind === "draw") {
      const distance = Math.hypot(
        finalGesture.end.x - finalGesture.start.x,
        finalGesture.end.y - finalGesture.start.y,
      );
      if(['roofAxis','roofBeam','roofTruss','frameBeam'].includes(current.type)){if(distance>=.1)onDrawRoofAxis?.(finalGesture.start,finalGesture.end,current.type==='frameBeam'?'frameBeam':current.type==='roofTruss'?'bearingTruss':current.type==='roofBeam'?'beam':'purlin');
      }else if (["room", "extension", "terrace", "porch", "stairOpening"].includes(current.type)) {
        const points = rectanglePoints(finalGesture.start, finalGesture.end);
        const bounds = boundsOf(points);
        if (bounds.w >= 0.5 && bounds.h >= 0.5) {
          if (current.type === "stairOpening") {
            const id=uid('stair');
            commitFloorOpening?.(fitFloorOpening({
              id,
              ...stairPreset,
              direction:bounds.h>bounds.w?'down':'right',stepCount:12,
              x: bounds.x,
              y: bounds.y,
              width: bounds.w,
              length: bounds.h,
            }, plan.house));
            selectCreated({ type: "floorOpening", id });
            svgRef.current.releasePointerCapture?.(event.pointerId);
            setGesture(null);
            finishPointer(event);
            return;
          }
          const id = uid(current.type);
          commitPlan((next) => {
            if (["room", "extension"].includes(current.type))
              next.rooms.push(
                withRoomBounds({
                  id,
                  name: current.type === "extension" ? `Пристройка ${next.rooms.length + 1}` : `Комната ${next.rooms.length + 1}`,
                  points,
                  include: true,
                  bearing: false,
                  extension: current.type === "extension",
                  ceilingMode: "flat",
                }),
              );
            else
              next.platforms.push(
                normalizeTerracePlatform({
                  id,
                  kind: current.type,
                  ...bounds,
                  include: true,
                  steps: 3,
                  stairSide: "bottom",
                  stairDirection: "outward",
                  stairWidth: 1.2,
                  tread: 0.3,
                  riser: 0.18,
                }),
              );
          });
          selectCreated({
            type: ["room", "extension"].includes(current.type) ? "room" : "platform",
            id,
          });
        }
      } else if(current.type==='railing'&&distance>=.1){
        const reservedId=crypto.randomUUID(),preferred=selected?.type==='platform'?selected.id:undefined,selectedId=addRailing(structuredClone(plan),finalGesture.start,finalGesture.end,preferred,reservedId);if(selectedId)commitPlan(next=>{addRailing(next,finalGesture.start,finalGesture.end,preferred,reservedId);});
        if(selectedId)selectCreated({type:'railing',id:selectedId});else onFrameMessage?.('Начните ограждение на террасе, крыльце или рядом с их ступенями.');
      } else if (distance >= 0.3) {
        const id = uid(current.type);
        commitPlan((next) => {
          const line = {
            id,
            x1: finalGesture.start.x,
            y1: finalGesture.start.y,
            x2: finalGesture.end.x,
            y2: finalGesture.end.y,
          };
          if (current.type === "wall")
            next.walls.push(lineWithProfile(line,wallDraft));
          if (current.type === "dimension") {
            next.dimensions.push(dimensionOutsideHouse(line, next.house));
          }
          if (current.type === "pileRow")
            next.pileRows.push({
              ...line,
              name: `Ряд ${next.pileRows.length + 1}`,
              count: Math.max(2, Math.ceil(distance / Math.max(.5,Number(pileSettings?.spacing)||2.5)) + 1),
              group: "house",
            });
          if (current.type === "bindingLine")
            next.bindingLines.push({
              ...line,
              name: `Обвязка ${next.bindingLines.length + 1}`,
              group: "house",
              include: true,
            });
        });
        if(current.type!=='wall'||!wallDraft?.continuous)selectCreated({ type: current.type, id });
      }
    } else if (current.type === "floorOpening") {
      if (finalGesture.end.x === finalGesture.start.x && finalGesture.end.y === finalGesture.start.y) {
        svgRef.current?.releasePointerCapture?.(event.pointerId);
        setGesture(null);
        finishPointer(event);
        return;
      }
      if(current.kind==='stairLabel'){
        const opening=floorOpenings.find(o=>o.id===current.id);
        if(opening)commitFloorOpening?.({...opening,labelX:roundCoord((opening.labelX??opening.x+opening.width/2)+finalGesture.end.x-finalGesture.start.x),labelY:roundCoord((opening.labelY??opening.y+opening.length/2)+finalGesture.end.y-finalGesture.start.y)});
      }else{
      commitFloorOpening?.(
        fitFloorOpening(
          {
            ...floorOpening,
            x: (Number(floorOpening?.x) || 0) + finalGesture.end.x - finalGesture.start.x,
            y: (Number(floorOpening?.y) || 0) + finalGesture.end.y - finalGesture.start.y,
          },
          plan.house,
        ),
      );
      }
    }else if(current.type==='roofAxis'){
      onMoveRoofAxis?.(current.id,finalGesture.end.x-current.start.x,finalGesture.end.y-current.start.y,current.kind==='roofEndpoint'?current.index:undefined);
    } else if(current.type==='roofSupport'){
      onMoveRoofSupport?.(current.ids||[current.id],roofGestureOperation(roofSupportGroups.flatMap(g=>g.members),finalGesture,roofEditor));
    } else {
      const next = previewPlan(plan, finalGesture);
      if (JSON.stringify(next) !== JSON.stringify(plan)) {
        if(current.type!=='wall'||!plan.walls.find(w=>w.id===current.id)?.bearing||window.confirm('Перемещается несущая перегородка. Проверьте опоры и связанные конструкции. Продолжить?'))
          commitPlan((target) => Object.assign(target, next));
        if(current.kind==='freePile'){const id=`moved-pile-${current.id}`;if(next.piles.some(p=>p.id===id))setSelected({type:'pile',id});}
        if(current.kind==='rowPile'){
          const row=(next.pileRows||[]).find(item=>item.id===current.rowId),moved=row&&pileRowPoints(row)[current.index];
          if(moved)setSelected({type:'derivedPile',id:`${roundCoord(moved.x)}:${roundCoord(moved.y)}`});
        }
      }
    }
    svgRef.current.releasePointerCapture?.(event.pointerId);
    setGesture(null);
    finishPointer(event);
  };

  const houseContour = houseContourPoints(shownPlan);
  const houseDefined = shownPlan.house?.contourDefined !== false;
  const existingContour=shownPlan.existingBuilding?.points||[];
  const existingBounds=existingContour.length>=3?boundsOf(existingContour):null;
  const houseBounds = boundsOf(houseContour);
  const topLeft = p(houseBounds.x, houseBounds.y);
  const bottomRight = p(houseBounds.x2, houseBounds.y2);
  const roofShape = ["flat", "hip"].includes(roof?.shape)
    ? roof.shape
    : "gable";
  const roofVertical = houseBounds.h >= houseBounds.w;
  const eaveOverhang = Math.max(0, Number(roof?.eaveOverhang) || 0);
  const gableOverhang = Math.max(0, Number(roof?.gableOverhang) || 0);
  const roofXOverhang =
    roofShape === "gable"
      ? roofVertical
        ? eaveOverhang
        : gableOverhang
      : eaveOverhang;
  const roofYOverhang =
    roofShape === "gable"
      ? roofVertical
        ? gableOverhang
        : eaveOverhang
      : eaveOverhang;
  const footprint = visibleLayers.roof
    ? {
        minX: Math.min(layout.sides.bounds.minX, houseBounds.x - roofXOverhang),
        minY: Math.min(layout.sides.bounds.minY, houseBounds.y - roofYOverhang),
        maxX: Math.max(
          layout.sides.bounds.maxX,
          houseBounds.x2 + roofXOverhang,
        ),
        maxY: Math.max(
          layout.sides.bounds.maxY,
          houseBounds.y2 + roofYOverhang,
        ),
      }
    : layout.sides.bounds;
  const dimensionOffset = shownPlan.outerDimensionOffset || { x: 0, y: 0 };
  // Keep the outside dimension and its label inside the compact editor's margin.
  const dimensionGap = desk ? Math.min(46, 28 * warningScale) : 46;
  const dimensionLabelGap = desk ? Math.min(15, 8 * warningScale) : 15;
  const horizontalY =
    (layout.sides.horizontal === "top"
      ? p(0, footprint.minY).y - dimensionGap
      : p(0, footprint.maxY).y + dimensionGap) +
    (dimensionOffset.y || 0) * layout.scale;
  const verticalX =
    (layout.sides.vertical === "left"
      ? p(footprint.minX, 0).x - dimensionGap
      : p(footprint.maxX, 0).x + dimensionGap) +
    (dimensionOffset.x || 0) * layout.scale;
  const line = (item) => ({ a: p(item.x1, item.y1), b: p(item.x2, item.y2) });
  const textScale = Math.max(0.85, Math.min(3.2, layout.scale / 55));
  const roomNameSize = 30 * textScale;
  const technicalTextSize = 10.5 * textScale;
  const dimensionTextSize = Math.max(11*warningScale,Math.min((desk?15:23)*warningScale,34.5*textScale));
  const selectedRoom =
    selected?.type === "room"
      ? (shownPlan.rooms || []).find((room) => room.id === selected.id)
      : null;
  const selectedRoomScreen = selectedRoom
    ? roomPoints(selectedRoom).map((point) => p(point.x, point.y))
    : [];
  const partitionWidth = Math.max(
    0,
    (Number(shownPlan.partitionThickness) || 0.1) * layout.scale,
  );
  const outerWallWidth = Math.max(
    0,
    (Number(shownPlan.wallThickness) || 0.174) * layout.scale,
  );
  const drawSegment = (segment, key) => {
    const [a, b] = lineEndpoints(segment);
    const q1 = p(a.x, a.y);
    const q2 = p(b.x, b.y);
    const localWidth=wallDepth(shownPlan,a,b)*layout.scale;
    return (
      <g key={key} className="wall-band">
        <line
          className="wall-band-base"
          x1={q1.x}
          y1={q1.y}
          x2={q2.x}
          y2={q2.y}
          style={{ strokeWidth: localWidth, strokeLinecap:'butt' }}
        />
        <line
          className="wall-band-hatch"
          x1={q1.x}
          y1={q1.y}
          x2={q2.x}
          y2={q2.y}
          style={{ strokeWidth: Math.max(0,localWidth - 2), strokeLinecap:'butt' }}
        />
        {onShiftPartition&&tool==='select'&&activeLayer==='plan'&&
          <line data-open-partition="" x1={q1.x} y1={q1.y} x2={q2.x} y2={q2.y} stroke="transparent"
            style={{pointerEvents:'stroke',strokeWidth:Math.max(localWidth,14*warningScale),cursor:'pointer'}}>
            <title>Выбрать перегородку на плане</title>
          </line>}
      </g>
    );
  };
  const renderCut = (item, className) => {
    const q = p(item.x, item.y);
    const size = item.width * layout.scale;
    if(item.orientation==='d')return <line className={className} {...openingLineGeometry(item,q,size)}/>;
    return item.orientation === "v" ? (
      <line
        className={className}
        x1={q.x}
        y1={q.y - size / 2}
        x2={q.x}
        y2={q.y + size / 2}
      />
    ) : (
      <line
        className={className}
        x1={q.x - size / 2}
        y1={q.y}
        x2={q.x + size / 2}
        y2={q.y}
      />
    );
  };
  const renderOpeningHit = (item) => {
    const q = p(item.x, item.y);
    const size = Math.max(28, item.width * layout.scale);
    if(item.orientation==='d')return <rect className="opening-hit" x={q.x-size/2} y={q.y-14} width={size} height="28" transform={`rotate(${Number(item.angle)||0} ${q.x} ${q.y})`}/>;
    return item.orientation === "v" ? (
      <rect
        className="opening-hit"
        x={q.x - 14}
        y={q.y - size / 2}
        width="28"
        height={size}
      />
    ) : (
      <rect
        className="opening-hit"
        x={q.x - size / 2}
        y={q.y - 14}
        width={size}
        height="28"
      />
    );
  };
  const hasManualPileAt = (point) =>
    (shownPlan.piles || []).some(
      (pile) => Math.hypot(pile.x - point.x, pile.y - point.y) <= 0.02,
    );
  const gapLayout=desk?.dimensions?.(svgRef.current,p,view,viewportRotation);
  return (<>
    <svg
      ref={svgRef}
      style={{'--wall-depth':outerWallWidth,'--partition-depth':partitionWidth}}
      data-active-layer={activeLayer}
      className={`plan-svg${activeLayer==="piles"||activeLayer==="binding"?" foundation-active":""}${visibleLayers.frame?" structural-plan-active":""} tool-${tool}${middlePanEnabled ? " viewport-pan-enabled" : ""}${isViewportPanning ? " is-viewport-panning" : ""}`}
      viewBox={`0 0 ${view.width} ${view.height}`}
      role="img"
      aria-label="Редактор плана дома"
      onPointerDownCapture={pointerDownCapture}
      onPointerDown={canvasDown}
      onPointerMoveCapture={event=>{if(pinchRef.current&&activePointersRef.current.size>=2){pointerMove(event);event.stopPropagation();}}}
      onPointerMove={event=>{if(!desk||!desk.track(event,rawPlanPoint(event),deskTolerance(event)))pointerMove(event)}}
      onPointerUpCapture={event=>{if(pinchConsumedRef.current){pointerUp(event);event.stopPropagation();}else if(event.target.closest?.('.structural-plan-layer'))finishPointer(event);}}
      onPointerUp={event=>{if(desk)desk.up(event,rawPlanPoint(event));pointerUp(event)}}
      onPointerLeave={event => {
        desk?.leave?.(event);
        if (!gestureRef.current) setHoverSnap(null);
      }}
      onPointerCancel={(event) => {
        desk?.cancel();
        panGestureRef.current = null;
        pendingTapRef.current=null;pendingTouchSelectionRef.current=null;
        setIsViewportPanning(false);
        finishPointer(event);
        setGesture(null);
      }}
    >
      <defs>
        <pattern
          id="planner-grid"
          patternTransform={`rotate(${viewportRotation} ${view.width/2} ${view.height/2})`}
          x={((layout.ox % layout.scale) + layout.scale) % layout.scale}
          y={((layout.oy % layout.scale) + layout.scale) % layout.scale}
          width={layout.scale}
          height={layout.scale}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${layout.scale} 0 H 0 V ${layout.scale}`}
            fill="none"
            stroke="#657067"
            strokeOpacity=".14"
            strokeWidth="1"
          />
        </pattern>
        <marker
          id="planner-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10Z" fill="currentColor" />
        </marker>
        <marker id="planner-note-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10Z" />
        </marker>
        <pattern
          id="planner-wall-texture"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="#f3f0e4" />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="8"
            stroke="#b9b4a5"
            strokeWidth="2"
            opacity=".62"
          />
        </pattern>
      </defs>
      <rect
        className="plan-grid-hit"
        width={view.width}
        height={view.height}
        fill="url(#planner-grid)"
      />
      <g ref={cameraRef} data-plan-camera="true" transform={`rotate(${viewportRotation} ${view.width/2} ${view.height/2})`}>
      {!houseDefined && !polygonDraft.length ? (
        <g className="blank-plan-prompt">
          <text x={view.width / 2} y={view.height / 2 - 12}>Чистый план</text>
          <text className="blank-plan-prompt-subtitle" x={view.width / 2} y={view.height / 2 + 18}>
            Ставьте точки внешнего контура с шагом 100 мм и замкните его
          </text>
        </g>
      ) : null}
      {existingBounds && (visibleLayers.plan || visibleLayers.roof) ? <g className="existing-building-reference" pointerEvents="none">
        <polygon points={existingContour.map(point=>{const q=p(point.x,point.y);return `${q.x},${q.y}`;}).join(' ')} fill="#cbd5e1" fillOpacity=".3" stroke="#64748b" strokeWidth="4" strokeDasharray="10 6" />
        <text x={p(existingBounds.x+existingBounds.w/2,existingBounds.y+existingBounds.h/2).x} y={p(existingBounds.x+existingBounds.w/2,existingBounds.y+existingBounds.h/2).y} fill="#475569" textAnchor="middle">Существующее здание · справочно</text>
      </g> : null}
      {visibleLayers.plan && balconies.map(b=>{
        const q=p(b.x,b.y),w=b.w*layout.scale,h=b.h*layout.scale;
        return <g key={b.id} pointerEvents="none" aria-label={b.name}>
          <rect className="platform-shape" x={q.x} y={q.y} width={w} height={h}/>
          {b.railing.runs.map(run=>{
            const a=p(run.a[0]/1000,run.a[1]/1000),z=p(run.b[0]/1000,run.b[1]/1000);
            return <line key={run.id} x1={a.x} y1={a.y} x2={z.x} y2={z.y} stroke="#277565" strokeWidth={3}/>;
          })}
          {b.posts.map(post=>{
            const s=p(post.a[0]/1000,post.a[1]/1000);
            return <rect key={post.id} x={s.x-4} y={s.y-4} width="8" height="8" fill="#277565"/>;
          })}
          <text className="platform-label" x={q.x+w/2} y={q.y+h/2} style={{fontSize:Math.min(23,w/4.5,h/3)}}>Балкон</text>
          <text className="platform-area" x={q.x+w/2} y={q.y+h/2+Math.min(24,h/4)} style={{fontSize:Math.min(20,w/5,h/4)}}>{formatNumber(b.w*b.h,2)} м²</text>
        </g>;
      })}
      {visibleLayers.plan || visibleLayers.roof || visibleLayers.piles || visibleLayers.binding
        ? (shownPlan.platforms || []).map((platform) => {
            const q = p(platform.x, platform.y);
            const smallSide=Math.min(platform.w,platform.h)*layout.scale;
            const rotateLabel=platform.h>platform.w*1.6;
            const font=Math.min((desk?13:17)*warningScale,Math.max(platform.w,platform.h)*layout.scale/5,smallSide*.48);
            const midX=q.x+platform.w*layout.scale/2,midY=q.y+platform.h*layout.scale/2;
            return (
              <g
                key={platform.id}
                className="planner-object"
                aria-label={platform.kind === 'porch' ? 'Крыльцо на плане' : 'Терраса на плане'}
                onPointerDown={(event) =>
                  objectDown(event, "platform", platform.id)
                }
              >
                <rect
                  className={`platform-shape ${selected?.id === platform.id ? "selected" : ""}`}
                  x={q.x}
                  y={q.y}
                  width={platform.w * layout.scale}
                  height={platform.h * layout.scale}
                />
                {shownPlan.showLabels!==false&&font>=9*warningScale&&<g transform={rotateLabel?'rotate(-90 '+midX+' '+midY+')':undefined}>
                <text className="platform-label" style={{fontSize:font}} x={midX} y={midY+(desk||smallSide<font*2.7 ? .32 : -.3)*font}>
                  {platform.kind === "porch" ? "Крыльцо" : "Терраса"}
                </text>
                {!desk&&smallSide>=font*2.7&&<text style={{fontSize:font*.85}}
                  className="platform-area"
                  x={q.x + (platform.w * layout.scale) / 2}
                  y={midY+font*.85}
                >
                  {formatNumber(platform.w * platform.h)} м²
                </text>}</g>}
                {!desk && terraceEnabled && (visibleLayers.plan || visibleLayers.roof) && platform.roof?.shape !== 'continuation' ? <PlatformRoofOverlay platform={platform} house={shownPlan.house} p={p} mainRoof={roof} /> : null}
                {visibleLayers.binding && platform.binding?.mode !== "none" ? (
                  <rect
                    className="binding-guide"
                    x={q.x}
                    y={q.y}
                    width={platform.w * layout.scale}
                    height={platform.h * layout.scale}
                  />
                ) : null}
              </g>
            );
          })
        : null}
      {houseDefined && (visibleLayers.plan || visibleLayers.roof) ? (
        <polygon
          className="house-fill"
          points={houseContour
            .map((point) => {
              const q = p(point.x, point.y);
              return `${q.x},${q.y}`;
            })
            .join(" ")}
        />
      ) : null}
      {houseDefined && visibleLayers.roof ? (
        <RoofPlanOverlay plan={shownPlan} roof={roof || {}} p={p} model={roofModel} />
      ) : null}
      {!desk&&terraceEnabled && (visibleLayers.plan || visibleLayers.roof) ? (shownPlan.platforms || []).filter(platform => platform.include !== false && platform.roof?.shape === 'continuation').map(platform =>
        <PlatformRoofOverlay key={`roof-${platform.id}`} platform={platform} house={shownPlan.house} p={p} mainRoof={roof} />
      ) : null}
      {visibleLayers.plan
        ? (shownPlan.rooms || []).map((room, roomIndex) => {
            const points = roomPoints(room);
            const screen = points.map((point) => p(point.x, point.y));
            const bounds = boundsOf(points);
            const center = p(bounds.x + bounds.w / 2, bounds.y + bounds.h / 2);
            let labelCenter = p(
              Number.isFinite(Number(room.labelX)) ? Number(room.labelX) : bounds.x + bounds.w / 2,
              Number.isFinite(Number(room.labelY)) ? Number(room.labelY) : bounds.y + bounds.h / 2,
            );
            const labelWidth = Math.max(1, bounds.w * layout.scale - 18);
            const labelHeight = Math.max(1, bounds.h * layout.scale - 18);
            const finished=showFaces&&shownPlan.layoutMode==='walls'&&shownPlan.walls.some(w=>w.faces)&&!gesture?finishedRoom(shownPlan,room):null;
            const clearArea = clearAreas.rooms[room.id]?.clearArea;
            const clearBounds = finished?.shape.length?boundsOf(finished.shape.flat(2).map(([x,y])=>({x,y}))):clearAreas.rooms[room.id]?.clearBounds;
            const dimensionsLabel = clearBounds ? `${formatNumber(clearBounds.w,2)} × ${formatNumber(clearBounds.h,2)} м` : 'Размеры уточнить';
            const areaLabel = finished ? formatNumber(finished.area,2)+' м²' : clearArea != null ? `${formatNumber(clearArea,2)} м²` : 'Площадь уточнить';
            const fittedNameSize = Math.min(roomNameSize, labelWidth / Math.max(1, String(room.name).length * 0.62, dimensionsLabel.length * .75 * .56, areaLabel.length * .62), labelHeight / 5);
            const decor=desk?.decor||furnishings;
            const furnished=decor?.length>0&&!room.labelFontSize;
            const compactLabel = !!desk||furnished||(!room.labelFontSize&&fittedNameSize<12*warningScale);
            const shortName=compactLabel&&labelWidth<room.name?.length*7*warningScale?
              ({'Гардеробная':'Гардероб','Техническое помещение':'Тех.','Постирочная':'Постир.','Санузел':'С/У','Мастер-спальня':'Спальня'}[room.name]||room.name):room.name;
            const roomLabelNameSize = (!desk&&Number(room.labelFontSize)) || (compactLabel
              ? Math.min((furnished?13:14)*warningScale,labelWidth/Math.max(1,String(shortName).length*.59),labelHeight*.75)
              : fittedNameSize);
            const fittedMetaSize = roomLabelNameSize * .75;
            const secondLight=room.ceilingMode==='open-rafter'&&compactLabel&&labelHeight>=3*roomLabelNameSize&&labelWidth>78*warningScale;
            const labelArea=furnished&&!secondLight&&labelHeight>3*roomLabelNameSize&&roomLabelNameSize>=9*warningScale;
            if(furnished&&room.labelX==null&&room.labelY==null){
              const pos=furnishedLabel(points,decor,{x:bounds.x+bounds.w/2,y:bounds.y+bounds.h/2},
                Math.max(String(shortName).length*.62,labelArea?4.75:0)*roomLabelNameSize/layout.scale,
                roomLabelNameSize*(secondLight||labelArea?2.35:1.1)/layout.scale);
              labelCenter=p(pos.x,pos.y);
            }
            const roomLabelHitWidth = Math.max(70, Math.min(labelWidth, String(room.name).length * roomLabelNameSize * .7));
            const roomLabelHitHeight = Math.max(54, roomLabelNameSize * (room.ceilingMode === "open-rafter" ? 4.8 : 3.8));
            const selectedNow =
              selected?.type === "room" && selected.id === room.id;
            return (
              <g
                key={room.id}
                className="planner-object"
                onPointerDown={(event) => objectDown(event, "room", room.id)}
              >
                <polygon
                  className={`room-fill room-tone-${roomIndex % 6} ${selectedNow ? "selected" : ""} ${issueRooms.has(room.id) ? "invalid" : ""} ${room.ceilingMode === "open-rafter" ? "open-rafter" : ""}`}
                  style={{'--room-tint':'hsl('+Math.round((roomIndex*137.508+42)%360)+' 49% 92% / .88)'}}
                  points={screen
                    .map((point) => `${point.x},${point.y}`)
                    .join(" ")}
                />
                {room.extension ? (
                  <>
                    <polygon className="outer-wall outer-wall-border extension-wall" points={screen.map((point) => `${point.x},${point.y}`).join(" ")} style={{ strokeWidth: outerWallWidth + 5 }} />
                    <polygon className="outer-wall outer-wall-texture extension-wall" points={screen.map((point) => `${point.x},${point.y}`).join(" ")} style={{ strokeWidth: outerWallWidth }} />
                  </>
                ) : null}
                {!gapLayout?.covers(labelCenter,String(shortName).length*roomLabelNameSize*.63,roomLabelNameSize*(secondLight?3:1.3))&&foreground(<><PlanLabelLeader label={{x:room.labelX??bounds.x+bounds.w/2,y:room.labelY??bounds.y+bounds.h/2}} ring={points} p={p}/>
                <g visibility={shownPlan.showLabels===false?"hidden":undefined} className={`room-label-object ${selected?.type === "roomLabel" && selected.id === room.id ? "selected" : ""}`} onPointerDown={(event) => objectDown(event, "roomLabel", room.id)}>
                  <rect className="room-label-hit" x={labelCenter.x - roomLabelHitWidth / 2} y={labelCenter.y - roomLabelHitHeight / 2} width={roomLabelHitWidth} height={roomLabelHitHeight} rx="7" />
                  {(!compactLabel||roomLabelNameSize>=9*warningScale)&&<text className="room-name" style={{ fontSize: roomLabelNameSize }} x={labelCenter.x} y={compactLabel?labelCenter.y+roomLabelNameSize*(secondLight||labelArea?-.22:.3):labelCenter.y - fittedMetaSize * 1.7}>{shortName}</text>}
                  {labelArea&&<text className="room-area" style={{fontSize:roomLabelNameSize*.9}} x={labelCenter.x} y={labelCenter.y+roomLabelNameSize*.92}>{areaLabel}</text>}
                  {secondLight&&<text className="room-ceiling-mode" style={{fontSize:11*warningScale}} x={labelCenter.x} y={labelCenter.y+13*warningScale}>Второй свет</text>}
                  {!compactLabel&&<>
                  <text className="room-dimensions" style={{ fontSize: fittedMetaSize }} x={labelCenter.x} y={labelCenter.y}>{dimensionsLabel}</text>
                  <text className="room-area" style={{ fontSize: roomLabelNameSize }} x={labelCenter.x} y={labelCenter.y + roomLabelNameSize * 1.15}>{areaLabel}</text>
                  {room.ceilingMode === "open-rafter" ? <text className="room-ceiling-mode" style={{ fontSize: fittedMetaSize }} x={labelCenter.x} y={labelCenter.y + roomLabelNameSize * 2}>Второй свет</text> : null}
                  </>}
                </g></>)}
                {selectedNow
                  ? screen.map((point, index) => (
                      <circle
                        key={index}
                        className="vertex-handle"
                        cx={point.x}
                        cy={point.y}
                        r="7"
                        onPointerDown={(event) =>
                          objectDown(event, "room", room.id, {
                            kind: "vertex",
                            index,
                          })
                        }
                      />
                    ))
                  : null}
              </g>
            );
          })
        : null}
      {visibleLayers.plan && furnishings?.length>0 && <FurnitureLayer p={p} items={furnishings}/>}
      {visibleLayers.plan && shownPlan.showLabels!==false ? (shownPlan.annotations || []).map(annotation => {
        const label = p(annotation.x, annotation.y);
        const target = p(annotation.targetX, annotation.targetY);
        const selectedNow = selected?.type === "annotation" && selected.id === annotation.id;
        return <g key={annotation.id} className={`planner-annotation planner-object ${selectedNow ? "selected" : ""}`} onPointerDown={event => objectDown(event, "annotation", annotation.id)}>
          {annotation.showArrow !== false ? <line x1={label.x} y1={label.y + 5} x2={target.x} y2={target.y} markerEnd="url(#planner-note-arrow)" /> : null}
          <text x={label.x} y={label.y} style={{ fontSize: Number(annotation.fontSize) || 18 }}>{annotation.text}</text>
          {selectedNow && annotation.showArrow !== false ? <circle className="annotation-target-handle" cx={target.x} cy={target.y} r="7" onPointerDown={event => objectDown(event, "annotation", annotation.id, { kind: "annotationTarget" })} /> : null}
        </g>;
      }) : null}
      {visibleLayers.plan ? floorOpenings.map(opening=>{
          const moved=gesture?.type==='floorOpening'&&gesture.id===opening.id,dx=moved?gesture.end.x-gesture.start.x:0,dy=moved?gesture.end.y-gesture.start.y:0;
          const shownFloorOpening=moved?(gesture.kind==='stairLabel'?{...opening,labelX:(opening.labelX??opening.x+opening.width/2)+dx,labelY:(opening.labelY??opening.y+opening.length/2)+dy}:fitFloorOpening({...opening,x:opening.x+dx,y:opening.y+dy},plan.house)):opening;
          const q = p(shownFloorOpening.x, shownFloorOpening.y);
          const width = shownFloorOpening.width * layout.scale;
          const height = shownFloorOpening.length * layout.scale;
          const selectedNow = selected?.type === "floorOpening"&&selected.id===opening.id;
          const steps = stairStepGeometry({ x: q.x, y: q.y, width, height }, shownFloorOpening.direction,shownFloorOpening.stepCount,shownFloorOpening.stairType);
          const ring=stairOpeningPolygon(shownFloorOpening),label={x:shownFloorOpening.labelX??shownFloorOpening.x+shownFloorOpening.width/2,y:shownFloorOpening.labelY??shownFloorOpening.y+shownFloorOpening.length/2},lp=p(label.x,label.y),font=Number(opening.labelFontSize)||18;
          return (
            <g
              key={opening.id}
              className={`planner-object stair-opening ${selectedNow ? "selected" : ""}`}
              aria-label="Лестничный проём между этажами"
            >
              <g onPointerDown={event=>objectDown(event,'floorOpening',opening.id)}><polygon className="stair-outline" points={ring.map(([x,y])=>{const z=p(x,y);return `${z.x},${z.y}`;}).join(' ')}/>
              {steps.outline?<polygon className="stair-flight-outline" points={steps.outline.map(v=>v.join(',')).join(' ')}/>:null}
              {[...steps.treads,...(steps.landings||[])].map((tread, index) => <line key={index} {...tread} />)}
              {steps.path?<polyline className="stair-direction-shaft" points={steps.path}/>:<line className="stair-direction-shaft" {...steps.arrow} />}
              <polygon className="stair-direction-head" points={steps.head} />
              </g>{foreground(<><PlanLabelLeader label={label} ring={ring} p={p}/>
              <g className="room-label-object stair-label-object" data-opening-id={opening.id} onPointerDown={event=>objectDown(event,'floorOpening',opening.id,{kind:'stairLabel'})}><rect className="room-label-hit" x={lp.x-90} y={lp.y-font*1.8} width="180" height={font*3.4}/>
              <text style={{fontSize:font}} x={lp.x} y={lp.y-font*.9}>
                {opening.name||'Лестничный проём'}
              </text>
              <text className="stair-opening-area" style={{fontSize:font*.75}} x={lp.x} y={lp.y}>
                {formatNumber(shownFloorOpening.width)} × {formatNumber(shownFloorOpening.length)} м
              </text>
              <text style={{fontSize:font}} x={lp.x} y={lp.y+font*1.15}>{formatNumber(floorOpeningSummary({floorOpenings:[shownFloorOpening]}).area)} м²</text></g></>)}
            </g>
          );
        }) : null}
      {houseDefined && (visibleLayers.plan || visibleLayers.roof) ? (
        <g
          className={`planner-object house-contour-object ${selected?.type === "houseContour" ? "selected" : ""}`}
          onPointerDown={(event) => objectDown(event, "houseContour", "house")}
        >
          <defs><clipPath id={wallClipId}><polygon points={houseContour.map(point=>{const q=p(point.x,point.y);return `${q.x},${q.y}`;}).join(' ')}/></clipPath></defs>
          <polygon
            className="outer-wall outer-wall-border"
            clipPath={`url(#${wallClipId})`}
            points={houseContour
              .map((point) => {
                const q = p(point.x, point.y);
                return `${q.x},${q.y}`;
              })
              .join(" ")}
            style={{
              strokeWidth: outerWallWidth * 2,
            }}
          />
          <polygon
            className="outer-wall outer-wall-texture"
            clipPath={`url(#${wallClipId})`}
            points={houseContour
              .map((point) => {
                const q = p(point.x, point.y);
                return `${q.x},${q.y}`;
              })
              .join(" ")}
            style={{
              strokeWidth: Math.max(0,outerWallWidth * 2 - 2),
            }}
          />
          {selected?.type === "houseContour" && !shownPlan.attachment
            ? houseContour.map((point, index) => {
                const q = p(point.x, point.y);
                return (
                  <circle
                    key={index}
                    className="vertex-handle contour-handle"
                    cx={q.x}
                    cy={q.y}
                    r="8"
                    onPointerDown={(event) =>
                      objectDown(event, "houseContour", "house", {
                        kind: "vertex",
                        index,
                      })
                    }
                  />
                );
              })
            : null}
        </g>
      ) : null}
      {(visibleLayers.plan || visibleLayers.roof) && shownPlan.attachment?.sharedEdges?.map((edge,index)=>{const a=p(edge.a.x,edge.a.y),b=p(edge.b.x,edge.b.y);return <line key={`existing-joint-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2563eb" strokeWidth="6" strokeDasharray="8 4" pointerEvents="none"><title>Существующая стена · в смету новой стены не входит</title></line>;})}
      {visibleLayers.plan
        ? unifiedWalls.map((segment, index) =>
            drawSegment(segment, `unified-${index}`),
          )
        : null}
      {houseDefined && visibleLayers.roof ? (
        <RoofPlanCaption plan={shownPlan} roof={roof || {}} p={p} model={roofModel} />
      ) : null}
      {selectedRoom ? (
        <g className="selected-room-overlay">
          <polygon
            className="selected-room-outline"
            points={selectedRoomScreen
              .map((point) => `${point.x},${point.y}`)
              .join(" ")}
          />
          {selectedRoomScreen.map((point, index) => (
            <circle
              key={index}
              className="vertex-handle selected-room-handle"
              cx={point.x}
              cy={point.y}
              r="7"
              onPointerDown={(event) =>
                objectDown(event, "room", selectedRoom.id, {
                  kind: "vertex",
                  index,
                })
              }
            />
          ))}
        </g>
      ) : null}
      {visibleLayers.plan
        ? (shownPlan.walls || []).map((wall) => {
            const actual=partitionRuns(shownPlan).find(([a,b])=>Math.abs((wall.x2-wall.x1)*((a.y+b.y)/2-wall.y1)-(wall.y2-wall.y1)*((a.x+b.x)/2-wall.x1))<.001&&((a.x+b.x)/2)>=Math.min(wall.x1,wall.x2)-.001&&((a.x+b.x)/2)<=Math.max(wall.x1,wall.x2)+.001&&((a.y+b.y)/2)>=Math.min(wall.y1,wall.y2)-.001&&((a.y+b.y)/2)<=Math.max(wall.y1,wall.y2)+.001);
            const q = actual?{a:p(actual[0].x,actual[0].y),b:p(actual[1].x,actual[1].y)}:line(wall);
            const localWidth=wallDepth(shownPlan,{x:wall.x1,y:wall.y1},{x:wall.x2,y:wall.y2})*layout.scale;
            const {ux,uy}=wallAxis(wall);
            const selectedNow =
              selected?.type === "wall" && selected.id === wall.id;
            return (
              <g
                key={wall.id}
                data-open-partition={onShiftPartition&&tool==='select'&&activeLayer==='plan'&&!selectedNow?'':undefined}
                className="planner-object wall-band"
                onPointerDown={(event) => objectDown(event, "wall", wall.id)}
              >
                <line
                  className={`wall-band-base standalone-wall ${selectedNow ? "selected" : ""}`}
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                  style={{ strokeWidth: localWidth, strokeLinecap:'butt', stroke:wall.bearing?'#267044':undefined }}
                />
                <line
                  className="wall-band-hatch"
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                  style={{ strokeWidth: Math.max(0,localWidth - 2), strokeLinecap:'butt',opacity:wall.bearing ? 0.35 : 1 }}
                />
                <line
                  className="wide-hit"
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                />
                {showFaces&&['left','right'].map((side,i)=>{
                  const width=faceDepth(wall.faces?.[side])*layout.scale/1000;
                  const d=(i?1:-1)*(localWidth+width)/2;
                  return width>0?<line key={side} x1={q.a.x-uy*d} y1={q.a.y+ux*d} x2={q.b.x-uy*d} y2={q.b.y+ux*d} stroke="#b48b51" strokeWidth={width} pointerEvents="none"/>:null;
                })}
                {selectedNow&&wallClearances(shownPlan,wall,showFaces).map((mm,i)=>{
                  if(!mm||mm<0)return null;
                  const d=(i?1:-1)*(localWidth/2+Math.max(28,mm*layout.scale/2000));
                  const x=(q.a.x+q.b.x)/2-uy*d,y=(q.a.y+q.b.y)/2+ux*d;
                  const label=(i?'Б':'А')+' · '+mm+' мм';
                  return <g key={i} transform={'translate('+x+' '+y+')'} role="button" aria-label={label} style={{cursor:'pointer'}}
                    onPointerDown={e=>e.stopPropagation()} onClick={e=>{
                      e.stopPropagation();
                      const value=Number(window.prompt('Расстояние до стены, мм',String(mm)));
                      if(!Number.isFinite(value)||value<=0||value===mm)return;
                      const delta=(i?-1:1)*(value-mm),other=wallClearances(plan,wall,showFaces)[1-i];
                      if(other!=null&&value-mm>=other)return window.alert('Недостаточно места в соседнем помещении.');
                      if(wall.bearing&&!window.confirm('Проверьте опирание балок и прогонов после перемещения. Продолжить?'))return;
                      commitPlan(next=>movePartition(next,wall.id,delta));
                    }}>
                    <rect x="-45" y="-13" width="90" height="26" rx="6" fill="white" stroke="#508143"/>
                    <text fontSize="12" fontWeight="bold" textAnchor="middle" fill="#204b2e" y="4">{label}</text>
                  </g>;
                })}
                {selectedNow
                  ? [q.a, q.b].map((point, index) => (
                      <circle
                        key={index}
                        className="endpoint-handle"
                        cx={point.x}
                        cy={point.y}
                        r="7"
                        onPointerDown={(event) =>
                          objectDown(event, "wall", wall.id, {
                            kind: "endpoint",
                            index,
                          })
                        }
                      />
                    ))
                  : null}
              </g>
            );
          })
        : null}

      {visibleLayers.plan
        ? (shownPlan.wallGaps || []).map((gap) => (
            <g
              key={gap.id}
              className="planner-object"
              onPointerDown={(event) => objectDown(event, "gap", gap.id)}
            >
              {renderCut(
                gap,
                `wall-gap ${selected?.id === gap.id ? "selected" : ""}`,
              )}
              {selected?.type==='gap'&&selected.id===gap.id?gapEndpoints(gap).map((point,index)=>{const q=p(point.x,point.y);return <circle key={index} className="endpoint-handle gap-endpoint" data-gap-endpoint={index} aria-label={`Край разрыва ${index+1}`} cx={q.x} cy={q.y} r="8" onPointerDown={event=>objectDown(event,'gap',gap.id,{kind:'gapEndpoint',index})}/>;}):null}
            </g>
          ))
        : null}
      {visibleLayers.plan
        ? (shownPlan.openings || []).map((opening) => {
            const q = p(opening.x, opening.y);
            const size = opening.width * layout.scale;
            const selectedNow =
              selected?.type === "opening" && selected.id === opening.id;
            const garage =
              opening.type === "door" && opening.doorType === "garage";
            return (
              <g
                key={opening.id}
                className={`planner-object ${selectedNow ? "selected-opening" : ""}`}
                style={{'--opening-depth':opening.outer ? outerWallWidth : partitionWidth}}
                onPointerDown={(event) =>
                  objectDown(event, "opening", opening.id)
                }
              >
                {renderCut(opening, "opening-cut")}
                {renderCut(
                  opening,
                  `opening ${opening.type}${garage ? " garage" : ""}`,
                )}
                {opening.type==='window'&&windowProducts.find(w=>w.openingId===opening.id)?(()=>{const product=windowProducts.find(w=>w.openingId===opening.id),depth=outerWallWidth,angle=Number.isFinite(Number(opening.angle))?Number(opening.angle):opening.orientation==='v'?90:0;return <g pointerEvents="none" transform={`translate(${q.x} ${q.y}) rotate(${angle})`}><svg x={-size/2} y={-depth/2} width={size} height={depth} viewBox={`0 0 ${product.widthMm||product.baseWidthMm} 150`} preserveAspectRatio="none"><WindowConstruction product={product} plan/></svg></g>;})():null}
                {garage ? (
                  <GarageGate
                    opening={opening}
                    q={q}
                    size={size}
                    plan={shownPlan}
                  />
                ) : opening.type === "door" ? (
                  <DoorLeaf
                    opening={opening}
                    q={q}
                    size={size}
                    plan={shownPlan}
                  />
                ) : null}
                {garage ? (
                  <text className="opening-tag" x={q.x} y={q.y - 10}>
                    ГВ
                  </text>
                ) : null}
              </g>
            );
          })
        : null}
      {['piles','binding'].includes(activeLayer)&&shownPlan.foundationGrid?.enabled&&(()=>{
        const g=foundationGrid(shownPlan);
        const guide=(x1,y1,x2,y2,key)=>{
          const a=p(x1,y1),b=p(x2,y2);
          return <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>;
        };
        return <g pointerEvents="none" stroke="#297fab" strokeWidth="1" strokeDasharray="5 4">
          {Array.from({length:g.columns+1},(_,i)=>{const x=g.x+g.width*i/g.columns;return guide(x,g.y-.4,x,g.y+g.height+.4,'x'+i);})}
          {Array.from({length:g.rows+1},(_,i)=>{const y=g.y+g.height*i/g.rows;return guide(g.x-.4,y,g.x+g.width+.4,y,'y'+i);})}
        </g>;
      })()}
      {visibleLayers.piles && shownPlan.showPiles !== false
        ? (shownPlan.pileRows || []).map((row) => {
            const q = line(row);
            const selectedNow = selected?.type === "pileRow" && selected.id === row.id;
            const rowAxis=selected?.type==='pileRow'&&fieldAxis(shownPlan,row);
            const sameAxis=rowAxis&&rowAxis===fieldAxis(shownPlan,shownPlan.pileRows.find(r=>r.id===selected.id));
            const spacing =
              Math.hypot(row.x2 - row.x1, row.y2 - row.y1) /
              Math.max(1, (row.count || 2) - 1);
            const alignment = pileRowAlignment(row);
            return (
              <g
                key={row.id}
                className="planner-object pile-row-object"
                onPointerDown={(event) => objectDown(event, "pileRow", row.id)}
              >
                <line
                  className={`pile-guide axis-${alignment.state} ${selectedNow || sameAxis ? "selected" : ""}`}
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                />
                <line
                  className="wide-hit"
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                />
                {activeLayer==="piles" && !showPileDistances && (selectedNow || Math.hypot(q.a.x-q.b.x,q.a.y-q.b.y)>86) && <text
                  className={`pile-spacing-text axis-${alignment.state}`}
                  style={{ fontSize: technicalTextSize }}
                  x={(q.a.x + q.b.x) / 2}
                  y={(q.a.y + q.b.y) / 2 - 9}
                >
                  шаг {formatNumber(spacing)} м
                </text>}
                {selectedNow
                  ? [q.a, q.b].map((point, index) => (
                      <rect
                        key={index}
                        className="endpoint-handle pile-row-endpoint"
                        x={point.x - 6}
                        y={point.y - 6}
                        width="12"
                        height="12"
                        rx="2"
                        transform={`rotate(45 ${point.x} ${point.y})`}
                        onPointerDown={(event) =>
                          objectDown(event, "pileRow", row.id, {
                            kind: "endpoint",
                            index,
                          })
                        }
                      />
                    ))
                  : null}
              </g>
            );
          })
        : null}
      {visibleLayers.binding && shownPlan.showBinding !== false
        ? [...(foundation.bindingLines || shownPlan.bindingLines || []),...(foundation.platformBindingLines||[])].map((binding) => {
            const q = line(binding);
            const selectedNow =
              selected?.type === "bindingLine" && selected.id === binding.id;
            const length = Math.hypot(
              binding.x2 - binding.x1,
              binding.y2 - binding.y1,
            );
            return (
              <g
                key={binding.id}
                className="planner-object binding-object" style={{pointerEvents:activeLayer==="binding"?"auto":"none"}}
                onPointerDown={(event) =>
                  (shownPlan.bindingLines||[]).some(l=>l.id===binding.id)?objectDown(event, "bindingLine", binding.id):(activeLayer==='binding'&&tool==='select'?(event.stopPropagation(),onMaterializeBinding?.(binding)):undefined)
                }
              >
                <line
                  className={`binding-guide-line ${selectedNow ? "selected" : ""}`}
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                />
                <line
                  className="wide-hit"
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                />
                {activeLayer==="binding" && (selectedNow || Math.hypot(q.a.x-q.b.x,q.a.y-q.b.y)>86) && <text
                  className="binding-length-text"
                  style={{ fontSize: technicalTextSize }}
                  x={(q.a.x + q.b.x) / 2}
                  y={(q.a.y + q.b.y) / 2 + 14}
                >
                  {formatNumber(length)} м
                </text>}
                {selectedNow
                  ? [q.a, q.b].map((point, index) => (
                      <circle
                        key={index}
                        className="endpoint-handle binding-endpoint"
                        cx={point.x}
                        cy={point.y}
                        r="7"
                        onPointerDown={(event) =>
                          objectDown(event, "bindingLine", binding.id, {
                            kind: "endpoint",
                            index,
                          })
                        }
                      />
                    ))
                  : null}
              </g>
            );
          })
        : null}
      {visibleLayers.plan && shownPlan.showDimensions !== false
        ? (shownPlan.dimensions || []).map((dimension) => {
            const q = line(dimension);
            const length = Math.hypot(
              dimension.x2 - dimension.x1,
              dimension.y2 - dimension.y1,
            );
            const selectedNow =
              selected?.type === "dimension" && selected.id === dimension.id;
            return (
              <g
                key={dimension.id}
                className="planner-object"
                onPointerDown={(event) =>
                  objectDown(event, "dimension", dimension.id)
                }
              >
                <line
                  className={`custom-dimension ${selectedNow ? "selected" : ""}`}
                  markerStart="url(#planner-arrow)"
                  markerEnd="url(#planner-arrow)"
                  x1={q.a.x}
                  y1={q.a.y}
                  x2={q.b.x}
                  y2={q.b.y}
                />
                <line
                  className="dimension-tick"
                  x1={q.a.x - 6}
                  y1={q.a.y - 6}
                  x2={q.a.x + 6}
                  y2={q.a.y + 6}
                />
                <line
                  className="dimension-tick"
                  x1={q.b.x - 6}
                  y1={q.b.y - 6}
                  x2={q.b.x + 6}
                  y2={q.b.y + 6}
                />
                <text
                  className="dimension-text"
                  style={{ fontSize: Number(dimension.fontSize) || dimensionTextSize }}
                  x={(q.a.x + q.b.x) / 2}
                  y={(q.a.y + q.b.y) / 2 - 8}
                >
                  {Math.round(length * 1000)} мм
                </text>
                {selectedNow
                  ? [q.a, q.b].map((point, index) => (
                      <circle
                        key={index}
                        className="endpoint-handle"
                        cx={point.x}
                        cy={point.y}
                        r="7"
                        onPointerDown={(event) =>
                          objectDown(event, "dimension", dimension.id, {
                            kind: "endpoint",
                            index,
                          })
                        }
                      />
                    ))
                  : null}
              </g>
            );
          })
        : null}
      {desk?.render(p,warningScale)}
      {workbench?.wall?.planStart&&workbench.wall.planEnd&&(()=>{
        const [a,b]=[workbench.wall.planStart,workbench.wall.planEnd].map(([x,y])=>p(x/1000,y/1000));
        return <line pointerEvents="none" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#219457" opacity=".72" strokeWidth={6*warningScale}/>;
      })()}
      {houseDefined && !showPileDistances && visibleLayers.plan && shownPlan.showDimensions !== false ? (
        <g
          className={`outer-dimensions ${selected?.type === "outerDimensions" ? "selected" : ""}`}
          style={{ fontSize: dimensionTextSize }}
          onPointerDown={(event) => {
            event.stopPropagation();
            selectExisting({ type: "outerDimensions", id: "outer" });
          }}
        >
          <line
            x1={topLeft.x}
            y1={horizontalY}
            x2={bottomRight.x}
            y2={horizontalY}
            markerStart="url(#planner-arrow)"
            markerEnd="url(#planner-arrow)"
          />
          <line
            className="extension-line"
            x1={topLeft.x}
            y1={topLeft.y}
            x2={topLeft.x}
            y2={horizontalY}
          />
          <line
            className="extension-line"
            x1={bottomRight.x}
            y1={topLeft.y}
            x2={bottomRight.x}
            y2={horizontalY}
          />
          <text data-size="w" style={onSize&&tool==='select'?{pointerEvents:'all',cursor:'pointer'}:undefined} x={(topLeft.x + bottomRight.x) / 2} y={horizontalY - Math.min(14, dimensionLabelGap)}>
            {Math.round(houseBounds.w * 1000).toLocaleString("ru-RU")} мм
          </text>
          <line
            x1={verticalX}
            y1={topLeft.y}
            x2={verticalX}
            y2={bottomRight.y}
            markerStart="url(#planner-arrow)"
            markerEnd="url(#planner-arrow)"
          />
          <line
            className="extension-line"
            x1={topLeft.x}
            y1={topLeft.y}
            x2={verticalX}
            y2={topLeft.y}
          />
          <line
            className="extension-line"
            x1={topLeft.x}
            y1={bottomRight.y}
            x2={verticalX}
            y2={bottomRight.y}
          />
          <text data-size="h" style={onSize&&tool==='select'?{pointerEvents:'all',cursor:'pointer'}:undefined}
            transform={`translate(${verticalX - dimensionLabelGap} ${(topLeft.y + bottomRight.y) / 2}) rotate(-90)`}
          >
            {Math.round(houseBounds.h * 1000).toLocaleString("ru-RU")} мм
          </text>
        </g>
      ) : null}
      {/* Keep the perimeter visible above the binding, below opening handles. */}
      {houseDefined && (visibleLayers.plan || visibleLayers.roof) ? (
        <polygon className={`house-outer-outline${selected?.type === "houseContour" ? " selected" : ""}`}
          pointerEvents="none"
          points={houseContour.map(point => { const q = p(point.x, point.y); return `${q.x},${q.y}`; }).join(" ")} />
      ) : null}
      {visibleLayers.plan
        ? (shownPlan.openings || []).map((opening) => (
            <g
              key={`opening-hit-${opening.id}`}
              className={`opening-hit-layer opening-hit-${opening.type}-${opening.doorType || "standard"}`}
              data-opening-id={opening.id}
              onPointerDown={(event) =>
                objectDown(event, "opening", opening.id)
              }
            >
              {renderOpeningHit(opening)}
            </g>
          ))
        : null}
      {visibleLayers.roof?<RoofSupportPlanLayer groups={roofSupportGroups.filter(g=>!g.members.some(m=>m.editorLayer==='frame'))} selected={selected} gesture={gesture} config={roofEditor} active={activeLayer==='roof'} p={p} objectDown={objectDown} scale={layout.scale}/>:null}
      {visibleLayers.roof?roofAxes.map(axis=>{
        const moving=gesture?.type==='roofAxis'&&gesture.id===axis.id,endpoint=moving&&gesture.kind==='roofEndpoint'?gesture.index:undefined;
        const preview=moving?editRoofLine(axis,gesture.end.x-gesture.start.x,gesture.end.y-gesture.start.y,endpoint):axis;
        const snap=snapRoofLineOffset(preview.offset,axis.span,roofAxes.filter(other=>other.id!==axis.id).map(other=>other.offset)),offset=moving&&endpoint===undefined?snap.offset:preview.offset;
        const a=p(axis.axis==='x'?preview.start:offset,axis.axis==='x'?offset:preview.start),b=p(axis.axis==='x'?preview.end:offset,axis.axis==='x'?offset:preview.end);

        return <g key={axis.id} data-roof-axis={axis.id} onPointerDown={event=>objectDown(event,'roofAxis',axis.id)}><title>{axis.name}: потяните линию или круг. Прилипание к середине и зеркальному положению.</title><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="24" pointerEvents="stroke"/><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#335dbe" strokeWidth="5" strokeDasharray="12 5" pointerEvents="none"/>{activeLayer==='roof'&&[a,b].map((q,index)=><circle key={index} role="button" aria-label={`Конец ${index+1} · ${axis.name}`} cx={q.x} cy={q.y} r="8" fill="white" stroke="#335dbe" strokeWidth="2" onPointerDown={e=>objectDown(e,'roofAxis',axis.id,{kind:'roofEndpoint',index})}/>)}<circle cx={(a.x+b.x)/2} cy={(a.y+b.y)/2} r="9" fill="#fff" stroke="#335dbe" strokeWidth="3"/><text x={(a.x+b.x)/2+14} y={(a.y+b.y)/2-12} fontSize="15" fill="#183c8e" stroke="#fff" strokeWidth="4" paintOrder="stroke" pointerEvents="none">{axis.name}{moving&&snap.hint?` · ${snap.hint}`:''}</text>{moving&&snap.hint?<line x1={p(axis.axis==='x'?0:axis.span/2,axis.axis==='x'?axis.span/2:0).x} y1={p(axis.axis==='x'?0:axis.span/2,axis.axis==='x'?axis.span/2:0).y} x2={p(axis.axis==='x'?axis.length:axis.span/2,axis.axis==='x'?axis.span/2:axis.length).x} y2={p(axis.axis==='x'?axis.length:axis.span/2,axis.axis==='x'?axis.span/2:axis.length).y} stroke="#db8d12" strokeWidth="2" strokeDasharray="6 4" pointerEvents="none"/>:null}</g>;
      }):null}
      {visibleLayers.plan?bearingEdges.filter(edge=>edge.profile||edge.partitionType==='sip').map(edge=>{const a=p(edge.a.x,edge.a.y),b=p(edge.b.x,edge.b.y),color=edge.partitionType==='sip'?'#1688a1':partitionProfileColor(edge.profile);return <g key={`profile-${edge.key}`} pointerEvents="none"><title>{edge.name} · {edge.partitionType==='sip'?`SIP ${edge.sipThickness||174} мм`:`доска ${partitionProfileLabel(edge.profile)}`}{edge.bearing?' · несущая':''}</title><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth="9"/><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="6"/>{edge.bearing?<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#173b2c" strokeWidth="2" strokeDasharray="7 5"/>:null}</g>;}):null}
      {tool==='bearingWall'?bearingEdges.map(edge=>{const a=p(edge.a.x,edge.a.y),b=p(edge.b.x,edge.b.y),chosen=bearingSelection.includes(edge.key),color=edge.partitionType==='sip'?'#1688a1':edge.profile?partitionProfileColor(edge.profile):edge.bearing?'#138447':'#5083b7';return <g key={edge.key} data-bearing-edge={edge.key} onPointerDown={event=>{event.preventDefault();event.stopPropagation();onPickBearing?.(edge.key);}}><title>{edge.name} · {edge.bearing?'несущая':'обычная'} · {edge.partitionType==='sip'?`SIP ${edge.sipThickness||174} мм`:edge.profile?`доска ${partitionProfileLabel(edge.profile)}`:'общая доска проекта'} · нажмите для выбора</title><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="24" pointerEvents="stroke"/>{chosen?<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f3b31b" strokeWidth="11" pointerEvents="none"/>:null}<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={chosen?6:4} strokeDasharray={edge.profile?undefined:'8 4'} pointerEvents="none"/></g>;}):null}
      {gesture?.kind === "draw"
        ? (() => {
            if(['roofAxis','roofBeam','roofTruss','frameBeam'].includes(gesture.type)){
              const a=p(gesture.start.x,gesture.start.y),b=p(gesture.end.x,gesture.end.y);
              const aligned=Math.abs(gesture.start.x-gesture.end.x)<.0001||Math.abs(gesture.start.y-gesture.end.y)<.0001;
              return <g pointerEvents="none"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={aligned?"#188345":"#335dbe"} strokeWidth="5"/><text x={(a.x+b.x)/2} y={(a.y+b.y)/2-15} fontSize="15" stroke="#fff" strokeWidth="4" fill="#173564" paintOrder="stroke">{Math.round(Math.hypot(gesture.end.x-gesture.start.x,gesture.end.y-gesture.start.y)*1000)} мм{aligned?" · Ровно 90°":""}</text></g>;
            }
            const a = p(gesture.start.x, gesture.start.y);
            const b = p(gesture.end.x, gesture.end.y);
            const alignment = pileRowAlignment({
              x1: gesture.start.x,
              y1: gesture.start.y,
              x2: gesture.end.x,
              y2: gesture.end.y,
            });
            return ["room", "terrace", "porch", "stairOpening"].includes(gesture.type) ? (
              <g>
                <rect
                  className={`draft-shape ${gesture.type === "stairOpening" ? "stair-opening-draft" : ""}`}
                  x={Math.min(a.x, b.x)}
                  y={Math.min(a.y, b.y)}
                  width={Math.abs(b.x - a.x)}
                  height={Math.abs(b.y - a.y)}
                />
                {["room", "stairOpening", "terrace", "porch"].includes(gesture.type) ? (
                  <DraftRoomDimensions
                    start={gesture.start}
                    end={gesture.end}
                    p={p}
                  />
                ) : null}
              </g>
            ) : (
              <line
                className={`draft-line guide-${alignment.state === "aligned" ? "aligned" : "off-axis"}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
              />
            );
          })()
        : null}
      {polygonDraft.length ? (
        <g className={tool === "houseContour" ? "house-draft" : ""}>
          <polyline
            className="polygon-draft"
            points={polygonDraft
              .map((point) => {
                const q = p(point.x, point.y);
                return `${q.x},${q.y}`;
              })
              .join(" ")}
          />
          {polygonDraft.map((point, index) => {
            const q = p(point.x, point.y);
            return (
              <circle
                key={index}
                className="polygon-point"
                cx={q.x}
                cy={q.y}
                r="5"
              />
            );
          })}
        </g>
      ) : null}
      {temporaryGuides.map((guide) => <TemporaryGuide view={view} key={guide.id} guide={gesture?.kind === 'temporaryGuide' && gesture.guideId === guide.id ? moveTemporaryGuide(guide, gesture.end) : guide} p={p} selected={selectedGuideId===guide.id} active={tool === 'guide'} onPointerDown={(event, move = false) => { event.stopPropagation();if(event.button!==0)return;setSelectedGuideId(guide.id);begin(event, event.altKey||move ? { kind: 'temporaryGuide', type: 'guide', guideBase: guide, guideId: guide.id } : { kind: 'temporaryGuide', type: 'guide', guideBase: guideFromGuide(guide, rawPlanPoint(event)) }); }} />)}
      {gesture?.kind === 'temporaryGuide' && !gesture.guideId ? <TemporaryGuide guide={moveTemporaryGuide(gesture.guideBase, gesture.end)} p={p} active={false} /> : null}
      {temporaryGuides.length ? <g className="temporary-guide-clear" role="button" aria-label="Очистить временные направляющие" tabIndex="0" onPointerDown={(event) => { event.stopPropagation(); setTemporaryGuides([]); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setTemporaryGuides([]); } }}><rect x={view.width - 183} y="55" width="171" height="31" rx="7" /><text x={view.width - 98} y="76">Очистить направляющие</text></g> : null}
      {["polygon", "houseContour", "existingContour", "attachedContour"].includes(tool) ? (
        <DraftPolygonEdge
          house={tool === "houseContour"}
          points={polygonDraft}
          hoverPoint={hoverSnap?.point}
          p={p}
        />
      ) : null}
      {hoverSnap?.snap && (DRAW_TOOLS.has(tool) || ["polygon", "houseContour", "existingContour", "attachedContour"].includes(tool)) ? (() => {
        const q = p(hoverSnap.point.x, hoverSnap.point.y);
        return <g className="draft-alignment-guides" aria-label="Направляющие выравнивания">
          {hoverSnap.snap.matchedX ? <line x1={q.x} y1="0" x2={q.x} y2={view.height} /> : null}
          {hoverSnap.snap.matchedY ? <line x1="0" y1={q.y} x2={view.width} y2={q.y} /> : null}
        </g>;
      })() : null}
      {hoverSnap?.snap
        ? (() => {
            const displayPoint = hoverSnap.snap.displayPoint || hoverSnap.point;
            const q = p(displayPoint.x, displayPoint.y);
            return (
              <g
                className={`snap-indicator snap-${hoverSnap.snap.kind}`}
                transform={`translate(${q.x} ${q.y})`}
              >
                <title>{hoverSnap.snap.wallCorner ? 'Угол перегородки · стык по общей оси стены' : 'Точка привязки'}</title>
                <circle className="snap-halo" r="11" />
                <circle className="snap-core" r="4" />
              </g>
            );
          })()
        : null}
      {sourceFocus?.a&&sourceFocus?.b?(()=>{const a=p(sourceFocus.a[0]/1000,sourceFocus.a[1]/1000),b=p(sourceFocus.b[0]/1000,sourceFocus.b[1]/1000);return <g aria-label="Участок из чертежа" pointerEvents="none"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#087a49" strokeWidth="6" strokeDasharray="9 5"/><circle cx={a.x} cy={a.y} r="5" fill="#087a49"/><circle cx={b.x} cy={b.y} r="5" fill="#087a49"/></g>;})():null}
      {visibleLayers.piles && shownPlan.showPiles !== false
        ? foundation.points
            .filter((point) => !hasManualPileAt(point))
            .map((point) => {
              const q = p(point.x, point.y);
              const id = `${roundCoord(point.x)}:${roundCoord(point.y)}`;
              return (
                <circle
                  key={`derived-${id}`}
                  className={`pile-point derived-pile ${selected?.type === "derivedPile" && selected.id === id ? "selected" : ""}`}
                  cx={q.x}
                  cy={q.y}
                  r={activeLayer==="piles"?9:7}
                  pointerEvents="none"
                />
              );
            })
        : null}
      {visibleLayers.piles && shownPlan.showPiles !== false
        ? (shownPlan.piles || []).map((pile) => {
            const q = p(pile.x, pile.y);
            return (
              <circle
                key={pile.id}
                className={`manual-pile ${selected?.id === pile.id ? "selected" : ""}`}
                cx={q.x}
                cy={q.y}
                r={activeLayer==="piles"?10:8} pointerEvents={activeLayer==="piles"?"all":"none"}
                onPointerDown={(event) => objectDown(event, "pile", pile.id)}
              />
            );
          })
        : null}
      {tool==='select'&&activeLayer==='piles'&&visibleLayers.piles&&shownPlan.showPiles!==false?foundation.points.filter(point=>!hasManualPileAt(point)).map(point=>{
        const id=`${roundCoord(point.x)}:${roundCoord(point.y)}`,q=p(point.x,point.y);
        return <circle key={`pile-hit-${id}`} className="derived-pile-handle" aria-label={`Выбрать расчётную сваю ${id}`} cx={q.x} cy={q.y} r="11" fill="#fff" fillOpacity="0.001" pointerEvents="all" onPointerDown={event=>objectDown(event,'derivedPile',id,{kind:'freePile'})}/>;
      }):null}
      {selectedPlatform && (visibleLayers.plan || visibleLayers.roof || visibleLayers.piles || visibleLayers.binding) ? <g className="platform-resize-handles">
        {rectanglePoints({ x: selectedPlatform.x, y: selectedPlatform.y }, { x: selectedPlatform.x + selectedPlatform.w, y: selectedPlatform.y + selectedPlatform.h }).map((point, index) => {
          const q = p(point.x, point.y);
          return <circle key={index} className="vertex-handle" cx={q.x} cy={q.y} r="9" aria-label={`Изменить размер ${selectedPlatform.kind === 'porch' ? 'крыльца' : 'террасы'}: угол ${index + 1}`} style={{ cursor: index % 2 ? 'nesw-resize' : 'nwse-resize' }} onPointerDown={event => objectDown(event, 'platform', selectedPlatform.id, { kind: 'platformResize', index })}><title>Потяните за угол, чтобы изменить размер</title></circle>;
        })}
      </g> : null}
      {visibleLayers.plan ? shownIssues.filter(issue => issue.point).map((issue, i) => {
        const q = p(issue.point.x, issue.point.y);
        return <circle key={`plan-issue-${i}`} cx={q.x} cy={q.y} r="10" stroke="#b91c1c" strokeWidth="3" fill="#fee2e2" fillOpacity=".5" pointerEvents="none"><title>{issue.message}</title></circle>;
      }) : null}
      {visibleLayers.plan&&floorKey===1?<RailingPlanLayer layouts={railingLayouts} p={p} selected={selected} onPointerDown={objectDown}/>:null}
      {!showPileDistances&&['piles','binding'].includes(activeLayer)?<FoundationGridLayer plan={shownPlan} p={p}/>:null}
      {visibleLayers.frame&&frameProject?<Suspense fallback={null}><g pointerEvents={activeLayer==='frame'&&tool!=='frameBeam'?undefined:'none'}><StructuralPlanLayer project={frameProject} floor={floorKey} p={p} onOpen={onOpenFrame} selected={frameSelection} onSelect={onSelectFrame} onMessage={onFrameMessage}/></g></Suspense>:null}
      {visibleLayers.frame?<RoofSupportPlanLayer groups={roofSupportGroups.filter(g=>g.members.some(m=>m.editorLayer==='frame'))} selected={selected} gesture={gesture} config={roofEditor} active={activeLayer==='frame'} p={p} objectDown={objectDown} scale={layout.scale}/>:null}
      {workbench&&<ReferenceLayer {...workbench} p={p} unit={warningScale}/>}
      {visibleLayers.plan?(shownPlan.platforms||[]).map(platform=>(<TerraceStairs key={platform.id} interactive={activeLayer==='plan'&&tool==='select'} platform={platform} p={p} selected={selected?.id===platform.id&&selected?.part==='stairs'} onPointerDown={event=>{if(activeLayer!=='plan'||tool!=='select')return;selectExisting({type:'platform',id:platform.id,part:'stairs'});begin(event,{kind:'platformStairs',type:'platform',id:platform.id});}} />)):null}
      <g ref={setLabelLayer} className="plan-label-foreground" opacity={["piles","binding"].includes(activeLayer) ? .22 : 1} pointerEvents={["piles","binding"].includes(activeLayer)?"none":undefined} visibility={shownPlan.showLabels===false?"hidden":undefined}/>
      {showPileDistances&&<PileDimensions plan={shownPlan} foundation={foundation} selection={pileSelection}
        project={p} scale={warningScale} rotation={viewportRotation}
        onChange={(measure,mm)=>{
          const result=changeDistance(plan,pileSettings,pileSelection,measure,mm);
          if(result.plan!==plan){
            commitPlan(next=>Object.assign(next,result.plan));
            setSelected(result.selection);
          }
        }}/>}
      </g>
      {visibleLayers.plan && openingConflicts.length ? <foreignObject className="desktop-plan-warning" x="12" y={view.height - 148} width="650" height="140">
        <div xmlns="http://www.w3.org/1999/xhtml" role="alert" className="plan-collision-warning" onPointerDown={event => event.stopPropagation()}>
          <strong>Пересечение элементов: {openingConflicts.length}</strong>
          {openingConflicts.map((issue, index) => <button key={index} onClick={() => selectExisting(issue.selections[0])}>{issue.message}</button>)}
        </div>
      </foreignObject> : null}
      {visibleLayers.plan&&openingConflicts.length?<foreignObject className="mobile-plan-warning" x={10*warningScale} y={view.height-54*warningScale} width={86*warningScale} height={44*warningScale}><div style={{transform:`scale(${warningScale})`,transformOrigin:'top left',width:86}} xmlns="http://www.w3.org/1999/xhtml" onPointerDown={event=>event.stopPropagation()}><Production3DWarnings label="Предупреждения плана" focusLabel="Выбрать" warnings={openingConflicts.map((issue,index)=>({id:String(index),message:issue.message,focusTargets:issue.selections?.length?[{id:String(index),name:'элемент на плане'}]:[]}))} onFocus={index=>selectExisting(openingConflicts[Number(index)].selections[0])}/></div></foreignObject>:null}
    </svg>
    {gapLayout?.element}
  </>);
}

function RoomList({ plan, issues, onSelect }) {
  const clearAreas=useMemo(()=>calculateClearAreas(plan),[plan]);
  const issueIds = new Set(issues.flatMap((issue) => issue.roomIds || []));
  return (
    <div className="room-summary">
      <header>
        <div>
          <h3>Помещения</h3>
          <p>Нажмите строку, чтобы выбрать комнату на плане. Контур — сохранённые границы; в свету — без занимаемой стенами площади, до отделки.</p>
        </div>
        <strong>
          {formatNumber(
            (plan.rooms || []).reduce(
              (sum, room) => sum + polygonArea(roomPoints(room)),
              0,
            ),
          )}{" "}
          м² по контурам
        </strong>
      </header>
      <p className="clear-area-note">{clearAreas.reason||`Внутри дома без стен: ${formatNumber(clearAreas.clearArea)} м². Комнаты в свету (без повторного счёта пересечений): ${formatNumber(clearAreas.roomsClearArea)} м². Наружные стены расположены внутри габарита, перегородки — по оси. Дверные проходы включены; чистовая отделка не вычитается. Закупка SIP-пола остаётся по наружному контуру.`}</p>
      {issues.length ? (
        <><div className="plan-warning desktop-plan-warning"><AlertTriangle />{issues.length} несостыковок — отмечены красным</div><div className="mobile-plan-warning"><Production3DWarnings label="Предупреждения помещений" warnings={issues.map((issue,index)=>({id:String(index),message:issue.message}))}/></div></>
      ) : (
        <div className="plan-ok">Стыковка помещений корректна</div>
      )}
      {issues.length ? <ul className="plan-issue-list desktop-plan-warning">{issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul> : null}
      <div className="room-summary-list">
        {(plan.rooms || []).map((room, index) => (
          <button
            key={room.id}
            className={issueIds.has(room.id) ? "invalid" : ""}
            onClick={() => onSelect({ type: "room", id: room.id })}
          >
            <span>
              <i>{index + 1}</i>
              <strong>{room.name}</strong>
            </span>
            <em>{formatNumber(polygonArea(roomPoints(room)))} м² контур<br/>{clearAreas.rooms[room.id]?.clearArea!=null?`${formatNumber(clearAreas.rooms[room.id].clearArea,2)} м² в свету`:'В свету: проверить'}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

function RoofLayerInspector({ roof, commitRoof }) {
  const visibility = roofControlVisibility(roof);
  return (
    <div className="inspector-form roof-layer-inspector">
      <h3>Кровля · вид сверху</h3>
      <SelectField
        label="Форма основной кровли"
        value={roofFormValue(roof)}
        onChange={(value) => commitRoof("shape", value)}
        options={ROOF_FORM_OPTIONS}
      />
      {roof.shape !== "flat" ? (
        <SelectField
        label={roof.shape === 'tiered' ? 'Направление стыка уровней' : 'Направление конька'}
          value={roof.ridgeAxis === "y" ? "y" : "x"}
          onChange={(value) => commitRoof("ridgeAxis", value)}
          options={[
            { value: "x", label: "Вдоль длины дома" },
            { value: "y", label: "Вдоль ширины дома" },
          ]}
        />
      ) : (
        <>
          <SelectField
            label="Формирование уклона"
            value={roof.flatSlopeMode || "none"}
            onChange={(value) => commitRoof("flatSlopeMode", value)}
            options={[
              { value: "none", label: "Без уклона" },
              { value: "tapered", label: "Разуклонка поверх основания" },
              { value: "structural", label: "Перепад высоты стен" },
            ]}
          />
          {(roof.flatSlopeMode || "none") !== "none" ? (
            <SelectField
              label="Направление уклона"
              value={roof.flatSlopeDirection || "back"}
              onChange={(value) => commitRoof("flatSlopeDirection", value)}
              options={[
                { value: "front", label: "К фасаду" },
                { value: "back", label: "К задней стороне" },
                { value: "left", label: "Влево" },
                { value: "right", label: "Вправо" },
              ]}
            />
          ) : null}
        </>
      )}
      <FlatRoofAssemblyFields roof={roof} onChange={commitRoof}/>
      {visibility.showRafterSystem ? <SelectField
        label="Тип стропильной системы"
        value={roof.rafterSystem || "hanging"}
        onChange={(value) => commitRoof("rafterSystem", value)}
        options={[
          { value: "hanging", label: "Висячая · без внутренней опоры" },
          { value: "layered", label: "Наслонная · с опорами" },
          { value: "truss", label: "Стропильная ферма" },
        ]}
      /> : null}
      <SelectField
        label="Конструкция кровли"
        value={roof.type || "cold"}
        onChange={(value) => commitRoof("type", value)}
        options={[
          { value: "cold", label: "Холодная стропильная" },
          { value: "sip", label: "Тёплая из SIP" },
          { value: "combo", label: "Комбинированная" },
        ]}
      />
      {roof.shape === 'tiered' ? <p className="inspector-note">Ширина, уклоны двух уровней и пять зон фронтонов редактируются в разделе «Кровля → Основная кровля». Несущие опоры перепада — по проекту.</p> : null}
      <div className="form-grid">
        {roof.shape === 'flat' && roof.type === 'cold' && (roof.flatSlopeMode || 'none') === 'none' ? <NumberField
          label="Глубина каркаса"
          value={roof.flatFrameDepthMm ?? 300}
          suffix="мм"
          min={200}
          max={1200}
          step={10}
          onChange={(value) => commitRoof('flatFrameDepthMm', value)}
        /> : null}
        {roof.shape === 'flat' && roof.type === 'cold' && roof.flatSlopeMode === 'tapered' ? <p className="inspector-note">Нижний пояс лежит на мауэрлате, верхняя доска идёт под заданным уклоном. Высота каркаса определяется уклоном и сечением доски; стыки и запил проверяются по рабочему проекту.</p> : null}
        {roof.shape === "flat" && (roof.flatSlopeMode || "none") !== "none" ? (
          <NumberField
            label="Уклон"
            value={roof.flatSlopePercent ?? 3}
            suffix="%"
            min={0}
            max={20}
            step={0.5}
            onChange={(value) => commitRoof("flatSlopePercent", value)}
          />
        ) : roof.shape !== "flat" && roof.shape !== 'tiered' ? (
          <NumberField
            label="Высота конька"
            value={roof.ridgeHeight || 1.8}
            suffix="м"
            min={0}
            step={0.1}
            onChange={(value) => commitRoof("ridgeHeight", value)}
          />
        ) : null}
        <NumberField
          label="Свес карниза"
          value={roof.eaveOverhang ?? 0.5}
          suffix="м"
          min={0}
          step={0.05}
          onChange={(value) => commitRoof("eaveOverhang", value)}
        />
        {visibility.showGableOverhang ? (
          <NumberField
            label="Свес фронтона"
            value={roof.gableOverhang ?? 0.3}
            suffix="м"
            min={0}
            step={0.05}
            onChange={(value) => commitRoof("gableOverhang", value)}
          />
        ) : null}
        {visibility.showRafterDimensions ? <NumberField
          label="Шаг стропил"
          value={roof.rafterStep || 0.6}
          suffix="м"
          min={0.3}
          step={0.05}
          onChange={(value) => commitRoof("rafterStep", value)}
        /> : null}
        {roof.includeCovering !== false ? <NumberField
          label="Шаг обрешётки"
          value={roof.lathStep || 0.35}
          suffix="м"
          min={0.1}
          step={0.05}
          onChange={(value) => commitRoof("lathStep", value)}
        /> : null}
      </div>
      {visibility.showRafterDimensions ? <SelectField
        label="Стропильная доска"
        value={roof.rafterSection || "50x150"}
        onChange={(value) => commitRoof("rafterSection", value)}
        options={[
          { value: "50x100", label: "50 × 100 мм" },
          { value: "50x150", label: "50 × 150 мм" },
          { value: "50x200", label: "50 × 200 мм" },
        ]}
      /> : null}
      {visibility.showSipFrame ? <SelectField
        label="Каркас SIP-кровли"
        value={roof.sipFrameMode === "reinforced" ? "reinforced" : "standard"}
        onChange={(value) => commitRoof("sipFrameMode", value)}
        options={[
          { value: "standard", label: "Обычный · шаг 1250 мм" },
          { value: "reinforced", label: "Усиленный · шаг 625 мм" },
        ]}
      /> : null}
      {visibility.showMauerlat ? <SelectField
        label="Схема мауэрлата"
        value={roof.mauerlatLayout || "perimeter"}
        onChange={(value) => commitRoof("mauerlatLayout", value)}
        options={[
          { value: "perimeter", label: "Весь наружный периметр" },
          { value: "supports", label: "Только опорные стены" },
          { value: "none", label: "Не учитывать" },
        ]}
      /> : null}
      {visibility.showMauerlat ? <SelectField
        label="Крепление мауэрлата"
        value={roof.mauerlatFastener || "sip-screws"}
        onChange={(value) => commitRoof("mauerlatFastener", value)}
        options={[
          { value: "sip-screws", label: "Конструкционные саморезы · SIP" },
          { value: "anchors", label: "Анкер-шпильки · армопояс" },
          { value: "none", label: "Не учитывать" },
        ]}
      /> : null}
      {visibility.showRafterSupport ? <SelectField
        label="Опора стропил"
        value={roof.rafterSupportConnection || "nails"}
        onChange={(value) => commitRoof("rafterSupportConnection", value)}
        options={[
          { value: "nails", label: "Гвоздевой узел по СП" },
          { value: "angles", label: "Усиленные уголки" },
        ]}
      /> : null}
      <div className="roof-layer-toggles">
        <Toggle
          label="Кровельное покрытие"
          checked={roof.includeCovering !== false}
          onChange={(value) => commitRoof("includeCovering", value)}
        />
        {visibility.showMauerlat ? <Toggle
          label="Мауэрлат"
          checked={roof.showMauerlat !== false}
          onChange={(value) => commitRoof("showMauerlat", value)}
        /> : null}
        {visibility.showRafterStructure ? <Toggle
          label="Стропила"
          checked={roof.showRafters !== false}
          onChange={(value) => commitRoof("showRafters", value)}
        /> : null}
        {roof.includeCovering !== false ? <Toggle
          label="Обрешётка"
          checked={roof.showLath !== false}
          onChange={(value) => commitRoof("showLath", value)}
        /> : null}
        {roof.includeCovering !== false ? <Toggle
          label="Контробрешётка"
          checked={roof.showCounterLath === true}
          onChange={(value) => commitRoof("showCounterLath", value)}
        /> : null}
        {visibility.showGutter ? <Toggle
          label="Водосточная система"
          checked={roof.includeGutter === true}
          onChange={(value) => commitRoof("includeGutter", value)}
        /> : null}
        {visibility.showEaveTrim ? <Toggle
          label="Карнизные планки"
          checked={roof.includeEaveTrim === true}
          onChange={(value) => commitRoof("includeEaveTrim", value)}
        /> : null}
        {visibility.showVergeTrim ? (
          <Toggle
            label="Торцевые планки"
            checked={roof.includeVergeTrim === true}
            onChange={(value) => commitRoof("includeVergeTrim", value)}
          />
        ) : null}
      </div>
    </div>
  );
}

function FloorOpeningInspector({ floorOpening, house, commitFloorOpening, setSelected }) {
  const opening = fitFloorOpening(floorOpening, house);
  const update = (key, value) =>
    commitFloorOpening({ ...opening, [key]: value });
  return (
    <div className="inspector-form">
      <h3>Лестничный проём</h3>
      <SelectField label="Форма лестницы" value={normalizeStairType(opening.stairType)}
        onChange={value => update('stairType', value)} options={STAIR_TYPES.map(([value, label]) => ({value, label}))} />
      <SelectField label="Контур выреза" value={opening.contourMode || 'rectangle'} onChange={value => update('contourMode', value)}
        options={[{value:'rectangle', label:'Прямоугольный проём'}, {value:'stair', label:'По форме лестницы'}]} />
      <label className="field">Название проёма<input key={`${opening.id}:${opening.name||''}`} defaultValue={opening.name||'Лестничный проём'} onBlur={e=>{if(e.target.value!==opening.name)update('name',e.target.value.slice(0,100));}} /></label>
      <p className="inspector-note">
        Каждый проём показывается на первом и втором этажах. Он вычитается
        из межэтажного перекрытия и учитывается в торцевой обвязке SIP.
      </p>
      <div className="form-grid">
        <NumberField label="X" value={opening.x} suffix="м" min={0} step={0.1} onChange={(value) => update("x", value)} />
        <NumberField label="Y" value={opening.y} suffix="м" min={0} step={0.1} onChange={(value) => update("y", value)} />
        <NumberField label="Ширина" value={opening.width} suffix="м" min={0.5} step={0.1} onChange={(value) => update("width", value)} />
        <NumberField label="Длина" value={opening.length} suffix="м" min={0.5} step={0.1} onChange={(value) => update("length", value)} />
        <NumberField label="Ступеней на схеме" value={opening.stepCount||12} min={1} max={60} step={1} onChange={value=>update('stepCount',value)} />
        <NumberField label="Размер названия" value={opening.labelFontSize||18} min={10} max={64} step={1} onChange={value=>update('labelFontSize',value)} />
        <NumberField label="X подписи" value={opening.labelX??opening.x+opening.width/2} min={-1000} step={.1} onChange={value=>update('labelX',value)} />
        <NumberField label="Y подписи" value={opening.labelY??opening.y+opening.length/2} min={-1000} step={.1} onChange={value=>update('labelY',value)} />
      </div>
      <p className="inspector-note">Ступени показаны схематично. Высота подъёма, проступь и безопасность лестницы определяются отдельным проектом.</p>
      <div className="door-orientation-field">
        <span>Направление подъёма ступеней</span>
        <div className="door-orientation-options" role="group" aria-label="Направление подъёма ступеней">
          {[["right", "→ Вправо"], ["left", "← Влево"], ["down", "↓ Вниз"], ["up", "↑ Вверх"]].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={opening.direction === value} className={opening.direction === value ? "active" : ""} onClick={() => update("direction", value)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="readout">
        <span>Площадь на каждом плане</span>
        <strong>{formatNumber(floorOpeningSummary({floorOpenings:[opening]}).area)} м²</strong>
      </div>
      <button
        className="button danger-button"
        onClick={() => {
          commitFloorOpening({ ...opening, x: 0, y: 0, width: 0, length: 0 });
          setSelected(null);
        }}
      >
        <Trash2 /> Удалить проём
      </button>
    </div>
  );
}

function DoorOrientationControls({ opening, onChange }) {
  return (
    <div className="form-grid door-orientation-controls">
      {[
        { field: "hinge", label: "Петли", options: [["left", "Слева"], ["right", "Справа"]], fallback: "right" },
        { field: "swing", label: "Открывание", options: [["in", "Внутрь"], ["out", "Наружу"]], fallback: "in" },
      ].map(({ field, label, options, fallback }) => (
        <div className="door-orientation-field" key={field}>
          <span>{label}</span>
          <div className="door-orientation-options" role="group" aria-label={label}>
            {options.map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={(opening[field] || fallback) === value}
                className={(opening[field] || fallback) === value ? "active" : ""}
                onClick={() => onChange(field, value)}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Inspector({ calculation,openStudio, plan, selected, commitPlan, issues, setSelected, mainRoof = {}, roofFootprint, onNavigate, activeFloor = 1, partitionDefaults = {} }) {
  const { project, commit } = useProject();
  const get = (key) =>
    (plan[key] || []).find((item) => item.id === selected?.id);
  const update = (key, mutate) =>
    commitPlan((next) => {
      const item = (next[key] || []).find(
        (candidate) => candidate.id === selected.id,
      );
      if (item) mutate(item);
    });
  const remove = () => {
    if(selected.type==='railing'){commitPlan(next=>removeRailing(next,selected.id));setSelected(null);return;}
    if(selected.type==='room'&&plan.layoutMode==='walls'){
      window.alert('В режиме построения стенами удалите разделяющую стену, а не комнату.');
      return;
    }
    const key =
      selected.type === "room"
        ? "rooms"
        : selected.type === "annotation"
          ? "annotations"
        : selected.type === "platform"
          ? "platforms"
          : selected.type === "opening"
            ? "openings"
            : selected.type === "wall"
              ? "walls"
              : selected.type === "dimension"
                ? "dimensions"
                : selected.type === "pileRow"
                  ? "pileRows"
                  : selected.type === "bindingLine"
                    ? "bindingLines"
                    : selected.type === "gap"
                      ? "wallGaps"
                      : "piles";
    commitPlan((next) => {
      next[key] = (next[key] || []).filter((item) => item.id !== selected.id);
    });
    setSelected(null);
  };
  if (!selected)
    return <RoomList plan={plan} issues={issues} onSelect={setSelected} />;
  const room = ["room", "roomLabel"].includes(selected.type) ? get("rooms") : null;
  const annotation = selected.type === "annotation" ? get("annotations") : null;
  const platform = selected.type === "platform" ? get("platforms") : null;
  const opening = selected.type === "opening" ? get("openings") : null;
  const pileRow = selected.type === "pileRow" ? get("pileRows") : null;
  const bindingLine =
    selected.type === "bindingLine" ? get("bindingLines") : null;
  const wall = selected.type === "wall" ? get("walls") : null;
  const dimension = selected.type === "dimension" ? get("dimensions") : null;
  const gap = selected.type === "gap" ? get("wallGaps") : null;
  const pile = selected.type === "pile" ? get("piles") : null;
  if(selected.type==='railing'){const {platform,run}=railingSelection(plan,selected.id);return platform&&run?<RailingInspector platform={platform} run={run} onChange={mutate=>commitPlan(next=>{const pair=railingSelection(next,selected.id);if(pair.run)mutate(pair.platform,pair.run);})} onDelete={()=>{commitPlan(next=>removeRailing(next,selected.id));setSelected(null);}}/>:null;}
  if (selected.type === "derivedPile") {
    const [x, y] = String(selected.id).split(":").map(Number);
    return (
      <div className="inspector-form">
        <h3>Расчётная свая</h3>
        <div className="readout">
          <span>Координата</span>
          <strong>
            {formatNumber(x)} × {formatNumber(y)} м
          </strong>
        </div>
        <p className="inspector-note">Любую сваю можно перетащить отдельно в любом направлении. Ряд перемещается за линию; концы ряда — за квадратные ручки. Ручное положение сохраняется.</p>
        <div className="form-grid">{['x','y'].map(axis=><NumberField key={axis} label={`Свая ${axis.toUpperCase()}`} value={axis==='x'?x:y} suffix="м" step={.01} onChange={value=>{const target={x,y,[axis]:value},preview=structuredClone(plan),id=moveFoundationPile(preview,{x,y},target,project.settings.piles);if(id){commitPlan(next=>{moveFoundationPile(next,{x,y},target,project.settings.piles);});setSelected({type:'pile',id});}}}/>)}</div>
        <button
          className="button danger-button"
          onClick={() => {
            commitPlan((next) => {
              next.excludedPiles = [...(next.excludedPiles || []), { x, y }];
            });
            setSelected(null);
          }}
        >
          <Trash2 />
          Удалить сваю
        </button>
      </div>
    );
  }
  if (selected.type === "houseContour") {
    const contour = houseContourPoints(plan);
    const contourBounds = boundsOf(contour);
    if(plan.attachment) return <div className="inspector-form"><h3>Новый дом у существующего здания</h3><div className="readout"><span>Площадь нового дома</span><strong>{formatNumber(polygonArea(contour))} м²</strong></div><div className="readout"><span>Используемые существующие стены</span><strong>{formatNumber(plan.attachment.sharedEdges.reduce((sum,edge)=>sum+Math.hypot(edge.b.x-edge.a.x,edge.b.y-edge.a.y),0))} м</strong></div><NumberField label="Высота существующих стен (0 — неизвестна)" value={(plan.existingBuilding?.wallHeightMm||0)/1000} suffix="м" min={0} step={0.01} onChange={value=>commitPlan(next=>{next.existingBuilding.wallHeightMm=Math.round(value*1000);})}/><NumberField label="Отметка низа существующих стен" value={(plan.existingBuilding?.baseZMm||0)/1000} suffix="м" min={-20} step={0.01} onChange={value=>commitPlan(next=>{next.existingBuilding.baseZMm=Math.round(value*1000);})}/><p className="inspector-note">Для изменения пятна нарисуйте открытый контур заново. Узлы примыкания, отметки и несущую способность существующих стен следует проверить в проекте.</p></div>;
    return (
      <div className="inspector-form">
        <h3>Внешний контур дома</h3>
        <div className="form-grid">
          <NumberField
            label="Точная длина"
            value={contourBounds.w}
            suffix="м"
            min={0.5}
            step={0.01}
            onChange={(value) => commitPlan((next) => {
              resizePlanToHouse(next, value, contourBounds.h);
              next.house.contourDefined = true;
            })}
          />
          <NumberField
            label="Точная ширина"
            value={contourBounds.h}
            suffix="м"
            min={0.5}
            step={0.01}
            onChange={(value) => commitPlan((next) => {
              resizePlanToHouse(next, contourBounds.w, value);
              next.house.contourDefined = true;
            })}
          />
        </div>
        <div className="readout">
          <span>Точек контура</span>
          <strong>{contour.length}</strong>
        </div>
        <div className="readout">
          <span>Площадь пятна</span>
          <strong>{formatNumber(polygonArea(contour))} м²</strong>
        </div>
        <p className="inspector-note">
          Перетаскивайте зелёные узлы. Для эркера или дома неправильной формы
          выберите инструмент «Контур дома» и нарисуйте новый замкнутый контур.
        </p>
        <button
          className="button secondary"
          onClick={() =>
            commitPlan((next) => {
              delete next.house.points;
              next.house.contourDefined = true;
            })
          }
        >
          Вернуть прямоугольник
        </button>
      </div>
    );
  }
  if (selected.type === "outerDimensions")
    return (
      <div className="inspector-form">
        <h3>Габаритные размеры</h3>
        <p className="inspector-note">
          Перемещайте выносные размеры стрелками. Shift + стрелка двигает
          быстрее.
        </p>
        <button
          className="button secondary"
          onClick={() =>
            commitPlan((next) => {
              next.outerDimensionOffset = { x: 0, y: 0 };
            })
          }
        >
          Вернуть положение
        </button>
      </div>
    );
  if (selected.type === "roomLabel" && room) {
    const roomBounds = boundsOf(roomPoints(room));
    return <div className="inspector-form">
      <h3>Надпись комнаты</h3>
      <RoomNameField value={room.name} onChange={(name) => update("rooms", item => { item.name = name; })} />
      <NumberField label="Размер названия" value={room.labelFontSize || 22} suffix="px" min={10} max={64} step={1} onChange={value => update("rooms", item => { item.labelFontSize = value; })} />
      <p className="inspector-note">Надпись двигается отдельно от комнаты. Первое нажатие выбирает её, следующее перетаскивание меняет положение.</p>
      <button className="button secondary" onClick={() => update("rooms", item => { item.labelX = roundCoord(roomBounds.x + roomBounds.w / 2); item.labelY = roundCoord(roomBounds.y + roomBounds.h / 2); })}>Вернуть в центр комнаты</button>
    </div>;
  }
  if (annotation) return <div className="inspector-form">
    <h3>Своя надпись</h3>
    <Field label="Текст"><textarea rows="3" value={annotation.text || ""} onChange={event => update("annotations", item => { item.text = event.target.value; })} /></Field>
    <NumberField label="Размер шрифта" value={annotation.fontSize || 18} suffix="px" min={10} max={64} step={1} onChange={value => update("annotations", item => { item.fontSize = value; })} />
    <Toggle label="Показывать стрелку" checked={annotation.showArrow !== false} onChange={value => update("annotations", item => { item.showArrow = value; })} />
    <p className="inspector-note">Перетащите надпись отдельно. Зелёную точку на конце стрелки можно поставить на нужный узел.</p>
    <button className="button danger-button" onClick={remove}><Trash2 />Удалить надпись</button>
  </div>;
  if (room) {
    const bounds = boundsOf(roomPoints(room));
    const area = polygonArea(roomPoints(room));
    const resize = (axis, value) =>
      update("rooms", (item) => {
        resizeRoomFromExterior(plan,item,axis,value);
      });
    return (
      <div className="inspector-form">
        <h3>{room.name}</h3>
        <RoomNameField value={room.name} onChange={(name) => update("rooms", (item) => { item.name = name; })} />
        <NumberField label="Размер названия на плане" value={room.labelFontSize || 22} suffix="px" min={10} max={64} step={1} onChange={(value) => update("rooms", item => { item.labelFontSize = value; })} />
        {plan.layoutMode==='walls'?<p className="inspector-note">Границы комнаты определяются стенами. Для изменения размеров выберите стену на плане.</p>:<div className="form-grid">
          <NumberField
            label="Размер X"
            value={roundCoord(bounds.w)}
            suffix="м"
            min={0.5}
            onChange={(value) => resize("w", value)}
          />
          <NumberField
            label="Размер Y"
            value={roundCoord(bounds.h)}
            suffix="м"
            min={0.5}
            onChange={(value) => resize("h", value)}
          />
        </div>}
        <div className="readout">
          <span>Площадь по контуру</span>
          <strong>{formatNumber(area)} м²</strong>
        </div>
        <p className="inspector-note">В свету: {calculateClearAreas(plan).rooms[room.id]?.clearArea!=null?`${formatNumber(calculateClearAreas(plan).rooms[room.id].clearArea)} м²`:'требуется проверка контура'}. До чистовой отделки, без вычета лестничного проёма.</p>
        <SelectField
          label="Верх помещения"
          value={room.ceilingMode || "flat"}
          onChange={(value) =>
            update("rooms", (item) => {
              item.ceilingMode = value;
            })
          }
          options={[
            { value: "flat", label: "Горизонтальный СИП-потолок" },
            {
              value: "open-rafter",
              label: "Второй свет · утеплённые стропила",
            },
          ]}
        />
        {room.ceilingMode === "open-rafter" ? (
          <NumberField
            label="Площадь второго света"
            value={
              room.openCeilingArea == null
                ? roundCoord(area)
                : room.openCeilingArea
            }
            suffix="м²"
            min={0.5}
            max={roundCoord(area)}
            step={0.1}
            onChange={(value) =>
              update("rooms", (item) => {
                item.openCeilingArea = Math.min(area, Math.max(0, value));
              })
            }
          />
        ) : null}
        {plan.layoutMode!=='walls'?<Toggle
          label="Несущие стороны по умолчанию"
          checked={room.bearing}
          onChange={(value) =>
            update("rooms", (item) => {
              item.bearing = value;
            })
          }
        />:null}
        {plan.layoutMode!=='walls'?<BearingRoomControls room={room} onChange={(key,value)=>update('rooms',item=>{item.bearingWalls={...item.bearingWalls,[key]:value};})}/>:<p className="inspector-note">Несущие участки и сечение выбираются в карточке стены на плане.</p>}
        <Toggle
          label="Учитывать в расчёте"
          checked={room.include !== false}
          onChange={(value) =>
            update("rooms", (item) => {
              item.include = value;
            })
          }
        />
        <p className="inspector-note">
          Можно открыть всю комнату или только указанную часть. Горизонтальный
          потолок вычитается, а площадь утепления переносится на скаты кровли.
        </p>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить комнату
        </button>
      </div>
    );
  }
  if (platform) {
    const roof = calculateTerraceRoof(platform, plan.house, { mainRoof });
    const shared = platform.roof.mode === 'shared';
    const inherited = platform.roof.shape === 'continuation' && !['none', 'shared'].includes(platform.roof.mode) && platform.roof.inheritMainRoof !== false;
    const effectiveRoof = resolveTerracePlatform(platform, mainRoof, plan.house).roof;
    const change = (mutate) =>
      update("platforms", (item) => {
        mutate(item);
        Object.assign(item, normalizeTerracePlatform(item));
      });
    return (
      <div className="inspector-form">
        <h3>
          {platform.kind === "porch" ? "Крыльцо" : "Терраса"} ·{" "}
          {formatNumber(platform.w * platform.h)} м²
        </h3>
        <PlatformBuildControls platformId={platform.id}/>
        <SelectField label="Крепление столбов" value={platform.postAnchorMode||'auto'} onChange={value=>change(p=>{p.postAnchorMode=value;})} options={[{value:'auto',label:'Авто · по наличию сваи'},{value:'base',label:'К основанию · 4000 ₽/шт.'},{value:'pile',label:'К свае · 1500 ₽/шт.'},{value:'none',label:'Не включать крепление в смету'}]}/>
        <NumberField label="Низ столбов от уровня пола дома" value={platform.postBaseZMm??platform.deckHeightMm??0} suffix="мм" min={-10000} step={10} onChange={value=>change(p=>{p.postBaseZMm=value;})}/>
        <p className="inspector-note">Для ограждения выберите инструмент «Ограждение» слева и проведите участок на плане. Высота 950 мм, три ригеля; промежуточные стойки добавляются автоматически.</p>
        {Number(platform.steps)>0?<div className="button-row">{[0,1].map(side=><button key={side} onClick={()=>{const preview=structuredClone(plan),id=addStairRailing(preview,platform.id,side);if(id){commitPlan(next=>{next.platforms.find(p=>p.id===platform.id).railings=preview.platforms.find(p=>p.id===platform.id).railings;});setSelected({type:'railing',id});}}}>Ограждение лестницы · {side?'справа':'слева'}</button>)}</div>:null}
        <div className="form-grid">
          <NumberField
            label="Размер X"
            value={platform.w}
            suffix="м"
            min={0.5}
            onChange={(value) =>
              change((item) => {
                item.w = value;
              })
            }
          />
          <NumberField
            label="Размер Y"
            value={platform.h}
            suffix="м"
            min={0.5}
            onChange={(value) =>
              change((item) => {
                item.h = value;
              })
            }
          />
          <NumberField
            label="Ступени"
            value={platform.steps}
            suffix="шт"
            step={1}
            onChange={(value) =>
              change((item) => {
                item.steps = Math.round(value);
              })
            }
          />
          <NumberField
            label="Ширина лестницы"
            value={platform.stairWidth || 1.2}
            suffix="м"
            onChange={(value) =>
              change((item) => {
                item.stairWidth = value;
              })
            }
          />
          <NumberField label="Смещение лестницы от центра" value={platformStairPlacement(platform).offset} suffix="м" step={0.05} min={-platformStairPlacement(platform).limit} max={platformStairPlacement(platform).limit} onChange={value=>change(item=>{const s=platformStairPlacement(item),delta=value-s.offset;item.stairOffset=value;for(const run of item.railings||[])if(run.stairAttached)for(const key of ['a','b'])run[key][s.vertical?1:0]+=delta;})}/>
          <NumberField
            label="Проступь"
            value={platform.tread || 0.3}
            suffix="м"
            onChange={(value) =>
              change((item) => {
                item.tread = value;
              })
            }
          />
          <NumberField
            label="Высота ступени"
            value={platform.riser || 0.18}
            suffix="м"
            onChange={(value) =>
              change((item) => {
                item.riser = value;
              })
            }
          />
          <NumberField
            label="Шаг лаг настила"
            value={platform.joistSpacingMm ?? 500}
            suffix="мм"
            min={200}
            max={1200}
            step={50}
            onChange={(value) =>
              change((item) => {
                item.joistSpacingMm = Math.max(200, Math.min(1200, Math.round(value)));
              })
            }
          />
        </div>
        <SelectField
          label="Сторона лестницы"
          value={platform.stairSide || "bottom"}
          onChange={(value) =>
            change((item) => {
              item.stairSide = value;
            })
          }
          options={[
            { value: "top", label: "Сверху" },
            { value: "right", label: "Справа" },
            { value: "bottom", label: "Снизу" },
            { value: "left", label: "Слева" },
          ]}
        />
        <SelectField
          label="Свайное поле"
          value={platform.foundation.mode}
          onChange={(value) =>
            change((item) => {
              item.foundation.mode = value;
            })
          }
          options={[
            { value: "shared", label: "Общее с домом" },
            { value: "separate", label: "Отдельное" },
            { value: "none", label: "Без свай" },
          ]}
        />
        <SelectField
          label="Обвязка"
          value={platform.binding.mode}
          onChange={(value) =>
            change((item) => {
              item.binding.mode = value;
            })
          }
          options={[
            { value: "shared", label: "Общая с домом" },
            { value: "separate", label: "Отдельная" },
            { value: "none", label: "Не учитывать" },
          ]}
        />
        <SelectField
          label="Кровля"
          value={effectiveRoof.mode}
          onChange={(value) =>
            change((item) => {
              item.roof.mode = value;
            })
          }
          options={[
            { value: "none", label: "Без кровли" },
            { value: "shared", label: "Под общей кровлей" },
            { value: "cold", label: "Холодная" },
            { value: "warm", label: "Тёплая СИП" },
          ]}
        />
        {shared ? <p className="inspector-note">{roofFootprint?.included.includes(platform.id)
          ? 'Площадка включена в общую кровлю. Опоры открытой части задаются отдельно.'
          : 'Для общей кровли нужна включённая автоматическая двускатная или вальмовая крыша одноэтажного дома и примыкание площадки по стороне.'}</p> : null}
        {!shared && effectiveRoof.mode !== "none" ? (
          <>
            <NumberField
              label="Шаг стропил на схеме"
              value={inherited ? effectiveRoof.rafterStep : platform.roof.rafterStep ?? mainRoof.rafterStep ?? 0.6}
              disabled={inherited}
              suffix="м"
              min={0.3}
              max={1.2}
              step={0.05}
              onChange={(value) => change((item) => { item.roof.rafterStep = value; })}
            />
            <p className="inspector-note">Шаг задаёт рисунок стропил и не меняет смету. Сечения, опирание и крепления проверяет конструктор.</p>
            <SelectField
              label="Форма кровли"
              value={platform.roof.shape}
              onChange={(value) =>
                change((item) => {
                  item.roof.shape = value;
                })
              }
              options={[
                { value: "shed", label: "Односкатная" },
                { value: "continuation", label: "Продолжение основной" },
                { value: "gable", label: "Двускатная" },
              ]}
            />
            {platform.roof.shape === 'continuation' ? <><Toggle label="Параметры основной кровли" checked={inherited} onChange={value => change(item => { item.roof.inheritMainRoof = value; })} /><p className="inspector-note">{inherited ? `Тип, свесы и шаг взяты из основной кровли. Свесы: ${effectiveRoof.frontOverhang} × ${effectiveRoof.sideOverhang} м; шаг ${effectiveRoof.rafterStep} м.` : 'Для террасы действуют отдельные параметры. Включите слой «Крыша» для просмотра общего силуэта.'}</p></> : null}
            <div className="form-grid">
              <NumberField
                label="Высота у стены"
                value={platform.roof.highHeight}
                suffix="м"
                disabled={inherited}
                onChange={(value) =>
                  change((item) => {
                    item.roof.highHeight = value;
                  })
                }
              />
              <NumberField
                label="Высота края"
                value={platform.roof.lowHeight}
                suffix="м"
                disabled={inherited}
                onChange={(value) =>
                  change((item) => {
                    item.roof.lowHeight = value;
                  })
                }
              />
            </div>
            <div className="readout">
              <span>Площадь кровли</span>
              <strong>{formatNumber(roof.netArea)} м²</strong>
            </div>
          </>
        ) : null}
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить пристройку
        </button>
      </div>
    );
  }
  if (opening) {
    const garage = opening.type === "door" && opening.doorType === "garage";
    const changeDoorType = (value) =>
      commitPlan((next) => {
        const item = (next.openings || []).find(
          (candidate) => candidate.id === opening.id,
        );
        if (!item) return;
        if (value === "garage" && item.doorType !== "garage" && !item.garageDoorType) Object.assign(item,newGate());
        item.doorType = value;
        if (value === "garage") {
          item.garageDoorType ||= "sectional-warm";
          if (item.width < 1.5) item.width = 2.5;
          if (item.height < 2.1) item.height = 2.2;
        } else if (value === "entrance") {
          item.entranceDoorType ||= "standard";
        }
        Object.assign(
          item,
          projectOpeningToWall(item, { x: item.x, y: item.y }, next, {
            lockDoorType: true,
          }),
        );
      });
    return (
      <div className="inspector-form">
        <h3>
          {opening.type === "window"
            ? "Окно"
            : garage
              ? "Гаражные ворота"
              : "Дверь"}
        </h3>
        {opening.type==='window'&&<Suspense fallback={<p>Загружаю цену окна…</p>}>
          <WindowReplacement key={opening.id} opening={opening} calculation={calculation}/>
        </Suspense>}
        {openStudio&&opening.type==='window'&&opening.outer!==false&&<button type="button" className="button primary" onClick={()=>openStudio({openingId:opening.id,initialFloor:activeFloor})}>Конструктор окон и фасадов</button>}
        <button type="button" className="button secondary" onClick={()=>commitPlan(next=>{const item=next.openings.find(o=>o.id===opening.id);if(item)Object.assign(item,projectOpeningToWall(item,{x:item.x,y:item.y},next,{lockDoorType:true,endInset:(Number(next.wallThickness)||.174)+(Number(project.settings.productionCutting.minPanelWidthMm)||250)/1000}));})}>Привязать проём к ближайшей стене</button>
        <p className="inspector-note">Учитывается угол стены и заданная минимальная ширина детали SIP. Ширина и высота проёма сохраняются.</p>
        <div className="form-grid">
          <NumberField
            label="Ширина"
            value={opening.width * 1000}
            suffix="мм"
            step={opening.type === 'window' ? 50 : 10}
            onChange={(value) =>
              update("openings", (item) => {
                item.width = value / 1000;
              })
            }
          />
          <NumberField
            label="Высота"
            value={opening.height * 1000}
            suffix="мм"
            step={opening.type === 'window' ? 50 : 10}
            onChange={(value) =>
              update("openings", (item) => {
                item.height = value / 1000;
              })
            }
          />
        </div>
        {opening.type === "window" ? (
          <><NumberField label="Низ проёма от чистого пола" value={Math.round(1000 * (opening.sillHeight ?? ((project.settings.productionCutting?.openingSills?.[`${activeFloor}:${opening.id}`] ?? project.settings.productionCutting?.windowSillMm ?? 850) / 1000)))} suffix="мм" min={0} max={10000} step={50}
            onChange={value=>commit(next=>{const target=activeFloor===1?next.plan:next.upperFloors?.[activeFloor-2];const item=target?.openings?.find(candidate=>candidate.id===opening.id);if(item)item.sillHeight=Math.max(0,value)/1000;const settings=next.settings.productionCutting;if(settings?.openingSills)delete settings.openingSills[`${activeFloor}:${opening.id}`];return next;})}/>
          <p className="inspector-note">Отметка низа задаётся для этого окна отдельно. Значение 0 мм позволяет сделать панорамный проём от пола; допустимость высоты проверяется в раскрое.</p>
          <SelectField
            label="Вид окна"
            value={opening.windowType || "standard"}
            onChange={(value) => update("openings", (item) => { item.windowType = value; })}
            options={[
              { value: "standard", label: "Окно ПВХ" },
              { value: "panoramic", label: "Панорамное / витражное" },
            ]}
          />
          </>
        ) : null}
        {opening.type === "window" ? <Suspense fallback={<p>Загрузка библиотеки окон…</p>}><InlineWindowConfigurator focusOpeningId={opening.id} embedded planCard/></Suspense> : null}
        {opening.type === "door" ? (
          <>
            <SelectField
              label="Тип"
              value={
                opening.doorType || (opening.outer ? "entrance" : "interior")
              }
              onChange={changeDoorType}
              options={[
                { value: "entrance", label: "Входная" },
                { value: "interior", label: "Межкомнатная" },
                { value: "garage", label: "Гаражные ворота" },
              ]}
            />
            {garage ? (
              <>
                <GarageGateControls opening={opening} change={patch=>update("openings", item=>Object.assign(item,patch))}/>
                <SelectField
                  label="Открывание ворот"
                  value={opening.swing || "in"}
                  onChange={(value) => update("openings", (item) => { item.swing = value; })}
                  options={[
                    { value: "in", label: "Внутрь" },
                    { value: "out", label: "Наружу" },
                  ]}
                />
              </>
            ) : (
              <>
                {opening.outer !== false ? <SelectField
                  label="Исполнение двери"
                  value={opening.entranceDoorType || "standard"}
                  onChange={(value) => update("openings", (item) => { item.entranceDoorType = value; })}
                  options={[
                    { value: "standard", label: "Стандартная" },
                    { value: "thermal-break", label: "С терморазрывом" },
                  ]}
                /> : null}
                <DoorOrientationControls
                  opening={opening}
                  onChange={(field, value) => update("openings", (item) => { item[field] = value; })}
                />
              </>
            )}
          </>
        ) : null}
        <Toggle
          label={isInteriorDoor(opening) ? "Учитывать дверь при включении внутренней отделки" : "Учитывать изделие в смете"}
          checked={opening.includeInEstimate !== false}
          onChange={(value) =>
            update("openings", (item) => {
              item.includeInEstimate = value;
            })
          }
        />
        <Toggle
          label="Вычитать проём из SIP и раскроя"
          checked={opening.subtractFromSip !== false}
          onChange={(value) =>
            update("openings", (item) => {
              item.subtractFromSip = value;
            })
          }
        />
        <p className="inspector-note">
          Изделие и конструктив считаются независимо: дверь можно не включать в
          поставку, но её проём всё равно вычесть из панелей.
        </p>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить
        </button>
      </div>
    );
  }
  if (pileRow) {
    const length = Math.hypot(pileRow.x2 - pileRow.x1, pileRow.y2 - pileRow.y1);
    const spacing = length / Math.max(1, (pileRow.count || 2) - 1);
    const alignment = pileRowAlignment(pileRow);
    const alignmentText =
      alignment.state === "aligned"
        ? `Точно ${alignment.axis === "vertical" ? "по вертикали" : "по горизонтали"}`
        : alignment.state === "warning"
          ? `Смещение ${Math.round(alignment.offset * 1000)} мм`
          : "Диагональный ряд";
    return (
      <div className="inspector-form">
        <h3>{pileRow.name}</h3>
        {fieldAxis(plan,pileRow)&&<small>При перемещении сдвигается весь ряд с поперечной обвязкой. Количество опор задаётся на выбранном участке.</small>}
        <div className={`pile-alignment-status ${alignment.state}`}>
          {alignmentText}
        </div>
        <Field label="Название">
          <input
            value={pileRow.name}
            onChange={(event) =>
              update("pileRows", (item) => {
                item.name = event.target.value;
              })
            }
          />
        </Field>
        <div className="form-grid">{['x','y'].filter(axis=>!fieldAxis(plan,pileRow)||pileRow[axis+'1']===pileRow[axis+'2']).map(axis=><NumberField key={axis} label={`Положение ряда ${axis.toUpperCase()}`} value={axis==='x'?pileRow.x1:pileRow.y1} suffix="м" step={.01} onChange={value=>commitPlan(next=>moveFoundationRow(next,pileRow.id,axis==='x'?value-pileRow.x1:0,axis==='y'?value-pileRow.y1:0,'pileRows',project.settings.piles))}/>)}</div>
        <div className="form-grid">
          <NumberField
            label="Количество свай"
            value={pileRow.count}
            suffix="шт"
            min={2}
            max={60}
            step={1}
            onChange={(value) =>
              update("pileRows", (item) => {
                item.count = Math.max(2, Math.round(value));
              })
            }
          />
          <NumberField
            label="Желаемый шаг"
            value={roundCoord(spacing)}
            suffix="м"
            min={0.3}
            max={5}
            step={0.1}
            onChange={(value) =>
              update("pileRows", (item) => {
                const rowLength = Math.hypot(
                  item.x2 - item.x1,
                  item.y2 - item.y1,
                );
                item.count = Math.max(
                  2,
                  Math.round(rowLength / Math.max(0.3, value)) + 1,
                );
              })
            }
          />
        </div>
        <div className="readout">
          <span>Длина ряда</span>
          <strong>{formatNumber(length)} м</strong>
        </div>
        <div className="readout">
          <span>Шаг без ручных сдвигов</span>
          <strong>{formatNumber(spacing)} м</strong>
        </div>
        <p className="inspector-note">
          Зелёный ряд стоит точно по оси. Красный показывает небольшое случайное
          смещение; янтарный — диагональный ряд. Каждую сваю можно
          перемещать отдельно; ряд целиком — за линию или стрелками.
        </p>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить ряд
        </button>
      </div>
    );
  }
  if (bindingLine) {
    const length = Math.hypot(
      bindingLine.x2 - bindingLine.x1,
      bindingLine.y2 - bindingLine.y1,
    );
    return (
      <div className="inspector-form">
        <h3>{bindingLine.name || "Линия обвязки"}</h3>
        <Field label="Название">
          <input
            value={bindingLine.name || ""}
            onChange={(event) =>
              update("bindingLines", (item) => {
                item.name = event.target.value;
              })
            }
          />
        </Field>
        <Toggle
          label="Учитывать в расчёте"
          checked={bindingLine.include !== false}
          onChange={(value) =>
            update("bindingLines", (item) => {
              item.include = value;
            })
          }
        />
        <div className="readout">
          <span>Чистая длина</span>
          <strong>{formatNumber(length)} м</strong>
        </div>
        <p className="inspector-note">
          Линию можно двигать целиком, а зелёные концы — перетаскивать по узлам.
          Закупка доски округляется по общей длине до заготовок 6 м.
        </p>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить обвязку
        </button>
      </div>
    );
  }
  if (wall || dimension) {
    const item = wall || dimension;
    const wallSip=wall&&(wall.partitionType||partitionDefaults.partitionType)==='sip';
    return (
      <div className="inspector-form">
        <h3>{wall ? "Перегородка" : "Размерная линия"}</h3>
        {wall ? <>
          {project&&<PartitionEditor key={wall.id} plan={plan} project={project} calculation={calculation} commitPlan={commitPlan} wall={wall} floor={activeFloor}/>}
          <details><summary>Координаты и ручные параметры</summary>
          <Toggle label="Учитывать перегородку" checked={wall.include!==false} onChange={value=>update('walls',item=>{item.include=value;})}/>
          <SelectField label="Конструкция перегородки" value={wall.partitionType||''} onChange={value=>update('walls',item=>{item.partitionType=value||null;if(value==='sip'&&!item.sipThickness)item.sipThickness=Number(partitionDefaults.partitionThickness)||174;if(value==='frame'&&!item.frameProfile)item.frameProfile=partitionDefaults.partitionFrameSection||'50x100';})} options={[{value:'',label:'По общим параметрам'},{value:'frame',label:'Каркасная'},{value:'sip',label:'SIP-панели'}]}/>
          {wallSip?<SelectField label="Толщина SIP перегородки" value={String(wall.sipThickness||partitionDefaults.partitionThickness||174)} onChange={value=>update('walls',item=>{item.sipThickness=Number(value);})} options={[124,174,224].map(n=>({value:String(n),label:`${n} мм`}))}/>:null}
          <Toggle label="Несущая перегородка" checked={!!wall.bearing} onChange={value=>update('walls',item=>{item.bearing=value;})}/>
          {!wallSip?<>
          <SelectField label="Доска каркаса стены" value={(wall.bearing ? wall.bearingProfile : wall.frameProfile) || ''}
            onChange={value => update('walls', item => {
              if (item.bearing) item.bearingProfile = value;
              else item.frameProfile = value;
            })}
            options={[{value:'',label:'Общая доска проекта'}, ...PARTITION_BOARD_PROFILES.map(({id,label}) => ({value:id,label}))]} />
          <DraftText label="Сечение каркаса, мм · толщина × глубина" value={wall.bearing?wall.bearingProfile||'':wall.frameProfile||''} placeholder="Пусто — общие параметры; 50×100 или 45×145" onChange={raw=>{const value=raw.replace(/\s/g,'').replace(/[×х]/g,'x');if(value!==''&&(!/^\d+x\d+$/.test(value)||!value.split('x').every(n=>Number(n)>0)))return;update('walls',item=>{if(item.bearing)item.bearingProfile=value;else item.frameProfile=value;});}}/>
          </>:null}
          <p className="inspector-note">Сечение каркасной перегородки задаёт её толщину на плане. Несущая способность и узлы — по проекту. Тип и толщина SIP задаются для выбранной перегородки; общий вариант — в параметрах дома.</p>
          <div className="form-grid">{['x1','y1','x2','y2'].map(key=><NumberField key={key} label={`${key.toUpperCase()} · ось`} value={wall[key]} suffix="м" step={.001} onChange={value=>update('walls',item=>{item[key]=value;const index=key.endsWith('1')?1:2,other=index===1?2:1;const point=limitDiagonalPartition({x:item[`x${other}`],y:item[`y${other}`]},{x:item[`x${index}`],y:item[`y${index}`]});item[`x${index}`]=point.x;item[`y${index}`]=point.y;})}/>)}</div>
          </details><div className="readout"><span>Изготовляемая длина</span><strong>{formatNumber(partitionRuns(plan).filter(([a,b])=>Math.abs((wall.x2-wall.x1)*((a.y+b.y)/2-wall.y1)-(wall.y2-wall.y1)*((a.x+b.x)/2-wall.x1))<.001&&Math.min(wall.x1,wall.x2)-.001<=(a.x+b.x)/2&&Math.max(wall.x1,wall.x2)+.001>=(a.x+b.x)/2&&Math.min(wall.y1,wall.y2)-.001<=(a.y+b.y)/2&&Math.max(wall.y1,wall.y2)+.001>=(a.y+b.y)/2).reduce((sum,[a,b])=>sum+Math.hypot(b.x-a.x,b.y-a.y),0))} м</strong></div>
          {(plan.openings||[]).filter(o=>o.wallRef===`wall:${wall.id}`).map(o=><button key={o.id} className="button secondary" onClick={()=>setSelected({type:'opening',id:o.id})}>{o.type==='door'?'Дверь':'Окно'} · от начала {formatNumber(Math.hypot(o.x-wall.x1,o.y-wall.y1))} м</button>)}
        </>:null}
        <div className="readout">
          <span>Длина</span>
          <strong>
            {formatNumber(Math.hypot(item.x2 - item.x1, item.y2 - item.y1))} м
          </strong>
        </div>
        {dimension ? <NumberField label="Размер шрифта" value={dimension.fontSize || 16} suffix="px" min={10} max={48} step={1} onChange={value => update("dimensions", item => { item.fontSize = value; })} /> : null}
        <p className="inspector-note">
          {wall
            ? "Тяните перегородку целиком поперёк её оси — примыкающие перегородки подтянутся и сохранят общий узел. Зелёные концы изменяют длину вручную. Диагональная перегородка — не более 3000 мм."
            : "Линию можно двигать целиком; зелёные концы изменяют длину и направление."}
        </p>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить
        </button>
      </div>
    );
  }
  if (gap) {
    const segments=allOpeningSegments(plan);
    const current=nearestSegment({x:gap.x,y:gap.y},segments);
    const selectedIndex=segments.findIndex(segment=>segment.axis===current?.axis&&Math.abs(segment.fixed-current?.fixed)<.001&&Math.abs(segment.start-current?.start)<.001&&Math.abs(segment.end-current?.end)<.001&&segment.outer===current?.outer);
    const segment=segments[selectedIndex];
    const center=segment?(segment.axis==='v'?gap.y:gap.x):0;
    const gapStart=segment?Math.max(0,center-gap.width/2-segment.start):0;
    const gapEnd=segment?Math.min(segment.end-segment.start,center+gap.width/2-segment.start):0;
    const setRange=(start,end)=>update('wallGaps',item=>{const length=segment.end-segment.start;const a=Math.max(0,Math.min(length-0.001,start));const b=Math.max(a+0.001,Math.min(length,end));item.width=b-a;const midpoint=segment.start+(a+b)/2;item.orientation=segment.axis;item.outer=segment.outer;item.wallRef=segment.ref||'';item.x=segment.axis==='v'?segment.fixed:midpoint;item.y=segment.axis==='v'?midpoint:segment.fixed;});
    return (
      <div className="inspector-form">
        <h3>Разрыв стены</h3>
        <SelectField label="Стена" value={String(Math.max(0,selectedIndex))} onChange={value=>{const target=segments[Number(value)];if(!target)return;update('wallGaps',item=>{const midpoint=(target.start+target.end)/2;item.orientation=target.axis;item.outer=target.outer;item.wallRef=target.ref||'';item.x=target.axis==='v'?target.fixed:midpoint;item.y=target.axis==='v'?midpoint:target.fixed;item.width=Math.min(item.width,target.end-target.start);});}} options={segments.map((item,index)=>({value:String(index),label:`${item.outer?'Наружная':'Внутренняя'} ${index+1}: ${item.axis==='v'?'X':'Y'}=${formatNumber(item.fixed)} м, ${formatNumber(item.start)}–${formatNumber(item.end)} м`}))}/>
        {segment?<div className="form-grid"><NumberField label="От начала стены" value={Math.round(gapStart*1000)} suffix="мм" min={0} max={Math.round((segment.end-segment.start)*1000)} step={50} onChange={value=>setRange(value/1000,gapEnd)}/><NumberField label="До точки" value={Math.round(gapEnd*1000)} suffix="мм" min={0} max={Math.round((segment.end-segment.start)*1000)} step={50} onChange={value=>setRange(gapStart,value/1000)}/></div>:null}
        <NumberField
          label="Ширина разрыва"
          value={gap.width * 1000}
          suffix="мм"
          step={50}
          onChange={(value) =>
            update("wallGaps", (item) => {
              item.width = value / 1000;
            })
          }
        />
        {segment?<button type="button" className="button" onClick={()=>setRange(0,segment.end-segment.start)}>Убрать всю стену</button>:null}
        <p className="inspector-note">Выберите стену и задайте границы разрыва от её начальной точки. Разрыв можно перетаскивать целиком; две точки по краям меняют границы и прилипают к углам стены.</p>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить разрыв
        </button>
      </div>
    );
  }
  if (pile)
    return (
      <div className="inspector-form">
        <h3>Отдельная свая</h3>
        <div className="form-grid">
          <NumberField
            label="X"
            value={pile.x}
            suffix="м"
            onChange={(value) =>
              commitPlan(next=>moveFoundationPile(next,pile,{...pile,x:value},project.settings.piles))
            }
          />
          <NumberField
            label="Y"
            value={pile.y}
            suffix="м"
            onChange={(value) =>
              commitPlan(next=>moveFoundationPile(next,pile,{...pile,y:value},project.settings.piles))
            }
          />
        </div>
        <button className="button danger-button" onClick={remove}>
          <Trash2 />
          Удалить сваю
        </button>
      </div>
    );
  return <RoomList plan={plan} issues={issues} onSelect={setSelected} />;
}

const MOBILE_TOOLS = [
  ["room", "Комната", toolIcons.room],
  ["polygon", "Свободная", toolIcons.polygon],
  ["houseContour", "Контур дома", toolIcons.houseContour],
  ["attachedContour", "Открытый контур пристройки", toolIcons.attachedContour],
  ["wall", "Перегородка", toolIcons.wall],
  ["bearingWall", "Доски / несущие", BrickWall],
  ["structuralFrame", "Каркас", PanelsTopLeft],
  ["gap", "Разрыв", toolIcons.gap],
  ["window", "Окно", toolIcons.window], ["repeatWindow", "Повторить окно", Copy],
  ["door", "Дверь", toolIcons.door],
  ["stairOpening", "Проём лестницы", toolIcons.stairOpening],
  ["dimension", "Размер", toolIcons.dimension],
  ["guide", "Направляющая", toolIcons.guide],
  ["annotation", "Надпись", toolIcons.annotation],
  ["pile", "Свая", toolIcons.pile],
  ["pileRow", "Ряд свай", toolIcons.pileRow],
  ["bindingLine", "Обвязка", toolIcons.bindingLine],
  ["terrace", "Терраса", toolIcons.terrace],
  ["porch", "Крыльцо", toolIcons.porch],
  ["delete", "Удалить", toolIcons.delete],
];

const roundDisplay = (value) => Math.round((Number(value) || 0) * 100) / 100;

function MobileStepper({ label, value, onMinus, onPlus, suffix = "м" }) {
  return (
    <div className="mobile-plan-stepper">
      <span>{label}</span>
      <div>
        <button
          type="button"
          onClick={onMinus}
          aria-label={`Уменьшить ${label} на 10 см`}
        >
          <Minus />
        </button>
        <strong>
          {roundDisplay(value).toFixed(2)} {suffix}
        </strong>
        <button
          type="button"
          onClick={onPlus}
          aria-label={`Увеличить ${label} на 10 см`}
        >
          <Plus />
        </button>
      </div>
    </div>
  );
}

function MobileSelectionAdjuster({
  project,activeFloor,calculation,
  plan,
  floorOpening,
  commitFloorOpening,
  selected,
  commitPlan,
  setSelected,
  metrics,
  foundation,
  sheetMode,
  setSheetMode,
}) {
  const swipeStartRef = useRef(null);
  const [nudgePos, setNudgePos] = useState({ right: 18, top: 44 });
  const nudgeDragRef = useRef(null);
  const get = (key) =>
    (plan[key] || []).find((item) => item.id === selected?.id);
  const update = (key, mutate) =>
    commitPlan((next) => {
      const item = (next[key] || []).find(
        (candidate) => candidate.id === selected?.id,
      );
      if (item) mutate(item);
    });
  const room = ["room", "roomLabel"].includes(selected?.type) ? get("rooms") : null;
  const annotation = selected?.type === "annotation" ? get("annotations") : null;
  const opening = selected?.type === "opening" ? get("openings") : null;
  const platform = selected?.type === "platform" ? get("platforms") : null;
  const wall = selected?.type === "wall" ? get("walls") : null;
  const binding = selected?.type === "bindingLine" ? get("bindingLines") : null;
  const dimension = selected?.type === "dimension" ? get("dimensions") : null;
  const pileRow = selected?.type === "pileRow" ? get("pileRows") : null;
  const pile = selected?.type === "pile" ? get("piles") : null;
  const gap = selected?.type === "gap" ? get("wallGaps") : null;
  const stairOpening = selected?.type === "floorOpening" ? fitFloorOpening(floorOpening, plan.house) : null;
  const step = 0.1;

  const keyForSelection = () =>
    selected?.type === "room"
      ? "rooms"
      : selected?.type === "roomLabel"
        ? "rooms"
        : selected?.type === "annotation"
          ? "annotations"
      : selected?.type === "platform"
        ? "platforms"
        : selected?.type === "opening"
          ? "openings"
          : selected?.type === "wall"
            ? "walls"
            : selected?.type === "dimension"
              ? "dimensions"
              : selected?.type === "pileRow"
                ? "pileRows"
                : selected?.type === "bindingLine"
                  ? "bindingLines"
                  : selected?.type === "gap"
                    ? "wallGaps"
                    : "piles";
  const deleteSelected = () => {
    if (!selected) return;
    if(selected.type==='railing'){commitPlan(next=>removeRailing(next,selected.id));setSelected(null);return;}
    if(selected.type==='room'&&plan.layoutMode==='walls'){
      window.alert('В режиме построения стенами удалите разделяющую стену, а не комнату.');
      return;
    }
    if (selected.type === "floorOpening") {
      commitFloorOpening({ ...floorOpening, x: 0, y: 0, width: 0, length: 0 });
      setSelected(null);
      setSheetMode("peek");
      return;
    }
    if (selected.type === "roomLabel") {
      update("rooms", item => { delete item.labelX; delete item.labelY; });
      setSelected(null);
      setSheetMode("peek");
      return;
    }
    const key = keyForSelection();
    commitPlan((next) => {
      next[key] = (next[key] || []).filter((item) => item.id !== selected.id);
    });
    setSelected(null);
    setSheetMode("peek");
  };

  const resizeRoom = (axis, delta) => {
    if (!room) return;
    update("rooms", (item) => {
      const old = boundsOf(roomPoints(item));
      const target = Math.max(0.5, (axis === "w" ? old.w : old.h) + delta);
      resizeRoomFromExterior(plan,item,axis,target);
    });
  };
  const resizeLine = (key, delta) =>
    update(key, (line) => {
      const dx = line.x2 - line.x1;
      const dy = line.y2 - line.y1;
      const len = Math.max(0.01, Math.hypot(dx, dy));
      const next = Math.max(0.1, len + delta);
      line.x2 = roundCoord(line.x1 + (dx / len) * next);
      line.y2 = roundCoord(line.y1 + (dy / len) * next);
    });
  const nudgeSelected = (dx, dy) => {
    if (selected?.type === "floorOpening") {
      commitFloorOpening({
        ...stairOpening,
        x: stairOpening.x + dx,
        y: stairOpening.y + dy,
      });
      return;
    }
    commitPlan((next) => {
      nudgePlanSelection(next, selected, dx, dy);
    });
  };

  let title = "План дома";
  let subtitle = `${formatNumber(metrics?.floorArea || plan.house.w * plan.house.h)} м²`;
  let controls = null;
  let detail = null;
  if (selected?.type === "roomLabel" && room) {
    title = `Надпись · ${room.name}`;
    subtitle = "Двигается отдельно от комнаты";
    controls = <><RoomNameField value={room.name} onChange={(name) => update("rooms", item => { item.name = name; })} /><MobileStepper label="Шрифт" value={room.labelFontSize || 22} suffix="px" onMinus={() => update("rooms", item => { item.labelFontSize = Math.max(10, (item.labelFontSize || 22) - 1); })} onPlus={() => update("rooms", item => { item.labelFontSize = Math.min(64, (item.labelFontSize || 22) + 1); })} /></>;
  } else if (annotation) {
    title = "Своя надпись";
    subtitle = annotation.text || "Примечание";
    controls = <Field label="Текст"><input value={annotation.text || ""} onChange={event => update("annotations", item => { item.text = event.target.value; })} /></Field>;
  } else if (room) {
    const b = boundsOf(roomPoints(room));
    const area = polygonArea(roomPoints(room));
    title = room.name || "Комната";
    subtitle = `${formatNumber(area)} м² по контуру · ${formatNumber(b.w)} × ${formatNumber(b.h)} м`;
    controls = (
      <>
        <RoomNameField value={room.name} onChange={(name) => update("rooms", (item) => { item.name = name; })} />
        {plan.layoutMode!=='walls'?<><MobileStepper
          label="Ширина"
          value={b.w}
          onMinus={() => resizeRoom("w", -step)}
          onPlus={() => resizeRoom("w", step)}
        />
        <MobileStepper
          label="Длина"
          value={b.h}
          onMinus={() => resizeRoom("h", -step)}
          onPlus={() => resizeRoom("h", step)}
        />
        <BearingRoomControls room={room} onChange={(key,value)=>update('rooms',item=>{item.bearingWalls={...item.bearingWalls,[key]:value};})}/></>:<p>Границы и несущие участки изменяются выбором стен на плане.</p>}
      </>
    );
    detail = (
      <div className="mobile-object-facts">
        <span>
          По контуру <b>{formatNumber(area)} м²</b>; в свету <b>{calculateClearAreas(plan).rooms[room.id]?.clearArea!=null?`${formatNumber(calculateClearAreas(plan).rooms[room.id].clearArea)} м²`:'проверить'}</b>
        </span>
        <span>
          X / Y{" "}
          <b>
            {formatNumber(b.x)} / {formatNumber(b.y)} м
          </b>
        </span>
        <span>
          Потолок{" "}
          <b>
            {room.ceilingMode === "open-rafter" ? "второй свет" : "обычный"}
          </b>
        </span>
      </div>
    );
  } else if (opening) {
    title =
      opening.type === "window"
        ? "Окно"
        : opening.doorType === "interior"
          ? "Межкомнатная дверь"
          : opening.doorType === "garage"
            ? "Ворота"
            : "Входная дверь";
    subtitle = `${formatNumber(opening.width)} × ${formatNumber(opening.height)} м`;
    controls = (
      <>
        <MobileStepper
          label="Ширина"
          value={opening.width}
          onMinus={() =>
            update("openings", (i) => {
              i.width = Math.max(0.3, roundCoord(i.width - step));
            })
          }
          onPlus={() =>
            update("openings", (i) => {
              i.width = roundCoord(i.width + step);
            })
          }
        />
        <MobileStepper
          label="Высота"
          value={opening.height}
          onMinus={() =>
            update("openings", (i) => {
              i.height = Math.max(0.5, roundCoord(i.height - step));
            })
          }
          onPlus={() =>
            update("openings", (i) => {
              i.height = roundCoord(i.height + step);
            })
          }
        />
      </>
    );
    detail = (
      <div className="mobile-object-facts">
        <span>
          Стена <b>{opening.outer ? "наружная" : "внутренняя"}</b>
        </span>
        <span>
          Положение{" "}
          <b>
            {formatNumber(opening.x)} / {formatNumber(opening.y)} м
          </b>
        </span>
      </div>
    );
  } else if (platform) {
    title = platform.kind === "porch" ? "Крыльцо" : "Терраса";
    subtitle = `${formatNumber(platform.w * platform.h)} м² · ${formatNumber(platform.w)} × ${formatNumber(platform.h)} м`;
    controls = (
      <>
        <MobileStepper
          label="Ширина"
          value={platform.w}
          onMinus={() =>
            update("platforms", (i) => {
              i.w = Math.max(0.5, roundCoord(i.w - step));
            })
          }
          onPlus={() =>
            update("platforms", (i) => {
              i.w = roundCoord(i.w + step);
            })
          }
        />
        <MobileStepper
          label="Длина"
          value={platform.h}
          onMinus={() =>
            update("platforms", (i) => {
              i.h = Math.max(0.5, roundCoord(i.h - step));
            })
          }
          onPlus={() =>
            update("platforms", (i) => {
              i.h = roundCoord(i.h + step);
            })
          }
        />
      </>
    );
  } else if (wall || binding || dimension || pileRow) {
    const item = wall || binding || dimension || pileRow;
    const key = wall
      ? "walls"
      : binding
        ? "bindingLines"
        : dimension
          ? "dimensions"
          : "pileRows";
    const length = Math.hypot(item.x2 - item.x1, item.y2 - item.y1);
    title = wall
      ? "Перегородка"
      : binding
        ? "Обвязка"
        : dimension
          ? "Размер"
          : "Ряд свай";
    subtitle = `${formatNumber(length)} м`;
    controls = (
      <MobileStepper
        label="Длина"
        value={length}
        onMinus={() => resizeLine(key, -step)}
        onPlus={() => resizeLine(key, step)}
      />
    );
  } else if (gap) {
    title = "Разрыв стены";
    subtitle = `${formatNumber(gap.width)} м`;
    controls = (
      <MobileStepper
        label="Ширина"
        value={gap.width}
        onMinus={() =>
          update("wallGaps", (i) => {
            i.width = Math.max(0.1, roundCoord(i.width - step));
          })
        }
        onPlus={() =>
          update("wallGaps", (i) => {
            i.width = roundCoord(i.width + step);
          })
        }
      />
    );
  } else if (pile) {
    title = "Свая";
    subtitle = `X ${formatNumber(pile.x)} · Y ${formatNumber(pile.y)} м`;
  } else if (stairOpening) {
    title = "Лестничный проём";
    subtitle = `${formatNumber(stairOpening.width * stairOpening.length)} м² · ${formatNumber(stairOpening.width)} × ${formatNumber(stairOpening.length)} м`;
    controls = (
      <>
        <MobileStepper label="Ширина" value={stairOpening.width} onMinus={() => commitFloorOpening({ ...stairOpening, width: Math.max(0.5, stairOpening.width - step) })} onPlus={() => commitFloorOpening({ ...stairOpening, width: stairOpening.width + step })} />
        <MobileStepper label="Длина" value={stairOpening.length} onMinus={() => commitFloorOpening({ ...stairOpening, length: Math.max(0.5, stairOpening.length - step) })} onPlus={() => commitFloorOpening({ ...stairOpening, length: stairOpening.length + step })} />
        <MobileStepper label="Ступеней на схеме" value={stairOpening.stepCount||12} onMinus={() => commitFloorOpening({ ...stairOpening, stepCount:Math.max(1,(stairOpening.stepCount||12)-1) })} onPlus={() => commitFloorOpening({ ...stairOpening, stepCount:Math.min(60,(stairOpening.stepCount||12)+1) })} />
      </>
    );
  }

  const canNudge = Boolean(
    selected &&
    (room ||
      opening ||
      wall ||
      binding ||
      dimension ||
      pileRow ||
      platform ||
      pile ||
      gap ||
      annotation ||
      stairOpening),
  );
  const beginSwipe = (event) => {
    swipeStartRef.current = event.clientY;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const endSwipe = (event) => {
    if (swipeStartRef.current == null) return;
    const delta = event.clientY - swipeStartRef.current;
    swipeStartRef.current = null;
    const order = ["peek", "compact", "full"];
    let index = order.indexOf(sheetMode);
    if (delta < -28) index = Math.min(2, index + 1);
    if (delta > 28) index = Math.max(0, index - 1);
    setSheetMode(order[index]);
  };
  const homeFacts = (
    <div className="mobile-house-summary-grid">
      <span>
        Дом{" "}
        <b>
          {formatNumber(plan.house.w, 2)} × {formatNumber(plan.house.h, 2)} м
        </b>
      </span>
      <span>
        Площадь{" "}
        <b>
          {formatNumber(metrics?.floorArea || plan.house.w * plan.house.h)} м²
        </b>
      </span>
      <span>
        Комнат <b>{(plan.rooms || []).length}</b>
      </span>
      <span>
        Перегородки <b>{formatNumber(metrics?.partitionLength || 0)} м</b>
      </span>
      <span>
        Сваи <b>{foundation?.totalPiles || 0} шт</b>
      </span>
      <span>
        Обвязка <b>{formatNumber(foundation?.bindingLength || 0)} м</b>
      </span>
    </div>
  );

  const dragNudgeStart = (event) => {
    event.preventDefault();
    nudgeDragRef.current = {
      x: event.clientX,
      y: event.clientY,
      start: { ...nudgePos },
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const dragNudgeMove = (event) => {
    if (!nudgeDragRef.current) return;
    const dx = event.clientX - nudgeDragRef.current.x,
      dy = event.clientY - nudgeDragRef.current.y;
    setNudgePos({
      right: Math.max(4, nudgeDragRef.current.start.right - dx),
      top: Math.max(
        18,
        Math.min(
          78,
          nudgeDragRef.current.start.top + (dy / window.innerHeight) * 100,
        ),
      ),
    });
  };
  const dragNudgeEnd = () => {
    nudgeDragRef.current = null;
  };

  return (
    <>
      <section
        className={`mobile-selection-sheet mode-${sheetMode} ${selected ? "has-selection" : "no-selection"}`}
      >
        <button
          className="mobile-sheet-swipe-handle"
          type="button"
          onPointerDown={beginSwipe}
          onPointerUp={endSwipe}
          onClick={() =>
            setSheetMode(
              sheetMode === "peek"
                ? "compact"
                : sheetMode === "compact"
                  ? "full"
                  : "compact",
            )
          }
        >
          <span className="mobile-sheet-grabber" />
          <div className="mobile-sheet-peek-copy">
            <strong>{title}</strong>
            <small>{subtitle}</small>
          </div>
        </button>
        {sheetMode !== "peek" ? (
          <div className="mobile-sheet-body">
            {selected ? (
              <>
                <header>
                  <div>
                    <strong>{title}</strong>
                    <small>{subtitle}</small>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setSheetMode("peek");
                    }}
                  >
                    <X />
                  </button>
                </header>
                {sheetMode!=='full'&&opening?.type==='window'&&<Suspense fallback={null}><WindowReplacement key={opening.id} opening={opening} calculation={calculation}/></Suspense>}
                <div className="mobile-stepper-grid">{controls}</div>
                {detail}
                <div className="mobile-selection-actions">
                  <button
                    className="mobile-delete-selection"
                    type="button"
                    onClick={deleteSelected}
                  >
                    <Trash2 />
                    Удалить
                  </button>
                </div>
              </>
            ) : (
              <>
                <header>
                  <div>
                    <strong>Параметры дома</strong>
                    <small>Контроль плана</small>
                  </div>
                </header>
                {homeFacts}
              </>
            )}
            {sheetMode === "full" ? (
              <div className="mobile-sheet-full">
                {selected ? (
                  <>
                    <div className="mobile-full-section-title">
                      Подробные параметры
                    </div>
                    <div className="mobile-selection-inspector">
                      {selected.type === "floorOpening" ? (
                        <FloorOpeningInspector floorOpening={floorOpening} house={plan.house} commitFloorOpening={commitFloorOpening} setSelected={setSelected} />
                      ) : (
                        <Inspector calculation={calculation} activeFloor={activeFloor} partitionDefaults={project.settings.sip}
                          plan={plan}
                          mainRoof={project.settings.roof}
                          selected={selected}
                          commitPlan={commitPlan}
                          issues={[]}
                          setSelected={setSelected}
                        />
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mobile-full-section-title">
                      Геометрия проекта
                    </div>
                    <div className="mobile-house-summary-grid extended">
                      <span>
                        Высота стен <b>{formatNumber(plan.wallHeight)} м</b>
                      </span>
                      <span>
                        Наружная стена{" "}
                        <b>{Math.round((plan.wallThickness || 0) * 1000)} мм</b>
                      </span>
                      <span>
                        Перегородка{" "}
                        <b>
                          {Math.round((plan.partitionThickness || 0) * 1000)} мм
                        </b>
                      </span>
                      <span>
                        Размеры{" "}
                        <b>{plan.showDimensions !== false ? "вкл" : "выкл"}</b>
                      </span>
                      <span>
                        Сваи <b>{plan.showPiles !== false ? "вкл" : "выкл"}</b>
                      </span>
                      <span>
                        Обвязка{" "}
                        <b>{plan.showBinding !== false ? "вкл" : "выкл"}</b>
                      </span>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
      {canNudge ? (
        <div
          className="mobile-room-nudge nudge-floating"
          style={{ right: nudgePos.right, top: `${nudgePos.top}%` }}
        >
          <button
            className="up"
            type="button"
            onClick={() => nudgeSelected(0, -step)}
          >
            ↑
          </button>
          <button
            className="left"
            type="button"
            onClick={() => nudgeSelected(-step, 0)}
          >
            ←
          </button>
          <button
            className="center"
            type="button"
            onPointerDown={dragNudgeStart}
            onPointerMove={dragNudgeMove}
            onPointerUp={dragNudgeEnd}
            onPointerCancel={dragNudgeEnd}
            aria-label="Перетащить блок стрелок"
          >
            <span>•</span>
          </button>
          <button
            className="right"
            type="button"
            onClick={() => nudgeSelected(step, 0)}
          >
            →
          </button>
          <button
            className="down"
            type="button"
            onClick={() => nudgeSelected(0, step)}
          >
            ↓
          </button>
        </div>
      ) : null}
    </>
  );
}

function PlanLibraryThumbnail({ plan }) {
  const contour = houseContourPoints(plan);
  const host = plan.existingBuilding?.points || [];
  const bounds = boundsOf([...contour,...host]);
  const padding = Math.max(bounds.w, bounds.h) * 0.08 || 0.5;
  const points = (items) => items.map((point) => `${point.x},${point.y}`).join(" ");
  return (
    <svg className="plan-library-thumbnail" viewBox={`${bounds.x - padding} ${bounds.y - padding} ${bounds.w + padding * 2} ${bounds.h + padding * 2}`} role="img" aria-label="Миниатюра плана">
      <defs><pattern id="library-grid" width="0.5" height="0.5" patternUnits="userSpaceOnUse"><path d="M .5 0 L 0 0 0 .5" fill="none" stroke="#dce7d8" strokeWidth="0.018" /></pattern></defs>
      <rect x={bounds.x - padding} y={bounds.y - padding} width={bounds.w + padding * 2} height={bounds.h + padding * 2} fill="url(#library-grid)" />
      {host.length>=3?<polygon points={points(host)} fill="#cbd5e1" fillOpacity=".5" stroke="#64748b" strokeWidth="0.08" strokeDasharray="0.15 0.08" />:null}
      {(plan.rooms || []).map((room) => <polygon key={room.id} points={points(roomPoints(room))} fill="#f6f3dd" stroke="#75826f" strokeWidth="0.045" />)}
      {plan.house?.contourDefined!==false?<polygon points={points(contour)} fill="none" stroke="#172018" strokeWidth="0.16" strokeLinejoin="round" />:null}
      {plan.attachment?.sharedEdges?.map((edge,i)=><line key={i} x1={edge.a.x} y1={edge.a.y} x2={edge.b.x} y2={edge.b.y} stroke="#2563eb" strokeWidth="0.1" />)}
      {(plan.walls || []).map((wall) => <line key={wall.id} x1={wall.x1} y1={wall.y1} x2={wall.x2} y2={wall.y2} stroke="#344238" strokeWidth="0.09" />)}
      {(plan.openings || []).map((opening) => <circle key={opening.id} cx={opening.x} cy={opening.y} r="0.11" fill={opening.type === "window" ? "#36a9c4" : "#d47a22"} />)}
    </svg>
  );
}

function PlanLibraryModal({ entries, syncState, onRefresh, onClose, onOpen, onEdit, onRename, onShare, onDelete, onCreateFolder, onRenameFolder, onDeleteFolder, onMove, onCopy, onRestore, onDeleteForever }) {
  const [folderId, setFolderId] = useState('');
  const [showTrash, setShowTrash] = useState(false);
  const [movingId, setMovingId] = useState('');
  const [destination, setDestination] = useState('');
  const folders = entries.filter(item => item.kind === 'folder' && !item.deletedAt);
  const currentFolder = folders.find(item => item.id === folderId);
  const activeFolderId = currentFolder?.id || '';
  const visible = entries.filter(item => showTrash
    ? item.kind !== 'folder' && item.deletedAt
    : !item.deletedAt && (item.kind === 'folder' ? (item.parentId || '') === activeFolderId : (item.folderId || '') === activeFolderId));
  return (
    <div className="plan-library-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="plan-library-modal" role="dialog" aria-modal="true" aria-label="Библиотека планов">
        <header>
          <div><h2>Библиотека планов</h2><p>Планы и папки сохраняются вместе с библиотекой. Удалённый план можно восстановить из корзины. Сотрудникам изменения синхронизируются с сервером.</p></div>
          <button type="button" aria-label="Закрыть библиотеку планов" onClick={onClose}><X /></button>
        </header>
        <div className="plan-library-toolbar">
          {showTrash ? <button className="button secondary" type="button" onClick={() => setShowTrash(false)}>← К планам</button>
            : activeFolderId ? <button className="button secondary" type="button" onClick={() => setFolderId(currentFolder.parentId || '')}>← {currentFolder.name}</button>
              : <strong>Все папки и планы</strong>}
          <span className="plan-library-toolbar-spacer" />
          {!showTrash ? <button className="button secondary" type="button" onClick={() => onCreateFolder(activeFolderId)}><FolderPlus />Создать папку</button> : null}
          <button className="button secondary" type="button" aria-pressed={showTrash} onClick={() => setShowTrash(value => !value)}><Trash2 />Корзина ({entries.filter(item => item.deletedAt && item.kind !== 'folder').length})</button>
          {onRefresh ? <button className="button secondary" type="button" onClick={onRefresh}><RotateCw />Обновить общую библиотеку</button> : null}
        </div>
        {syncState ? <p className={`plan-library-sync-status ${syncState.status}`} role="status">{syncState.message}</p> : null}
        <div className="plan-library-grid">
          {!showTrash ? visible.filter(item => item.kind === 'folder').map(folder => <article className="plan-library-folder" key={folder.id}>
            <button type="button" className="plan-library-folder-open" onClick={() => setFolderId(folder.id)}><Folder /><strong>{folder.name}</strong><small>{entries.filter(item => !item.deletedAt && item.kind !== 'folder' && item.folderId === folder.id).length} планов</small></button>
            <div className="plan-library-actions"><button className="button secondary" type="button" onClick={() => onRenameFolder(folder)}>Переименовать</button><button className="button danger" type="button" onClick={() => onDeleteFolder(folder)}>Удалить папку</button></div>
          </article>) : null}
          {visible.filter(item => item.kind !== 'folder').map((entry) => {
            const snapshot = entry.project || {};
            const savedPlan = snapshot.plan || entry.plan;
            const settings = snapshot.settings || {};
            const floors = Math.max(1, Number(snapshot.meta?.floors) || 1);
            const area = savedPlan.house?.contourDefined===false?0:Math.abs(polygonArea(houseContourPoints(savedPlan)));
            const roofNames = { gable: "двухскатная", hip: "вальмовая", shed: "односкатная", flat: "плоская" };
            const partition = settings.sip?.partitionType === "sip"
              ? `SIP ${settings.sip.partitionThickness || 124} мм`
              : `каркас ${(settings.sip?.partitionFrameSection || "50x100").replace("x", "×")}`;
            return (
              <article className="plan-library-card" key={entry.id}>
                <PlanLibraryThumbnail plan={savedPlan} />
                <div className="plan-library-card-body">
                  <div className="plan-library-card-title"><div><strong>{entry.name}</strong><small>{entry.preset ? "Готовый шаблон" : entry.savedAt ? `Сохранено ${formatSavedAt(entry.savedAt)}` : "Старый эскиз"}</small></div><div className={`plan-library-total${entry.priceMode === "current" ? " current" : ""}`}><span>{entry.priceMode === "current" ? "По текущему прайсу" : "Итого"}</span><strong>{entry.priceSnapshot?.total ? formatMoney(entry.priceSnapshot.total) : "После пересчёта"}</strong></div></div>
                  <div className="plan-library-parameters">
                    <span><small>Габариты</small><b>{formatNumber(savedPlan.house.w, 2)} × {formatNumber(savedPlan.house.h, 2)} м</b></span>
                    <span><small>Площадь</small><b>{formatNumber(area)} м²</b></span>
                    <span><small>Этажи</small><b>{floors}</b></span>
                    <span><small>Стены</small><b>{Math.round((savedPlan.wallThickness || 0.174) * 1000)} мм</b></span>
                    <span><small>Перегородки</small><b>{partition}</b></span>
                    <span><small>Кровля</small><b>{roofNames[settings.roof?.form] || "по проекту"}</b></span>
                  </div>
                  <div className="plan-library-actions">
                    {showTrash ? <><button className="button primary" type="button" onClick={() => onRestore(entry)}>Восстановить</button>{!entry.preset ? <button className="button danger" type="button" onClick={() => onDeleteForever(entry)}>Удалить окончательно</button> : null}</> : <>
                      <button className="button primary" type="button" onClick={() => onOpen(entry)}>Открыть</button>
                      {!entry.preset ? <button className="button secondary" type="button" onClick={() => onEdit(entry)}>Изменить</button> : null}
                      {!entry.preset ? <button className="button secondary" type="button" onClick={() => onRename(entry)}>Переименовать</button> : null}
                      {!entry.preset ? <button className="button secondary" type="button" onClick={() => onCopy(entry)}><Copy />Копировать</button> : null}
                      {!entry.preset ? <button className="button secondary" type="button" onClick={() => { setMovingId(entry.id); setDestination(entry.folderId || ''); }}><MoveRight />Переместить</button> : null}
                      <button className="button secondary" type="button" onClick={() => onShare(entry)}><Share2 />Поделиться</button>
                      <button className="button danger" type="button" onClick={() => onDelete(entry)}><Trash2 />В корзину</button>
                    </>}
                  </div>
                  {movingId === entry.id ? <div className="plan-library-move"><label>Папка назначения <select value={destination} onChange={event => setDestination(event.target.value)}><option value="">Без папки</option>{folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label><button className="button primary" type="button" disabled={destination === (entry.folderId || '')} onClick={() => { onMove(entry, destination); setMovingId(''); }}>Переместить</button><button className="button secondary" type="button" onClick={() => setMovingId('')}>Отмена</button></div> : null}
                </div>
              </article>
            );
          })}
          {!visible.length ? <p className="plan-library-empty">{showTrash ? 'Корзина пуста' : 'В этой папке пока нет планов'}</p> : null}
        </div>
      </section>
    </div>
  );
}

function RoofPlanSelectionInspector({selection,project,commit,roofAxes,calculation}){
 const member=project.settings.productionCutting.roofSupports.find(s=>s.id===selection.id),line=roofAxes.find(l=>l.id===selection.id);
 const update=patch=>commit(next=>{Object.assign(next.settings.productionCutting.roofSupports.find(s=>s.id===member.id),patch);return next;});
 if(member)return <div className="inspector-form"><h3>{member.name||'Опора кровли'}</h3><label>Сечение, мм<input value={member.profile} onChange={e=>update({profile:e.target.value})}/></label><NumberField label="Отметка начала" suffix="мм" value={member.z1} min={0} onChange={z1=>update({z1})}/><NumberField label="Отметка конца" suffix="мм" value={member.z2} min={0} onChange={z2=>update({z2})}/><label>Рабочий узел<textarea value={member.nodeRef||''} onChange={e=>update({nodeRef:e.target.value})}/></label><p>Концы и положение перемещаются на плане. Проверьте опирание и соединения по рабочему проекту.</p></div>;
 if(line){const change=patch=>commit(next=>saveRoofLines(next,calculation,roofAxes.map(l=>l.id===line.id?{...l,...patch}:l)));return <div className="inspector-form"><h3>{line.name}</h3><NumberField label="Начало прогона" suffix="м" value={line.start} min={0} max={line.end-.3} onChange={start=>change({start:Math.min(line.end-.3,Math.max(0,start))})}/><NumberField label="Конец прогона" suffix="м" value={line.end} min={line.start+.3} max={line.length} onChange={end=>change({end:Math.max(line.start+.3,Math.min(line.length,end))})}/><NumberField label="Отступ прогона" suffix="м" value={line.offset} min={.05} max={line.span-.05} onChange={offset=>change({offset:Math.max(.05,Math.min(line.span-.05,offset))})}/></div>;}
 return <p>Опорная рама. Геометрия её деталей редактируется в разделе «Производство и раскрой».</p>;
}

export default function PlanScreen({ openSections, onNavigate, planCommand, onPlanCommandHandled, viewMode = "plan" }) {
  const [isPhone,setIsPhone]=useState(()=>window.matchMedia('(max-width:700px)').matches);
  useEffect(()=>{const query=window.matchMedia('(max-width:700px)'),change=()=>setIsPhone(query.matches);query.addEventListener('change',change);return()=>query.removeEventListener('change',change);},[]);
  const team = useTeam();
  const { project, activeTabId, openTab, attachLibrary, commit, undo:undoProject, redo:redoProject, canUndo, canRedo } = useProject();
  const [wallDraft,setWallDraft]=useState(null);
  const [displayFaces,setDisplayFaces]=useState(true);
  const [wallSetup,setWallSetup]=useState(false);
  const deskApi=useRef(null);
  const [partitionPoint,setPartitionPoint]=useState(null);
  const [partitionSketch,setPartitionSketch]=useState(false);
  const [partitionDraftOpen,setPartitionDraftOpen]=useState(false);
  const [activeTool, setTool] = useState("select");
  const tool = planToolPhase(activeTool, project.plan);
  const [mobileToolLabel,setMobileToolLabel]=useState(''),mobileToolLabelTimer=useRef(null);
  useEffect(()=>()=>clearTimeout(mobileToolLabelTimer.current),[]);
  const announceMobileTool=event=>{
    if(!isPhone)return;
    const button=event.target.closest?.('.planner-tools button,.plan-canvas-toolbars button');
    if(!button)return;
    const label=button.getAttribute('aria-label')||button.title||button.textContent?.trim();
    if(!label)return;
    clearTimeout(mobileToolLabelTimer.current);setMobileToolLabel({text:label.replace(/^Настроить слой /,''),id:Date.now()});
    mobileToolLabelTimer.current=setTimeout(()=>setMobileToolLabel(''),1500);
  };
  const [bearingSelection,setBearingSelection]=useState([]),[bearingByLine,setBearingByLine]=useState(true),[bearingProfile,setBearingProfile]=useState("45x145");
  const [mobilePlanEditing, setMobilePlanEditing] = useState(true);
  const [stairPreset,setStairPreset]=useState({stairType:'straight',contourMode:'rectangle'});
  const [activeFloor, setActiveFloor] = useState(1);
  const [activeLayer, setActiveLayer] = useState("plan");
  const [group,setGroup]=useState(''),[layerMenu,setLayerMenu]=useState(false);
  const [viewFlags,setViewFlags]=useState({}),[nodeIndex,setNodeIndex]=useState(0);
  const dockApi=useRef(null),dockTap=useRef(null);
  const [dockSurface,setDockSurface]=useState(null),[resizeAxis,setResizeAxis]=useState('');
  const patchView=diff=>setViewFlags(old=>({...old,...diff}));
  const [foundationGridOpen,setFoundationGridOpen]=useState(false);
  const [selected, setSelected] = useState(null);
  const undo=useCallback(()=>{setSelected(null);undoProject();},[undoProject]);
  const redo=useCallback(()=>{setSelected(null);redoProject();},[redoProject]);
  const [sourceFocus,setSourceFocus]=useState(null);
  useEffect(()=>{
    try {
      const raw=sessionStorage.getItem('eft-drawing-plan-focus');
      if(!raw)return;sessionStorage.removeItem('eft-drawing-plan-focus');
      const target=JSON.parse(raw),floor=Number(target.floor),targetPlan=floor===1?project.plan:project.upperFloors?.[floor-2];
      if(!targetPlan||![1,2].includes(floor)||![target.a,target.b].every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)))return;
      setActiveFloor(floor);setSourceFocus(target);setTool('select');
      const source=target.source;
      if(source?.kind==='plan-wall'&&targetPlan.walls?.some(w=>w.id===source.id))setSelected({type:'wall',id:source.id});
      else if(source?.kind==='room-side'&&targetPlan.rooms?.some(r=>r.id===source.id))setSelected({type:'room',id:source.id});
      else setSelected({type:'houseContour',id:'house'});
    } catch { /* A stale or malformed navigation hint must not modify the plan. */ }
  },[]);
  const [studio,setStudio]=useState(null);
  const [frameWall,setFrameWall]=useState(null);
  const [frameTool,setFrameTool]=useState("select");
  const [frameSelection,setFrameSelection]=useState(null);
  const [polygonDraft, setPolygonDraft] = useState([]);
  const [viewportZoom, setViewportZoom] = useState(() =>
    Math.max(35, Math.min(2000, Number(project?.plan?.zoom) || 100)),
  );
  const [viewportPan, setViewportPan] = useState({ x: 0, y: 0 });
  const [viewportRotation,setViewportRotation]=useState(0);
  const [isPlanFullscreen, setIsPlanFullscreen] = useState(viewMode === "plan");
  const [floatingModel,setFloatingModel]=useState(false);
  const [splitViews,setSplitViews]=useState(null);
  const mobileDesk=isPhone && isPlanFullscreen && viewMode==='plan';
  const pair=mobileDesk?splitViews:null;
  const positionOf=id=>pair ? (pair[0]===id?'top':pair[1]===id?'bottom':'off') : undefined;
  const choosePair=views=>{
    setFloatingModel(false);
    setShowFullscreenInspector(false);
    setSplitViews(views);
  };
  const revealCompanion=(id,anchor='plan')=>{
    if(!isPhone){desktop.show(id);return;}
    if(!pair){setFloatingModel(false);setShowFullscreenInspector(true);return;}
    if(!pair.includes(id))choosePair(pair.map(v=>v===anchor?v:id));
  };
  useEffect(()=>{
    if(!mobileDesk){setSplitViews(null);setFloatingModel(false);}
  },[mobileDesk]);
  const [sceneSelection,setSceneSelection]=useState(null);
  useEffect(()=>{setSceneSelection(null);},[activeTabId,activeLayer]);
  const handle3DSelection=selection=>{if(selection.refresh){setSceneSelection(previous=>previous?.id===selection.id?selection:previous);return;}setSceneSelection(selection);setInspectorTab('element');
    if(mobileDesk&&!pair) choosePair(['model','parameters']);
    else revealCompanion('parameters','model');};
  const [plan3DMode,setPlan3DMode]=useState('3d');
  const [plan3DPreferences,setPlan3DPreferences]=useState(null);
  const plan3DCameraRef=useRef(null);
  const planHeaderRootRef=useRef(null),plannerShellRef=useRef(null);
  const desktop=useDesktopViews(plannerShellRef,!isPhone && viewMode==='plan',isPlanFullscreen);
  const planVisible=isPhone||desktop.visible.includes('plan');
  useLayoutEffect(()=>{
    const root=planHeaderRootRef.current,header=root?.querySelector(':scope > .screen-header');
    if(!root||!header)return;
    const measure=()=>root.style.setProperty('--plan-actions-height',`${header.getBoundingClientRect().height}px`);
    const observer=new ResizeObserver(measure);observer.observe(header);measure();
    return ()=>observer.disconnect();
  },[mobilePlanEditing]);
  const [inspectorTab,setInspectorTab]=useState('house');
  const [parameterSection, setParameterSection] = useState('');
  const [parameterNavigationKey, setParameterNavigationKey] = useState(0);
  // Reopen the section at the top even when the target is already active.
  const openParameterSection = id => {
    setParameterSection(id);
    setParameterNavigationKey(key => key + 1);
  };
  const [directEstimatePrint,setDirectEstimatePrint]=useState(false);
  const finishEstimatePrint=useCallback(()=>setDirectEstimatePrint(false),[]);
  const [showFullscreenInspector,setShowFullscreenInspector]=useState(()=>window.innerWidth>700);
  const docked=!!studio||frameWall!==null;
  useEffect(()=>{if(isPhone&&(tool!=='select'||docked))setShowFullscreenInspector(false)},[isPhone,tool,docked]);
  const inspectorVisible=isPhone?showFullscreenInspector:desktop.visible.includes('parameters');

  const [gridVisible, setGridVisible] = useState(true);
  const [sheetMode, setSheetMode] = useState("peek");
  const [transferStatus, setTransferStatus] = useState("");
  const [stairSetupRequired, setStairSetupRequired] = useState(false);
  const planFileRef = useRef(null);
  const inspectorRef = useRef(null);
  const plannerCanvasRef = useRef(null),planToolbarsRef=useRef(null);
  useLayoutEffect(()=>{
    const toolbar=planToolbarsRef.current,shell=plannerShellRef.current;if(!toolbar||!shell)return;
    const measure=()=>shell.style.setProperty('--plan-toolbar-height',`${Math.ceil(toolbar.getBoundingClientRect().height)}px`);
    const observer=new ResizeObserver(measure);observer.observe(toolbar);measure();return()=>observer.disconnect();
  },[viewMode,isPhone,mobilePlanEditing,isPlanFullscreen,activeTool]);
  useEffect(() => {
    if (selected || activeLayer !== 'plan' || (polygonDraft.length && tool !== 'select')) setInspectorTab('element');
    else setInspectorTab('house');
  }, [selected, activeLayer, tool, polygonDraft.length]);
  const scrollToPlanCanvas = () =>
    window.requestAnimationFrame(() =>
      plannerCanvasRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  const [libraryPlans, setLibraryPlans] = useState(readPlanLibrary);
  useEffect(() => {
    const readLatest = () => setLibraryPlans(readPlanLibrary());
    const onStorage = (event) => { if (event.key === PLAN_LIBRARY_KEY) readLatest(); };
    window.addEventListener('eft:plan-library-synced', readLatest);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('eft:plan-library-synced', readLatest); window.removeEventListener('storage', onStorage); };
  }, []);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [editingLibraryIds, setEditingLibraryIds] = useState(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem('eft-plan-library-edit') || '{}');
      return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    }
    catch { return {}; }
  });
  const editingLibraryId = editingLibraryIds[activeTabId] || null;
  const setEditingLibraryId = id => setEditingLibraryIds(current => {
    const next = { ...current };
    if (id) next[activeTabId] = id;
    else delete next[activeTabId];
    return next;
  });
  useEffect(() => {
    try { sessionStorage.setItem('eft-plan-library-edit', JSON.stringify(editingLibraryIds)); }
    catch { /* Editing remains available until this tab closes. */ }
  }, [editingLibraryIds]);
  const floorCount = Math.max(1, Math.min(2, Number(project.meta?.floors) || 1));
  const plan =
    activeFloor === 1
      ? project.plan
      : project.upperFloors?.[activeFloor - 2] || project.plan;
  const stairOpenings=floorCount>1?getFloorOpenings(project.upperFloors?.[0]):[];
  const floorOpening=stairOpenings.find(o=>selected?.type==='floorOpening'&&o.id===selected.id)||stairOpenings[0]||null;
  const floorOpeningArea=floorOpeningSummary({floorOpenings:stairOpenings}).area;
  useEffect(()=>{setViewFlags({});setLayerMenu(false);setGroup('');setNodeIndex(0);setFrameWall(null);setDockSurface(null);setStudio(null)},[activeFloor,activeTabId]);
  const visibleLayers={...planLayerVisibility(plan),dims:plan.showDimensions!==false,labels:plan.showLabels!==false,
    furniture:true,nodes:false,purlins:false,rafters:false,opacity:75,...viewFlags};
  const displayPlan=useMemo(()=>({...plan,showDimensions:visibleLayers.dims,showLabels:visibleLayers.labels,
    showPiles:visibleLayers.piles,showBinding:visibleLayers.binding,showPlan:visibleLayers.plan,showRoof:visibleLayers.roof}),
    [plan,visibleLayers.dims,visibleLayers.labels,visibleLayers.piles,visibleLayers.binding,visibleLayers.plan,visibleLayers.roof]);
  const furnishings=visibleLayers.furniture?project.placement.items.filter(i=>i.layer==='furniture'&&i.floor===activeFloor):[];
  const commitPlan = useCallback(
    (mutate) =>
      commit((next) => {
        if (activeFloor === 1) { const before=structuredClone(next.plan);mutate(next.plan,next);if(next.plan.layoutMode==='walls'&&before.layoutMode==='walls')for(const room of next.plan.rooms.filter(r=>!before.rooms.some(old=>old.id===r.id)))addRoomWalls(next.plan,room,()=>uid('wall'));preservePlanAttachments(next.plan,before);rebuildWallRooms(next.plan,()=>uid('room')); }
        else {
          ensureProjectFloorCount(next, Math.max(2, activeFloor));
          const before=structuredClone(next.upperFloors[activeFloor-2]);
          mutate(next.upperFloors[activeFloor - 2],next);
          if(next.upperFloors[activeFloor-2].layoutMode==='walls'&&before.layoutMode==='walls')for(const room of next.upperFloors[activeFloor-2].rooms.filter(r=>!before.rooms.some(old=>old.id===r.id)))addRoomWalls(next.upperFloors[activeFloor-2],room,()=>uid('wall'));
          preservePlanAttachments(next.upperFloors[activeFloor-2],before);
          rebuildWallRooms(next.upperFloors[activeFloor-2],()=>uid('room'));
        }
        releasePlanLinkedQuantityOverrides(next);
        return next;
      }),
    [activeFloor, commit],
  );
  const commitFloorOpening = useCallback(
    (opening) =>
      commit((next) => {
        ensureProjectFloorCount(next, 2);
        const upperPlan = next.upperFloors[0];
        const previous = fitFloorOpening(getFloorOpenings(upperPlan).find(o=>o.id===opening.id), upperPlan.house);
        const fitted = fitFloorOpening(opening, upperPlan.house);
        replaceFloorOpening(upperPlan,fitted);
        if (["x", "y", "width", "length", "contourMode"].some((key) => previous[key] !== fitted[key])||(fitted.contourMode==='stair'&&['stairType','direction'].some(key=>previous[key]!==fitted[key])))
          releasePlanLinkedQuantityOverrides(next);
        return next;
      }),
    [commit],
  );
  const resizeHouse = useCallback(
    (width, height) =>
      commit((next) => {
        if (activeFloor === 1) resizeProjectHouse(next, width, height);
        else {
          ensureProjectFloorCount(next, activeFloor);
          const target = next.upperFloors[activeFloor - 2];
          resizePlanToHouse(target, width, height);
        }
        releasePlanLinkedQuantityOverrides(next);
        return next;
      }),
    [activeFloor, commit],
  );
  const commitRoof = useCallback(
    (key, value) =>
      commit((next) => {
        if (key === 'shape') Object.assign(next.settings.roof,roofFormPatch(next.settings.roof,value));
        else next.settings.roof[key] = value;
        if (key === "includeCovering") {
          next.settings.roof.showRoofCover = value;
          next.settings.roof.showLath = value;
          if (!value) next.settings.roof.showCounterLath = false;
        }
        if (["rafterSystem", "rafterStep", "rafterSection"].includes(key))
          next.settings.roof.structureMode = "manual";
        if (!key.startsWith("show"))
          releasePlanLinkedQuantityOverrides(next);
        return next;
      }),
    [commit],
  );
  const metrics = useMemo(() => calculatePlanMetrics(plan), [plan]);
  const foundation = useMemo(
    () => calculateFoundation(project.plan, project.settings.piles),
    [project.plan, project.settings.piles],
  );
  const projectCalculation = useMemo(() => calculateProject(project,{nodeTypeRules:team.nodeTypeRules}), [project,team.nodeTypeRules]);
  const needRefs=visibleLayers.nodes||visibleLayers.purlins||visibleLayers.rafters||visibleLayers.frame;
  const references=useMemo(()=>{
    if(!needRefs)return null;
    try{return partitionOverlays(project,projectCalculation)}
    catch(error){return {error:error.message,piles:[],base:[],purlins:[],nodes:[],roof:[],rafters:[]}}
  },[needRefs,project,projectCalculation]);
  const nodeList=useMemo(()=>bearingNodes(references,plan),[references,plan]);
  const workbench={refs:references,points:nodeList,index:nodeIndex<nodeList.length?nodeIndex:0,state:visibleLayers,
    wall:frameWall!==null||studio?dockSurface:null,desk:tool==='partitionDesk',pick:tool==='select'?setNodeIndex:null};
  const [quickEstimateOpen,setQuickEstimateOpen]=useState(false);
  const planAdjustedTotal=useMemo(()=>calculateAdjustedPrice(project,projectCalculation).total,[project,projectCalculation]);
  const roofAxes=roofPlanLines(project,projectCalculation);
  const bearingChoices=useMemo(()=>selectableBearingEdges(plan),[plan]);
  const selectedMaterials = new Set(bearingChoices.filter(edge => bearingSelection.includes(edge.key))
    .map(edge => edge.partitionType === 'sip'
      ? `sip${edge.sipThickness || project.settings.sip.partitionThickness}`
      : edge.partitionType));
  useEffect(()=>setBearingSelection([]),[activeFloor]);
  const estimatePreview = useMemo(() => {
    const adjusted = adjustedEstimateCalculation(project, projectCalculation);
    const client = buildClientEstimate(adjusted, project.settings.print || {});
    const sections = client.sections.map(section=>({
      ...section, amount: sectionAmount(section.lines),
    }));
    return { adjusted, client: { ...client, sections } };
  }, [project, projectCalculation]);

  useEffect(() => {
    if (activeFloor > floorCount) setActiveFloor(floorCount);
  }, [activeFloor, floorCount]);
  useEffect(() => {
    if (!isPlanFullscreen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isPlanFullscreen]);
  const addSecondFloor = (startStairOpening = false) => {
    commit((next) => {
      ensureProjectFloorCount(next, 2);
      releasePlanLinkedQuantityOverrides(next);
      return next;
    });
    setActiveFloor(startStairOpening ? 1 : 2);
    setSelected(null);
    setTool(startStairOpening ? "stairOpening" : "select");
    setActiveLayer("plan");
    setStairSetupRequired(false);
    setTransferStatus(
      startStairOpening
        ? "Второй этаж добавлен. Протяните лестничный проём на плане — он появится на обоих этажах."
        : "Второй этаж добавлен: его стены, пол, перегородки и проёмы включены в расчёт",
    );
    if (startStairOpening) scrollToPlanCanvas();
  };
  const removeSecondFloor = () => {
    if (!window.confirm("Удалить второй этаж и все его помещения, стены и проёмы?"))
      return;
    commit((next) => {
      ensureProjectFloorCount(next, 1);
      releasePlanLinkedQuantityOverrides(next);
      return next;
    });
    setActiveFloor(1);
    setSelected(null);
    setTool("select");
    setPolygonDraft([]);
    setTransferStatus("Второй этаж удалён. Смета пересчитана для одного этажа");
  };
  const clearSecondFloor = () => {
    if (!window.confirm("Очистить план второго этажа, сохранив сам этаж?")) return;
    commit((next) => {
      ensureProjectFloorCount(next, 2);
      next.upperFloors[0] = createUpperFloorPlan(next.plan);
      releasePlanLinkedQuantityOverrides(next);
      return next;
    });
    setSelected(null);
    setTool("select");
    setPolygonDraft([]);
    setTransferStatus("План второго этажа очищен; внешний контур сохранён");
  };
  const issues = useMemo(() => planIssues(plan), [plan]);
  const planLibraryEntries = useMemo(() => {
    const presetEntries = [
      { id: "photo-plan", name: "План с фото", plan: createDefaultPlan(), preset: true },
      {
        id: "compact",
        name: "Компактный · 10 × 7 м",
        plan: createCompactPlan(),
        preset: true,
      },
      { id: "empty", name: "Новый чистый план", plan: createBlankPlan(), preset: true },
    ];
    const savedPresets = new Map(libraryPlans.filter(item => item.preset).map(item => [item.id, item]));
    const entries = [...presetEntries.map(item => savedPresets.get(item.id) || item), ...libraryPlans.filter(item => !item.preset)];
    if (!libraryOpen) return entries;
    return entries.map((entry) => {
      if (entry.kind === 'folder' || entry.deletedAt || Number(entry.priceSnapshot?.total) > 0) return entry;
      try {
        const previewProject = restorePlanLibraryEntry(project, entry);
        const totals = calculateProject(previewProject).totals;
        return {
          ...entry,
          priceMode: "current",
          priceSnapshot: {
            materials: Number(totals.materials) || 0,
            labor: Number(totals.labor) || 0,
            total: Number(totals.total) || 0,
          },
        };
      } catch {
        return { ...entry, priceMode: "current", priceSnapshot: { materials: 0, labor: 0, total: 0 } };
      }
    });
  }, [libraryPlans, libraryOpen, project]);
  const addRoofMember=async(a,b,type='purlin')=>{
    try{
      if(type==='frameBeam'){
        const member=planFrameBeam(project,activeFloor,a,b);
        if(project.settings.productionCutting.roofSupports.length>=200)throw new Error('Не более 200 элементов опор.');
        commit(next=>{next.settings.productionCutting.roofSupports.push(member);return next;});
        setSelected({type:'roofSupport',id:member.id});setFrameSelection(null);setTool('select');setInspectorTab('element');
        setTransferStatus('Балка добавлена. Концы и положение меняются ручками; сечение и высота — справа.');return;
      }
      const [{calculateProductionCutting},{productionLevels}]=await Promise.all([import('../calculations/production-cutting.js'),import('../calculations/production-levels.js')]);
      const report=calculateProductionCutting(project,projectCalculation),c=normalizeRoofEditor(project.settings.productionCutting.roofEditor);
      const member=type==='post'?{id:`manual-post-${crypto.randomUUID()}`,type:'post',name:'Ручная стойка',profile:c.postProfile,x1:a.x*1000,y1:a.y*1000,x2:a.x*1000,y2:a.y*1000,z1:productionLevels(project,report.assembly.floors.length).bases.at(-1)||0,z2:productionLevels(project,report.assembly.floors.length).roofBase,nodeRef:'',startSupport:'',endSupport:'',foundationRef:'',estimateEnabled:true,autoLocked:true}:drawPlanRoofPurlin(project,report.assembly.roofModel,a,b);
      if(type==='bearingTruss'){const {configureDrawnBearingTruss}=await import('../calculations/bearing-truss.js');Object.assign(member,configureDrawnBearingTruss(member,project,report.assembly.roofModel));}
      member.type=type==='bearingTruss'?'purlin':type;member.planGroupId=member.id;member.editorSource='manual';member.lengthMm=Math.hypot(member.x2-member.x1,member.y2-member.y1,member.z2-member.z1);member.angleDeg=Math.atan2(member.y2-member.y1,member.x2-member.x1)*180/Math.PI;
      if(type==='beam')member.name='Ручная балка';
      const preview=structuredClone(project);preview.settings.productionCutting.roofSupports.push(member);
      const {applyRoofEditorOperation}=await import('./RoofMemberInspector.jsx');
      const result=await applyRoofEditorOperation(preview,projectCalculation,[member.id],{kind:'sync'});
      if(result.items.length>200)throw new Error('Не более 200 элементов опор.');
      commit(next=>{next.settings.productionCutting.roofSupports=result.items;return next;});
      setSelected({type:'roofSupport',id:member.id});setTool('select');setTransferStatus(result.warnings.join(' ')||'Элемент добавлен. Тяните ручки или задайте параметры справа.');
    }catch(e){setTransferStatus(e.message);}
  };
  const roofEditQueue=useRef(Promise.resolve()),roofEditProject=useRef(project);
  roofEditProject.current=project;
  const editRoofSupports=(ids,operation)=>{
    roofEditQueue.current=roofEditQueue.current.then(async()=>{
      try{const {applyRoofEditorOperation}=await import('./RoofMemberInspector.jsx');
        const result=await applyRoofEditorOperation(roofEditProject.current,projectCalculation,ids,operation);
        commit(next=>{next.settings.productionCutting.roofSupports=result.items;roofEditProject.current=next;return next;});
        setTransferStatus(result.warnings.join(' ')||'Опоры изменены. Ctrl+Z — отмена.');
      }catch(e){setTransferStatus(e.message);}
    });
  };
  useEffect(() => {
    if (activeTool !== 'attachedContour') return;
    setPolygonDraft([]);
    setTransferStatus(tool === 'existingContour'
      ? 'Шаг 1 из 2. Обведите существующее здание и замкните контур.'
      : plan.existingBuilding
        ? 'Шаг 2 из 2. Обведите пристройку от стены здания до этой же или соседней стены и нажмите «Присоединить».'
        : 'Начните и закончите пристройку на наружной стене. Затем нажмите «Присоединить».');
  }, [activeTool, tool, Boolean(plan.existingBuilding)]);
  const openPartitions=(point=null,sketch=false,size='')=>{
    setResizeAxis(size);patchView({plan:true});setLayerMenu(false);setGroup('');
    setPartitionSketch(sketch);
    setWallSetup(false);setPartitionPoint(point);setSceneSelection(null);setSelected(null);setPolygonDraft([]);
    setActiveLayer('plan');setTool('partitionDesk');
    if(!isPhone)desktop.show('plan');
    else if(pair)revealCompanion('plan','parameters');
    else setShowFullscreenInspector(false);
  };
  const toolSelected=id=>tool==='partitionDesk'
    ? id===(partitionSketch?'partitionSketch':'wall') : activeTool===id;
  const leaveDock=()=>{
    if(!docked)return true;
    const editor=dockApi.current;
    if(!editor)return false;
    return editor.close();
  };
  const selectTool = (id,ready=false,fromBar=false) => {
    if(!fromBar&&!leaveDock())return;
    if(id==='select'||id==='delete')setGroup('');
    if(['furniture','repeatWindow','repeatDoor'].includes(id))patchView({roof:false,piles:false,binding:false,frame:false,nodes:false,purlins:false,rafters:false});
    if(tool==='partitionDesk'&&deskApi.current?.activate){
      if(id==='delete'){deskApi.current.remove();return}
      if(id==='partitionSketch'||id==='select'||id==='wall'&&partitionSketch){
        deskApi.current.activate(id==='partitionSketch'&&!partitionSketch?'sketch':'pick');
        return;
      }
    }
    if(id==='partitionSketch'){
      if(tool==='partitionDesk'&&deskApi.current&&!deskApi.current.mayLeave())return;
      if(tool==='partitionDesk')deskApi.current?.back?.();
      openPartitions(null,true);return;
    }
    if(!fromBar&&tool==='partitionDesk'&&deskApi.current&&!deskApi.current.mayLeave())return;
    if(id==='wall'&&ready!==true){
      if(tool==='partitionDesk')setTool('select');else openPartitions();
      return;
    }
    setSceneSelection(null);
    if(id==='equalSpacing'){
      if(activeFloor!==1){setTransferStatus('Перейдите на первый этаж.');return;}
      setFoundationGridOpen(['pile','derivedPile','pileRow'].includes(selected?.type)?[selected]:[]);
      setTool('select');return;
    }
    if(id==='foundationGrid'){if(activeFloor!==1){setTransferStatus('Основание редактируется на первом этаже.');return;}setFoundationGridOpen(true);setTool('select');return;}
    if(id==='frameTerrace'){setActiveLayer('frame');setInspectorTab('element');setSelected(null);setFrameSelection(null);setTool('select');return;}
    if(['structuralFrame','framePost','frameWindow','frameDoor'].includes(id)){setFrameTool({framePost:'post',frameWindow:'window',frameDoor:'door'}[id]||'select');setFrameWall('');setTool('select');return;}
    if(id==='roofTrussAuto'){
      setTransferStatus('Строю ферму-прогон…');setTool('select');
      Promise.all([import('../calculations/production-cutting.js'),import('../calculations/bearing-truss.js')]).then(([{calculateProductionCutting},{createBearingTruss}])=>{
        const report=calculateProductionCutting(project,projectCalculation),item=createBearingTruss(project,report.assembly);
        const existing=project.settings.productionCutting.roofSupports.find(m=>m.bearingTruss&&['x1','y1','x2','y2'].every(k=>Math.abs(Number(m[k])-item[k])<1));
        if(!existing&&project.settings.productionCutting.roofSupports.length>=200)throw new Error('Достигнут лимит опор.');
        if(!existing)commit(next=>{next.settings.productionCutting.roofSupports.push(item);return next;});
        setSelected({type:'roofSupport',id:existing?.id||item.id});setInspectorTab('element');setTransferStatus('Ферма-прогон: задайте высоту и выносы справа. Пояса и вертикальные стойки включены в раскрой; узлы требуют рабочего проекта.');
      }).catch(e=>setTransferStatus(e.message));return;
    }
    if(id==='roofAuto'){commit(next=>{next.settings.productionCutting.roofPlanLines={enabled:false,lines:[]};return next;});setTool('select');return;}
    if (id === 'attachedContour' && activeFloor !== 1) {
      setTransferStatus('Пристройку добавляйте на первом этаже.');
      return;
    }
    if (activeTool === 'attachedContour' && id !== activeTool) setTransferStatus('');
    if (id === "stairOpening" && floorCount < 2) {
      setStairSetupRequired(true);
      setTransferStatus("Лестничный проём относится к перекрытию второго этажа. Сначала добавьте этаж.");
      return;
    }
    if (stairSetupRequired) setTransferStatus("");
    setStairSetupRequired(false);
    if (
      activeFloor !== 1 &&
      ["pile", "pileRow", "bindingLine", "terrace", "porch", "railing"].includes(id)
    ) {
      setTransferStatus("Сваи, обвязка, терраса и крыльцо редактируются на 1 этаже");
      return;
    }
    if(id==='bearingWall'){
      setActiveLayer('plan');setSelected(null);setInspectorTab('house');patchView({plan:true});
      openParameterSection('partitions');
      revealCompanion('parameters');
    }
    setTool(id);
    if (id === "stairOpening") scrollToPlanCanvas();
    if (activeTool !== id) setPolygonDraft([]);
    if(!['select','delete','guide'].includes(id)){
      const layer=['pile','pileRow'].includes(id)?'piles':id==='bindingLine'?'binding':id==='frameBeam'?'frame':id.startsWith('roof')?'roof':'plan';
      setActiveLayer(layer);patchView({[layer]:true,...(id==='furniture'?{furniture:true}:{})});
    }
  };
  const selectLayer=id=>{
    patchView({[id]:true});setActiveLayer(id);setSelected(null);setTool("select");setPolygonDraft([]);
  };
  const run=(id,main=false)=>{
    if(!leaveDock())return;
    if(isPhone&&!pair)setShowFullscreenInspector(false);
    if(tool==='partitionDesk'&&!['wall','partitionSketch'].includes(id)&&deskApi.current&&!deskApi.current.mayLeave())return;
    if(main)setGroup(id);
    setLayerMenu(false);
    if(['piles','roof','frame','more'].includes(id)){
      selectLayer(id==='more'?'plan':id);
      if(id==='piles')patchView({binding:true});
      if(id==='frame')patchView({plan:true,purlins:true});
      return;
    }
    if(id==='selectPiles'||id==='selectBinding'){selectLayer(id==='selectPiles'?'piles':'binding');return}
    if(id==='nodes'){selectLayer('frame');patchView({nodes:true,piles:true,binding:true,plan:true,purlins:true,roof:false,rafters:false,furniture:false,labels:false});return}
    if(id==='studio'){
      setFrameWall(null);setStudio({initialFloor:activeFloor,openingId:selected?.type==='opening'?selected.id:undefined});selectLayer('plan');return;
    }
    if(id==='elevation'||id==='facade'){
      setStudio(null);selectLayer('frame');patchView({plan:true});setFrameTool(id==='facade'?'facade':'select');setFrameWall('');return;
    }
    if(id.startsWith('frame')||id==='structuralFrame')patchView({frame:true});
    selectTool(id,false,!['wall','partitionSketch'].includes(id));
  };
  const openNode=async point=>{
    const {calculateProductionCutting}=await import('../calculations/production-cutting.js');
    const report=calculateProductionCutting(project,projectCalculation);
    const dist=({planStart:a,planEnd:b})=>distanceToAxis({x1:a[0]/1000,y1:a[1]/1000,x2:b[0]/1000,y2:b[1]/1000},point);
    const wall=report.surfaces.filter(w=>w.floor===activeFloor&&w.planStart&&w.planEnd).sort((a,b)=>dist(a)-dist(b))[0];
    if(!wall||dist(wall)>.25){setTransferStatus('В этой точке нет стены для развёртки.');return}
    run('elevation');setFrameWall(wall.id);
  };
  const handleCreated = useCallback((selection) => {
    setSceneSelection(null);setSelected(selection);
    setSheetMode("compact");
    setTool("select");
    setPolygonDraft([]);
  }, []);
  const handleSelected = useCallback((selection) => {
    setSceneSelection(null);setSelected(selection);
    setSheetMode("peek");
  }, []);
  const finishPolygon = () => {
    if(tool==='existingContour'){
      if(activeFloor!==1||plan.house.contourDefined!==false||plan.rooms?.length){setTransferStatus('Существующее здание задавайте на новом чистом плане первого этажа.');return;}
      const result=referenceBuildingContour(polygonDraft);
      if(result.error){setTransferStatus(result.error);return;}
      commitPlan(next=>{next.existingBuilding=result.building;next.attachment=null;});
      setPolygonDraft([]);
      return;
    }
    if(tool==='attachedContour'){
      if(activeFloor!==1){setTransferStatus('Пристройку к основанию дома добавляйте на первом этаже.');return;}
      if(plan.existingBuilding){
        if(floorCount>1){setTransferStatus('Примыкание к существующему зданию сначала завершите на одном этаже.');return;}
        const result=newHouseAtExistingCorner(plan,polygonDraft);
        if(result.error){setTransferStatus(result.error);return;}
        commitPlan(next=>{shiftPlanContents(next,result.shift);next.house.points=result.points;const bounds=boundsOf(result.points);next.house.w=roundCoord(bounds.w);next.house.h=roundCoord(bounds.h);next.house.contourDefined=true;next.existingBuilding=result.existingBuilding;next.attachment=result.attachment;});
        setPolygonDraft([]);setSelected({type:'houseContour',id:'house'});setTool('select');
        setTransferStatus(`Новый дом ${formatNumber(result.addedArea)} м². Существующие стены ${formatNumber(result.sharedLength)} м исключены из новых стен. Узел примыкания и высотные отметки требуют проверки.`);
        return;
      }
      const result=attachedHouseContour(plan,polygonDraft);
      if(result.error){setTransferStatus(result.error);return;}
      if(floorCount>1&&(result.shift.x||result.shift.y)){setTransferStatus('Для двухэтажного проекта пристройку слева или сверху нужно согласовать с координатами второго этажа. Пристройка справа или снизу доступна.');return;}
      commitPlan(next=>{
        shiftPlanContents(next,result.shift);
        next.house.points=result.points;
        const bounds=boundsOf(result.points);
        next.house.w=roundCoord(bounds.w);next.house.h=roundCoord(bounds.h);next.house.contourDefined=true;
      });
      setPolygonDraft([]);setSelected({type:'houseContour',id:'house'});setTool('select');
      setTransferStatus(`Пристройка добавлена: +${formatNumber(result.addedArea)} м² к контуру дома.`);
      return;
    }
    if (polygonDraft.length < 3 || polygonArea(polygonDraft) < 0.25) return;
    if (tool === "houseContour") {
      if(plan.attachment){setTransferStatus('Для сохранения двух примыканий изменяйте дом инструментом «Открытый контур пристройки».');return;}
      const points = polygonDraft.map((point) => ({
        x: roundCoord(point.x),
        y: roundCoord(point.y),
      }));
      const bounds = boundsOf(points);
      const normalized = points.map((point) => ({
        x: roundCoord(point.x - bounds.x),
        y: roundCoord(point.y - bounds.y),
      }));
      commitPlan((next) => {
        next.house.points = normalized;
        next.house.w = roundCoord(bounds.w);
        next.house.h = roundCoord(bounds.h);
        next.house.contourDefined = true;
      });
      setPolygonDraft([]);
      setSelected({ type: "houseContour", id: "house" });
      setTool("select");
      return;
    }
    const id = uid("room");
    commitPlan((next) =>
      next.rooms.push(
        withRoomBounds({
          id,
          name: `Комната ${next.rooms.length + 1}`,
          points: polygonDraft,
          include: true,
          bearing: false,
          ceilingMode: "flat",
        }),
      ),
    );
    setPolygonDraft([]);
    setSelected({ type: "room", id });
    setTool("select");
  };
  const resizeDraftContour = (axis, value) => {
    setPolygonDraft((current) => {
      if (current.length < 2) return current;
      const bounds = boundsOf(current);
      const source = axis === "w" ? bounds.w : bounds.h;
      if (source < 0.01 || value < 0.1) return current;
      const scale = value / source;
      return current.map((point) => ({
        x: roundCoord(axis === "w" ? bounds.x + (point.x - bounds.x) * scale : point.x),
        y: roundCoord(axis === "h" ? bounds.y + (point.y - bounds.y) * scale : point.y),
      }));
    });
  };
  const openLibraryPlan = (entry, editAfterOpen = false) => {
    if (!entry || entry.kind === 'folder' || entry.deletedAt) return;
    const nextProject = restorePlanLibraryEntry(project, entry);
    const nextTabId = openTab(nextProject, null, entry.name, 0, entry.id, {forceNew:true});
    if (editAfterOpen && !entry.preset) setEditingLibraryIds(current => ({ ...current, [nextTabId]: entry.id }));
    setActiveFloor(1);
    setLibraryOpen(false);
    setSelected(null);
    setTool("select");
    setPolygonDraft([]);
    setTransferStatus(editAfterOpen ? `Проект «${entry.name}» открыт в новой вкладке для изменения.` : `Проект «${entry.name}» открыт в новой вкладке.`);
  };
  const newPlan = () => {
    if (!window.confirm("Создать новый чистый план? Текущую геометрию можно вернуть кнопкой «Отменить»."))
      return;
    commit((next) => {
      next.plan = createBlankPlan();
      ensureProjectFloorCount(next, 1);
      releasePlanLinkedQuantityOverrides(next);
      return next;
    });
    setActiveFloor(1);
    setEditingLibraryId(null);
    setSelected(null);
    setTool("houseContour");
    setActiveLayer("plan");
    setTransferStatus(
      "Новый одноэтажный план открыт: нарисуйте замкнутый внешний контур дома",
    );
    setPolygonDraft([]);
  };
  const saveSketch = () => {
    const latest = readPlanLibrary();
    const existing = latest.find((item) => item.id === editingLibraryId && !item.deletedAt);
    const name = existing?.name || window
      .prompt("Название плана:", [project.meta.customer || project.clientBrief?.customer?.name, project.meta.buildingType, project.meta.projectNum ? `№ ${project.meta.projectNum}` : '', project.meta.address].filter(Boolean).join(' · ') || `План ${libraryPlans.length + 1}`)
      ?.trim();
    if (!name) return;
    const entry = createPlanLibraryEntry(project, name, projectCalculation, existing);
    const updated = existing
      ? latest.map((item) => item.id === existing.id ? entry : item)
      : [entry, ...latest];
    const stored = writePlanLibrary(updated);
    setLibraryPlans(stored);
    attachLibrary(activeTabId, entry.id);
    setEditingLibraryId(entry.id);
    setTransferStatus(existing ? `План «${name}» обновлён в библиотеке · ${formatSavedAt(new Date())}` : `План «${name}» сохранён вместе с параметрами и ценой · ${formatSavedAt(new Date())}`);
  };
  useEffect(() => {
    if (!planCommand) return;
    if (planCommand.kind === 'editSettings') {
      setInspectorTab('house');
      openParameterSection(planCommand.section);
      revealCompanion('parameters');
    }
    if (planCommand.kind === 'openLibrary') setLibraryOpen(true);
    if (planCommand.kind === 'openLibraryEntry') {
      const entry = libraryPlans.find(item => item.id === planCommand.entryId && item.kind !== 'folder' && !item.deletedAt);
      if (entry) openLibraryPlan(entry);
      else { setLibraryOpen(true); setTransferStatus('План не найден в библиотеке. Выберите доступный план.'); }
    }
    if (planCommand.kind === 'saveLibrary') saveSketch();
    if (planCommand.kind === 'newPlan') newPlan();
    if (planCommand.kind === 'savePlan') savePlanFile();
    if (planCommand.kind === 'openPlan') planFileRef.current?.click();
    if (planCommand.kind === 'sharePlan') sharePlanFile();
    if (planCommand.kind === 'newProject') {
      setActiveFloor(1);
      setActiveLayer('plan');
      setTool('houseContour');
      if (window.matchMedia('(max-width: 700px)').matches) setMobilePlanEditing(true);
      setSelected(null);
      setPolygonDraft([]);
      setTransferStatus('Чистый проект открыт: нарисуйте замкнутый внешний контур дома');
    }
    onPlanCommandHandled?.();
  }, [planCommand?.id]);
  const renameLibraryPlan = (entry) => {
    const name = window.prompt("Новое название плана:", entry.name)?.trim();
    if (!name || name === entry.name) return;
    const updated = readPlanLibrary().map((item) => item.id === entry.id ? { ...item, name, updatedAt: new Date().toISOString() } : item);
    setLibraryPlans(writePlanLibrary(updated));
  };
  const deleteLibraryPlan = (entry) => {
    if (entry.preset) {
      setLibraryPlans(writePlanLibrary([...readPlanLibrary().filter(item => item.id !== entry.id), { ...entry, deletedAt: new Date().toISOString() }]));
      setTransferStatus(`Шаблон «${entry.name}» скрыт в корзине.`);
      return;
    }
    setLibraryPlans(writePlanLibrary(trashPlanLibraryEntry(readPlanLibrary(), entry.id)));
    if (editingLibraryId === entry.id) setEditingLibraryId(null);
    setTransferStatus(`План «${entry.name}» перемещён в корзину. Его можно восстановить.`);
  };
  const updateLibrary = (operation) => {
    try { setLibraryPlans(writePlanLibrary(operation(readPlanLibrary()))); }
    catch (error) { setTransferStatus(error.message); }
  };
  const createLibraryFolder = (parentId) => {
    const name = window.prompt('Название новой папки:')?.trim();
    if (name) updateLibrary(entries => createPlanLibraryFolder(entries, name, parentId));
  };
  const renameLibraryFolder = (folder) => {
    const name = window.prompt('Новое название папки:', folder.name)?.trim();
    if (name) updateLibrary(entries => entries.map(item => item.id === folder.id ? { ...item, name, updatedAt: new Date().toISOString() } : item));
  };
  const deleteLibraryFolder = (folder) => updateLibrary(entries => deleteEmptyPlanLibraryFolder(entries, folder.id));
  const moveLibraryPlan = (entry, folderId) => updateLibrary(entries => movePlanLibraryEntry(entries, entry.id, folderId));
  const copyLibraryPlan = (entry) => updateLibrary(entries => copyPlanLibraryEntry(entries, entry.id));
  const restoreLibraryPlan = (entry) => updateLibrary(entries => entry.preset ? entries.filter(item => item.id !== entry.id) : restorePlanLibraryEntryFromTrash(entries, entry.id));
  const deleteLibraryPlanForever = (entry) => {
    if (!window.confirm(`Окончательно удалить план «${entry.name}»? Восстановить его из корзины будет нельзя.`)) return;
    updateLibrary(entries => entries.filter(item => item.id !== entry.id));
  };
  const shareLibraryPlan = async (entry) => {
    try {
      const shareProject = entry.preset
        ? { ...structuredClone(project), plan: structuredClone(entry.plan), meta: { ...project.meta, floors: 1 } }
        : restorePlanLibraryEntry(project, entry);
      const result = await sharePlanTransfer(shareProject);
      setTransferStatus(result === "shared" ? `План «${entry.name}» передан` : `Файл плана «${entry.name}» скачан`);
    } catch (error) {
      if (error?.name !== "AbortError") setTransferStatus(`Не удалось поделиться планом: ${error.message}`);
    }
  };
  const savePlanFile = () => {
    downloadPlanTransfer(project);
    setTransferStatus("Файл плана сохранён на компьютер");
  };
  const openPlanFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const opened=projectFromPlanFile(project,payload);
      openTab(opened,null,opened.meta?.projectName||file.name);
      setActiveFloor(1);
      setSelected(null);
      setTool("select");
      setPolygonDraft([]);
      setTransferStatus(
        `План ${file.name} открыт в новой вкладке.`,
      );
    } catch (error) {
      setTransferStatus(`Не удалось открыть план: ${error.message}`);
    } finally {
      event.target.value = "";
    }
  };
  const sharePlanFile = async () => {
    try {
      const result = await sharePlanTransfer(project);
      setTransferStatus(
        result === "shared"
          ? "План передан через системное меню"
          : "План скачан — отправьте файл коллеге",
      );
    } catch (error) {
      if (error?.name !== "AbortError")
        setTransferStatus(`Не удалось поделиться планом: ${error.message}`);
    }
  };
  const clearFoundationLayout = () => {
    if (!window.confirm("Удалить все сваи, свайные ряды, исключения и линии обвязки?")) return;
    commit((next) => {
      next.plan.pileRows = [];
      next.plan.piles = [];
      next.plan.excludedPiles = [];
      next.plan.bindingLines = [];
      delete next.plan.foundationGrid;
      return next;
    });
    setFoundationGridOpen(false);
    setSelected(null);
    setTool("select");
    setTransferStatus("Сваи и обвязка очищены");
  };
  const openFoundationSetup = () => {
    if(activeFloor!==1){setTransferStatus('Основание редактируется на первом этаже.');return;}
    setFoundationGridOpen(true);
  };
  const foundationEditor = foundationGridOpen ? <FoundationGridDialog key={activeTabId} initialPair={Array.isArray(foundationGridOpen)?foundationGridOpen:null}
    project={project} kind={activeLayer==='binding'?'binding':'piles'}
    onClose={()=>setFoundationGridOpen(false)} onClear={clearFoundationLayout}
    onApply={({plan:layout,settings})=>{
      commit(next=>{
        next.plan=structuredClone(layout);
        next.settings.piles=structuredClone(settings);
        return next;
      });
      setFoundationGridOpen(false);
      setActiveLayer(activeLayer==='binding'?'binding':'piles');
      setPolygonDraft([]);
      setSelected(null);
      setTool('select');
      if(isPhone)setShowFullscreenInspector(false);
      setTransferStatus('Основание обновлено. Выберите опору или ряд для перемещения.');
    }}
    onSelect={item=>{
      setFoundationGridOpen(false);
      selectLayer(item.type==='bindingLine'?'binding':'piles');
      if(isPhone)setShowFullscreenInspector(false);
      setSelected(item);
      setTool('select');
      setInspectorTab('element');
    }}
  /> : null;
  const openVisualMode = (mode) => {
    sessionStorage.setItem("eft-visual-mode", mode);
    onNavigate?.("visualization");
  };
  useEffect(() => {
    const keydown = (event) => {
      if(event.key==='Escape'&&layerMenu){setLayerMenu(false);return}
      if(quickEstimateOpen||deskApi.current||studio||frameWall!==null||tool==='furniture')return;
      if(event.key==='Escape'&&['repeatWindow','repeatDoor'].includes(tool)){setTool('select');setGroup('');return}
      const editing =
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement?.tagName,
        ) || document.activeElement?.isContentEditable;
      const keyboardCommand = planKeyboardCommand(event, editing);
      if (keyboardCommand === "undo") {
        event.preventDefault();
        undo();
        return;
      }
      if (keyboardCommand === "redo") {
        event.preventDefault();
        redo();
        return;
      }
      if (!planVisible && event.key !== "Escape") return;
      if (keyboardCommand === "select") {
        event.preventDefault();
        setPolygonDraft([]);
        setTool("select");
        return;
      }
      if (event.key === "Escape") {
        if (isPlanFullscreen) {
          setIsPlanFullscreen(false);
          return;
        }
        setPolygonDraft([]);
        setTool("select");
        setSelected(null);
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selected &&
        !editing
      ) {
        event.preventDefault();
        if(selected.type==='railing'){commitPlan(next=>removeRailing(next,selected.id));setSelected(null);return;}
        if(selected.type==='roofSupport'){
          editRoofSupports(selected.ids||[selected.id],{kind:'delete'});
          setSelected(null);return;
        }
        if(selected.type==='roofAxis'){
          commit(next=>saveRoofLines(next,projectCalculation,roofPlanLines(next,projectCalculation).filter(line=>line.id!==selected.id)));
          setSelected(null);return;
        }
        if(selected.type==='room'&&plan.layoutMode==='walls'){
          window.alert('В режиме построения стенами удалите разделяющую стену, а не комнату.');
          return;
        }
        if (selected.type === "floorOpening") {
          commitFloorOpening({ ...floorOpening, x: 0, y: 0, width: 0, length: 0 });
          setSelected(null);
          return;
        }
        if (selected.type === "derivedPile") {
          const [x, y] = String(selected.id).split(":").map(Number);
          commitPlan((next) => {
            next.excludedPiles = [...(next.excludedPiles || []), { x, y }];
          });
          setSelected(null);
          return;
        }
        if (["houseContour", "outerDimensions"].includes(selected.type)) return;
        if (selected.type === "roomLabel") {
          commitPlan(next => {
            const room = (next.rooms || []).find(item => item.id === selected.id);
            if (room) { delete room.labelX; delete room.labelY; }
          });
          setSelected(null);
          return;
        }
        const key =
          selected.type === "room"
            ? "rooms"
            : selected.type === "annotation"
              ? "annotations"
            : selected.type === "platform"
              ? "platforms"
              : selected.type === "opening"
                ? "openings"
                : selected.type === "wall"
                  ? "walls"
                  : selected.type === "dimension"
                    ? "dimensions"
                    : selected.type === "pileRow"
                      ? "pileRows"
                      : selected.type === "bindingLine"
                        ? "bindingLines"
                        : selected.type === "gap"
                          ? "wallGaps"
                          : "piles";
        commitPlan((next) => {
          next[key] = (next[key] || []).filter(
            (item) => item.id !== selected.id,
          );
        });
        setSelected(null);
      }
      if (
        selected &&
        !editing &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        event.preventDefault();
        if(selected.type==='roofSupport'){
          const step=normalizeRoofEditor(project.settings.productionCutting.roofEditor).moveStep*(event.shiftKey?10:1);
          editRoofSupports(selected.ids||[selected.id],{kind:'move',dx:event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,dy:event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0});return;
        }
        const step = event.shiftKey ? 0.5 : 0.1;
        const dx =
          event.key === "ArrowLeft"
            ? -step
            : event.key === "ArrowRight"
              ? step
              : 0;
        const dy =
          event.key === "ArrowUp"
            ? -step
            : event.key === "ArrowDown"
              ? step
              : 0;
        if (selected.type === "floorOpening") {
          commitFloorOpening({
            ...floorOpening,
            ...(selected.part==='label'?{labelX:roundCoord((floorOpening.labelX??floorOpening.x+floorOpening.width/2)+dx),labelY:roundCoord((floorOpening.labelY??floorOpening.y+floorOpening.length/2)+dy)}:{x:(Number(floorOpening?.x)||0)+dx,y:(Number(floorOpening?.y)||0)+dy}),
          });
          return;
        }
        if(selected.type==='derivedPile'){
          const [x,y]=selected.id.split(':').map(Number),target={x:x+dx,y:y+dy},preview=structuredClone(plan);
          const id=moveFoundationPile(preview,{x,y},target,project.settings.piles);
          if(id){commitPlan(next=>{moveFoundationPile(next,{x,y},target,project.settings.piles);});setSelected({type:'pile',id});}
          return;
        }
        commitPlan((next) => {
          if (selected.type === "outerDimensions") {
            next.outerDimensionOffset = {
              x: roundCoord((next.outerDimensionOffset?.x || 0) + dx),
              y: roundCoord((next.outerDimensionOffset?.y || 0) + dy),
            };
          } else if(selected.type==='railing')moveRailing(next,selected.id,dx,dy);
          else if(['pileRow','bindingLine'].includes(selected.type))moveFoundationRow(next,selected.id,dx,dy,selected.type==='pileRow'?'pileRows':'bindingLines',project.settings.piles);
          else if(selected.type==='pile'){const item=next.piles.find(p=>p.id===selected.id);if(item)moveFoundationPile(next,item,{x:item.x+dx,y:item.y+dy},project.settings.piles);}
          else nudgePlanSelection(next, selected, dx, dy);
        });
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [quickEstimateOpen, tool, layerMenu, studio, frameWall, planVisible, selected, commitPlan, commit, projectCalculation, commitFloorOpening, floorOpening, undo, redo, isPlanFullscreen, project.settings.productionCutting.roofEditor, project.settings.productionCutting.roofSupports]);
  const toolHint =
    tool === "railing" ? "Проведите ограждение между опорами на террасе, крыльце или ступенях. Поручень цельный; промежуточные стойки добавятся автоматически." : tool === "select"
      ? "Сначала выберите элемент, затем перетаскивайте его или ручки. Пробел — «Выбор», Ctrl+Z — отмена."
      : tool === "polygon"
        ? "Ставьте углы комнаты. После третьей точки щёлкните по первой точке — контур замкнётся автоматически."
        : tool === "houseContour"
          ? "Нарисуйте замкнутый внешний контур дома: эркер, выступ или дом неправильной формы."
          : tool === 'existingContour'
            ? 'На новом чистом плане нарисуйте замкнутый контур существующего здания. Он будет справочным и не войдёт в смету.'
          : tool === 'attachedContour'
            ? plan.existingBuilding ? 'Начните на стене существующего здания, обойдите внешние углы нового дома и закончите на этой же или соседней стене. Нажмите «Присоединить».' : 'Начните на наружной стене дома, обойдите внешние углы пристройки и закончите на той же стене. Затем нажмите «Присоединить».'
          : tool === "dimension"
            ? "Нажмите первую точку, затем вторую. Размер автоматически вынесется за контур дома и займёт свободный уровень."
            : tool === 'guide'
              ? 'Протяните от наружной стены или существующей направляющей. Alt + перетаскивание — переместить направляющую. К линиям привязываются комнаты.'
            : tool === "annotation"
              ? "Щёлкните на плане, введите свой текст и перетащите зелёную точку стрелки к нужному месту."
            : tool === "stairOpening"
              ? "Протяните общий лестничный проём. Он появится в том же месте на первом и втором этажах."
            : tool === "pileRow"
              ? "Начало и конец прилипают к узлам. Зелёный — точно по горизонтали или вертикали, красный — есть отклонение."
              : tool === "bindingLine"
                ? "Протяните направляющую обвязки от узла до узла. Зелёный — точная ось, красный — отклонение."
                : ["window", "door", "gap", "pile"].includes(tool)
                  ? "Щёлкните место установки. Тип гаражных ворот выбирается в параметрах двери."
                  : "Зажмите кнопку мыши и протяните объект. Зелёный — горизонталь или вертикаль, красный — отклонение.";
  if(viewMode==='3d')return <section className="screen mobile-model-screen" aria-label="3D вид дома"><Suspense fallback={<p role="status">Загружаю 3D…</p>}><PlanFullscreen3D project={project} calculation={projectCalculation} view={plan3DMode} onViewChange={setPlan3DMode} viewerPreferences={plan3DPreferences} onViewerPreferencesChange={setPlan3DPreferences} cameraRef={plan3DCameraRef} onSelectElement={handle3DSelection}/></Suspense>{sceneSelection?<aside className="mobile-3d-selection"><Suspense fallback={null}><Plan3DElementInspector calculation={projectCalculation} selection={sceneSelection} onClose={()=>setSceneSelection(null)}/></Suspense></aside>:null}</section>;
  const mobileEditor = (
    <div
      className={`mobile-plan-fullscreen ${gridVisible ? "" : "grid-hidden"}`}
    >
      <div className="mobile-plan-top-controls">
        <button
          className="mobile-float-button"
          type="button"
          onClick={() => onNavigate?.("visualization")}
          aria-label="Выйти из редактора"
        >
          <ChevronLeft />
        </button>
        <div className="mobile-floor-switcher" aria-label="Выбор этажа">
          <button
            type="button"
            className={activeFloor === 1 ? "active" : ""}
            onClick={() => setActiveFloor(1)}
          >
            1 этаж
          </button>
          {floorCount > 1 ? (
            <>
              <button
                type="button"
                className={activeFloor === 2 ? "active" : ""}
                onClick={() => setActiveFloor(2)}
              >
                2 этаж
              </button>
              {activeFloor === 2 ? (
                <button type="button" onClick={removeSecondFloor} title="Удалить второй этаж">
                  <Trash2 />
                </button>
              ) : null}
            </>
          ) : (
            <button type="button" onClick={() => addSecondFloor()}>+ этаж</button>
          )}
        </div>
        <details className="mobile-project-menu">
          <summary className="mobile-project-chip">
            <strong>Дом № {project.meta?.projectNum || "0001"}</strong>
            <ChevronDown />
          </summary>
          <div className="mobile-project-actions">
            <button type="button" onClick={() => setLibraryOpen(true)}>
              <PanelsTopLeft />
              Библиотека планов
            </button>
            <button type="button" onClick={newPlan}>
              <Plus />
              Новый план
            </button>
            <button type="button" onClick={savePlanFile}>
              <Download />
              Сохранить файл
            </button>
            <button type="button" onClick={() => planFileRef.current?.click()}>
              <Upload />
              Открыть файл
            </button>
            <button type="button" onClick={sharePlanFile}>
              <Share2 />
              Поделиться
            </button>
            <button type="button" onClick={openFoundationSetup}>
              <Layers3 />
              Сваи и обвязка
            </button>
            <button type="button" onClick={saveSketch}>
              <Save />{editingLibraryId ? "Обновить план" : "В библиотеку"}
            </button>
          </div>
        </details>
        <div className="mobile-zoom-chip">
          <button
            type="button"
            onClick={() => setViewportZoom((z) => Math.max(35, z - 25))}
          >
            <ZoomOut />
          </button>
          <strong
            onClick={() => {
              setViewportZoom(100);
              setViewportPan({ x: 0, y: 0 });
            }}
            title="Сбросить масштаб"
          >
            {viewportZoom}%
          </strong>
          <button
            type="button"
            onClick={() => setViewportZoom((z) => Math.min(2000, z + 25))}
          >
            <ZoomIn />
          </button>
        </div>
        <button
          className={`mobile-grid-chip ${gridVisible ? "active" : ""}`}
          type="button"
          onClick={() => setGridVisible((v) => !v)}
        >
          <Grid3X3 />
          <span>Сетка</span>
        </button>
        <div className="mobile-history-chip">
          <button type="button" onClick={undo} disabled={!canUndo}>
            <Undo2 />
          </button>
          <button type="button" onClick={redo} disabled={!canRedo}>
            <Redo2 />
          </button>
        </div>
        <details className="mobile-view-menu">
          <summary>
            <Layers3 />
            <span>Вид</span>
            <ChevronDown />
          </summary>
          <div>
            <button className="active" type="button">
              <Check />
              План
            </button>
            <button type="button" onClick={() => openVisualMode("3d")}>
              <Box />
              3D
            </button>
            <button type="button" onClick={() => openVisualMode("frame")}>
              <Hammer />
              Каркас
            </button>
            <button type="button" onClick={() => openVisualMode("sip")}>
              <Layers3 />
              СИП
            </button>
            <button type="button" onClick={() => openVisualMode("roof")}>
              <Home />
              Кровля
            </button>
            <div className="mobile-view-divider">Слои</div>
            <button
              type="button"
              className={plan.showPiles !== false ? "layer-on" : ""}
              onClick={() =>
                commitPlan((next) => {
                  next.showPiles = next.showPiles === false;
                })
              }
            >
              {plan.showPiles !== false ? <Check /> : <Minus />}Сваи
            </button>
            <button
              type="button"
              className={plan.showBinding !== false ? "layer-on" : ""}
              onClick={() =>
                commitPlan((next) => {
                  next.showBinding = next.showBinding === false;
                })
              }
            >
              {plan.showBinding !== false ? <Check /> : <Minus />}Обвязка
            </button>
            <button
              type="button"
              className={plan.showDimensions !== false ? "layer-on" : ""}
              onClick={() =>
                commitPlan((next) => {
                  next.showDimensions = next.showDimensions === false;
                })
              }
            >
              {plan.showDimensions !== false ? <Check /> : <Minus />}Размеры
            </button>
            <button
              type="button"
              className={gridVisible ? "layer-on" : ""}
              onClick={() => setGridVisible((v) => !v)}
            >
              {gridVisible ? <Check /> : <Minus />}Сетка 1×1 м
            </button>
          </div>
        </details>
      </div>
      <aside className="mobile-plan-tools">
        <div className="mobile-select-fixed">
          <button
            type="button"
            className={tool === "select" ? "active" : ""}
            aria-pressed={tool === "select"}
            aria-label="Выбор" data-tool="select" onClick={() => selectTool("select")}
          >
            <toolIcons.select />
          </button>
        </div>
        <div className="mobile-tools-scroll">
          {MOBILE_TOOLS.map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              className={activeTool === id ? "active" : ""}
              aria-pressed={activeTool === id}
              aria-label={label} data-tool={id} onClick={() => selectTool(id)}
            >
              <Icon />
            </button>
          ))}
        </div>
      </aside>
      <div className="mobile-plan-stage">
        {sourceFocus?<p role="status">Из чертежа: {sourceFocus.name}. Участок выделен зелёным пунктиром. <button onClick={()=>setSourceFocus(null)}>Убрать выделение</button></p>:null}
        {tool==='stairOpening'?<div className="form-grid"><label className="field">Форма новой лестницы<select aria-label="Форма новой лестницы" value={stairPreset.stairType} onChange={e=>setStairPreset(old=>({...old,stairType:e.target.value}))}>{STAIR_TYPES.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label className="field">Вырез нового проёма<select aria-label="Вырез нового проёма" value={stairPreset.contourMode} onChange={e=>setStairPreset(old=>({...old,contourMode:e.target.value}))}><option value="rectangle">Прямоугольный</option><option value="stair">По форме лестницы</option></select></label></div>:null}
        <PlanCanvas showFaces={displayFaces&&project.services.internalFinish&&project.services.partitions} wallDraft={wallDraft} onDistribute={setFoundationGridOpen} balconies={activeFloor===2?projectCalculation.terrace.balconies:[]} terraceEnabled={project.services.terrace} onDrawRoofAxis={addRoofMember} onDrawRoofPost={point=>addRoofMember(point,point,'post')} roofSupportGroups={[...(activeFloor===floorCount?roofEditablePlanGroups(project.settings.productionCutting.roofSupports.filter(m=>m.editorLayer!=='frame')):[]),...framePlanSupportGroups(project.settings.productionCutting.roofSupports,activeFloor,roofEditablePlanGroups)]} roofEditor={project.settings.productionCutting.roofEditor} onMoveRoofSupport={editRoofSupports} onDeleteRoofSupport={id=>editRoofSupports([id],{kind:'delete'})} platformRoofResults={projectCalculation.roof} onMaterializeBinding={binding=>{commit(next=>{next.plan.bindingLines=[...projectCalculation.foundation.bindingLines,...(projectCalculation.foundation.platformBindingLines||[])].map(l=>({...l,auto:false}));next.settings.piles.autoSyncBinding=false;return next;});setSelected({type:'bindingLine',id:binding.id});}} windowProducts={project.windowProducts} frameProject={frameWall===null?project:null} frameSelection={activeLayer==='frame'?frameSelection:null} onSelectFrame={choice=>{setSceneSelection(null);setFrameSelection(choice);setActiveLayer('frame');setSelected(null);setInspectorTab('element');}} onFrameMessage={setTransferStatus} onOpenFrame={id=>setFrameWall(id)} minPanelWidthMm={project.settings.productionCutting.minPanelWidthMm}
          sourceFocus={sourceFocus?.floor===activeFloor?sourceFocus:null}
          stairPreset={stairPreset}
          floorKey={activeFloor}
          plan={plan}
          pileSettings={project.settings.piles}
          floorOpening={floorOpening}
          floorOpenings={stairOpenings}
          commitFloorOpening={commitFloorOpening}
          roof={project.settings.roof}
          activeLayer={activeLayer}
          visibleLayers={visibleLayers}
          tool={tool}
          selected={selected}
          setSelected={setSelected}
          commitPlan={commitPlan}
          polygonDraft={polygonDraft}
          setPolygonDraft={setPolygonDraft}
          finishPolygon={finishPolygon}
          issues={issues}
          viewportZoom={viewportZoom}
          onViewportZoom={setViewportZoom}
          viewportRotation={viewportRotation} onViewportRotation={setViewportRotation}
          viewportPan={viewportPan}
          onViewportPan={setViewportPan}
          onCreated={handleCreated}
          onSelected={handleSelected}
        />
        <div className="mobile-pinch-tip">
          Два пальца: масштаб и перемещение · до 2000%
        </div>
      </div>
      {foundationEditor}
      {selected?.type==='roofSupport'?<aside className="mobile-roof-editor-panel"><details open><summary>Опора кровли · параметры</summary><Suspense fallback={<p>Загружаю…</p>}><RoofMemberInspector selection={selected} project={project} calculation={projectCalculation} onSelect={setSelected}/></Suspense></details></aside>:<MobileSelectionAdjuster
        project={project} activeFloor={activeFloor} calculation={projectCalculation}
        plan={plan}
        floorOpening={floorOpening}
        commitFloorOpening={commitFloorOpening}
        selected={selected}
        commitPlan={commitPlan}
        setSelected={setSelected}
        metrics={metrics}
        foundation={foundation}
        sheetMode={sheetMode}
        setSheetMode={setSheetMode}
      />}
    </div>
  );
  const convertWalls=()=>{
    try{
      const copy=preparePartitions(plan);
      const lost=plan.rooms.filter(r=>r.include!==false&&!copy.rooms.some(t=>t.id===r.id));
      if(copy.wallLayoutIssue||lost.length){
        window.alert(copy.wallLayoutIssue||'Переход отменён. Проверьте незамкнутые стены помещений '+lost.map(r=>r.name).join(', '));
        return;
      }
      if(!window.confirm('Построение стенами. '+partitionRepairNote(copy)+' Помещений было '+plan.rooms.length+', станет '+copy.rooms.length+'. Проверьте примыкания и крепёж. Исходная планировка сохранится в резерве. Перейти?'))return;
      commitPlan(next=>Object.assign(next,copy));openPartitions();
    }catch(error){window.alert(error.message);}
  };

  const dockDesk={
    down(e,p,tolerance){dockTap.current={p,tolerance};return false},
    track(){return false},cancel(){dockTap.current=null},
    up(e,p){
      const start=dockTap.current;dockTap.current=null;
      if(!start||Math.hypot(start.p.x-p.x,start.p.y-p.y)>start.tolerance*.55)return;
      const api=dockApi.current;if(!api)return;
      const d=({planStart:a,planEnd:b})=>distanceToAxis({x1:a[0]/1000,y1:a[1]/1000,x2:b[0]/1000,y2:b[1]/1000},p);
      const nearest=api.walls.filter(w=>w.floor===activeFloor&&w.planStart&&w.planEnd).sort((a,b)=>d(a)-d(b))[0];
      if(nearest&&d(nearest)<start.tolerance)api.select(nearest.id);
    },render:()=>null
  };
  const dockView={...visibleLayers,plan:true,roof:false,frame:false,labels:false,dims:false,piles:false,binding:false};
  const deskCanvas=desk=><PlanCanvas plan={docked?{...displayPlan,showLabels:false,showDimensions:false,showRoof:false}:displayPlan} desk={desk} tool="select" visibleLayers={docked?dockView:{...visibleLayers,plan:true,frame:false}} polygonDraft={[]} issues={issues}
                workbench={docked?{...workbench,refs:null}:workbench} furnishings={docked||tool==='furniture'?[]:furnishings}
                showFaces={displayFaces&&project.services.internalFinish&&project.services.partitions} roof={project.settings.roof}
                pileSettings={project.settings.piles} platformRoofResults={projectCalculation.roof} floorKey={activeFloor}
                windowProducts={project.windowProducts} terraceEnabled={project.services.terrace} balconies={activeFloor===2?projectCalculation.terrace.balconies:[]}
                floorOpening={floorOpening} floorOpenings={stairOpenings} viewportZoom={viewportZoom} onViewportZoom={setViewportZoom}
                viewportRotation={viewportRotation} onViewportRotation={setViewportRotation} viewportPan={viewportPan} onViewportPan={setViewportPan}
                wheelZoomEnabled middlePanEnabled/>;
  const finishDesk=()=>{setTool('select');setGroup('');setSelected(null)};
  const editor = (
    <div onClickCapture={announceMobileTool} ref={planHeaderRootRef} className={`desktop-plan-editor screen plan-screen-v2${mobilePlanEditing ? ' mobile-plan-editing' : ''}`}>
      {selected?.type==='roofSupport'?<aside className="mobile-roof-editor-panel desktop-roof-mobile"><details open><summary>Опора кровли · параметры</summary><Suspense fallback={<p>Загружаю…</p>}><RoofMemberInspector selection={selected} project={project} calculation={projectCalculation} onSelect={setSelected}/></Suspense></details></aside>:null}
      <input ref={planFileRef} className="visually-hidden" type="file" accept=".eft-plan.json,.eft.json,.json" onChange={openPlanFile}/>
      <button type="button" className="mobile-plan-edit-toggle" aria-pressed={mobilePlanEditing} onClick={() => { if (mobilePlanEditing) { setTool('select'); setSelected(null); } setMobilePlanEditing(value => !value); }}>
        {mobilePlanEditing ? 'Готово · смотреть план' : 'Редактировать план'}
      </button>
      {editingLibraryId ? <div className="plan-library-edit-banner" role="status"><span>Редактируется план «{libraryPlans.find(entry => entry.id === editingLibraryId)?.name || 'из библиотеки'}»</span><button className="button primary" type="button" onClick={saveSketch}><Save />Обновить в библиотеке</button></div> : null}
      {libraryOpen ? (
        <PlanLibraryModal
          entries={planLibraryEntries}
          syncState={team.user ? team.syncState : null}
          onRefresh={team.user ? () => team.syncLibraries().catch(() => {}) : null}
          onClose={() => setLibraryOpen(false)}
          onOpen={(entry) => openLibraryPlan(entry, false)}
          onEdit={(entry) => openLibraryPlan(entry, true)}
          onRename={renameLibraryPlan}
          onShare={shareLibraryPlan}
          onDelete={deleteLibraryPlan}
          onCreateFolder={createLibraryFolder}
          onRenameFolder={renameLibraryFolder}
          onDeleteFolder={deleteLibraryFolder}
          onMove={moveLibraryPlan}
          onCopy={copyLibraryPlan}
          onRestore={restoreLibraryPlan}
          onDeleteForever={deleteLibraryPlanForever}
        />
      ) : null}
      {foundationEditor}
      <div className="mobile-plan-commandbar">
        <button type="button" onClick={undo} disabled={!canUndo}>
          <Undo2 />
          <span>Назад</span>
        </button>
        <button type="button" onClick={redo} disabled={!canRedo}>
          <Redo2 />
          <span>Вперёд</span>
        </button>
        <button type="button" onClick={openFoundationSetup}>
          <Layers3 />
          <span>Основание</span>
        </button>
        <details>
          <summary>
            <MoreHorizontal />
            <span>Ещё</span>
          </summary>
          <div className="mobile-plan-more">
            <button type="button" onClick={newPlan}>
              <Plus />
              Новый план
            </button>
            <button type="button" onClick={savePlanFile}>
              <Download />
              Сохранить план
            </button>
            <button type="button" onClick={() => planFileRef.current?.click()}>
              <Upload />
              Открыть план
            </button>
            <button type="button" onClick={sharePlanFile}>
              <Share2 />
              Поделиться
            </button>
            <button type="button" onClick={openFoundationSetup}>
              <Layers3 />
              Сваи и обвязка
            </button>
            <button type="button" onClick={saveSketch}>
              <Save />{editingLibraryId ? "Обновить план" : "В библиотеку"}
            </button>
          </div>
        </details>
      </div>
      {transferStatus ? (
        <div className={`plan-transfer-status${stairSetupRequired ? " stair-setup-required" : ""}`}>
          {stairSetupRequired ? <Grid3X3 /> : <Share2 />}
          <span>{transferStatus}</span>
          {stairSetupRequired ? (
            <button type="button" className="button primary" onClick={() => addSecondFloor(true)}>
              Добавить второй этаж и начать проём
            </button>
          ) : activeTool !== 'attachedContour' && !transferStatus.startsWith("Чистый план") && !transferStatus.startsWith("Чистый проект") ? (
            <small>
              Файл .eft-plan.json передаёт план и настройки. Полный .eft.json
              также сохраняет прайс и ручные правки сметы.
            </small>
          ) : null}
        </div>
      ) : null}
      <div className="plan-status-bar">
        <div className="plan-floor-switcher plan-status-floor-switcher" role="group" aria-label="Выбор этажа">
          <button type="button" className={activeFloor === 1 ? "active" : ""} aria-pressed={activeFloor === 1} onClick={() => {if(activeFloor!==1&&(!deskApi.current||deskApi.current.mayLeave())&&leaveDock())setActiveFloor(1)}}>1 этаж</button>
          {floorCount > 1 ? <button type="button" className={activeFloor === 2 ? "active" : ""} aria-pressed={activeFloor === 2} onClick={() => {if(activeFloor!==2&&(!deskApi.current||deskApi.current.mayLeave())&&leaveDock())setActiveFloor(2)}}>2 этаж</button>
            : <button type="button" className="add-floor" onClick={addSecondFloor}><Plus /> 2 этаж</button>}
          {floorCount > 1 && activeFloor === 2 ? <>
            <button type="button" title="Очистить 2 этаж" aria-label="Очистить 2 этаж" onClick={clearSecondFloor}><Eraser /></button>
            <button type="button" className="remove-floor" title="Удалить 2 этаж" aria-label="Удалить 2 этаж" onClick={removeSecondFloor}><Trash2 /></button>
          </> : null}
        </div>
        <div className="plan-price-cards" aria-label="Стоимость проекта на плане" aria-live="polite">{[["Материалы",projectCalculation.totals.materials],["Работы",projectCalculation.totals.labor],["Итого",projectCalculation.totals.total],["Изменённая цена",planAdjustedTotal]].map(([label,value])=><div key={label}><span>{label}</span><strong>{formatMoney(value)}</strong></div>)}{!(isPhone&&isPlanFullscreen)?<button type="button" className="plan-quick-estimate" aria-label="Посмотреть смету поверх плана" title="Посмотреть смету" onClick={()=>setQuickEstimateOpen(true)}><EstimateIcon size={20}/></button>:null}</div>
        {!isPhone && <DesktopPlanViews visible={desktop.visible} toggle={desktop.toggle}/>}
        <button type="button" className="plan-status-fullscreen" aria-label={isPlanFullscreen ? 'Свернуть план' : 'План во весь экран'} aria-pressed={isPlanFullscreen} onClick={() => { if (!isPlanFullscreen && window.innerWidth <= 760) setShowFullscreenInspector(false); setIsPlanFullscreen((value) => !value); }}>{isPlanFullscreen ? <Minimize2 /> : <Maximize2 />}<span>{isPlanFullscreen ? 'Свернуть' : 'Во весь экран'}</span></button>

      </div>
      {isPhone&&mobileToolLabel?<div key={mobileToolLabel.id} className="mobile-plan-tool-label" role="status">{mobileToolLabel.text}</div>:null}
      <div ref={plannerShellRef} data-dual={pair?'yes':undefined}
        data-desktop={isPhone?undefined:'yes'} data-plan-hidden={planVisible?undefined:'yes'}
        style={isPhone?undefined:desktop.style}
        className={`planner-shell${isPlanFullscreen ? " is-fullscreen" : ""}${!inspectorVisible ? " inspector-collapsed" : ""}`}>
        <aside className="planner-tools" data-pane={positionOf('plan')}>
          {TOOLS.filter(([id]) => id === "select").map(([id, label, Icon]) => (
            <div className="planner-tools-fixed" key={id}>
              <button
                className={!group && activeTool === id ? "active" : ""}
                aria-pressed={!group && activeTool === id}
                data-tool={id}
                aria-label={label}
                onClick={() => selectTool(id)}
              >
                <Icon />
              </button>
            </div>
          ))}
          <div className="planner-tools-scroll">
            {rail.map(([id,label,Symbol])=>{
              const Icon=Symbol||PencilLine;
              const pressed=toolSelected(id)||group===id&&tool!=='partitionDesk';
              return <button key={id} className={pressed?'active':''} aria-pressed={pressed}
                data-tool={id} title={id==='piles'?'Сваи и обвязка':label} aria-label={id==='partitionSketch'?'Набросок от руки':id==='wall'?'Перегородка':label}
                onClick={()=>run(id,true)}><Icon/><span className="u-caption">{label}</span></button>;
            })}
            {["polygon", "houseContour", "existingContour", "attachedContour"].includes(tool) &&
            polygonDraft.length ? (
              <div className="polygon-actions">
                <button
                  className="active"
                  aria-label={tool==='attachedContour'?'Присоединить':'Замкнуть'} onClick={finishPolygon}
                  disabled={polygonDraft.length < (tool==='attachedContour'?(plan.existingBuilding?3:4):3)}
                >
                  <Check />
                </button>
                <button aria-label="Сброс" onClick={() => setPolygonDraft([])}>
                  <X />
                  <span>Сброс</span>
                </button>
              </div>
            ) : null}
          </div>
          {TOOLS.filter(([id]) => id === "delete"&&planLayerTools(activeLayer).includes(id)).map(([id, label, Icon]) => (
            <div className="planner-tools-fixed planner-tools-delete" key={id}>
              <button
                className={activeTool === id ? "active" : ""}
                aria-pressed={activeTool === id}
                data-tool={id}
                aria-label={label}
                onClick={() => selectTool(id)}
              >
                <Icon />
              </button>
            </div>
          ))}
        </aside>
          {isPhone&&!pair&&<button type="button" className="eft-split-logo" aria-label="Разделить экран" aria-pressed={false}
            onClick={()=>{setIsPlanFullscreen(true);choosePair(['model','plan']);}}><img alt="ЭФТ" src="./icons/eft-logo.png"/></button>}
        {mobileDesk && !pair && <div className="eft-plan-shortcuts">
          <button type="button" aria-label="Разделы" onClick={openSections}><SectionsIcon size={27}/></button>
          <button type="button" className="eft-parameters-shortcut"
            aria-label={showFullscreenInspector ? 'Скрыть параметры' : 'Показать параметры'}
            aria-expanded={showFullscreenInspector}
            onClick={() => {
              setFloatingModel(false);
              if (!showFullscreenInspector) setInspectorTab(selected?.type==='opening'?'element':'house');
              setShowFullscreenInspector(value => !value);
            }}><SlidersHorizontal size={25}/></button>
          <button type="button" aria-label="Посмотреть смету поверх плана" onClick={()=>setQuickEstimateOpen(true)}><EstimateIcon size={27}/></button>
        </div>}
        {pair && <PlanDivider pair={pair} setPair={choosePair}
          totals={[projectCalculation.totals.materials,projectCalculation.totals.labor,planAdjustedTotal]}/>}
        {pair?.includes('estimate')&&<div className="eft-inline-estimate" data-pane={positionOf('estimate')}>
          <Suspense fallback={<p>Загружаю смету…</p>}><PlanEstimateDialog inline project={project} calculation={projectCalculation}/></Suspense>
        </div>}
        {mobileDesk && (floatingModel||pair?.includes('model')) && <PlanMobileModel
          slot={pair?positionOf('model'):'float'} close={()=>setFloatingModel(false)}
          expand={()=>{setInspectorTab('house');choosePair(['model','parameters']);}}>
          <Suspense fallback={<p role="status">Загружаю 3D…</p>}>
            {frameWall===null&&<PlanFullscreen3D project={project} calculation={projectCalculation} view="3d"
              viewerPreferences={plan3DPreferences} onViewerPreferencesChange={setPlan3DPreferences}
              cameraRef={plan3DCameraRef} onSelectElement={handle3DSelection}/>}
          </Suspense>
        </PlanMobileModel>}
        <div className="planner-canvas u-canvas" data-pane={positionOf("plan")} ref={plannerCanvasRef} data-partitions={tool==='partitionDesk'||undefined}>
          {docked?<><div className="unified-bar u-caption-wall">
            <ElevationIcon/><b>{dockSurface?.name||'Развёртка'}</b><span>Нажмите на стену на плане</span>
            <button className="u-end" onClick={()=>dockApi.current?.close()}>На план</button>
          </div>{deskCanvas(dockDesk)}</>:tool==='furniture'?<PlanFurniture key={activeTabId+activeFloor} floor={activeFloor} plan={plan} stairs={stairOpenings} exit={finishDesk}>{deskCanvas}</PlanFurniture>
           :['repeatWindow','repeatDoor'].includes(tool)?<Suspense fallback={<p>Загрузка образцов…</p>}>
             <RepeatOpenings key={activeTabId+activeFloor+tool} type={tool==='repeatWindow'?'window':'door'} plan={plan} project={project}
               calculation={projectCalculation} initial={plan.openings.find(o=>o.id===selected?.id)} commitPlan={commitPlan} done={finishDesk} undo={undo}>{deskCanvas}</RepeatOpenings>
           </Suspense>:
          tool==='partitionDesk'?<Suspense fallback={<p role="status">Готовлю перегородки…</p>}>
            <PartitionWorkspace key={activeTabId+'-'+activeFloor} project={project} calculation={projectCalculation} floor={activeFloor}
              plan={plan} onDirty={setPartitionDraftOpen} initialPoint={partitionPoint}
              view={visibleLayers} layerMenu={layerMenu} setLayerMenu={setLayerMenu} go={run} initialSize={resizeAxis}
              initialSketch={partitionSketch} onSketch={setPartitionSketch} api={deskApi} history={{undo,redo,canUndo,canRedo}} zoom={viewportZoom} onZoom={setViewportZoom}
              fit={()=>{setViewportZoom(100);setViewportPan({x:0,y:0});setViewportRotation(0)}}
              onExit={()=>setTool('select')}
              onMore={id=>{
                if(id&&plan.walls.some(w=>w.id===id)){
                  setSelected({type:'wall',id});setInspectorTab('element');
                  revealCompanion('parameters');
                }else{
                  setWallDraft(old=>({...old,partitionType:old?.partitionType||'frame',frameProfile:roleProfile(project.settings.sip.partitionFrameSection,false),bearingProfile:roleProfile(project.settings.sip.partitionFrameSection,true),
                    sipThickness:project.settings.sip.partitionThickness,bearing:false,continuous:false}));
                  setWallSetup(!id);
                  setInspectorTab('house');openParameterSection('partitions');revealCompanion('parameters');
                }
              }}
              onSave={edited=>commit(next=>{
                const target=activeFloor===1?next.plan:next.upperFloors[activeFloor-2];
                for(const facade of edited.facades||[]){
                  const old=target.facades?.find(f=>f.id===facade.id);
                  if(!old?.anchor?.[0]||!facade.anchor?.[0])continue;
                  const [dx,dy]=facade.anchor[0].map((n,i)=>n-old.anchor[0][i]);
                  if(dx||dy)for(const m of next.settings.productionCutting.roofSupports.filter(t=>t.facadeId===facade.id)){
                    for(const k of [1,2]){m['x'+k]+=dx;m['y'+k]+=dy}
                  }
                }
                for(const key of ['house','facades','platforms','pileRows','bindingLines','foundationGrid','walls','rooms','wallGaps','openings','layoutMode','partitionJunctions','roomLayoutBackup','wallLayoutIssue']){
                  if(key in edited)target[key]=structuredClone(edited[key]);else delete target[key];
                }
                releasePlanLinkedQuantityOverrides(next);
                return next;
              })}>
              {(shown,desk)=><PlanCanvas plan={shown} desk={desk} workbench={workbench} furnishings={furnishings} tool="select" visibleLayers={{plan:true}} polygonDraft={[]} issues={issues}
                showFaces={displayFaces&&project.services.internalFinish&&project.services.partitions} roof={project.settings.roof}
                pileSettings={project.settings.piles} platformRoofResults={projectCalculation.roof} floorKey={activeFloor}
                windowProducts={project.windowProducts} terraceEnabled={project.services.terrace} balconies={activeFloor===2?projectCalculation.terrace.balconies:[]}
                floorOpening={floorOpening} floorOpenings={stairOpenings} viewportZoom={viewportZoom} onViewportZoom={setViewportZoom}
                viewportRotation={viewportRotation} onViewportRotation={setViewportRotation} viewportPan={viewportPan} onViewportPan={setViewportPan}
                wheelZoomEnabled middlePanEnabled/>}
            </PartitionWorkspace>
          </Suspense>:<>
          <div className="plan-canvas-toolbars" ref={planToolbarsRef}>
          {pair&&<button type="button" className="eft-split-logo" aria-label="Вернуться к плану" aria-pressed
            onClick={()=>choosePair(null)}><img alt="ЭФТ" src="./icons/eft-logo.png"/></button>}
          <div className="unified-bar u-tabs" aria-label="Виды плана">
            <button aria-label="Слои на плане" aria-pressed={layerMenu} onClick={()=>setLayerMenu(v=>!v)}><LayerMenuIcon/>Слои</button>
            <button aria-label="Настроить слой План" aria-pressed={activeLayer==='plan'} onClick={()=>{setLayerMenu(false);setGroup('');selectLayer('plan');patchView({piles:false,binding:false,roof:false,frame:false,nodes:false,rafters:false,purlins:false,labels:true,dims:true,furniture:true})}}><HouseIconUnified/>План</button>
            <button aria-label="Развёртка стены" aria-pressed={frameWall!==null} onClick={()=>run('elevation')}><ElevationIcon/>Развёртка</button>
            {activeLayer!=='plan'&&<b>{{piles:'Сваи',binding:'Обвязка',frame:'Каркас',roof:'Крыша'}[activeLayer]}</b>}
          </div>
          <div className="canvas-history-controls" role="toolbar" aria-label="Масштаб и действия плана">
            {isPhone&&<button className="eft-show-model" aria-label="3D на плане" aria-pressed={pair?pair.includes('model'):floatingModel}
              onClick={()=>{if(pair)revealCompanion('model');else{setIsPlanFullscreen(true);setShowFullscreenInspector(false);setFloatingModel(v=>!v);}}}><CubeIcon/></button>}
            <div className="canvas-undo-redo" role="group" aria-label="Отмена и повтор">
            <button aria-label="Отменить" onClick={undo} disabled={!canUndo}>
              <Undo2 />
            </button>
            <button aria-label="Повторить" onClick={redo} disabled={!canRedo}>
              <Redo2 />
            </button>
            </div>
            <div className="canvas-view-actions">
            {isPhone&&(!mobileDesk||pair)&&<button title={showFullscreenInspector?'Скрыть параметры':'Показать параметры'} aria-label={showFullscreenInspector?'Скрыть параметры':'Показать параметры'} onClick={()=>{if(pair)revealCompanion("parameters");else {setFloatingModel(false);setShowFullscreenInspector(v=>!v);}}}><SlidersHorizontal/></button>}
            <button
              title={isPlanFullscreen ? "Свернуть поле плана" : "Развернуть поле плана на весь экран"}
              aria-label={isPlanFullscreen ? "Свернуть поле плана" : "Развернуть поле плана на весь экран"}
              aria-pressed={isPlanFullscreen}
              onClick={() => { if (!isPlanFullscreen && window.innerWidth <= 760) setShowFullscreenInspector(false); setIsPlanFullscreen((value) => !value); }}
            >
              {isPlanFullscreen ? <Minimize2 /> : <Maximize2 />}
            </button>
            </div>
          </div>
          </div>
          <GroupStrip layer={activeLayer} group={group} tools={TOOLS} tool={tool} run={run}/>
          {references?.error&&<div role="alert" className="unified-note">{references.error}</div>}
          {visibleLayers.nodes&&<NodeStrip points={nodeList} index={nodeIndex} set={setNodeIndex} open={openNode}/>}
          <PlanCanvas furnishings={furnishings} workbench={workbench} onSize={axis=>openPartitions(null,false,axis)} showFaces={displayFaces&&project.services.internalFinish&&project.services.partitions} wallDraft={wallDraft} onDistribute={setFoundationGridOpen} balconies={activeFloor===2?projectCalculation.terrace.balconies:[]} terraceEnabled={project.services.terrace} platformRoofResults={projectCalculation.roof} onMaterializeBinding={binding=>{commit(next=>{next.plan.bindingLines=[...projectCalculation.foundation.bindingLines,...(projectCalculation.foundation.platformBindingLines||[])].map(l=>({...l,auto:false}));next.settings.piles.autoSyncBinding=false;return next;});setSelected({type:'bindingLine',id:binding.id});}} windowProducts={project.windowProducts} frameProject={project} frameSelection={activeLayer==='frame'?frameSelection:null} onSelectFrame={choice=>{setSceneSelection(null);setFrameSelection(choice);setActiveLayer('frame');setSelected(null);setInspectorTab('element');}} onFrameMessage={setTransferStatus} onOpenFrame={id=>setFrameWall(id)} minPanelWidthMm={project.settings.productionCutting.minPanelWidthMm}
            onShiftPartition={openPartitions}
            roofAxes={activeFloor===floorCount?roofAxes:[]}
            onDrawRoofAxis={addRoofMember}
            onDrawRoofPost={point=>addRoofMember(point,point,'post')}
            onDeleteRoofAxis={id=>commit(next=>saveRoofLines(next,projectCalculation,roofAxes.filter(line=>line.id!==id)))}
            onMoveRoofAxis={(id,dx,dy,endpoint)=>commit(next=>saveRoofLines(next,projectCalculation,roofAxes.map(line=>{
              if(line.id!==id)return line;const moved=editRoofLine(line,dx,dy,endpoint);return endpoint===undefined?{...moved,offset:snapRoofLineOffset(moved.offset,line.span,roofAxes.filter(other=>other.id!==id).map(other=>other.offset)).offset}:moved;
            })))}
            bearingEdges={bearingChoices} bearingSelection={bearingSelection} onPickBearing={key=>{const keys=bearingByLine?collinearBearingKeys(bearingChoices,key):[key];setBearingSelection(old=>keys.every(k=>old.includes(k))?old.filter(k=>!keys.includes(k)):[...new Set([...old,...keys])]);}}
            roofSupportGroups={[...(activeFloor===floorCount?roofEditablePlanGroups(project.settings.productionCutting.roofSupports.filter(m=>m.editorLayer!=='frame')):[]),...framePlanSupportGroups(project.settings.productionCutting.roofSupports,activeFloor,roofEditablePlanGroups)]}
            roofEditor={project.settings.productionCutting.roofEditor}
            onDeleteRoofSupport={id=>editRoofSupports([id],{kind:'delete'})}
            onMoveRoofSupport={editRoofSupports}
            sourceFocus={sourceFocus?.floor===activeFloor?sourceFocus:null}
            stairPreset={stairPreset}
            pileSettings={project.settings.piles}
            floorKey={activeFloor}
            plan={displayPlan}
            floorOpening={floorOpening}
            floorOpenings={stairOpenings}
            commitFloorOpening={commitFloorOpening}
            roof={project.settings.roof}
            roofModel={activeFloor === floorCount && (projectCalculation.roof.pitched || projectCalculation.roof.footprint?.included.length || hasSeparateOverhangs(project.settings.roof))
              ? projectCalculation.metrics.partitionFitContext?.model : null}
            activeLayer={activeLayer}
            visibleLayers={visibleLayers}
            tool={tool}
            selected={selected}
            setSelected={setSelected}
            commitPlan={commitPlan}
            polygonDraft={polygonDraft}
            setPolygonDraft={setPolygonDraft}
            finishPolygon={finishPolygon}
            issues={issues}
            viewportZoom={viewportZoom}
            onViewportZoom={setViewportZoom}
            viewportRotation={viewportRotation} onViewportRotation={setViewportRotation}
          viewportPan={viewportPan}
            onViewportPan={setViewportPan}
            wheelZoomEnabled={isPlanFullscreen}
            middlePanEnabled={isPlanFullscreen}
          />
          {["polygon", "houseContour", "existingContour", "attachedContour"].includes(tool) ? (
            <div className="plan-contour-actions" role="group" aria-label="Действия с контуром">
              <button type="button" className="button primary" aria-label={tool === 'attachedContour' ? 'Присоединить' : 'Замкнуть контур'} disabled={polygonDraft.length < (tool === 'attachedContour' ? (plan.existingBuilding ? 3 : 4) : 3)} onClick={finishPolygon}>
                <Check />
              </button>
              <button type="button" className="button secondary" aria-label="Сбросить контур" onClick={() => setPolygonDraft([])}><X /></button>
              {polygonDraft.length < (tool === 'attachedContour' ? (plan.existingBuilding ? 3 : 4) : 3) ? <span>Осталось точек: {(tool === 'attachedContour' ? (plan.existingBuilding ? 3 : 4) : 3) - polygonDraft.length}</span> : null}
            </div>
          ) : null}
          <div className="planner-hint">
            {activeLayer === "roof"
              ? "Настройте кровлю справа. Слои покрытия, мауэрлата, стропил и обрешётки можно включать отдельно."
              : isPlanFullscreen
                ? `${toolHint} Колесо мыши — масштаб, зажатое колесо — перемещение плана, Esc — выход.`
                : toolHint}
          </div>
          </>}
          {layerMenu&&<ViewLayers state={visibleLayers} patch={patchView} close={()=>setLayerMenu(false)} desk={tool==='partitionDesk'}/>}
          {(studio||frameWall!==null)&&<Dock><Suspense fallback={<p role="status">Подготавливаю развёртку…</p>}>
            {studio?<WindowStudio key={activeTabId} {...studio} embedded dockApi={dockApi} onWall={setDockSurface} close={()=>setStudio(null)}/>
              :<StructuralWallEditor embedded dockApi={dockApi} onWall={setDockSurface} key={activeFloor+':'+frameWall+':'+frameTool} floor={activeFloor} wallId={frameWall} initialTool={frameTool} onClose={()=>setFrameWall(null)}/>}
          </Suspense></Dock>}
        </div>
        {!isPhone && desktop.visible.includes('model') && <aside className="plan-3d-pane" aria-label="Дом в 3D">
          <Suspense fallback={<p role="status">Загружаю 3D…</p>}>
            <PlanFullscreen3D project={project} calculation={projectCalculation}
              view={plan3DMode} onViewChange={setPlan3DMode} viewerPreferences={plan3DPreferences}
              onViewerPreferencesChange={setPlan3DPreferences} cameraRef={plan3DCameraRef}
              onSelectElement={handle3DSelection}/>
          </Suspense>
        </aside>}
        {!isPhone && desktop.visible.includes('estimate') && <aside className="desktop-plan-estimate" aria-label="Смета проекта">
          <Suspense fallback={<p role="status">Загружаю смету…</p>}>
            <PlanEstimateDialog inline project={project} calculation={projectCalculation}/>
          </Suspense>
        </aside>}
        {!isPhone && desktop.dividers}
        <aside className="planner-inspector" data-pane={positionOf("parameters")} ref={inspectorRef}>
          <div className="plan-right-tabs" style={{gridTemplateColumns:"0.95fr 1fr 1.15fr"}} role="group" aria-label="Настройки справа">
            <button type="button" aria-pressed={inspectorTab === 'house' && parameterSection === 'summary'}
              onClick={()=>{setInspectorTab('house'); openParameterSection('summary');}}>
              <ClipboardList size={15} aria-hidden="true"/> Сводка проекта
            </button>
            <button type="button" aria-pressed={inspectorTab === 'house' && parameterSection !== 'summary'}
              onClick={()=>{setInspectorTab('house'); if(parameterSection==='summary'||inspectorTab==='house')openParameterSection('');}}>Параметры дома</button>
            <button type="button" aria-pressed={inspectorTab === 'element'} onClick={() => setInspectorTab('element')}>Конструкция / элемент</button>
          </div>
          <ChoiceRenderer.Provider value={ParameterChoices}>
          <div className="planner-inspector-detail" hidden={inspectorTab !== 'house'}>
            <div className="plan-right-house">
              <Suspense fallback={<p role="status" className="plan-3d-loading">Загружаю параметры дома…</p>}>
                <ParametersPanel onOpenFoundation={openFoundationSetup} planOpeningId={selected?.type==='opening'?selected.id:''}
                  studioFloor={activeFloor} openStudio={options=>{
                    if(!leaveDock())return;
                    if(deskApi.current&&!deskApi.current.mayLeave())return;
                    setTool('select');setLayerMenu(false);setStudio({initialFloor:activeFloor,...options});
                    if(!isPhone)desktop.show('plan');else if(pair)revealCompanion('plan','parameters');
                  }}
                  partitionDraftOpen={partitionDraftOpen} editingPartitions={tool === 'bearingWall'||tool==='wall'} wallBuilder={<>
                    {tool==='partitionDesk'&&wallSetup&&wallDraft&&<section className="partition-board-family">
                      <div className="pg-choices"><strong>Новая перегородка</strong><button type="button" onClick={()=>setWallSetup(false)}>Скрыть</button></div>
                      <PartitionEditor plan={plan} project={project} commitPlan={commitPlan} draft={wallDraft} setDraft={setWallDraft}
                        onConvert={partitionDraftOpen?undefined:convertWalls} onDraw={()=>{
                          deskApi.current?.draw?.(wallDraft);setWallSetup(false);setSelected(null);
                          if(isPhone)setShowFullscreenInspector(false);
                        }}/>
                    </section>}
                    <div className="pg-choices"><button type="button" aria-pressed={tool==='partitionDesk'} onClick={()=>selectTool('wall')}>{tool==='partitionDesk'?'Закрыть редактирование':'Редактировать на плане'}</button>{project.services.internalFinish&&<button type="button" aria-pressed={displayFaces} onClick={()=>setDisplayFaces(v=>!v)}>{displayFaces?"Показаны слои перегородок":"Показан конструктив"}</button>}{plan.layoutMode!=='walls'&&tool!=='partitionDesk'&&<button type="button" onClick={convertWalls}>Планировка стенами</button>}</div>
                  </>}
                  navigationKey={parameterNavigationKey}
                  activeSection={parameterSection}
                  onSectionChange={setParameterSection}
                  onOpenFasteners={()=>onNavigate('nodes')}
                  suppliedCalculation={projectCalculation}
                  estimatePreview={estimatePreview}
                  partitionPlanControls={tool==='partitionDesk'?null:<div className="partition-inspector-controls" role="group" aria-label="Доски и несущие стены">
                    <button type="button" className={tool==='bearingWall'?'button primary':'button secondary'} onClick={()=>selectTool('bearingWall')}>{tool==='bearingWall'?'Инструмент выбран':'Выбирать доски / несущие на плане'}</button>
                    <strong>Выбрано участков: {bearingSelection.length}</strong>
                    <SelectField label="Конструкция выбранных перегородок" disabled={!bearingSelection.length}
                      value={selectedMaterials.size === 1 ? [...selectedMaterials][0] : null}
                      hint={selectedMaterials.size > 1 ? 'Выбраны участки с разными конструкциями' : ''}
                      options={[
                        {value:'', label:'По общим параметрам'}, {value:'frame', label:'Каркасная'},
                        ...[124,174,224].map(n => ({value:`sip${n}`, label:`SIP ${n} мм`})),
                      ]}
                      onChange={value => {
                        commitPlan(next => {
                          const sip = value.startsWith('sip');
                          assignPartitionMaterial(next, bearingSelection, sip ? 'sip' : value, {
                            sipThickness: project.settings.sip.partitionThickness,
                            frameProfile: project.settings.sip.partitionFrameSection,
                          });
                          if (sip) assignSipThickness(next, bearingSelection, value.slice(3));
                        });
                        setTransferStatus('Конструкция выбранных перегородок обновлена.');
                      }} />
                    <label><input type="checkbox" checked={bearingByLine} onChange={event=>setBearingByLine(event.target.checked)}/> Выбирать все участки на одной линии</label>
                    <SelectField label="Доска выбранных стен" value={bearingProfile} onChange={setBearingProfile}
                      options={PARTITION_BOARD_PROFILES.map(({id, label}) => ({value:id, label}))} />
                    <div className="partition-inspector-actions">
                      <button className="button primary" disabled={!bearingSelection.length} onClick={()=>{commitPlan(next=>assignPartitionProfiles(next,bearingSelection,bearingProfile));setTransferStatus(`Доска ${partitionProfileLabel(bearingProfile)} назначена участкам: ${bearingSelection.length}.`);}}>Присвоить доску</button>
                      <button className="button secondary" disabled={!bearingSelection.length} onClick={()=>{commitPlan(next=>assignPartitionProfiles(next,bearingSelection,''));setTransferStatus('Для выбранных участков восстановлена общая доска проекта.');}}>Общая доска</button>
                      <button className="button secondary" disabled={!bearingSelection.length} onClick={()=>{commitPlan(next=>assignBearingEdges(next,bearingSelection,true,bearingProfile));setTransferStatus(`Назначено несущих участков: ${bearingSelection.length}. Доска ${partitionProfileLabel(bearingProfile)}.`);}}>Сделать несущими</button>
                      <button className="button secondary" disabled={!bearingSelection.length} onClick={()=>{commitPlan(next=>assignBearingEdges(next,bearingSelection,false,bearingProfile));setTransferStatus('Несущий статус выбранных участков снят; выбранная доска сохранена.');}}>Снять несущую</button>
                      <button className="button secondary" onClick={()=>setBearingSelection([])}>Сбросить выбор</button>
                    </div>
                    <div className="partition-profile-legend" aria-label="Цвета досок перегородок">{PARTITION_BOARD_PROFILES.map(item=><span key={item.id}><i style={{background:item.color}}/>{item.label}</span>)}</div>
                    <p className="inspector-note">Нажимайте на стороны комнат. Жёлтая обводка — выбор; цвет линии показывает назначенную доску; пунктир внутри цветной линии — несущая стена.</p>
                  </div>}
                  roofPlanControls={<Suspense fallback={<p>Загружаю опоры…</p>}><PlanRoofSupports embedded project={project} calculation={projectCalculation} onDraw={()=>{setActiveLayer("roof");setTool("select");setSelected(null);commitPlan(next=>{next.showRoof=true;});}} onSelect={id=>{setSelected({type:'roofSupport',id});setTool('select');}}/></Suspense>}
                  productionPlanControls={<div className="plan-house-fields plan-layout-controls">
                    <div style={{gridColumn:'1 / -1'}}>
                      <strong>{plan.layoutMode==='walls'?'Планировка стенами':'Планировка комнатами'}</strong>
                      <Toggle label="Сопряжения перегородок по граням" checked={plan.partitionJunctions==='butt'} onChange={value=>commitPlan(next=>{next.partitionJunctions=value?'butt':'axes';})}/>
                      <p className="inspector-note">Примыкающая перегородка заканчивается у грани непрерывной перегородки или внутренней грани наружной SIP-стены. В прямоугольном углу горизонтальная проходит. Координаты осей сохраняются; изготовляемые длины пересчитываются.</p>
                      {plan.wallLayoutIssue?<p className="assembly-warning">{plan.wallLayoutIssue}</p>:null}
                      {plan.layoutMode!=='walls'?<button type="button" className="button" onClick={convertWalls}>Перейти к построению стенами</button>:<p className="inspector-note">Инструмент «Перегородка»: рисуйте стены, замкнутые комнаты определяются автоматически. Нажмите стену для настройки. Изменения можно отменять.</p>}
                    </div>
                    {(Math.round(plan.wallThickness*1000)!==Number(project.settings.sip.wallThickness)||Math.round(plan.partitionThickness*1000)!==(project.settings.sip.partitionType==='sip'?Number(project.settings.sip.partitionThickness):Number(project.settings.sip.partitionFrameSection?.split(/[x×х]/)[1])||100))?<p className="assembly-warning" style={{gridColumn:'1 / -1'}}>Сохранённые толщины плана отличаются от конструкции. Сверьте проект и повторно выберите нужные толщины; старые значения не заменены автоматически.</p>:null}
                    {activeFloor===2?<><NumberField label="Длина 2 этажа" value={plan.house.w} suffix="м" min={3} step={0.01} onChange={value=>resizeHouse(value,plan.house.h)}/><NumberField label="Ширина 2 этажа" value={plan.house.h} suffix="м" min={3} step={0.01} onChange={value=>resizeHouse(plan.house.w,value)}/><SelectField label="Пол 2 этажа" value={project.settings.sip.secondFloorPanelWidth||"1.25"} options={[{value:"1.25",label:"Стандарт · 1250 мм"},{value:"0.625",label:"Усиленный · 625 мм"}]} onChange={value=>commit(next=>{next.settings.sip.secondFloorPanelWidth=value;return next;})}/></>:null}
                    {floorCount>1?<><NumberField label="Проём лестницы — X" value={floorOpening?.x||0} suffix="м" min={0} step={0.1} onChange={value=>commitFloorOpening({...floorOpening,x:value})}/><NumberField label="Проём лестницы — Y" value={floorOpening?.y||0} suffix="м" min={0} step={0.1} onChange={value=>commitFloorOpening({...floorOpening,y:value})}/><NumberField label="Проём лестницы — ширина" value={floorOpening?.width||0} suffix="м" min={0} step={0.1} onChange={value=>commitFloorOpening({...floorOpening,width:value})}/><NumberField label="Проём лестницы — длина" value={floorOpening?.length||0} suffix="м" min={0} step={0.1} onChange={value=>commitFloorOpening({...floorOpening,length:value})}/></>:null}
                  </div>}
                />
              </Suspense>
            </div>
          </div>
          <div className="planner-inspector-detail" hidden={inspectorTab !== 'element'}>
          {sceneSelection?<Suspense fallback={<p>Загружаю параметры…</p>}><Plan3DElementInspector calculation={projectCalculation} selection={sceneSelection} onClose={()=>setSceneSelection(null)}/></Suspense>:tool === 'attachedContour' && polygonDraft.length >= 2 ? (
            <div className="inspector-form contour-draft-inspector">
              <h3>Открытый контур пристройки</h3>
              <p className="inspector-note">{plan.existingBuilding?'Начните на стене существующего здания, обойдите наружные углы нового дома и закончите на этой же или соседней стене. Общая стена останется справочной и не войдёт в смету.':'Оба конца поставьте на одну наружную стену. Общий участок стены замкнёт пристройку; исходные помещения и проёмы сохраняются.'}</p>
              <button className="button primary" disabled={polygonDraft.length<(plan.existingBuilding?3:4)} onClick={finishPolygon}><Save />Присоединить к дому</button>
            </div>
          ) : ["houseContour", "existingContour"].includes(tool) && polygonDraft.length >= 2 ? (
            <div className="inspector-form contour-draft-inspector">
              <h3>Новый контур</h3>
              <p className="inspector-note">На поле точки идут кратно 10 см. Здесь можно задать точный общий размер до замыкания.</p>
              <NumberField label="Точная длина" value={boundsOf(polygonDraft).w} suffix="м" min={0.1} step={0.01} onChange={(value) => resizeDraftContour("w", value)} />
              <NumberField label="Точная ширина" value={boundsOf(polygonDraft).h} suffix="м" min={0.1} step={0.01} onChange={(value) => resizeDraftContour("h", value)} />
              <button className="button primary" disabled={polygonDraft.length < 3} onClick={finishPolygon}><Save />Замкнуть контур</button>
            </div>
          ) : activeLayer==='frame'&&!selected ? (<Suspense fallback={<p>Загружаю каркас…</p>}><FramePlatformInspector selection={frameSelection} onSelect={setFrameSelection} calculation={projectCalculation}/></Suspense>) : selected?.type==='roofSupport' ? (<Suspense fallback={<p>Загружаю параметры…</p>}><RoofMemberInspector selection={selected} project={project} calculation={projectCalculation} onSelect={setSelected}/></Suspense>) : selected?.type==='roofAxis' ? (<RoofPlanSelectionInspector selection={selected} project={project} commit={commit} roofAxes={roofAxes} calculation={projectCalculation}/>) : selected?.type === "floorOpening" ? (
            <FloorOpeningInspector floorOpening={floorOpening} house={plan.house} commitFloorOpening={commitFloorOpening} setSelected={setSelected} />
          ) : activeLayer === "roof" && !selected ? (
            <RoofLayerInspector
              roof={project.settings.roof}
              commitRoof={commitRoof}
            />
          ) : ["piles", "binding"].includes(activeLayer) && !selected ? (
            <button type="button" className="button primary" onClick={openFoundationSetup}>Сваи и обвязка</button>
          ) : (
            <Inspector calculation={projectCalculation} partitionDefaults={project.settings.sip} openStudio={setStudio}
              plan={plan}
              activeFloor={activeFloor}
              onNavigate={onNavigate}
              mainRoof={project.settings.roof}
              roofFootprint={projectCalculation.roof.footprint}
              selected={selected}
              setSelected={setSelected}
              commitPlan={commitPlan}
              issues={issues}
            />
          )}
          </div>
          </ChoiceRenderer.Provider>
          <details className="plan-inspector-estimate no-print">
            <summary>Смета · Итого {formatMoney(estimatePreview.client.totals.total)}</summary>
            <div className="plan-inspector-estimate-content">
              <button type="button" className="button secondary" onClick={event => {
                event.currentTarget.closest('details').open = false;
                setInspectorTab('house');
                openParameterSection('summary');
              }}>Что входит в смету</button>
              <ul>{estimatePreview.client.sections.map(section => <li key={section.key}>
                <strong>{section.title}</strong>
                <strong>{formatMoney(section.amount)}</strong>
              </li>)}</ul>
              <div className="plan-inspector-estimate-actions">
                <button type="button" className="button secondary" onClick={() => onNavigate?.('estimate')}>Перейти в смету</button>
                <button type="button" className="button primary" onClick={() => setDirectEstimatePrint(true)} disabled={directEstimatePrint}><Printer />Печать сметы</button>
              </div>
            </div>
          </details>
        </aside>
      </div>
      <div className="stats-row planner-stats">
        <Stat
          label={`Площадь контура ${activeFloor} этажа`}
          value={`${formatNumber(metrics.floorArea)} м²`}
        />
        {floorCount > 1 ? (
          <Stat
            label="Лестничный проём · оба этажа"
            value={`${formatNumber(floorOpeningArea)} м² · полезная ${formatNumber(Math.max(0, metrics.floorArea - floorOpeningArea))} м²`}
          />
        ) : null}
        <Stat
          label="Перегородки без задвоений"
          value={`${formatNumber(metrics.partitionLength)} м`}
        />
        <Stat
          label="Наружные стены"
          value={`${formatNumber(metrics.exteriorWallNetArea)} м²`}
        />
        <Stat label={projectCalculation.foundation.bindingOnly?"Готовые опоры":foundation.totalBlocks != null ? "Блоки · основание дома" : "Сваи · основание дома"} value={`${foundation.totalBlocks ?? foundation.totalPiles} шт`} />
        <Stat
          label="Обвязка · основание дома"
          value={`${formatNumber(foundation.bindingLength)} м · ${foundation.boardCount} досок × 6 м`}
        />
        <Stat
          label="Проверка"
          value={issues.length ? `${issues.length} ошибок` : "Стыковка верна"}
          tone={issues.length ? "danger" : ""}
        />
      </div>

      {quickEstimateOpen?createPortal(<Suspense fallback={<p role="status">Загружаю смету…</p>}><PlanEstimateDialog project={project} calculation={projectCalculation} onClose={()=>setQuickEstimateOpen(false)}/></Suspense>,document.fullscreenElement||document.body):null}
      {directEstimatePrint ? <Suspense fallback={null}><div className="plan-estimate-print-host"><EstimatePrintScreen directPrint onDirectPrintDone={finishEstimatePrint} /></div></Suspense> : null}
    </div>
  );
  return isPlanFullscreen?createPortal(<div className="mobile-fullscreen-host">{editor}</div>,document.body):editor;
}
