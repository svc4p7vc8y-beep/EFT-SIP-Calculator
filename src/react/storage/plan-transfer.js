import {validDimensions} from '../planner/dimensions-3d.js';
import {copyFileStamp} from '../utils/saved-at.js';
import { createProjectWithCurrentPrices, migrateProject, ensureProjectFloorCount, normalizePlan, REACT_PROJECT_VERSION } from '../state/project-model.js';
import {validateImportedProject} from '../state/project-import.js';
import { upgradePartitionDoors } from '../state/partition-door-upgrade.js';

export function projectFromPlanFile(currentProject,raw) {
  if(raw?.format==='eft-project'||Array.isArray(raw?.priceMat)&&Array.isArray(raw?.priceLab))return migrateProject(validateImportedProject(raw));
  const incoming=validatePlanTransfer(raw);
  const next=applyPlanTransfer(createProjectWithCurrentPrices(currentProject),raw);
  if(Array.isArray(raw.placement?.items))next.placement=structuredClone(raw.placement);
  if(Array.isArray(raw.windowProducts))next.windowProducts=structuredClone(raw.windowProducts);
  next.meta={...next.meta,...structuredClone(incoming.meta)};
  return migrateProject(next);
}

export function createPlanTransfer(project) {
  return {
    dimensions3d: structuredClone(validDimensions(project.dimensions3d)),
    placement: structuredClone(project.placement),
    windowProducts: structuredClone(project.windowProducts),
    format: 'eft-house-plan',
    schemaVersion: 4,
    appVersion: REACT_PROJECT_VERSION,
    savedAt: new Date().toISOString(),
    sourceProject: project.meta?.projectNum || '',
    meta: structuredClone(project.meta || {}),
    technicalAssignment: project.technicalAssignment ? structuredClone(project.technicalAssignment) : null,
    clientBrief: project.clientBrief ? structuredClone(project.clientBrief) : null,
    plan: structuredClone(project.plan),
    floors: Math.max(1, Math.min(2, Number(project.meta?.floors) || 1)),
    upperFloors: structuredClone(project.upperFloors || []),
    construction: structuredClone(project.construction || {}),
    nodes: structuredClone(project.nodes || []),
    settings: structuredClone(project.settings || {}),
    services: structuredClone(project.services || {})
  };
}

export function validatePlanTransfer(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Файл плана пуст или повреждён');
  const plan = raw.format === 'eft-house-plan' ? raw.plan : raw.format === 'eft-project' || raw.plan ? raw.plan : null;
  if (!plan?.house || !Number(plan.house.w) || !Number(plan.house.h)) throw new Error('В файле не найден корректный план дома');
  const first=normalizePlan(plan);
  const upperFloors=Array.isArray(raw.upperFloors) ? raw.upperFloors.map(normalizePlan) : [];
  upgradePartitionDoors(first,raw.appVersion);
  for(const upper of upperFloors)upgradePartitionDoors(upper,raw.appVersion,false);
  return {
    dimensions3d: validDimensions(raw.dimensions3d),
    plan: first,
    floors: Math.max(1, Math.min(2, Number(raw.floors || raw.meta?.floors) || 1)),
    upperFloors,
    construction: raw.construction && typeof raw.construction === 'object' ? raw.construction : {},
    nodes: Array.isArray(raw.nodes) ? raw.nodes : [],
    settings: raw.settings || {},
    services: raw.services || {},
    meta: raw.meta && typeof raw.meta === 'object' ? raw.meta : {},
    technicalAssignment: raw.technicalAssignment || null,
    clientBrief: raw.clientBrief || null,
    sourceProject: raw.sourceProject || raw.meta?.projectNum || ''
  };
}

export function applyPlanTransfer(project, raw) {
  const incoming = validatePlanTransfer(raw);
  const next = structuredClone(project);
  next.plan = incoming.plan;
  next.dimensions3d = structuredClone(incoming.dimensions3d);
  for (const key of ['customer', 'address', 'buildingType', 'phone', 'email']) {
    if (incoming.meta[key] !== undefined) next.meta[key] = incoming.meta[key];
  }
  if (incoming.technicalAssignment) next.technicalAssignment = structuredClone(incoming.technicalAssignment);
  if (incoming.clientBrief) next.clientBrief = structuredClone(incoming.clientBrief);
  next.meta.floors = incoming.floors;
  next.upperFloors = incoming.upperFloors;
  next.construction = structuredClone(incoming.construction);
  next.nodes = structuredClone(incoming.nodes);
  ensureProjectFloorCount(next, incoming.floors);
  Object.entries(incoming.settings).forEach(([key, value]) => {
    next.settings[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? { ...(next.settings[key] || {}), ...value }
      : value;
  });
  next.services = { ...next.services, ...incoming.services };
  return next;
}

export function planTransferFile(project) {
  const payload = createPlanTransfer(project);
  return new File([JSON.stringify(payload, null, 2)], `План_ЭФТ_${project.meta?.projectNum || 'без_номера'}_${copyFileStamp(payload.savedAt)}.eft-plan.json`, { type: 'application/json;charset=utf-8' });
}

export function downloadPlanTransfer(project) {
  const file = planTransferFile(project);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
  return file;
}

export async function sharePlanTransfer(project) {
  const file = planTransferFile(project);
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      title: `План дома ЭФТ № ${project.meta?.projectNum || '—'}`,
      text: 'Откройте этот файл в разделе «План дома» калькулятора ЭФТ.',
      files: [file]
    });
    return 'shared';
  }
  downloadPlanTransfer(project);
  return 'downloaded';
}
