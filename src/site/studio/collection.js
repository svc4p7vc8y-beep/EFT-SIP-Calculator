import {
  fitOpenings,
  furnish,
  reserveDoor,
  contacts,
  exteriorEdges,
  edge,
  place,
} from './furnished.js';
import { initialise } from './edit.js';
// True metre-based floor plans for the second collection. A last cell fills the remainder.
const X = (...cells) => ({ axis: 'x', cells }),
  Y = (...cells) => ({ axis: 'y', cells });
const R = (d, ...cells) => [d, X(...cells)],
  C = (w, ...cells) => [w, Y(...cells)];
const B = 'bed',
  M = 'master',
  K = 'child',
  L = 'living',
  H = 'hall',
  E = 'entry',
  A = 'bath',
  U = 'utility',
  W = 'wc',
  O = 'office',
  G = 'guest',
  T = 'laundry',
  S = 'store';
const designs = [
  [
    'Иней',
    6.4,
    5,
    'bottom',
    'Студия с отдельной прихожей и нишей для хранения.',
    X([4.1, 'studio'], Y([2.1, A], [1.38, 'wardrobe'], E)),
  ],
  [
    'Маяк',
    7.2,
    5.4,
    'bottom',
    'Гостиная выходит в сад. Короткий тамбур отделяет спальню от входа.',
    X([3.9, L], Y([3.1, B], X([1.45, E], A))),
  ],
  [
    'Липа',
    6.4,
    7.2,
    'left',
    'Для узкого участка. Спальня и ванная в глубине, общая зона обращена к террасе.',
    Y(R(3.25, [3.6, M], A), R(1.35, [1.8, E], H), L),
  ],
  [
    'Тёплый ключ',
    8.4,
    6,
    'bottom',
    'Спальня рядом с ванной. Из ванной можно пройти в сауну.',
    X([4, L], Y(R(2.75, [2.45, A], 'sauna'), X([1.55, E], B))),
  ],
  [
    'Рябина',
    8.6,
    6.4,
    'bottom',
    'Спальня и детская в тихой части. Семейная ванная между комнатами.',
    Y(R(3.25, [3.2, M], [2.35, A], K), X([5.4, L], E)),
  ],
  [
    'Вереск',
    9.2,
    6.8,
    'right',
    'Две спальни в разных концах дома, центральная кухня и боковой вход.',
    X(C(3.2, [3.45, B], K), [3.65, L], Y([2.45, A], [2.3, E], U)),
  ],
  [
    'Вишня',
    8.4,
    8,
    'bottom',
    'Кухня у выхода на террасу. Пара спален соединена с прихожей коротким холлом.',
    X([3.5, L], Y(R(3.3, [2.85, B], A), [1.35, H], X([2.85, K], E))),
  ],
  [
    'Клён',
    9.6,
    7.5,
    'left',
    'Две спальни и кабинет с собственным окном. Подходит для работы из дома.',
    Y(R(3.15, [3.5, M], [3.15, K], O), [1.25, H], X([2.15, A], [1.8, U], L)),
  ],
  [
    'Залив',
    10.4,
    7.5,
    'bottom',
    'Общая зона во всю глубину дома. Постирочная рядом с ванной.',
    X(C(3.45, [3.8, M], K), C(3.05, R(2.65, [1.8, A], T), [2.25, H], E), L),
  ],
  [
    'Ольха',
    9.4,
    8.6,
    'right',
    'Три отдельные спальни с окнами во двор. Вход с узкого торца.',
    Y(R(3.4, [3.4, M], [3, K], K), [1.35, H], X([5.55, L], [2.1, A], U)),
  ],
  [
    'Морошка',
    10.2,
    8.4,
    'bottom',
    'Две спальни и небольшая гостевая. Вход между жилой и общей зонами.',
    X(C(3.5, [4.4, M], K), C(2.55, [2.65, A], [2.8, H], E), Y([3.05, G], L)),
  ],
  [
    'Ручей',
    11,
    8,
    'left',
    'Две спальни, кабинет и гостевой санузел. Широкий выход из гостиной.',
    Y(R(3.4, [3.6, M], [2.15, A], [2.85, K], O), [1.35, H], X([1.65, W], [2.1, U], L)),
  ],
  [
    'Роща',
    9,
    10,
    'top',
    'Для вытянутого участка. Вход с севера, гостиная на всю южную сторону.',
    Y(R(3.5, [3.5, M], [2, E], K), R(2.65, [2.55, A], [3.9, H], U), L),
  ],
  [
    'Сирень',
    11.4,
    8.2,
    'bottom',
    'Кухня и кабинет по краям. Входной холл с небольшим гардеробом.',
    X([4, L], C(3.65, R(2.6, [2.15, A], U), [2.65, H], X([2.1, E], 'wardrobe')), Y([4.1, M], O)),
  ],
  [
    'Поляна',
    12,
    8,
    'right',
    'Три спальни и ванная в одной линии, отдельная прачечная у входа.',
    Y(R(3.5, [3.55, M], [2.25, A], [3.15, K], B), [1.3, H], X([7.1, L], [2.5, T], U)),
  ],
  [
    'Приозёрный',
    11,
    9,
    'bottom',
    'Родительская спальня слева. Две детские в правом крыле с общей ванной.',
    X(C(3.5, [3.9, M], L), C(4, R(2.8, [2.35, A], U), [3.2, H], X([2.1, E], W)), Y([4.5, K], K)),
  ],
  [
    'Ива',
    10,
    10.2,
    'left',
    'Садовая гостиная, две спальни и отдельный кабинет для двоих.',
    Y(R(3.95, [3.6, M], [3.2, B], O), [1.4, H], X([2.5, A], [1.65, W], L)),
  ],
  [
    'Север',
    13,
    8,
    'bottom',
    'Двухстороннее освещение гостиной. Спальная часть отделена от кухни.',
    X([4.5, L], Y(R(3.35, [3.3, M], [2.2, A], B), [1.3, H], X([2.2, E], [2.25, U], K))),
  ],
  [
    'Волна',
    12,
    9,
    'right',
    'Четыре спальни с выходами в общий холл. Два санузла возле инженерной зоны.',
    Y(R(3.8, [3.35, M], [2.85, K], [2.9, K], B), [1.35, H], X([6.1, L], [2.3, A], [1.5, W], U)),
  ],
  [
    'Ясень',
    11.2,
    10,
    'bottom',
    'Три спальни, большая ванная и кладовая при входе.',
    X(C(3.75, [4.8, M], B), C(3.1, [3.1, A], [3.3, H], X([1.8, E], S)), Y([3.6, K], L)),
  ],
  [
    'Ветла',
    12.8,
    9,
    'left',
    'Три спальни и кабинет. Гостиная связана с террасой, два санузла в одном блоке.',
    Y(R(3.7, [3.65, M], [3.15, K], [3.1, B], O), [1.35, H], X([2.35, U], [1.65, W], [2.45, A], L)),
  ],
  [
    'Озёрный',
    13.2,
    9,
    'bottom',
    'Три спальни, домашняя сауна с душевой и отдельная котельная.',
    X([4.45, L], Y(R(3.75, [3.25, M], [2.8, K], K), [1.4, H], X([2.25, E], [2, U], [2.35, A], 'sauna'))),
  ],
  [
    'Каменка',
    10,
    12,
    'top',
    'Узкий фасад с входом по центру. Две тихие спальни, кабинет и отдельная прачечная.',
    Y(R(3.8, [3.65, M], [2.7, E], K), R(3.55, [3.1, O], [1.9, H], [2.65, A], T), L),
  ],
  [
    'Брусника',
    14,
    9,
    'right',
    'Две детские, спальня, гостевая и гардеробная с доступом из холла.',
    Y(
      R(3.75, [3.6, M], [3.2, K], [3.15, K], [2.3, G], 'wardrobe'),
      [1.35, H],
      X([7.65, L], [2.6, A], [1.55, W], U),
    ),
  ],
  [
    'Слобода',
    13,
    10,
    'bottom',
    'Просторная кухня-гостиная и отдельный рабочий кабинет у входа.',
    X(C(4.25, [3.6, M], L), Y(R(3.65, [3.15, K], [2.35, A], B), [1.4, H], X([2.4, E], C(2.65, [2.15, W], U), O))),
  ],
  [
    'Дубрава',
    14.8,
    9,
    'left',
    'Четыре спальни, кабинет, два санузла и светлая общая зона с двумя окнами.',
    Y(R(3.85, [3.4, M], [2.9, K], [2.9, K], [2.9, B], O), [1.35, H], X([2.4, A], [1.65, W], [2.35, U], L)),
  ],
  [
    'Усадьба',
    12.5,
    11,
    'top',
    'Родительская спальня отдельно от двух детских. Кухня-гостиная в садовой части.',
    X(C(3.9, [5, M], O), C(4.7, R(2.4, [2.55, E], U), [3.55, H], L), Y([4.15, K], [2.4, A], K)),
  ],
  [
    'Вяз',
    14,
    10,
    'bottom',
    'Два детских пространства, кабинет, гостевая и три хозяйственных помещения.',
    X([4.4, L], Y(R(4.05, [3.25, M], [3.15, K], K), [1.4, H], X([2.2, E], C(2.2, [2.7, A], U), [2.65, G], O))),
  ],
  [
    'Терем',
    15,
    9.6,
    'right',
    'Большая семья, четыре спальни и гостевая, вторая ванная и постирочная.',
    Y(
      R(3.95, [3.5, M], [2.95, K], [2.95, K], [2.85, B], G),
      [1.45, H],
      X([7, L], [2.25, A], [1.75, T], [2, U], A),
    ),
  ],
  [
    'Приволье',
    15,
    10,
    'bottom',
    'Два поколения под одной крышей. Гостевая в стороне от трёх спален, два санузла.',
    X(C(4.3, [3.8, G], L), Y(R(4.1, [3.8, M], [3.45, B], K), [1.4, H], X([2.5, E], [2.8, A], [1.8, W], U))),
  ],
];
function split(spec, x, y, w, h, rooms) {
  if (typeof spec === 'string') {
    rooms.push({ id: rooms.length + 1, x, y, w, h, type: spec, fixtures: [], keepClear: [] });
    return;
  }
  let hor = spec.axis === 'x',
    rem = hor ? w : h;
  for (const cell of spec.cells) {
    const [n, child] = Array.isArray(cell) ? cell : [rem, cell];
    if (n < 1 || n > rem + 0.001) throw Error('bad split ' + n);
    split(child, x, y, hor ? n : w, hor ? h : n, rooms);
    rem -= n;
    if (hor) x += n;
    else y += n;
  }
}
const tol = (a, b) => Math.abs(a - b) < 0.001;
const flip = { top: 'bottom', left: 'right', right: 'left', bottom: 'top' };
const inRoom = (r, d) =>
  ['left', 'top', 'right', 'bottom'].some((s) => {
    const a = edge(r, s);
    return a.vertical === d.edge.vertical && tol(a.fixed, d.edge.fixed) && a.a <= d.start && a.b >= d.start + d.w;
  });
export function neighbours(p, d) {
  return p.rooms.filter((r) => inRoom(r, d));
}
function layout([title, w, d, entrySide, idea, spec], i) {
  const rooms = [];
  split(spec, 0, 0, w, d, rooms);
  const number = i + 61,
    id = 'selection-' + number;
  const entryRoom = rooms.find((r) => r.type === E) || rooms.find((r) => r.type === H);
  const p = {
    number,
    title,
    w,
    d,
    rooms,
    height: 2.5,
    area: w * d,
    entrySide,
    entryRoom,
    idea,
    id,
    source: 'Подборка',
  };
  Object.assign(p, fitOpenings(p));
  for (const r of rooms) r.keepClear = [];
  const connections = contacts(rooms);
  for (const door of p.doors.filter((o) => !o.entrance)) {
    const target = neighbours(p, door)
      .reverse()
      .find((r) => !['hall', 'entry', 'living', 'studio'].includes(r.type));
    if (!target) continue;
    const fromHall = connections
      .filter((c) => c.other === target && [H, E].includes(c.room.type) && c.end - c.start > 1.14)
      .sort((a, b) => (b.room.type === H) - (a.room.type === H))[0];
    if (fromHall && !(p.number === 64 && target.type === 'sauna')) {
      door.edge = fromHall.edge;
      door.start = fromHall.start + 0.22 * (fromHall.end - fromHall.start - door.w);
    }
    const roomSide = door.edge.vertical
      ? tol(door.edge.fixed, target.x)
        ? 'left'
        : 'right'
      : tol(door.edge.fixed, target.y)
        ? 'top'
        : 'bottom';
    door.edge.side = [A, W, U, T, 'shower'].includes(target.type) ? flip[roomSide] : roomSide;
  }
  for (const d of p.doors)
    for (const r of neighbours(p, d)) {
      const side = d.edge.vertical
        ? tol(d.edge.fixed, r.x)
          ? 'left'
          : 'right'
        : tol(d.edge.fixed, r.y)
          ? 'top'
          : 'bottom';
      reserveDoor(r, edge(r, side), d.start, d.w);
    }
  initialise(p);
  const terrace = p.decks[0];
  const living = rooms.find((r) => [L, 'studio'].includes(r.type));
  const edges = exteriorEdges(living, contacts(rooms)).sort((a, b) => b.b - b.a - (a.b - a.a));
  const e = edges.find((e) => e.side === terrace.side);
  if (!e) throw Error(title + ' terrace');
  p.windows = p.windows.filter((v) => !(inRoom(living, v) && e.side === v.edge.side));
  const start = e.a + (e.b - e.a - 1.6) / 2;
  p.doors.push({ edge: e, start, w: 1.6, entrance: true, patio: true });
  reserveDoor(living, e, start, 1.6);
  if (!p.windows.some((o) => inRoom(living, o))) {
    const side = edges.find((q) => q.side !== e.side && q.b - q.a >= 2);
    if (side) p.windows.push({ edge: side, start: (side.a + side.b - 1.65) / 2, w: 1.65 });
    else if (e.b - e.a > 4.6) p.windows.push({ edge: e, start: e.a + 0.18, w: 1.1 });
  }
  for (const r of rooms) {
    if ([L, 'studio', M, B, K, G, O].includes(r.type)) {
      const wall = exteriorEdges(r, contacts(rooms)).find((z) => z.side === entrySide && z.b - z.a >= 2.1);
      if (wall && ![...p.windows, ...p.doors].some((g) => g.edge.side === wall.side && inRoom(r, g))) {
        const size = Math.min(r === living ? 2.25 : 1.45, wall.b - wall.a - 0.55);
        p.windows.push({ edge: wall, start: (wall.a + wall.b - size) / 2, w: size });
      }
    }
    if ([A, U, T].includes(r.type)) {
      const a = exteriorEdges(r, contacts(rooms)).find((z) => z.b - z.a > 1.25);
      if (a) p.windows.push({ edge: a, start: (a.a + a.b - 0.68) / 2, w: 0.68, high: true });
    }
    furnish(r);
    if (!r.fixtures.length && r.type === 'wardrobe') place(r, 'cabinet', 0.68, 0.32);
  }
  return p;
}
export const newPlans = designs.map(layout);
