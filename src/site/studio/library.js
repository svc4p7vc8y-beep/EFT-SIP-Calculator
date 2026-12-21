import approved from './approved.json' with { type: 'json' };
import { houses } from '../data.js';
import { base, catalog } from './model.js';
import { fitOpenings, furnish } from './furnished.js';

// Dimensions of the enclosed volume. Each nested strip divides the remaining rectangle in metres.
const across = (...items) => ({ axis: 'x', items });
const down = (...items) => ({ axis: 'y', items });
const row = (depth, ...items) => [depth, across(...items)];
const col = (width, ...items) => [width, down(...items)];
function subdivide(rooms, spec, x, y, w, h) {
  if (typeof spec === 'string') {
    if (spec !== 'court')
      rooms.push({ id: rooms.length + 1, type: spec, x, y, w, h, fixtures: [], keepClear: [] });
    return;
  }
  const horizontal = spec.axis === 'x';
  let remaining = horizontal ? w : h;
  for (const item of spec.items) {
    const [size, child] = Array.isArray(item) ? item : [remaining, item];
    if (size <= 0 || size > remaining + 0.0001) throw Error('Проверьте разбивку плана');
    subdivide(rooms, child, x, y, horizontal ? size : w, horizontal ? h : size);
    if (horizontal) x += size;
    else y += size;
    remaining -= size;
  }
  if (Math.abs(remaining) > 0.0001) throw Error('Незаполненная часть плана');
}
const breeze = across(
  col(4.3, [9, 'living'], 'utility'),
  col(2.6, [6.9, 'hall'], 'entry'),
  down(
    row(4.3, col(2.9, [2.2, 'bath'], 'wc'), 'master'),
    row(2.6, [4.8, 'hall'], 'wardrobe'),
    across([3.55, 'bed'], 'child'),
  ),
);
const sitePlans = {
  'lesnaya-mini': [5, 6, 'living', 'bottom', down(row(2.5, [3, 'bed'], 'bath'), 'living')],
  lotos: [
    12.15,
    8.75,
    'entry',
    'bottom',
    down(
      row(4.1, [5, 'master'], 'living'),
      across([3.7, 'bed'], col(3.2, [1.1, 'hall'], 'child'), [2.6, 'entry'], down([2.6, 'bath'], 'utility')),
    ),
  ],
  oniks: [
    7,
    8,
    'hall',
    'right',
    across(col(3.5, [5, 'living'], 'child'), down(row(2.4, [1.5, 'utility'], 'bath'), [2.35, 'hall'], 'bed')),
  ],
  ladoga: [
    10,
    7,
    'hall',
    'bottom',
    across([3.5, 'living'], col(3, [2.2, 'bath'], 'hall'), down([3.4, 'child'], 'bed')),
  ],
  briz: [14, 11, 'entry', 'bottom', breeze],
  'dom-14x11': [14, 11, 'entry', 'bottom', breeze],
  'cabin-studio': [5, 6, 'studio', 'bottom', across([3, 'studio'], down([2.4, 'bath'], 'dining'))],
  'cabin-comfort': [5, 7.5, 'living', 'bottom', down(row(3, [2.9, 'bed'], 'bath'), 'living')],
  kedr: [
    10,
    7,
    'entry',
    'bottom',
    across(
      col(4.25, [3, 'kitchen'], 'living'),
      col(2.65, row(2.15, [1.42, 'bath'], 'utility'), [2, 'hall'], 'entry'),
      down([3.5, 'bed'], 'child'),
    ),
  ],
  'kedr-plus': [
    8.75,
    12.5,
    'living',
    'bottom',
    down(
      row(3.6, [4.3, 'bed'], 'child'),
      row(5.8, [3.25, 'guest'], [2.5, 'hall'], down([3.35, 'bath'], 'store')),
      'living',
    ),
  ],
  'quiet-78': [
    10,
    7.8,
    'hall',
    'bottom',
    across([4.38, 'living'], [1.33, 'hall'], down([3, 'bed'], [1.8, 'bath'], 'child')),
  ],
  'horizon-100': [
    12.5,
    8,
    'hall',
    'right',
    down(
      row(3.4, [4.2, 'master'], [4.1, 'bed'], 'child'),
      [1.2, 'hall'],
      across([8.3, 'living'], [2.1, 'bath'], 'laundry'),
    ),
  ],
  'uyut-80': [
    10,
    8,
    'entry',
    'bottom',
    down(
      row(3.1, [3.5, 'bed'], [2.9, 'bath'], 'child'),
      [1.2, 'hall'],
      across([6.1, 'living'], [1.85, 'entry'], down([2, 'utility'], 'store')),
    ),
  ],
  'ritm-100': [
    10,
    10,
    'entry',
    'bottom',
    down(
      row(3.55, [3.25, 'master'], [2.05, 'bath'], [2.35, 'bed'], 'child'),
      [1.3, 'hall'],
      across([5.7, 'living'], col(2.15, [1.4, 'store'], 'entry'), down([1.9, 'wc'], 'utility')),
    ),
  ],
  'prostor-125': [
    12.5,
    10,
    'entry',
    'bottom',
    down(
      row(3.8, [3.6, 'master'], [2.3, 'bath'], [3.4, 'bed'], 'child'),
      [1.3, 'hall'],
      across([6.2, 'living'], col(2.1, [1.6, 'store'], 'entry'), col(1.7, [2, 'wc'], 'utility'), 'office'),
    ),
  ],
  forest: [
    12,
    7,
    'entry',
    'bottom',
    across(
      [4.8, 'living'],
      col(3.5, row(2.6, [2, 'bath'], 'utility'), [1.35, 'hall'], 'entry'),
      down([3.6, 'bed'], 'office'),
    ),
  ],
  family: [
    11,
    10,
    'entry',
    'bottom',
    down(
      row(3.45, [3.35, 'master'], [2.3, 'bath'], [1.65, 'wc'], 'child'),
      [1.25, 'hall'],
      across([4.55, 'living'], [2, 'entry'], col(1.5, [2.7, 'laundry'], 'store'), 'child'),
    ),
  ],
  pine: [
    12,
    8,
    'entry',
    'top',
    across(
      [5, 'living'],
      down(row(2.35, [1.65, 'laundry'], [2.65, 'entry'], 'bath'), [1.25, 'hall'], across([3.45, 'guest'], 'bed')),
    ),
  ],
  courtyard: [
    12,
    11,
    'entry',
    'top',
    across(
      [3.8, 'living'],
      col(4.4, row(2.4, [1.6, 'bath'], [1.4, 'entry'], 'laundry'), [1.4, 'hall'], 'court'),
      down(row(5.6, [1.15, 'hall'], 'child'), 'bed'),
    ),
  ],
  rodnik: [
    6,
    3,
    'entry',
    'bottom',
    across([2, 'lounge'], col(2, row(1.45, [1, 'shower'], 'wc'), 'entry'), 'sauna'),
  ],
  bathhouse: [
    4,
    7,
    'lounge',
    'bottom',
    down(row(2.5, [2.2, 'sauna'], 'shower'), row(1.5, [2.45, 'entry'], 'wc'), 'lounge'),
  ],
  'sauna-terrace': [8, 6, 'lounge', 'bottom', down(row(2.65, [3.2, 'sauna'], [2.6, 'shower'], 'wc'), 'lounge')],
  'sauna-sosna-24': [6, 4, 'lounge', 'bottom', across([3.4, 'lounge'], down([2.1, 'sauna'], 'shower'))],
  'sauna-taiga-24': [
    6,
    4,
    'lounge',
    'left',
    across([3, 'lounge'], down(row(1.85, [1.6, 'shower'], 'wc'), 'sauna')),
  ],
};
// Original concepts based on zoning patterns in Z500 Z273 and IZBURG Skandi 174.
const ideas = [
  ['Садовая студия', 6, 5, 'studio', 'bottom', across([4, 'studio'], down([2.2, 'bath'], 'entry'))],
  [
    'Малый двор',
    7,
    6,
    'entry',
    'bottom',
    across([3.7, 'living'], down([3.4, 'bed'], across([1.55, 'entry'], 'bath'))),
  ],
  [
    'Дача с сауной',
    8,
    6,
    'living',
    'bottom',
    across([4.15, 'living'], down(row(2.65, [2, 'bath'], 'sauna'), 'bed')),
  ],
  ['Утро у сада', 9, 6, 'hall', 'bottom', across([3.9, 'living'], [1.4, 'hall'], down([3.8, 'bed'], 'bath'))],
  [
    'Спальни по краям',
    10,
    6.5,
    'entry',
    'bottom',
    across([3.2, 'bed'], col(3.8, [4.4, 'living'], across([1.9, 'bath'], 'entry')), 'child'),
  ],
  [
    'Тихая сторона',
    9,
    8,
    'hall',
    'right',
    down(row(3.25, [4.5, 'bed'], 'child'), [1.25, 'hall'], across([5.4, 'living'], [1.9, 'bath'], 'utility')),
  ],
  [
    'Северный свет',
    10,
    8,
    'entry',
    'bottom',
    across([4.2, 'living'], col(2.35, [2.4, 'bath'], [2.25, 'hall'], 'entry'), down([4, 'master'], 'child')),
  ],
  [
    'Кабинет у сада',
    11,
    8,
    'hall',
    'left',
    down(
      row(3.3, [4, 'master'], [3.7, 'child'], 'office'),
      [1.25, 'hall'],
      across([2, 'utility'], [2.3, 'bath'], 'living'),
    ),
  ],
  [
    'Три спальни',
    10,
    9.4,
    'hall',
    'right',
    down(
      row(3.9, [3.6, 'master'], [3.2, 'child'], 'bed'),
      [1.3, 'hall'],
      across([5.9, 'living'], [2.4, 'bath'], 'store'),
    ),
  ],
  [
    'Загородный спа',
    12,
    9,
    'hall',
    'left',
    down(
      row(3.8, [3.5, 'master'], [3.45, 'child'], [2.6, 'bath'], 'sauna'),
      [1.3, 'hall'],
      across([2.3, 'utility'], [1.7, 'wc'], 'living'),
    ),
  ],
  [
    'Зимний сад',
    13,
    9,
    'entry',
    'bottom',
    across(
      [4.25, 'living'],
      col(4.95, row(3.3, [2.55, 'office'], 'bath'), [1.3, 'hall'], across([2.8, 'entry'], 'utility')),
      down([4.5, 'master'], 'child'),
    ),
  ],
  [
    'Семейный спа',
    14,
    10,
    'hall',
    'left',
    down(
      row(4.2, [4, 'master'], [3.5, 'bed'], [3.5, 'child'], 'office'),
      [1.3, 'hall'],
      across([2.2, 'sauna'], [2.4, 'bath'], [1.8, 'wc'], 'living'),
    ),
  ],
];
function custom([title, w, d, entryType, entrySide, spec], source, project) {
  const rooms = [];
  subdivide(rooms, spec, 0, 0, w, d);
  const entryRoom = rooms.find((r) => r.type === entryType);
  const area = rooms.reduce((sum, r) => sum + r.w * r.h, 0);
  const plan = { title, w, d, area, rooms, entrySide, entryRoom, source, project };
  if (project?.id === 'courtyard') plan.court = [3.8, 8.2, 3.8];
  return plan;
}
export const library = [
  ...catalog.map((_, i) => ({ ...base(i), source: 'Базовые' })),
  ...houses
    .filter((h) => h.planImage && h.id !== 'lesnaya-mini')
    .map((h) => custom([h.name, ...sitePlans[h.id]], h.type === 'bath' ? 'Бани' : 'Дома ЭФТ', h)),
  ...ideas.map((spec) => custom(spec, 'Новые')),
].map((p, i) => ({ ...p, number: approved[p.project?.id]?.number ?? i + 1 + (i >= 47 ? 1 : 0), height: 2.5 }));
const lesnayaMini = houses.find((h) => h.id === 'lesnaya-mini');
library.push({ ...custom([lesnayaMini.name, ...sitePlans[lesnayaMini.id]], 'Дома ЭФТ', lesnayaMini), number: 200, height: 2.5, decks: [] });

export function startPlan(template) {
  const p = structuredClone(template);
  const layout = approved[p.project?.id];
  if (layout) {
    const plan = { ...structuredClone(layout), project: p.project };
    plan.entryRoom = plan.rooms.find((r) => r.id === plan.entry);
    for (const r of plan.rooms) r.keepClear = [];
    return plan;
  }
  Object.assign(p, fitOpenings(p));
  for (const room of p.rooms) furnish(room);
  return p;
}
