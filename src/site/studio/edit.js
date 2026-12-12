import { snapPointDetails } from '../../react/planner/geometry.js';
import {
  contacts,
  exteriorEdges,
  positionOn,
  intersects,
  edge,
  reserveDoor,
  furnish,
  place,
} from './furnished.js';
import { quoteInput, resizeRoom } from './model.js';

export const fmt = (n, digits = 2) => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: digits });
export const items = {
  bed: ['Кровать', 1.5, 2],
  sofa: ['Диван', 2, 0.85],
  sofaBed: ['Диван-кровать', 1.9, 0.9],
  desk: ['Письменный стол', 1.2, 0.6],
  table: ['Стол', 1.25, 0.8],
  cabinet: ['Шкаф', 1.25, 0.55],
  kitchen: ['Кухня', 2.35, 0.6],
  tv: ['ТВ-тумба', 1, 0.35],
  sink: ['Раковина', 0.55, 0.45],
  wc: ['Унитаз', 0.45, 0.65],
  shower: ['Душ', 0.9, 0.9],
  washer: ['Стиральная машина', 0.6, 0.6],
  utility: ['Оборудование', 0.65, 0.6],
};
const near = (a, b) => Math.abs(a - b) < 0.001;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
import { partitionSegments as segments, remapCuts } from './partitions.js';
export { segments };
export const location = (line, offset) => {
  const [x, y] = positionOn(line, offset);
  return { x, y };
};
const along = (line, pt) => (line.vertical ? pt.y : pt.x);
export function nearest(p, point, filter = () => true) {
  const ranked = segments(p)
    .filter(filter)
    .map((line) => {
      const center = clamp(along(line, point), line.a, line.b);
      const pos = location(line, center);
      return { line, center, dist: Math.hypot(pos.x - point.x, pos.y - point.y) };
    });
  return ranked.sort((a, b) => a.dist - b.dist)[0];
}
export function magnet(p, point, tolerance) {
  const points = [];
  for (const e of segments(p)) for (const a of [e.a, e.b, (e.a + e.b) / 2]) points.push(location(e, a));
  for (const o of [...p.windows, ...p.doors])
    for (const k of [0, 0.5, 1]) points.push(location(o.edge, o.start + o.w * k));
  for (const f of [...p.rooms.flatMap((r) => r.fixtures), ...p.decks])
    for (const x of [f.x, f.x + f.w]) for (const y of [f.y, f.y + f.h]) points.push({ x, y });
  for (const m of p.measures) points.push(m.a, m.b);
  return snapPointDetails(
    point,
    { points, xs: points.map((q) => q.x), ys: points.map((q) => q.y) },
    { grid: 0.05, tolerance, pointTolerance: tolerance * 1.5 },
  );
}
function matching(p, o) {
  return segments(p).find(
    (s) =>
      s.vertical === o.edge.vertical &&
      near(s.fixed, o.edge.fixed) &&
      o.start >= s.a - 0.001 &&
      o.start + o.w <= s.b + 0.001,
  );
}
export function deckAt(p, kind, point, size, depth) {
  const { line, center } = nearest(p, point, (s) => s.outer);
  const length = Math.min(size, line.b - line.a);
  const start = clamp(center - length / 2, line.a, line.b - length);
  const [x, y] = positionOn(line, start),
    [x2, y2] = positionOn(line, start + length, -depth);
  return {
    kind,
    x: Math.min(x, x2),
    y: Math.min(y, y2),
    w: Math.abs(x - x2),
    h: Math.abs(y - y2),
    side: line.side,
  };
}
export function makeDecks(p) {
  const door = p.doors.find((o) => o.entrance);
  if (!door) return [];
  const porch = deckAt(p, 'porch', location(door.edge, door.start + door.w / 2), 2.1, 1.35);
  const edges = segments(p).filter((s) => s.outer && s.side !== porch.side);
  const score = (s) =>
    (['living', 'studio', 'lounge', 'dining'].includes(p.rooms.find((r) => r.id === s.room).type) ? 100 : 0) +
    s.b -
    s.a;
  const wall = edges.sort((a, b) => score(b) - score(a))[0];
  const deck = deckAt(p, 'terrace', location(wall, (wall.a + wall.b) / 2), Math.min(6.25, wall.b - wall.a), 2.1);
  return [deck, porch].filter((d) => !p.rooms.some((r) => intersects(d, r, -0.001)));
}
export function initialise(p) {
  p.decks ??= makeDecks(p);
  p.measures = [];
  return p;
}
function reserves(p) {
  for (const r of p.rooms) r.keepClear = [];
  for (const o of p.doors) {
    const s = matching(p, o);
    if (!s) throw Error('Проём пересекает угол. Сначала переместите дверь.');
    for (const id of [s.room, s.other].filter(Boolean)) {
      const r = p.rooms.find((r) => r.id === id);
      const side = s.vertical ? (near(r.x, s.fixed) ? 'left' : 'right') : near(r.y, s.fixed) ? 'top' : 'bottom';
      reserveDoor(r, edge(r, side), o.start, o.w);
    }
  }
}
function fits(r, f) {
  return (
    f.x >= r.x + 0.035 &&
    f.y >= r.y + 0.035 &&
    f.x + f.w <= r.x + r.w - 0.035 &&
    f.y + f.h <= r.y + r.h - 0.035 &&
    (f.levelEntry || !r.keepClear.some((o) => intersects(o, f))) &&
    !r.fixtures.some((o) => o !== f && intersects(o, f))
  );
}
function refit(p) {
  reserves(p);
  for (const r of p.rooms) {
    const pieces = r.fixtures;
    r.fixtures = [];
    for (const f of pieces) {
      if (fits(r, f)) r.fixtures.push(f);
      else if (!place(r, f.kind, f.w, f.h)) throw Error('Мебель мешает проходу. Освободите место.');
    }
  }
}
export function validate(p) {
  if (p.rooms.some((r) => Math.min(r.w, r.h) < 0.85)) throw Error('Оставьте минимум 85 см между стенами.');
  for (const d of p.decks)
    if ([...p.rooms, ...p.decks].some((r) => r !== d && intersects(r, d, -0.001)))
      throw Error('Настил пересекает другую зону.');
  for (const o of [...p.windows, ...p.doors]) {
    const s = matching(p, o);
    if (!s || o.start - s.a < 0.015 || s.b - o.start - o.w < 0.015)
      throw Error('Отступите от угла или уменьшите проём.');
  }
  quoteInput(p);
  return p;
}
export function mount(p, key, index, point, width, threshold = 0.65) {
  const old = p[key][index],
    window = key === 'windows';
  const hit = nearest(p, point, (s) => !window || s.outer);
  if (!hit || hit.dist > threshold) throw Error(window ? 'Выберите наружную стену.' : 'Укажите стену для двери.');
  const { line, center } = hit,
    w = width ?? old?.w ?? (window ? 1.2 : 0.85);
  if (w > line.b - line.a - 0.1) throw Error('Выберите более длинный участок стены.');
  const start = clamp(center - w / 2, line.a + 0.05, line.b - w - 0.05);
  const opening = {
    ...(window ? { height: 1200 } : {}),
    ...old,
    edge: line,
    start,
    w,
    entrance: !window && line.outer,
  };
  const primary = key === 'doors' && old?.entrance && p.doors.find((o) => o.entrance) === old;
  if (old) p[key][index] = opening;
  else p[key].push(opening);
  if (primary && opening.entrance) {
    const porch = p.decks.findIndex((d) => d.kind === 'porch');
    if (porch >= 0) p.decks[porch] = deckAt(p, 'porch', location(line, start + w / 2), 2.1, 1.35);
  }
  if (!window) refit(p);
}
export function addFurniture(p, id, kind) {
  const r = p.rooms.find((r) => r.id === id);
  const [, w, h] = items[kind];
  reserves(p);
  if (!place(r, kind, w, h)) throw Error('В комнате нет свободного места у стены.');
}
export function movePiece(p, id, i, pt, rotate = false) {
  const r = p.rooms.find((r) => r.id === id),
    [piece] = r.fixtures.splice(i, 1);
  if (rotate) {
    [piece.w, piece.h] = [piece.h, piece.w];
    piece.turn = !piece.turn;
  }
  const dest = rotate
    ? r
    : p.rooms.find((r) => pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h);
  if (!dest) throw Error('Поместите мебель в пределах комнаты.');
  reserves(p);
  piece.x = clamp(pt.x - piece.w / 2, dest.x + 0.09, dest.x + dest.w - piece.w - 0.09);
  piece.y = clamp(pt.y - piece.h / 2, dest.y + 0.09, dest.y + dest.h - piece.h - 0.09);
  if (!fits(dest, piece)) throw Error('Оставьте свободными проход и место другой мебели.');
  dest.fixtures.push(piece);
  return { kind: 'piece', id: dest.id, i: dest.fixtures.length - 1 };
}
export function changeGeometry(p, change) {
  const old = structuredClone(p);
  change();
  remapCuts(p, old);
  const walls = segments(p);
  for (const key of ['doors', 'windows']) {
    p[key].forEach((o) => {
      const before = matching(old, o);
      const after = walls.find(
        (s) => s.room === before.room && s.other === before.other && s.side === before.side,
      );
      if (!after || after.b - after.a < o.w + 0.06) throw Error('Перегородка упирается в проём.');
      const ratio = (o.start + o.w / 2 - before.a) / (before.b - before.a);
      o.start = clamp(after.a + ratio * (after.b - after.a) - o.w / 2, after.a + 0.04, after.b - o.w - 0.04);
      o.edge = { ...after, side: o.edge.side };
    });
  }
  for (const r of p.rooms) {
    const prev = old.rooms.find((x) => x.id === r.id);
    for (const f of r.fixtures) {
      f.x += r.x - prev.x;
      f.y += r.y - prev.y;
    }
  }
  p.decks = p.decks.map((d) => {
    const v = ['left', 'right'].includes(d.side);
    const pt = {
      x: ((d.x + (d.side === 'left' ? d.w : d.side === 'right' ? 0 : d.w / 2)) * p.w) / old.w,
      y: ((d.y + (d.side === 'top' ? d.h : d.side === 'bottom' ? 0 : d.h / 2)) * p.d) / old.d,
    };
    return deckAt(p, d.kind, pt, v ? d.h : d.w, v ? d.w : d.h);
  });
  p.area = p.rooms.reduce((a, r) => a + r.w * r.h, 0);
  refit(p);
}
export function resizeHouse(p, w, d) {
  const sx = w / p.w,
    sy = d / p.d;
  changeGeometry(p, () => {
    p.w = w;
    p.d = d;
    for (const r of p.rooms) {
      r.x *= sx;
      r.w *= sx;
      r.y *= sy;
      r.h *= sy;
    }
    if (p.extension) {
      p.extension[0] *= sx;
      p.extension[1] *= sy;
    }
    if (p.court) p.court = p.court.map((n, i) => n * (i === 2 ? sy : sx));
  });
}
export function shift(p, line, to) {
  const axis = line.vertical ? 'x' : 'y',
    r = p.rooms.find((r) => r.id === line.room);
  const sign = near(r[axis], line.fixed) ? -1 : 1;
  changeGeometry(p, () => resizeRoom(p, r.id, axis, sign * (to - line.fixed), line.fixed));
}
export function divide(p, id, axis, coordinate) {
  const r = p.rooms.find((r) => r.id === id),
    span = axis === 'x' ? 'w' : 'h';
  const n = coordinate - r[axis];
  if (Math.min(n, r[span] - n) < 1) throw Error('С каждой стороны нужен хотя бы метр.');
  for (const o of [...p.windows, ...p.doors]) {
    if (o.edge.vertical !== (axis === 'y')) continue;
    const normal = axis === 'x' ? 'y' : 'x',
      length = axis === 'x' ? 'h' : 'w';
    if (!near(o.edge.fixed, r[normal]) && !near(o.edge.fixed, r[normal] + r[length])) continue;
    if (coordinate > o.start - 0.02 && coordinate < o.start + o.w + 0.02)
      throw Error('Здесь проём. Сместите перегородку или перенесите проём.');
  }
  const other = {
    ...r,
    id: Math.max(...p.rooms.map((x) => x.id)) + 1,
    type: 'empty',
    fixtures: [],
    keepClear: [],
    [axis]: coordinate,
    [span]: r[span] - n,
  };
  r[span] = n;
  p.rooms.push(other);
  const wall = segments(p).find((s) => s.room === id && s.other === other.id);
  const width = Math.min(0.8, wall.b - wall.a - 0.15);
  p.doors.push({ edge: wall, start: wall.a + 0.08, w: width });
  other.fixtures = r.fixtures.filter((f) => f[axis] + f[span] / 2 > coordinate);
  r.fixtures = r.fixtures.filter((f) => !other.fixtures.includes(f));
  refit(p);
}
export function merge(p, line) {
  const a = p.rooms.find((r) => r.id === line.room),
    b = p.rooms.find((r) => r.id === line.other);
  if (
    !a ||
    !b ||
    !near(
      (Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x)) *
        (Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y)),
      a.w * a.h + b.w * b.h,
    )
  )
    throw Error('Объединить можно комнаты с общей стеной на всю длину.');
  p.doors = p.doors.filter((o) => {
    const s = matching(p, o);
    return !(s?.room === a.id && s.other === b.id);
  });
  if (line.vertical) {
    a.x = Math.min(a.x, b.x);
    a.w += b.w;
  } else {
    a.y = Math.min(a.y, b.y);
    a.h += b.h;
  }
  a.fixtures.push(...b.fixtures);
  p.rooms.splice(p.rooms.indexOf(b), 1);
  refit(p);
}
export function swap(p, a, b) {
  const first = p.rooms.find((r) => r.id === a),
    second = p.rooms.find((r) => r.id === b);
  [first.type, second.type] = [second.type, first.type];
  [first.name, second.name] = [second.name, first.name];
  reserves(p);
  for (const r of [first, second]) {
    r.fixtures = [];
    furnish(r);
  }
}
