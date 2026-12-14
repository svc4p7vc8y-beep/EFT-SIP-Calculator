import { quoteInput } from './model.js';
import approved from './approved.json' with { type: 'json' };
import { labels } from './furnished.js';
export function layoutInquiry(request, house, editedPlan, consent) {
  const plan = editedPlan || approved[house?.id];
  if (!plan) return request;
  if (!consent) throw new Error('Подтвердите согласие на передачу данных.');
  if (plan.diagram) return request; // Desired dimensions are in the comment, without a fictitious SIP shell.
  const { values, extended, elements } = quoteInput(plan);
  const scope = ['Сваи и обвязка', 'SIP-пол', 'SIP-стены', 'SIP-потолок', 'Кровля'];
  if (elements.some((el) => el.type === 'partition')) scope.push('Перегородки');
  if (elements.some((el) => el.type !== 'partition')) scope.push('Окна и двери');
  const notes = [request.project, request.comment].filter(Boolean).join('\n');
  return {
    format: 'eft-client-brief',
    schemaVersion: 1,
    createdAt: request.createdAt,
    customer: { name: request.name, phone: request.phone, consent: true },
    project: {
      buildingType: plan.source === 'Бани' ? 'Баня' : 'Жилой дом',
      title: plan.title,
      length: plan.w,
      width: plan.d,
      wallHeight: plan.height,
      floors: 1,
      approxArea: plan.area,
    },
    scope,
    products: request.products,
    notes,
    siteLayout: {
      version: 1,
      projectId: plan.project?.id || plan.id,
      number: plan.number,
      values,
      extended,
      elements,
      rooms: plan.rooms.map(({ id, name, type, x, y, w, h, fixtures }) => ({
        id,
        name: name || labels[type],
        type,
        x,
        y,
        w,
        h,
        fixtures,
      })),
      decks: plan.decks,
      measures: plan.measures,
      doors: plan.doors.map(({ edge, reverse, patio }) => ({
        side: edge.side,
        reverse: !!reverse,
        patio: !!patio,
      })),
    },
  };
}
