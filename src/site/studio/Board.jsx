import { memo, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, Scan } from 'lucide-react';
import { labels, node, positionOn } from './furnished.js';
import {
  fmt,
  magnet,
  segments,
  shift,
  movePiece,
  resizeHouse,
  deckAt,
  mount,
  divide,
  swap,
  merge,
} from './edit.js';

import { drawPlan, lineElement, label, tag } from './drawing.js';
function measure(m, i) {
  const g = node('g', { class: 'st-measure' });
  tag(g, 'measure', i);
  const { a, b } = m;
  const segment = lineElement([a.x, a.y], [b.x, b.y], 'st-distance');
  g.append(segment, lineElement([a.x, a.y], [b.x, b.y], 'st-hit'));
  for (const end of ['a', 'b']) {
    const pt = m[end];
    g.append(node('circle', { cx: pt.x * 100, cy: pt.y * 100, r: 10, 'data-end': end }));
  }
  g.append(
    label(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2 - 0.12,
      fmt(Math.hypot(a.x - b.x, a.y - b.y), 3) + ' м',
      29,
      'st-reading',
    ),
  );
  return g;
}
function render(p, small, selection, show) {
  const svg = drawPlan(p, small, show);
  if (small) return svg;
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', p.title);
  const rooms = svg.querySelectorAll('.room-wall'),
    pieces = svg.querySelectorAll('.furniture-item');
  let k = 0;
  p.rooms.forEach((r, i) => {
    const rect = rooms[i];
    tag(rect, 'room', i, r.id);
    if (selection.id === r.id) rect.classList.add('st-chosen');
    r.fixtures.forEach((f, j) => tag(pieces[k++], 'piece', j, r.id));
    if (!show.names) return;
    const name =
      r.name ||
      { studio: 'Студия', wc: 'С/у', master: 'Спальня', utility: 'Техн.', shower: 'Душ', lounge: 'Отдых' }[
        r.type
      ] ||
      labels[r.type];
    const size = Math.min(30, Math.max(18, p.w * 2.4), (r.w * 156) / (name.length + 1), r.h * 23);
    const x = r.x + r.w / 2,
      y = r.y + r.h / 2;
    svg.append(
      label(x, y - 0.015, name, size),
      label(x, y + size / 100, fmt(r.w * r.h, 1) + ' м²', size * 0.87, 'st-area'),
    );
  });
  segments(p).forEach((s, i) => {
    const el = lineElement(positionOn(s, s.a), positionOn(s, s.b), 'st-hit st-wall');
    tag(el, s.outer ? 'outer' : 'wall', i);
    el.style.cursor = s.vertical ? 'ew-resize' : 'ns-resize';
    svg.append(el);
  });
  for (const key of ['windows', 'doors'])
    p[key].forEach((o, i) => {
      const el = lineElement(positionOn(o.edge, o.start), positionOn(o.edge, o.start + o.w), 'st-hit st-opening');
      tag(el, key, i);
      svg.append(el);
    });
  p.measures.forEach((m, i) => svg.append(measure(m, i)));
  if (selection.kind !== 'room')
    svg
      .querySelector(
        '[data-kind="' +
          selection.kind +
          '"][data-i="' +
          selection.i +
          '"]' +
          (selection.kind === 'piece' ? '[data-id="' + selection.id + '"]' : ''),
      )
      ?.classList.add('st-picked');
  return svg;
}
export const Thumbnail = memo(function Thumbnail({ plan }) {
  const ref = useRef();
  useLayoutEffect(() => {
    ref.current.replaceChildren(render(plan, true));
  }, [plan]);
  return <span className="st-thumb" ref={ref} />;
});

export default function Board({ plan, tool, setTool, selection, select, change, show, notify }) {
  const ref = useRef(),
    gest = useRef(),
    anchor = useRef(),
    pointers = useRef(new Map());
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const zoom = (z) => setView((old) => (z <= 1 ? { z: 1, x: 0, y: 0 } : { ...old, z: Math.min(5, z) }));
  useLayoutEffect(() => {
    ref.current.replaceChildren(render(plan, false, selection, show));
    anchor.current = null;
  }, [plan, selection, show, tool]);
  function position(e) {
    const svg = ref.current.firstChild,
      matrix = svg.getScreenCTM();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return magnet(plan, { x: pt.x / 100, y: pt.y / 100 }, Math.min(0.14, 5 / matrix.a / 100)).point;
  }
  function down(e) {
    if (e.button !== 0) return;
    const board = ref.current;
    board.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gest.current = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), view };
      return;
    }
    const el = e.target.closest('[data-kind]');
    const { kind, i, id } = el?.dataset || {};
    const start = position(e);
    gest.current = {
      start,
      kind,
      i: Number(i),
      id: Number(id),
      el,
      view,
      x: e.clientX,
      y: e.clientY,
      end: e.target.dataset.end,
    };
  }
  function move(e) {
    const g = gest.current;
    const svg = ref.current.firstChild;
    svg.querySelectorAll('.st-guide').forEach((n) => n.remove());
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (g?.pinch) {
      const [a, b] = [...pointers.current.values()];
      if (a && b) zoom((g.view.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / g.pinch);
      return;
    }
    if (!g && !['measure', 'windows', 'doors', 'split'].includes(tool)) return;
    const pt = position(e);
    if (g && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 4) g.moved = true;
    if (g?.moved && (tool === 'pan' || (!g.kind && tool === 'select'))) {
      setView({ ...view, x: g.view.x + e.clientX - g.x, y: g.view.y + e.clientY - g.y });
      return;
    }
    const guide = node('g', { class: 'st-guide' });
    if (g?.kind === 'measure' && g.end) {
      guide.append(measure({ ...plan.measures[g.i], [g.end]: pt }, -1));
    }
    if (tool === 'split' && g) {
      const r = plan.rooms.find(
        (r) => g.start.x >= r.x && g.start.x <= r.x + r.w && g.start.y >= r.y && g.start.y <= r.y + r.h,
      );
      if (r) {
        const vertical = g.moved ? Math.abs(g.start.x - pt.x) < Math.abs(g.start.y - pt.y) : r.w >= r.h;
        const a = vertical ? [g.start.x, r.y] : [r.x, g.start.y];
        const b = vertical ? [g.start.x, r.y + r.h] : [r.x + r.w, g.start.y];
        guide.append(lineElement(a, b, 'st-distance'));
      }
    }
    if (tool === 'measure' && (anchor.current || g))
      guide.append(measure({ a: anchor.current || g.start, b: pt }, -1));
    if (g?.moved && tool === 'select' && ['piece', 'deck', 'wall', 'outer', 'windows', 'doors'].includes(g.kind)) {
      const clone = g.el.cloneNode(true);
      let dx = pt.x - g.start.x,
        dy = pt.y - g.start.y;
      if (['wall', 'outer'].includes(g.kind)) {
        if (segments(plan)[g.i].vertical) dy = 0;
        else dx = 0;
      }
      clone.setAttribute('transform', 'translate(' + dx * 100 + ' ' + dy * 100 + ')');
      clone.classList.add('st-ghost');
      guide.append(clone);
    }
    guide.append(node('circle', { cx: pt.x * 100, cy: pt.y * 100, r: 9, class: 'st-dot' }));
    svg.append(guide);
  }
  function finish(e) {
    const g = gest.current;
    pointers.current.delete(e.pointerId);
    gest.current = null;
    ref.current.querySelectorAll('.st-guide').forEach((n) => n.remove());
    if (!g || g.pinch || tool === 'pan' || e.type === 'pointercancel') return;
    const pt = position(e),
      { kind, i, id, start, moved } = g;
    if (tool === 'measure') {
      if (!anchor.current && !moved) {
        anchor.current = pt;
        ref.current.firstChild.append(
          node('circle', { cx: pt.x * 100, cy: pt.y * 100, r: 9, class: 'st-dot st-origin' }),
        );
        notify('Теперь укажите вторую точку');
        return;
      }
      const a = anchor.current || start;
      anchor.current = null;
      if (Math.hypot(a.x - pt.x, a.y - pt.y) < 0.02) return;
      change((p) => {
        p.measures.push({ a, b: pt });
        return { kind: 'measure', i: p.measures.length - 1 };
      });
      return;
    }
    if (tool === 'windows' || tool === 'doors') {
      change((p) => {
        mount(p, tool, -1, pt);
        return { kind: tool, i: p[tool].length - 1 };
      });
      return;
    }
    if (tool === 'split') {
      const r = plan.rooms.find(
        (r) => start.x >= r.x && start.x <= r.x + r.w && start.y >= r.y && start.y <= r.y + r.h,
      );
      if (!r) return notify('Начните внутри комнаты');
      const axis = moved
        ? Math.abs(start.x - pt.x) < Math.abs(start.y - pt.y)
          ? 'x'
          : 'y'
        : r.w >= r.h
          ? 'x'
          : 'y';
      change((p) => {
        divide(p, r.id, axis, start[axis]);
        return { kind: 'room', id: p.rooms.at(-1).id };
      });
      return;
    }
    if (!kind) return;
    const target = { kind, i, id };
    if (tool === 'remove') {
      change((p) => removeObject(p, target));
      return;
    }
    if (tool === 'swap' && id) {
      change((p) => swap(p, selection.id, id));
      return;
    }
    if (!moved) {
      select(target);
      return;
    }
    change((p) => {
      if (kind === 'room') {
        const r = p.rooms.find((r) => pt.x > r.x && pt.x < r.x + r.w && pt.y > r.y && pt.y < r.y + r.h);
        if (r && r.id !== id) {
          swap(p, id, r.id);
          return { kind: 'room', id: r.id };
        }
        return target;
      }
      if (kind === 'piece') {
        const piece = p.rooms.find((r) => r.id === id).fixtures[i];
        return movePiece(p, id, i, {
          x: piece.x + piece.w / 2 + pt.x - start.x,
          y: piece.y + piece.h / 2 + pt.y - start.y,
        });
      }
      if (kind === 'deck') {
        const d = p.decks[i],
          v = ['left', 'right'].includes(d.side);
        p.decks[i] = deckAt(p, d.kind, pt, v ? d.h : d.w, v ? d.w : d.h);
      }
      if (kind === 'measure') {
        if (g.end) p.measures[i][g.end] = pt;
        else
          for (const a of Object.values(p.measures[i])) {
            a.x += pt.x - start.x;
            a.y += pt.y - start.y;
          }
      }
      if (kind === 'doors' || kind === 'windows') mount(p, kind, i, pt);
      if (kind === 'wall' || kind === 'outer') {
        const s = segments(p)[i];
        if (kind === 'wall') shift(p, s, s.vertical ? pt.x : pt.y);
        else {
          const dx = (pt.x - start.x) * (s.side === 'left' ? -1 : 1),
            dy = (pt.y - start.y) * (s.side === 'top' ? -1 : 1);
          resizeHouse(p, s.vertical ? p.w + dx : p.w, s.vertical ? p.d : p.d + dy);
        }
      }
      return target;
    });
  }
  return (
    <div className="st-board">
      <div
        className={'st-canvas ' + (show.furniture ? '' : 'st-hide') + ' st-' + tool}
        style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')' }}
        ref={ref}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={() => {
          if (!gest.current) ref.current.querySelectorAll('.st-guide').forEach((n) => n.remove());
        }}
      />
      <div className="st-zoom">
        <button aria-label="Приблизить" onClick={() => zoom(view.z * 1.3)}>
          <Plus />
        </button>
        <button
          aria-label="Показать целиком"
          onClick={() => {
            zoom(1);
            setTool('select');
          }}
        >
          <Scan />
        </button>
        <button aria-label="Отдалить" onClick={() => zoom(view.z / 1.3)}>
          <Minus />
        </button>
      </div>
    </div>
  );
}
export function removeObject(p, { kind, id, i }) {
  if (kind === 'piece') p.rooms.find((r) => r.id === id).fixtures.splice(i, 1);
  else if (kind === 'wall') merge(p, segments(p)[i]);
  else if (['windows', 'doors', 'deck', 'measure'].includes(kind))
    p[{ deck: 'decks', measure: 'measures' }[kind] || kind].splice(i, 1);
  else throw Error('Выберите проём, мебель, настил, замер или внутреннюю стену.');
  return { kind: 'room', id: p.rooms[0].id };
}
