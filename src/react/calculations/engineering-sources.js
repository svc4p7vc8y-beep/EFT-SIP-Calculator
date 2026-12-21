import { electricalBillOptions, electricalPointCounts, electricalRouteLength3d, electricalRoutesForFloor,
  resolvedElectricalRoutes, routePurchaseLength } from '../state/placement-electrical.js';
import { networkLength3d, resolvedNetworkRoutes } from '../state/placement-networks.js';
import { CONNECTION_PORTS } from '../state/placement-connections.js';

export const SYSTEM_VOLUMES = {
  electric: { label: 'Электрика', service: 'engineeringElectric', length: 'cableRoute', points: 'electricPoints', rate: 'cableMetersPerM2', pointRate: 'electricPointsPerM2' },
  sewer: { label: 'Канализация', service: 'engineeringSewerage', length: 'sewerLength', points: 'sewerPoints', rate: 'sewerMetersPerWetRoom', pointRate: 'sewerPointsPerWetRoom' },
  ventilation: { label: 'Вентиляция', service: 'engineeringVentilation', length: 'ventDuct', points: 'ventGrilles', rate: 'ventMetersPerWetRoom', pointRate: 'ventGrillesPerWetRoom' },
};

// Before v474, changing one utility could disconnect every system. Retain
// non-default values in those projects and every explicit manual mode.
export function utilityModes(s, linked, defaults) {
  const modes = {};
  for (const [id, {length, points}] of Object.entries(SYSTEM_VOLUMES)) {
    const auto = s[id + 'Auto'] !== false;
    const unlinked = linked === false && s[id + 'PointsAuto'] == null;
    const custom = key => s[key] != null && Number(s[key]) !== defaults[key];
    modes[id + 'Auto'] = auto && !(unlinked && custom(length));
    modes[id + 'PointsAuto'] = s[id + 'PointsAuto'] ?? (auto && !(unlinked && custom(points)));
  }
  return modes;
}

const metres = value => Math.round(value * 1000) / 1000;
const cableKinds = {'3x1.5':'light', '3x2.5':'power', '3x4':'heavy'};
function routeInfo(id, placement, plans) {
  const electric = id === 'electric';
  const power = electricalBillOptions(placement);
  const circuits = new Map((placement.circuits || []).map(c => [c.id, c.cable]));
  const parts = {};
  const circuitIds = new Set();
  let count = 0, valid = 0, length = 0;
  for (const [i, plan] of plans.entries()) {
    const floor = i + 1;
    const drawn = electric ? electricalRoutesForFloor(placement, floor)
      : (placement.networks?.[id] || []).filter(r => r.floor === floor);
    if (!drawn.length) continue;
    count += drawn.length;
    const resolved = electric ? resolvedElectricalRoutes(placement, floor, plan)
      : resolvedNetworkRoutes(placement, id, floor, plan);
    for (const route of resolved) {
      const net = electric ? electricalRouteLength3d(route.points) : networkLength3d(route.points);
      if (route.outsideContour || !Number.isFinite(net) || net <= 0) continue;
      valid++;
      length += net;
      let key, quantity = net;
      if (electric) {
        if (route.circuitId) circuitIds.add(route.circuitId);
        const cable = String(circuits.get(route.circuitId) || '').replace(/\s/g,'').replace(/[×хХX]/g,'x').replace(',','.');
        key = cableKinds[cable.match(/\d+x\d+(?:\.\d+)?/)?.[0]] || 'unknown';
        quantity = routePurchaseLength(route, power);
      } else if (id === 'sewer') {
        key = [50,110].includes(route.diameterMm) ? route.diameterMm : 'unknown';
      } else {
        const [a,b] = [route.widthMm, route.heightMm].sort((a,b) => a - b);
        key = a === 60 && b === 204 ? 'flat' : route.diameterMm === 125 ? 'round' : 'unknown';
      }
      parts[key] = (parts[key] || 0) + quantity;
    }
  }
  return {count, valid, length:metres(length), parts, circuits:circuitIds.size};
}

function drawnPoints(id, items) {
  if (id === 'electric') {
    const devices = electricalPointCounts(items);
    return { devices, count: Object.values(devices).reduce((a,b) => a+b, 0) };
  }
  if (id === 'ventilation') {
    return {count: items.filter(item => item.kind === 'extract-grille' || item.kind === 'supply-diffuser').length};
  }
  // An appliance and its generated drain port are a single terminal.
  const drains = items.filter(item => ['drain','floor-drain'].includes(item.kind)
    || CONNECTION_PORTS[item.kind]?.some(port => port.system === 'sewer'))
    .map(item => item.linkedApplianceId || item.id);
  return {count: new Set(drains).size};
}

export function utilitySources(project, plans, metrics, wetRooms, formulas, modes) {
  const s = project.settings.engineering;
  const placement = project.placement || {};
  const items = (placement.items || []).filter(item => item.floor >= 1 && item.floor <= plans.length);
  const sources = {};
  for (const [id, spec] of Object.entries(SYSTEM_VOLUMES)) {
    const active = project.services?.[spec.service];
    const routes = routeInfo(id, active ? placement : {}, plans);
    const drawn = drawnPoints(id, active ? items : []);
    const mode = !modes[id+'Auto'] ? 'manual' : (s[id+'FromRoutes'] ?? routes.count > 0) ? 'routes' : 'plan';
    const base = id === 'electric' ? metrics.roomArea : wetRooms;
    const length = mode === 'manual' ? Math.max(0,Number(s[spec.length]) || 0)
      : mode === 'routes' ? routes.length : metres(base * formulas[spec.rate]);
    const pointMode = !modes[id+'PointsAuto'] ? 'manual' : drawn.count ? 'placed' : 'plan';
    const points = pointMode === 'manual' ? Math.ceil(Number(s[spec.points]) || 0)
      : pointMode === 'placed' ? drawn.count : Math.round(metres(base * formulas[spec.pointRate]));
    const warnings = [];
    if (active && mode === 'routes') {
      if (!routes.count) warnings.push('Трассы удалены. Укажите длину или выберите расчёт по плану.');
      if (routes.count > routes.valid) warnings.push('Не учтено трасс: ' + (routes.count - routes.valid) + '. Проверьте концы и контур.');
      if (routes.parts.unknown) warnings.push({
        electric: 'Неизвестное сечение кабеля оценено по долям 45% и 55%. Проверьте группы щита.',
        sewer: 'Для труб без Ø50 или Ø110 применено расчётное деление 65% и 35%.',
        ventilation: 'Для других сечений использована ориентировочная цена воздуховода Ø125.',
      }[id]);
    }
    sources[id] = {mode, length, routes, pointMode, points, devices:drawn.devices, warnings,
      formula: mode === 'manual' ? 'Вручную' : mode === 'routes' ? 'Трассы в 3D · ' + routes.valid + ' из ' + routes.count
        : base + (id === 'electric' ? ' м² × ' : ' мокр. пом. × ') + formulas[spec.rate] + (id === 'electric' ? ' м/м²' : ' м')};
  }
  return sources;
}
