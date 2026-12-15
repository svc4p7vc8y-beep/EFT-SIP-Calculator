import { albumPlans } from './album.js';
import { houses } from '../data.js';
import { interior } from '../project-views.js';
import { library, startPlan } from './library.js';
import { newPlans } from './collection.js';
import { initialise, resizeHouse, validate } from './edit.js';
import { limits } from './model.js';

// Auxiliary diagrams use the metre spans of the base rectangles in eft-*-plan.svg.
// They have no SIP bill of materials, so carry them as requests for individual pricing.
const spans = {
  garage: [6, 6],
  workshop: [6, 4],
  carport: [8, 6],
  'garden-store': [5, 3],
  extension: [7, 4],
  'winter-garden': [6, 4],
};

export function estimatePlans() {
  const original = library.map((t) => initialise(startPlan(t)));
  const concepts = original.filter((p) => !p.project);
  const extras = houses
    .filter((h) => h.scheme)
    .map((project, i) => {
      const [w, d] = spans[project.id];
      return {
        project,
        number: 'П' + (i + 1),
        title: project.name,
        source: 'Постройки',
        w,
        d,
        area: w * d,
        diagram: true,
      };
    });
  return [
    ...original.filter((p) => p.project),
    ...albumPlans,
    ...newPlans,
    ...concepts.filter((p) => p.source === 'Новые'),
    ...concepts.filter((p) => p.source === 'Базовые'),
    ...extras,
  ].map((p) => p.album ? p : ({
    ...p,
    id: p.project?.id || p.id || 'sketch-' + p.number,
    front: p.project?.image || 'studio/front-' + p.number + '.webp',
    inside: p.project ? interior(p.project) : 'studio/inside-' + p.number + '.webp',
  }));
}

// Always resize from the original, so successive changes never accumulate rounding or refitting.
export function sizedPlan(base, w, d, height = base.height) {
  if (base.album) throw Error('Размеры для этих домов уточняет специалист.');
  for (const [key, n] of Object.entries({ length: w, width: d, ...(!base.diagram && { height }) })) {
    const { min, max } = limits[key];
    if (!Number.isFinite(n) || n < min || n > max)
      throw Error('Допустимый диапазон от ' + min + ' до ' + max + ' м.');
  }
  if (base.diagram) return { ...base, w, d, area: w * d };
  const p = structuredClone(base);
  p.height = height;
  if (w !== base.w || d !== base.d) resizeHouse(p, w, d);
  return validate(p);
}
