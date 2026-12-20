import homes from './album.json' with { type: 'json' };

// Keep source plans for the archive while excluding them from public selections.
const hiddenFromPublic = new Set([91, 100]); // Лилия, Хвоя
const publicHomes = homes.filter(({ number }) => !hiddenFromPublic.has(number));

export const albumPlans = publicHomes.map((p) => ({
  ...p,
  id: 'home-' + p.number,
  source: 'Альбом',
  album: true,
  diagram: true,
  front: 'studio/album/' + p.number + '-exterior.webp',
  inside: 'studio/album/' + p.number + '.webp',
  levelsLabel: p.loft ? '1 этаж с антресолью' : p.levelCount === 2 ? '2 этажа' : '1 этаж',
  bedrooms: ['Студия', '1 спальня', '2 спальни', '3 спальни', '4 спальни'][p.beds],
}));

// Catalog areas are indicative. A requested footprint is not a replacement for the
// measured floor area, especially for a loft, two floors or a non-rectangular outline.
export function albumSummary(plan, dimensions = '') {
  return [
    'Дом № ' + plan.number + ' «' + plan.title + '», ' + plan.levelsLabel + ', около ' + plan.area + ' м².',
    dimensions.trim() && 'Пожелания по размерам — ' + dimensions.trim() + '.',
    'Нужен расчёт домокомплекта и стоимости со сборкой.',
  ].filter(Boolean).join(' ');
}
