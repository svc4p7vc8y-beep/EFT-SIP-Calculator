const NS = 'http://www.w3.org/2000/svg';
const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const labels = {
  sauna: 'Парная',
  shower: 'Душевая',
  lounge: 'Комната отдыха',
  kitchen: 'Кухня',
  empty: 'Комната',
  living: 'Кухня-гостиная',
  studio: 'Кухня-гостиная со спальным местом',
  bed: 'Спальня',
  master: 'Мастер-спальня',
  child: 'Детская',
  office: 'Кабинет',
  guest: 'Гостевая',
  bath: 'Санузел',
  wc: 'Гостевой санузел',
  utility: 'Техкомната',
  store: 'Кладовая',
  wardrobe: 'Гардеробная',
  laundry: 'Постирочная',
  hall: 'Холл',
  entry: 'Тамбур',
  dining: 'Столовая',
};
const routes = new Set(['hall', 'entry', 'living', 'studio', 'dining', 'lounge']);
const water = new Set(['bath', 'wc', 'laundry', 'utility']);
const daylight = new Set(['living', 'studio', 'bed', 'master', 'child', 'office', 'guest', 'dining']);

// Compact homes use one clear common route, larger plans branch from the hall.
const specimens = [
  [6, 5, 'studio', 'Студия с отдельным тамбуром'],
  [7, 5, 'side', 'Отдельная спальня, кухня вдоль стены', ['bed'], ['bath'], 2.9],
  [8, 5, 'side', 'Спальня и место для работы', ['bed'], ['bath', 'office'], 3.1],
  [7.5, 6, 'side', 'Отдельная спальня и хозяйственная кладовая', ['bed'], ['bath', 'store'], 3],
  [8, 6.25, 'front', 'Кухня-гостиная на всю ширину фасада', ['bed'], ['bath', 'wardrobe'], 2.85],
  [8.8, 6.25, 'front', 'Две спальни за общей гостиной', ['bed', 'child'], ['bath'], 2.6],
  [8, 7.5, 'front', 'Две спальни в глубине дома', ['bed', 'child'], ['bath'], 3.15],
  [9, 7, 'side', 'Семейный дом со столовой у окна', ['bed', 'child'], ['bath'], 3.55, [2.5, 2, 'left', 'dining']],
  [10, 7, 'middle', 'Две спальни и техкомната', ['bed', 'child'], ['bath', 'utility'], 0.52],
  [7.5, 10, 'rotate', 'Узкий участок, две спальни и кабинет', ['bed', 'child'], ['bath', 'office'], 0.52],
  [10, 8, 'front', 'Две спальни за коротким холлом', ['bed', 'child'], ['bath', 'utility'], 3.35],
  [
    10,
    8,
    'side',
    'Две спальни и кабинет в выступе',
    ['bed', 'child'],
    ['bath', 'utility'],
    4.25,
    [2.5, 2, 'left', 'office'],
  ],
  [10, 9, 'middle', 'Три спальни с отдельной ночной зоной', ['master', 'bed', 'child'], ['bath', 'utility'], 0.51],
  [12, 8, 'side', 'Кабинет, две спальни и техкомната', ['bed', 'child'], ['bath', 'office', 'utility'], 4.3],
  [10, 10, 'front', 'Три спальни и постирочная', ['master', 'bed', 'child'], ['bath', 'laundry'], 3.65],
  [
    12,
    8,
    'side',
    'Три спальни, столовая в выступе',
    ['master', 'bed', 'child'],
    ['bath', 'utility'],
    4.55,
    [3, 3, 'left', 'dining'],
  ],
  [11, 10, 'middle', 'Три спальни и гостевой санузел', ['master', 'bed', 'child'], ['bath', 'wc', 'utility'], 0.5],
  [
    11.5,
    10,
    'front',
    'Три спальни и отдельный кабинет',
    ['master', 'bed', 'child'],
    ['bath', 'office', 'laundry'],
    3.7,
  ],
  [
    12,
    10,
    'middle',
    'Четыре спальни и вместительный холл',
    ['master', 'bed', 'child', 'guest'],
    ['bath', 'utility'],
    0.54,
  ],
  [
    12,
    9.5,
    'side',
    'Гостиная с отдельной столовой',
    ['master', 'bed', 'child'],
    ['bath', 'wc', 'utility'],
    4.9,
    [3, 4, 'left', 'dining'],
  ],
  [
    13,
    10,
    'front',
    'Три спальни, кабинет и два санузла',
    ['master', 'bed', 'child'],
    ['bath', 'wc', 'office', 'utility'],
    4.15,
  ],
  [
    10,
    13.5,
    'rotate',
    'Четыре спальни на узком участке',
    ['master', 'bed', 'child', 'guest'],
    ['bath', 'laundry', 'wc'],
    0.53,
  ],
  [
    14,
    10,
    'side',
    'Большая гостиная и три спальни',
    ['master', 'bed', 'child'],
    ['bath', 'laundry', 'utility', 'office'],
    5.4,
  ],
  [
    13,
    10,
    'side',
    'Четыре спальни, кабинет в выступе',
    ['master', 'bed', 'child', 'guest'],
    ['bath', 'wc', 'utility'],
    5.15,
    [5, 3, 'left', 'office'],
  ],
  [
    15,
    10,
    'middle',
    'Четыре спальни, кабинет и два санузла',
    ['master', 'bed', 'child', 'guest'],
    ['bath', 'wc', 'office', 'laundry'],
    0.57,
  ],
];

function zones(specimen) {
  const [w, d, kind, title, quiet = [], service = [], parameter, extension] = specimen;
  const rooms = [];
  const add = (type, x, y, width, height) =>
    rooms.push({ type, x, y, w: width, h: height, fixtures: [], keepClear: [] });
  const row = (types, x, y, width, height, weights = types.map(() => 1)) => {
    const sum = weights.reduce((a, b) => a + b, 0);
    types.forEach((type, i) => {
      const part = (width * weights[i]) / sum;
      add(type, x, y, part, height);
      x += part;
    });
  };
  let entryRoom;
  if (kind === 'studio') {
    add('studio', 0, 0, w - 2, d);
    add('entry', w - 2, 0, 2, 2.1);
    add('bath', w - 2, 2.1, 2, d - 2.1);
    entryRoom = rooms[1];
  } else if (kind === 'side') {
    const x = parameter,
      hallY = d * (d <= 5 ? 0.36 : 0.435),
      hallDepth = 1.19;
    add('living', 0, 0, x, d);
    add('hall', x, hallY, w - x, hallDepth);
    row(service, x, 0, w - x, hallY);
    row(
      quiet,
      x,
      hallY + hallDepth,
      w - x,
      d - hallY - hallDepth,
      quiet.map((t) => (t === 'master' ? 1.21 : 1)),
    );
    entryRoom = rooms[0];
  } else if (kind === 'front') {
    const dayDepth = parameter,
      hallDepth = 1.23;
    add('living', 0, 0, w, dayDepth);
    add('hall', 0, dayDepth, w, hallDepth);
    const lowerDepth = d - dayDepth - hallDepth;
    const reserve = service.length === 1 ? 1.8 : Math.max(1.6 * service.length, w * 0.34);
    row(
      quiet,
      0,
      dayDepth + hallDepth,
      w - reserve,
      lowerDepth,
      quiet.map((t) => (t === 'master' ? 1.2 : 1)),
    );
    row(service, w - reserve, dayDepth + hallDepth, reserve, lowerDepth);
    entryRoom = rooms[0];
  } else {
    const rotated = kind === 'rotate',
      width = rotated ? d : w,
      depth = rotated ? w : d;
    const hallDepth = 1.24,
      hallY = (depth - hallDepth) * 0.49;
    const dayWidth = width * parameter;
    add('living', 0, 0, dayWidth, hallY);
    row(
      service,
      dayWidth,
      0,
      width - dayWidth,
      hallY,
      service.map((t) => (t === 'office' ? 1.35 : 1)),
    );
    add('hall', 0, hallY, width, hallDepth);
    row(
      quiet,
      0,
      hallY + hallDepth,
      width,
      depth - hallY - hallDepth,
      quiet.map((t) => (t === 'master' ? 1.21 : 1)),
    );
    entryRoom = rooms.find((r) => r.type === 'hall');
    if (rotated) for (const room of rooms) [room.x, room.y, room.w, room.h] = [room.y, room.x, room.h, room.w];
  }
  if (extension) {
    const [width, depth, side, type] = extension;
    add(type, side === 'left' ? 0 : w - width, d, width, depth);
  }
  rooms.forEach((room, index) => (room.id = index + 1));
  return { w, d, title, rooms, entryRoom, extension, area: w * d + (extension ? extension[0] * extension[1] : 0) };
}

function edge(room, side) {
  const vertical = side === 'left' || side === 'right';
  return {
    side,
    vertical,
    fixed: vertical ? room.x + (side === 'right' ? room.w : 0) : room.y + (side === 'bottom' ? room.h : 0),
    a: vertical ? room.y : room.x,
    b: vertical ? room.y + room.h : room.x + room.w,
  };
}
const sides = ['top', 'right', 'bottom', 'left'];
const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
function contacts(rooms) {
  const items = [];
  for (const room of rooms)
    for (const side of sides) {
      const a = edge(room, side);
      for (const other of rooms) {
        if (other === room) continue;
        const b = edge(other, opposite[side]);
        if (Math.abs(a.fixed - b.fixed) > 0.001) continue;
        const start = Math.max(a.a, b.a),
          end = Math.min(a.b, b.b);
        if (end - start > 0.001) items.push({ room, other, edge: a, start, end });
      }
    }
  return items;
}
function exteriorEdges(room, adjacent) {
  return sides.flatMap((side) => {
    const line = edge(room, side);
    const covered = adjacent
      .filter((a) => a.room === room && a.edge.side === side)
      .sort((a, b) => a.start - b.start);
    const spans = [];
    let cursor = line.a;
    for (const item of covered) {
      if (item.start > cursor + 0.001) spans.push({ ...line, a: cursor, b: item.start });
      cursor = Math.max(cursor, item.end);
    }
    if (line.b > cursor + 0.001) spans.push({ ...line, a: cursor });
    return spans;
  });
}
function positionOn(line, along, inset = 0) {
  const inside = line.side === 'top' || line.side === 'left' ? inset : -inset;
  return line.vertical ? [line.fixed + inside, along] : [along, line.fixed + inside];
}
function reserveDoor(room, line, start, width) {
  const [x1, y1] = positionOn(line, start - 0.04, 0);
  const [x2, y2] = positionOn(line, start + width + 0.04, Math.min(0.85, width));
  room.keepClear.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
}
function fitOpenings(plan) {
  const { rooms, entryRoom } = plan;
  const adjacency = contacts(rooms);
  const doors = [],
    windows = [];
  const access = new Set([entryRoom]);
  const availableEntry = exteriorEdges(entryRoom, adjacency)
    .filter((e) => e.b - e.a >= 1)
    .sort((a, b) => b.b - b.a - (a.b - a.a));
  const entry = availableEntry.find((e) => e.side === plan.entrySide) || availableEntry[0];
  const outsideStart = entry.a + (entry.b - entry.a - 0.9) * 0.22;
  doors.push({ edge: entry, start: outsideStart, w: 0.9, entrance: true });
  reserveDoor(entryRoom, entry, outsideStart, 0.9);
  while (access.size < rooms.length) {
    const choices = adjacency.filter((a) => access.has(a.room) && !access.has(a.other) && a.end - a.start >= 0.75);
    choices.sort((a, b) => {
      const rank = (c) =>
        (routes.has(c.room.type)
          ? 100
          : c.room.type === 'bed' || c.room.type === 'master' || c.room.type === 'child'
            ? 0
            : 20) +
        (routes.has(c.other.type) ? 40 : 0) +
        (c.end - c.start);
      return rank(b) - rank(a);
    });
    const choice = choices[0];
    if (!choice) break;
    const { edge: line, room, other, start, end } = choice;
    const width = Math.min(0.86, end - start - 0.12);
    const margin = end - start - width;
    const attempts = [0.22, 0.76, 0.5].map((f) => start + margin * f);
    const fits = (offset) =>
      doors.every(
        (door) =>
          !(
            door.edge.vertical === line.vertical &&
            Math.abs(door.edge.fixed - line.fixed) < 0.001 &&
            offset < door.start + door.w &&
            offset + width > door.start
          ),
      );
    const offset = attempts.find(fits) ?? attempts[0];
    doors.push({ edge: line, start: offset, w: width });
    reserveDoor(room, line, offset, width);
    reserveDoor(other, edge(other, opposite[line.side]), offset, width);
    access.add(other);
  }
  for (const room of rooms.filter((r) => daylight.has(r.type))) {
    const available = exteriorEdges(room, adjacency).sort((a, b) => b.b - b.a - (a.b - a.a));
    for (const line of available) {
      const width = Math.min(room.type === 'living' ? 2.1 : 1.5, line.b - line.a - 0.35);
      if (width < 0.65) continue;
      const starts = [0.52, 0.78, 0.23].map((f) => line.a + (line.b - line.a - width) * f);
      const start = starts.find((p) =>
        doors.every(
          (d) =>
            d.edge.vertical !== line.vertical ||
            Math.abs(d.edge.fixed - line.fixed) > 0.001 ||
            p >= d.start + d.w + 0.1 ||
            p + width <= d.start - 0.1,
        ),
      );
      if (start === undefined) continue;
      windows.push({ edge: line, start, w: width });
      break;
    }
  }
  return { doors, windows, connected: access.size };
}

function intersects(a, b, clearance = 0.035) {
  return (
    a.x + a.w + clearance > b.x &&
    b.x + b.w + clearance > a.x &&
    a.y + a.h + clearance > b.y &&
    b.y + b.h + clearance > a.y
  );
}
function place(room, kind, width, height, order = sides) {
  const gap = 0.11;
  for (const side of order) {
    const line = edge(room, side);
    const length = line.b - line.a;
    for (const rotated of [false, true]) {
      const along = rotated ? height : width,
        depth = rotated ? width : height;
      if (length < along + 2 * gap || (line.vertical ? room.w : room.h) < depth + 2 * gap) continue;
      for (const proportion of [0, 0.5, 1, 0.25, 0.75]) {
        const offset = line.a + gap + (length - along - 2 * gap) * proportion;
        const [x1, y1] = positionOn(line, offset, gap);
        const [x2, y2] = positionOn(line, offset + along, depth + gap);
        const fixture = {
          kind,
          x: Math.min(x1, x2),
          y: Math.min(y1, y2),
          w: Math.abs(x2 - x1),
          h: Math.abs(y2 - y1),
          turn: line.vertical !== rotated,
        };
        if (
          room.keepClear.some((other) => intersects(other, fixture)) ||
          room.fixtures.some((other) => intersects(other, fixture))
        )
          continue;
        room.fixtures.push(fixture);
        return fixture;
      }
    }
  }
  return null;
}
function furnish(room) {
  const is = (...types) => types.includes(room.type);
  if (is('sauna')) {
    place(room, 'cabinet', 1.55, 0.62);
    place(room, 'utility', 0.52, 0.52);
  } else if (is('shower')) place(room, 'shower', 0.78, 0.78);
  else if (is('kitchen')) place(room, 'kitchen', 2.05, 0.62);
  else if (is('lounge')) {
    place(room, 'sofa', 1.7, 0.8);
    place(room, 'table', 0.9, 0.6);
  } else if (is('living', 'studio')) {
    const kitchen = place(room, 'kitchen', room.w * room.h < 21 ? 2.15 : 2.65, 0.62);
    place(room, is('studio') ? 'sofaBed' : 'sofa', is('studio') ? 1.95 : 2.2, 0.92, [
      'bottom',
      'right',
      'left',
      'top',
    ]);
    place(room, 'table', room.w * room.h < 20 ? 0.92 : 1.32, 0.77, ['right', 'bottom', 'left', 'top']);
    if (kitchen && room.w * room.h >= 27) place(room, 'tv', 1.25, 0.34, ['left', 'right', 'top', 'bottom']);
  } else if (is('dining')) {
    place(room, 'table', 1.5, 0.85);
    place(room, 'cabinet', 1.2, 0.44);
  } else if (is('bed', 'master', 'child', 'guest')) {
    const single = is('child', 'guest') || room.w * room.h < 8;
    const bed = place(room, 'bed', single ? 0.95 : 1.55, 2.02, ['bottom', 'top', 'right', 'left']);
    if (!bed && !single) place(room, 'bed', 0.95, 2.02, ['bottom', 'top', 'right', 'left']);
    place(room, 'cabinet', single ? 1.05 : 1.4, 0.56, ['top', 'left', 'right', 'bottom']);
    if (is('child') && room.w * room.h >= 9) place(room, 'desk', 1, 0.52, ['left', 'right', 'top', 'bottom']);
  } else if (is('office')) {
    place(room, 'desk', 1.25, 0.58);
    place(room, 'cabinet', 0.9, 0.42);
  } else if (is('bath', 'wc')) {
    if (is('bath')) place(room, 'shower', 0.88, 0.88);
    place(room, 'wc', 0.42, 0.67);
    place(room, 'sink', 0.5, 0.46);
  } else if (is('laundry')) {
    place(room, 'washer', 0.62, 0.63);
    place(room, 'cabinet', 1, 0.5);
  } else if (is('utility')) {
    place(room, 'utility', 0.72, 0.62);
    place(room, 'cabinet', 0.9, 0.44);
  } else if (is('store', 'wardrobe', 'entry')) {
    place(room, 'cabinet', 1.05, 0.43);
  }
}

function node(tag, attrs, text) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}
function drawingTools(node) {
  const SCALE = 100;
  function rect(x, y, w, h, className, round = 0) {
    return node('rect', {
      x: x * SCALE,
      y: y * SCALE,
      width: w * SCALE,
      height: h * SCALE,
      rx: round * SCALE,
      class: className,
    });
  }
  function line(x1, y1, x2, y2, className) {
    return node('line', { x1: x1 * SCALE, y1: y1 * SCALE, x2: x2 * SCALE, y2: y2 * SCALE, class: className });
  }
  function furniture(fixture) {
    const { x, y, w, h, kind, turn } = fixture;
    const g = node('g', { class: 'furniture-item' });
    const wet = ['shower', 'wc', 'sink', 'washer', 'utility'].includes(kind);
    g.append(rect(x, y, w, h, `fixture${wet ? ' fixture-water' : ''}`, 0.038));
    const detail = (u, v, a, b) => g.append(rect(x + w * u, y + h * v, w * a, h * b, 'fixture', 0.015));
    const oval = (u, v, a, b) =>
      g.append(
        node('ellipse', {
          cx: (x + w * u) * SCALE,
          cy: (y + h * v) * SCALE,
          rx: w * a * SCALE,
          ry: h * b * SCALE,
          class: 'fixture fixture-water',
        }),
      );
    if (kind === 'bed') {
      const longY = h > w;
      if (longY) {
        detail(0.08, 0.06, 0.36, 0.19);
        detail(0.56, 0.06, 0.36, 0.19);
        detail(0.07, 0.32, 0.86, 0.6);
      } else {
        detail(0.06, 0.08, 0.19, 0.36);
        detail(0.06, 0.56, 0.19, 0.36);
        detail(0.32, 0.07, 0.6, 0.86);
      }
    } else if (kind === 'kitchen') {
      const longX = w > h;
      if (longX) {
        detail(0.12, 0.18, 0.18, 0.61);
        detail(0.63, 0.18, 0.23, 0.61);
        g.append(line(x + w * 0.52, y, x + w * 0.52, y + h, 'fixture-line'));
      } else {
        detail(0.18, 0.12, 0.61, 0.18);
        detail(0.18, 0.63, 0.61, 0.23);
        g.append(line(x, y + h * 0.52, x + w, y + h * 0.52, 'fixture-line'));
      }
      for (const along of [0.69, 0.8])
        for (const across of [0.34, 0.66])
          g.append(
            node('circle', {
              cx: (x + w * (longX ? along : across)) * SCALE,
              cy: (y + h * (longX ? across : along)) * SCALE,
              r: 4,
              class: 'fixture-line',
            }),
          );
    } else if (kind === 'sofa' || kind === 'sofaBed') {
      detail(0.14, 0.18, 0.72, 0.67);
      if (turn) g.append(line(x + w * 0.25, y + h / 2, x + w * 0.75, y + h / 2, 'fixture-line'));
      else g.append(line(x + w / 2, y + h * 0.25, x + w / 2, y + h * 0.75, 'fixture-line'));
    } else if (kind === 'table') {
      if (w >= h) {
        detail(0.12, 0.06, 0.24, 0.19);
        detail(0.64, 0.74, 0.24, 0.19);
      } else {
        detail(0.06, 0.12, 0.19, 0.24);
        detail(0.74, 0.64, 0.19, 0.24);
      }
    } else if (kind === 'shower') {
      g.append(
        line(x + 0.06, y + 0.06, x + w - 0.06, y + h - 0.06, 'fixture-line'),
        line(x + w - 0.06, y + 0.06, x + 0.06, y + h - 0.06, 'fixture-line'),
      );
      oval(0.5, 0.5, 0.07, 0.07);
    } else if (kind === 'wc') {
      if (w < h) {
        detail(0.08, 0.04, 0.84, 0.22);
        oval(0.5, 0.6, 0.34, 0.31);
      } else {
        detail(0.04, 0.08, 0.22, 0.84);
        oval(0.6, 0.5, 0.31, 0.34);
      }
    } else if (wet) {
      oval(0.5, 0.52, 0.32, 0.32);
    } else if (kind === 'cabinet') {
      g.append(line(x + w / 2, y, x + w / 2, y + h, 'fixture-line'));
    }
    return g;
  }
  function draw(plan, large) {
    const { w, d, rooms, extension, title, doors, windows } = plan;
    const margin = large ? 0.65 : 0.12;
    const svg = node('svg', {
      viewBox: `${-100 * margin} ${-100 * margin} ${100 * (w + 2 * margin)} ${100 * (d + (extension?.[1] || 0) + 2 * margin)}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: large ? 'img' : 'presentation',
      'aria-label': large ? title : '',
    });
    for (const room of rooms) {
      const classification = routes.has(room.type)
        ? room.type === 'hall' || room.type === 'entry'
          ? 'route'
          : 'social'
        : water.has(room.type)
          ? 'water'
          : 'private';
      svg.append(rect(room.x, room.y, room.w, room.h, `room-wall room-${classification}`));
      for (const piece of room.fixtures) svg.append(furniture(piece));
      if (large)
        svg.append(
          node('text', { x: (room.x + 0.19) * SCALE, y: (room.y + 0.22) * SCALE, class: 'room-index' }, room.id),
        );
    }
    if (plan.segments) {
      for (const s of plan.segments) {
        const [x1, y1] = positionOn(s, s.a),
          [x2, y2] = positionOn(s, s.b);
        svg.append(line(x1, y1, x2, y2, s.outer ? 'shell-line' : 'partition-line'));
      }
    }
    for (const aperture of windows) {
      const { edge: boundary, start, w: width } = aperture;
      const [a, b] = positionOn(boundary, start),
        [c, d] = positionOn(boundary, start + width);
      svg.append(line(a, b, c, d, 'window-gap'));
    }
    for (const aperture of doors) {
      const { edge: boundary, start, w: width, entrance } = aperture;
      const hinge = aperture.reverse ? start + width : start;
      const [a, b] = positionOn(boundary, hinge),
        [c, d] = positionOn(boundary, aperture.reverse ? start : start + width);
      svg.append(line(a, b, c, d, 'door-gap'));
      const [x, y] = positionOn(boundary, hinge, width);
      const sweep = (c - a) * (y - b) - (d - b) * (x - a) > 0 ? 1 : 0;
      svg.append(
        node('path', {
          class: 'swing',
          d: `M${c * SCALE} ${d * SCALE} A${width * SCALE} ${width * SCALE} 0 0 ${sweep} ${x * SCALE} ${y * SCALE}`,
        }),
      );
      svg.append(line(a, b, x, y, 'fixture-line'));
      if (large && entrance) {
        const [lx, ly] = positionOn(boundary, start + width / 2, -0.29);
        svg.append(
          node(
            'text',
            {
              x: lx * SCALE,
              y: ly * SCALE,
              'text-anchor': 'middle',
              'dominant-baseline': 'middle',
              class: 'entry-label',
            },
            boundary.side === 'top'
              ? '↓'
              : boundary.side === 'bottom'
                ? '↑'
                : boundary.side === 'left'
                  ? '→'
                  : '←',
          ),
        );
      }
    }
    return svg;
  }

  return { draw, furniture };
}
const { draw, furniture } = drawingTools(node);
export {
  drawingTools,
  specimens,
  zones,
  fitOpenings,
  furnish,
  draw,
  labels,
  contacts,
  node,
  positionOn,
  exteriorEdges,
  reserveDoor,
  intersects,
  edge,
  place,
  furniture,
};
