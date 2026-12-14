import { node, drawingTools, labels } from './furnished.js';
import { segments, fmt } from './edit.js';

export function createDrawing(makeNode) {
  const node = makeNode;
  const { draw } = drawingTools(node);
  function lineElement(a, b, cls) {
    return node('line', { x1: a[0] * 100, y1: a[1] * 100, x2: b[0] * 100, y2: b[1] * 100, class: cls });
  }
  function label(x, y, text, size, cls = 'st-label') {
    return node('text', { x: x * 100, y: y * 100, 'font-size': size, class: cls, 'text-anchor': 'middle' }, text);
  }
  function tag(el, kind, i, id) {
    el.setAttribute('data-kind', kind);
    el.setAttribute('data-i', i);
    if (id) el.setAttribute('data-id', id);
  }
  function deckGraphic(d, i, small) {
    const g = node('g', { class: 'st-platform' });
    tag(g, 'deck', i);
    g.setAttribute('data-deck', d.kind);
    g.append(node('rect', { x: d.x * 100, y: d.y * 100, width: d.w * 100, height: d.h * 100, rx: 3 }));
    const vertical = ['left', 'right'].includes(d.side);
    for (let k = 0.16; k < (vertical ? d.w : d.h); k += 0.16) {
      const a = vertical ? [d.x + k, d.y] : [d.x, d.y + k];
      const b = vertical ? [d.x + k, d.y + d.h] : [d.x + d.w, d.y + k];
      g.append(lineElement(a, b, 'st-board-line'));
    }
    if (!small) {
      const title = d.kind === 'porch' ? 'Крыльцо' : 'Терраса';
      const text = label(
        d.x + d.w / 2,
        d.y + d.h / 2 + 0.08,
        title,
        Math.min(25, Math.max(d.w, d.h) * 19),
        'st-deck-label',
      );
      if (vertical)
        text.setAttribute('transform', 'rotate(-90 ' + (d.x + d.w / 2) * 100 + ' ' + (d.y + d.h / 2) * 100 + ')');
      g.append(text);
    }
    return g;
  }
  function drawPlan(p, small, show) {
    const svg = draw({ ...p, segments: segments(p) }, false);
    svg.setAttribute('class', 'wall-drawing');
    const decks = show?.decks === false ? [] : p.decks;
    const left = Math.min(0, ...decks.map((d) => d.x)),
      top = Math.min(0, ...decks.map((d) => d.y));
    const right = Math.max(p.w, ...decks.map((d) => d.x + d.w)),
      bottom = Math.max(p.d + (p.extension?.[1] || 0), ...decks.map((d) => d.y + d.h));
    const pad = small ? 0.15 : 0.52;
    svg.setAttribute(
      'viewBox',
      [left - pad, top - pad, right - left + pad * 2, bottom - top + pad * 2].map((n) => n * 100).join(' '),
    );
    decks.forEach((d, i) => svg.prepend(deckGraphic(d, i, small)));
    return svg;
  }

  function catalogPlan(p, compact) {
    const svg = drawPlan(p, compact);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Эскиз проекта ' + p.title);
    if (!compact)
      for (const room of p.rooms) {
        const text =
          room.name ||
          { studio: 'Студия', wc: 'С/у', utility: 'Техкомната', lounge: 'Отдых' }[room.type] ||
          labels[room.type];
        const size = Math.min(31, p.w * 2.75, (room.w * 158) / (text.length + 1), room.h * 21);
        const x = room.x + room.w / 2,
          y = room.y + room.h / 2;
        svg.append(
          label(x, y, text, size),
          label(x, y + size / 100, fmt(room.w * room.h, 1) + ' м²', size * 0.85, 'st-area'),
        );
      }
    return svg;
  }
  return { drawPlan, catalogPlan, lineElement, label, tag };
}
export const { drawPlan, catalogPlan, lineElement, label, tag } = createDrawing(node);
