import { bindingLinesFromPileRows, generateAutoPileRows } from '../react/calculations/foundation-model.js';
import { createEmptyPlan } from '../react/state/project-model.js';
import { estimateFootprint, studioLimits } from '../site/house-estimate-geometry.js';
import { applyPlanElements, validatePlanElements } from '../site/house-plan-elements.js';

// Both entry points use the same dimensions in mm and the same project defaults.
export function setHouseGeometry(project, values, extended, elements, limits) {
  const geometry = estimateFootprint(values, extended, limits);
  if (!geometry) throw new Error('Проверьте размеры дома.');
  const validation = validatePlanElements(elements, geometry);
  if (validation) throw new Error(validation);
  const plan = createEmptyPlan();
  const piles = project.settings.piles;
  plan.house = {
    w: geometry.length / 1000,
    h: (geometry.width + geometry.extensionDepth) / 1000,
    ...(geometry.points.length > 4
      ? { points: geometry.points.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })) }
      : {}),
  };
  plan.wallHeight = geometry.height / 1000;
  applyPlanElements(plan, geometry, elements);
  plan.pileRows = generateAutoPileRows(plan, piles.spacing, {
    mode: piles.autoLayoutMode,
    rowSpacing: piles.autoRowSpacing,
    reference: piles.layoutReference,
  });
  plan.bindingLines = bindingLinesFromPileRows(plan.pileRows);
  project.plan = plan;
  project.services = Object.fromEntries(
    Object.keys(project.services).map((key) => [
      key,
      ['foundation', 'sipFloor', 'sipWalls', 'sipCeiling', 'roof'].includes(key),
    ]),
  );
  project.services.partitions = plan.walls.length > 0;
  project.services.openings = plan.openings.length > 0;
  project.services.windows = plan.openings.some(({ type }) => type === 'window');
  project.services.doors = plan.openings.some(({ type }) => type === 'door');
  project.services.internalFinish = elements.some(({ type }) => type === 'interior');

  return { geometry, plan };
}

// A public request can supply coordinates but never catalog prices, settings or formulas.
export function importSiteLayout(project, brief) {
  const { version, values, extended, elements } = brief.siteLayout;
  const invalid = () => {
    throw new Error('Проверьте геометрию эскиза с сайта.');
  };
  if (
    version !== 1 ||
    !values ||
    typeof extended !== 'boolean' ||
    !Array.isArray(elements) ||
    elements.length > 350
  )
    invalid();
  if (
    values.court &&
    (!Array.isArray(values.court) || values.court.length !== 3 || !values.court.every(Number.isFinite) || extended)
  )
    invalid();
  if (
    ![values.length, values.width, values.height].every(Number.isFinite) ||
    brief.project?.length !== values.length ||
    brief.project?.width !== values.width ||
    brief.project?.wallHeight !== values.height ||
    brief.project?.floors !== 1
  )
    invalid();
  // The extra collections and Lesnaya Mini use variable-width windows. Keep the existing
  // 1200 x 1200 restriction for catalog and legacy submissions.
  const { projectId, number } = brief.siteLayout;
  const collection = Number.isInteger(number) && (
    (number === 200 && projectId === 'lesnaya-mini') ||
    (number >= 61 && number <= 90 && projectId === 'selection-' + number) ||
    (((number >= 1 && number <= 25) || (number >= 49 && number <= 60)) && projectId === 'sketch-' + number)
  );
  // Wall coordinates round independently to mm at both ends of a window.
  const windowWidths = collection ? [680, 1100, 1250, 1450, 1500, 1650, 2050, 2100, 2250] : [];
  const ids = new Set();
  const pair = (a) =>
    Array.isArray(a) && a.length === 2 && a.every((v) => Number.isInteger(v) && v >= 0 && v <= 20000);
  for (const el of elements) {
    if (!el || typeof el.id !== 'string' || !/^(wall|opening)-\d{1,4}$/.test(el.id) || ids.has(el.id)) invalid();
    ids.add(el.id);
    if (el.type === 'partition') {
      if (!pair(el.start) || !pair(el.end)) invalid();
    } else if (
      !['entrance', 'interior', 'window'].includes(el.type) ||
      typeof el.wallId !== 'string' ||
      (el.type === 'window' && (el.height !== 1200 || (el.width !== 1200 && !windowWidths.some(w => Math.abs(w - el.width) <= 1))))
    )
      invalid();
  }
  const { geometry } = setHouseGeometry(project, values, extended, elements, studioLimits);
  if (!Number.isFinite(brief.project.approxArea) || Math.abs(geometry.area - brief.project.approxArea) > 0.05)
    invalid();
}
