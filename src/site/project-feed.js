import { houses } from './data.js';
import { estimatePlans } from './studio/estimate-plans.js';
import { interior } from './project-views.js';

// Only public fields. The order of the main catalogue breaks ties in suggestions.
export function publicProjects() {
  const plans = estimatePlans();
  const byId = new Map(plans.map(p => [p.id, p]));
  const entries = [
    ...houses.map(h => ({ house: h, plan: byId.get(h.id) })),
    ...plans.filter(p => !p.project).map(plan => ({ plan })),
  ];
  return entries.map(({ house: h, plan: p }) => {
    const id = h?.id ?? p.id;
    const area = h?.grossArea ?? (p && !h?.scheme ? p.area : undefined);
    const areaText = area && area.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' м²';
    const bedrooms = p?.album ? p.beds : h
      ? Number(h.tag?.match(/^(\d+) спальн/)?.[1]) || undefined
      : p.rooms.filter(r => ['master','bed','child','guest'].includes(r.type)).length;
    const meta = h ? [...h.meta] : p.album ? ['≈ ' + areaText, p.levelsLabel] :
      [areaText, [p.w, p.d].map(n => n.toLocaleString('ru-RU')).join(' × ') + ' м'];
    const areaIndex = meta.findIndex(s => /м²/.test(s) && !/террас|крыльц/i.test(s));
    if (areaIndex > 0) meta.unshift(...meta.splice(areaIndex, 1));
    return {
      id, name: h?.name ?? p.title, number: p?.number, type: h?.type ?? 'family',
      tag: h?.tag ?? p.bedrooms ?? (bedrooms ? bedrooms + (bedrooms === 1 ? ' спальня' : bedrooms < 5 ? ' спальни' : ' спален') : 'Студия'),
      meta, area, bedrooms, desc: h?.description ?? p?.desc ?? p?.idea ?? '',
      included: h?.included, kitPrice: h?.kitPrice, assembledPrice: h?.assembledPrice, quoteDate: h?.quoteDate,
      image: h?.image ?? p.front, plan: h ? interior(h) : p.inside,
      upperPlan: p?.album && p.levelCount === 2 ? p.inside.replace(/\.webp$/, 'b.webp') : undefined,
      loft: p?.loft || undefined,
      path: h ? '/projects/' + id + '.html' : '/?plan=' + id + '#house-estimate',
    };
  });
}
