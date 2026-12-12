import { partitionSegments } from './partitions.js';
import { specimens, zones, fitOpenings, furnish, contacts } from './furnished.js';
import { estimateFootprint, studioLimits } from '../house-estimate-geometry.js';
import { planWalls, validatePlanElements } from '../house-plan-elements.js';

export const limits = studioLimits;
export const catalog = specimens.map(zones).sort((a, b) => a.area - b.area);
const mm = (value) => Math.round(value * 1000);
export const base = (index) => zones(specimens.find((item) => item[3] === catalog[index].title));

// Move both faces of a shared partition. Connected collinear segments move together.
export function resizeRoom(plan, id, axis, delta, boundary) {
  const selected = plan.rooms.find((r) => r.id === id);
  const span = axis === 'x' ? 'w' : 'h',
    along = axis === 'x' ? 'y' : 'x',
    cross = axis === 'x' ? 'h' : 'w';
  const near = (a, b) => Math.abs(a - b) < 0.0001;
  const boundaries = contacts(plan.rooms).filter((c) => c.room === selected && c.edge.vertical === (axis === 'x'));
  const outer =
    boundaries.find((c) => near(c.edge.fixed, boundary ?? selected[axis] + selected[span])) || boundaries[0];
  if (!outer) throw Error('С этой стороны проходит наружная стена.');
  const fixed = outer.edge.fixed;
  const change = near(fixed, selected[axis]) ? -delta : delta;
  const potential = plan.rooms.filter((r) => near(r[axis], fixed) || near(r[axis] + r[span], fixed));
  const band = new Set([selected]);
  for (let count = 0; count < potential.length; count++) {
    for (const r of potential)
      if (
        [...band].some(
          (other) =>
            Math.min(other[along] + other[cross], r[along] + r[cross]) - Math.max(other[along], r[along]) > 0.0001,
        )
      )
        band.add(r);
  }
  for (const r of band) {
    const matched = contacts(plan.rooms).filter(
      (c) => c.room === r && c.edge.vertical === (axis === 'x') && near(c.edge.fixed, fixed),
    );
    if (Math.abs(matched.reduce((sum, c) => sum + c.end - c.start, 0) - r[cross]) > 0.0001)
      throw Error('Эта перегородка продолжается наружной стеной.');
  }
  for (const r of band) {
    if (near(r[axis], fixed)) {
      r[axis] += change;
      r[span] -= change;
    } else r[span] += change;
  }
}

export function prepare(plan) {
  for (const room of plan.rooms) {
    if (Math.min(room.w, room.h) < 0.86) throw Error('Для такого размера слишком узкий проход.');
    room.fixtures = [];
    room.keepClear = [];
  }
  Object.assign(plan, fitOpenings(plan));
  if (plan.connected !== plan.rooms.length) throw Error('В таком размере теряется проход в комнату.');
  for (const room of plan.rooms) {
    furnish(room);
    const items = room.fixtures.map((p) => p.kind);
    if (
      (['bed', 'master', 'guest', 'child'].includes(room.type) &&
        (!items.includes('bed') || room.w * room.h < 7)) ||
      (room.type === 'bath' && (!items.includes('shower') || !items.includes('wc'))) ||
      (['living', 'studio'].includes(room.type) &&
        (!items.includes('kitchen') || !items.some((k) => k === 'sofa' || k === 'sofaBed')))
    )
      throw Error('При этих размерах мебель и проходы не помещаются.');
  }
  return plan;
}

export function quoteInput(plan) {
  const ext = plan.extension;
  const values = {
    length: plan.w,
    width: plan.d,
    height: plan.height ?? 2.5,
    extensionLength: ext?.[0],
    extensionDepth: ext?.[1],
    extensionPosition: ext?.[2],
  };
  if (plan.court) values.court = plan.court;
  const geometry = estimateFootprint(values, !!ext, limits);
  if (!geometry) throw Error('Габариты выходят за диапазон расчёта.');
  const elements = [];
  const groups = new Map();
  for (const segment of partitionSegments(plan).filter((s) => !s.outer)) {
    const c = { edge: segment, start: segment.a, end: segment.b };
    const key = (c.edge.vertical ? 'v' : 'h') + mm(c.edge.fixed);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([mm(c.start), mm(c.end)]);
  }
  for (const [key, spans] of groups) {
    const fixed = Number(key.slice(1)),
      vertical = key[0] === 'v';
    const merged = [];
    for (const [a, b] of spans.sort((a, b) => a[0] - b[0])) {
      if (merged.length && a <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], b);
      else merged.push([a, b]);
    }
    for (const [a, b] of merged)
      elements.push({
        type: 'partition',
        id: 'wall-' + elements.length,
        start: vertical ? [fixed, a] : [a, fixed],
        end: vertical ? [fixed, b] : [b, fixed],
      });
  }
  const walls = planWalls(geometry, elements);
  for (const item of [...plan.doors, ...plan.windows]) {
    const { edge, start, w, entrance } = item;
    const window = plan.windows.includes(item),
      axis = edge.vertical ? 1 : 0;
    const a = mm(start),
      b = mm(start + w);
    const wall = walls.find(
      (wall) =>
        wall.outer === (window || !!entrance) &&
        wall.start[1 - axis] === mm(edge.fixed) &&
        wall.end[1 - axis] === mm(edge.fixed) &&
        Math.min(wall.start[axis], wall.end[axis]) <= a &&
        Math.max(wall.start[axis], wall.end[axis]) >= b,
    );
    if (!wall) throw Error('Не найдена стена проёма.');
    elements.push({
      id: 'opening-' + elements.length,
      type: window ? 'window' : entrance ? 'entrance' : 'interior',
      wallId: wall.id,
      offset: Math.min(Math.abs(wall.start[axis] - a), Math.abs(wall.start[axis] - b)),
      width: b - a,
      height: item.height ?? (window ? 1200 : 2050),
      sill: window ? (item.sill ?? 850) : 0,
    });
  }
  const invalid = validatePlanElements(elements, geometry);
  if (invalid) throw Error(invalid);
  return { values, extended: !!ext, elements };
}
