import { houses } from './data.js';
import { estimatePlans } from './studio/estimate-plans.js';
import { interior } from './project-views.js';
import { calculateHouseEstimate } from './house-estimate.js';
import { quoteInput, limits } from './studio/model.js';

function projectPrices(house, plan) {
  if (house?.kitPrice || house?.assembledPrice) {
    return { kitPrice: house.kitPrice, assembledPrice: house.assembledPrice, quoteDate: house.quoteDate };
  }
  if (!plan || plan.diagram) return {};
  const { values, extended, elements } = quoteInput(plan);
  const quote = calculateHouseEstimate(values, extended, elements, limits);
  return quote.complete ? {
    kitPrice: Math.round(quote.kit), assembledPrice: Math.round(quote.assembled), estimated: true,
  } : {};
}

// Only public fields. The order of the main catalogue breaks ties in suggestions.
export function publicProjects(plans = estimatePlans()) {
  const byId = new Map(plans.map(p => [p.id, p]));
  const entries = [
    ...houses.map(h => ({ house: h, plan: byId.get(h.id) })),
    ...plans.filter(p => !p.project).map(plan => ({ plan })),
  ];
  return entries.map(({ house: h, plan: p }) => {
    const id = h?.id ?? p.id;
    const rawArea = h?.grossArea ?? p?.area;
    const area = rawArea && Number(rawArea.toFixed(h?.grossArea ? 1 : 2));
    const areaText = area && area.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' м²';
    const roomCount = p?.rooms?.filter(r => ['master','bed','child','guest'].includes(r.type)).length;
    const explicit = h?.tag?.match(/^(\d+) спал/);
    const bedrooms = p?.album ? p.beds : explicit ? Number(explicit[1]) : roomCount;
    const floors = p?.loft ? 1 : p?.levelCount ?? 1;
    const meta = h ? [...h.meta] : p.album ? ['≈ ' + areaText, p.levelsLabel] :
      [areaText, [p.w, p.d].map(n => n.toLocaleString('ru-RU')).join(' × ') + ' м'];
    const areaIndex = meta.findIndex(s => /м²/.test(s) && !/террас|крыльц/i.test(s));
    if (areaIndex > 0) meta.unshift(...meta.splice(areaIndex, 1));
    if (h?.scheme && areaIndex < 0 && area) meta.unshift('Эскиз ' + areaText);
    return {
      id, name: h?.name ?? p.title, number: p?.number, type: h?.type ?? 'family',
      tag: h?.tag ?? p.bedrooms ?? (bedrooms ? bedrooms + (bedrooms === 1 ? ' спальня' : bedrooms < 5 ? ' спальни' : ' спален') : 'Студия'),
      meta, area, bedrooms, floors, desc: h?.description ?? p?.desc ?? p?.idea ?? '',
      included: h?.included, ...projectPrices(h, p),
      image: h?.image ?? p.front, plan: h ? interior(h) : p.inside,
      upperPlan: p?.album && p.levelCount === 2 ? p.inside.replace(/\.webp$/, 'b.webp') : undefined,
      loft: p?.loft || undefined,
      path: '/projects/' + id + '.html',
    };
  });
}
