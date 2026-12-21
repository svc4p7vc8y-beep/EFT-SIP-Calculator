import layouts from './studio/approved.json' with { type: 'json' };
const details = {
  lotos: 'Три спальни, открытая кухня-гостиная и отдельная техкомната. Из гостиной можно выйти на террасу.',
  oniks: 'Две спальни и кухня-гостиная с выходом на террасу. Входная зона отделена от холла.',
  ladoga:
    'Две спальни справа, кухня-гостиная слева. По центру фасада расположен вход, со стороны террасы — дверь между окнами.',
  briz: 'Три спальни, гардеробная и два санузла. В техкомнату можно попасть из тамбура.',
  'cabin-studio': 'Кухня-гостиная, отдельная комната и санузел. На террасу можно выйти из общей зоны.',
  'cabin-comfort': 'Одноэтажный дом со спальней, санузлом и кухней-гостиной с выходом на боковую террасу.',
  kedr: 'Кухня и гостиная объединены. Напротив общей зоны находятся две спальни, рядом с холлом — санузел и техкомната.',
  'kedr-plus': 'Три комнаты, отдельная кладовая с дверью из холла и широкая кухня-гостиная с выходом на террасу.',
  'quiet-78': 'Две спальни разделены санузлом и котельной. Кухня-гостиная открыта в холл.',
  'horizon-100': 'Три спальни вдоль одной стороны дома. Часть холла вошла в кухню-гостиную с выходом на террасу.',
  'uyut-80': 'Спальня и детская, кухня-гостиная с открытым проходом в холл, техкомната и кладовая у входа.',
  'ritm-100': 'Три спальни, санузел при мастер-спальне и гостевой санузел. Вход в кладовую из тамбура.',
  'prostor-125':
    'Три спальни и отдельный кабинет. Кухня-гостиная объединена с частью холла, кладовая открывается в тамбур.',
  forest: 'Спальня, кабинет и гардеробная у входа. Из холла можно пройти в санузел и техкомнату.',
  family: 'Три спальни, санузел при мастер-спальне, гостевой санузел и отдельная котельная.',
  pine: 'Две комнаты, постирочная и кухня-гостиная. Выход на террасу расположен между двумя окнами.',
  courtyard:
    'Два крыла дома образуют внутренний двор. В одном крыле расположена кухня-гостиная, в другом — две спальни. У входа есть котельная.',
};
// These five original plan sheets are line drawings. Their furnished views are separate files.
const furnishedViews = {
  lotos: 'lotos-interior.png',
  oniks: 'oniks-interior.png',
  ladoga: 'ladoga-interior.png',
  briz: 'briz-interior.png',
  rodnik: 'rodnik-interior.png',
};
const fmt = (n) => Number(n.toFixed(1)).toLocaleString('ru-RU');
export function catalogProject(h) {
  if (h.usePlanImage) return h;
  const p = layouts[h.id];
  if (!p)
    return {
      ...h,
      scheme: 'eft-' + h.id + '-plan.svg',
      interior: h.id + '-interior.png',
      planNote: 'Пример зонирования. Размеры и расположение уточним под ваш участок.',
    };
  const dims = p.w.toLocaleString('ru-RU') + ' × ' + p.d.toLocaleString('ru-RU') + ' м',
    area = fmt(p.area) + ' м²';
  const [terrace, porch] = p.decks;
  const count = p.rooms.filter((r) => ['master', 'child', 'bed', 'guest'].includes(r.type)).length;
  const deck = 'Терраса ' + fmt(terrace.w * terrace.h) + ' м²';
  const rooms = [...p.summary, deck, 'Крыльцо ' + fmt(porch.w * porch.h) + ' м²'];
  const note =
    'Площадь по контуру без террасы и крыльца. Площади помещений до вычета стен. Отделка и кровля на рендере условные. Окна 1200 × 1200 мм.';
  const bath = p.source === 'Бани';
  return {
    ...h,
    interior: furnishedViews[h.id] || h.planImage,
    renderNote: 'Исходный проект. Актуальная расстановка стен и проёмов показана во вкладке «План».',
    planImage: 'eft-' + h.id + '-layout.webp',
    description:
      details[h.id] || 'Баня с комнатой отдыха, парной и душевой. Из комнаты отдыха есть выход на террасу.',
    areaLabel: area + ' · ' + dims,
    dimensions: dims,
    grossArea: p.area,
    meta: [area + ' по контуру', dims, deck],
    rooms,
    tag: bath ? 'Баня' : count === 1 ? '1 спальня' : count + ' спальни',
    included: h.included ? h.included + ' Изменения эскиза рассчитываются отдельно.' : undefined,
    highlights: [
      bath ? 'Парная и комната отдыха' : 'Кухня-гостиная с выходом на террасу',
      'Окна 1200 × 1200 мм',
      'Входное крыльцо',
    ],
    planNote: note,
  };
}
