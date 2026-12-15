import { memo, useLayoutEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { asset } from '../data.js';
import AlbumDrawing from './AlbumDrawing.jsx';
import { views } from '../project-views.js';
import { catalogPlan } from './drawing.js';

const schemes = import.meta.glob('../../../public/site-assets/eft-*-plan.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});
function diagram(plan) {
  const file = '../../../public/site-assets/' + plan.project.scheme;
  const svg = new DOMParser().parseFromString(schemes[file], 'image/svg+xml').documentElement;
  const rect = svg.querySelector('rect');
  const sx = plan.w / Number(rect.getAttribute('width')),
    sy = plan.d / Number(rect.getAttribute('height'));
  // Scale the base drawing while keeping lettering proportional.
  svg.setAttribute('viewBox', [-0.34, -0.34, plan.w + 0.68, plan.d + 0.68].join(' '));
  for (const item of svg.children) {
    if (item.localName === 'text') {
      item.setAttribute('x', Number(item.getAttribute('x')) * sx);
      item.setAttribute('y', Number(item.getAttribute('y')) * sy);
      item.setAttribute('class', 'st-label');
    } else {
      item.setAttribute('transform', 'scale(' + sx + ' ' + sy + ')');
      if (item.localName === 'rect' && item !== rect) item.setAttribute('class', 'furniture-item');
    }
  }
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Схема зонирования · ' + plan.title);
  return svg;
}

const Drawing = memo(function Drawing({ plan, small = false }) {
  if (plan.album) return <span className="st-thumb"><img loading="lazy" alt="" className="album-thumb" src={asset('studio/album/' + plan.number + '-mini.webp')} /></span>;
  return <OriginalDrawing plan={plan} small={small} />;
});
function OriginalDrawing({ plan, small }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    function render() {
      el.replaceChildren(plan.diagram ? diagram(plan) : catalogPlan(plan, small));
    }
    if (!small || !window.IntersectionObserver) {
      render();
      return;
    }
    // Mount the detailed SVGs only as their cards approach the carousel viewport.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) render();
        else el.replaceChildren();
      },
      { root: el.closest('.st-track'), rootMargin: '0px 320px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [plan, small]);
  return <span className={small ? 'st-thumb' : 'st-sheet'} ref={ref} />;
}
export { Drawing };

const layers = { names: 'Подписи', furniture: 'Мебель', terrace: 'Терраса', porch: 'Крыльцо' };
export default function PlanView({ plan, show, setShow, initialView }) {
  const [view, setView] = useState(plan.album ? initialView : 2);
  const [floor, setFloor] = useState(0);
  const [zoom, setZoom] = useState(false);
  const picture = useRef();
  useLayoutEffect(() => {
    const el = picture.current;
    if (!el || !zoom) return;
    el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2);
  }, [view, zoom, floor]);
  return (
    <div className="st-stage">
      <div className="st-heading">
        <div>
          <strong>
            № {plan.number} · {plan.title}
          </strong>
        </div>
        {plan.album && plan.levelCount > 1 && view !== 0 && (
          <div className="st-views st-floors" role="group" aria-label="Этаж">
            {['1 этаж', plan.loft ? 'Антресоль' : '2 этаж'].map((name, i) => (
              <button type="button" key={i} aria-pressed={floor === i} onClick={() => setFloor(i)}>{name}</button>
            ))}
          </div>
        )}
        {(view === 2 || plan.album) && (
          <button
            className="st-magnify"
            type="button"
            aria-pressed={zoom}
            aria-label={zoom ? 'Уместить план' : 'Увеличить план'}
            title={zoom ? 'Уместить план' : 'Увеличить план'}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? <ZoomOut /> : <ZoomIn />}
          </button>
        )}
      </div>
      <div className="st-views" role="group" aria-label="Вид проекта">
        {views.map((name, i) => (
          <button type="button" key={name} aria-pressed={i === view} onClick={() => setView(i)}>
            {name}
          </button>
        ))}
      </div>
      {view === 2 ? (
        <>
          <div
            ref={picture}
            className={zoom ? 'st-picture st-large' : 'st-picture'}
            data-hidden={Object.keys(layers)
              .filter((k) => !show[k])
              .join(' ')}
          >
            {plan.album ? <AlbumDrawing plan={plan} show={show} floor={floor} key={floor} /> : <Drawing plan={plan} />}
          </div>
          <div className="st-options" role="group" aria-label="Слои плана">
            {Object.entries(layers)
              .filter(([k]) => (plan.album && k === 'terrace') || ['names', 'furniture'].includes(k) || plan.decks?.some((d) => d.kind === k))
              .map(([key, name]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={show[key]}
                    onChange={() => setShow((prev) => ({ ...prev, [key]: !prev[key] }))}
                  />
                  {name}
                </label>
              ))}
          </div>
        </>
      ) : (
        <>
          <div ref={picture} className={plan.album && zoom ? 'st-picture st-large' : 'st-picture'}>
            <img
              key={view + '-' + floor}
              src={asset(view === 0 ? plan.front : floor ? plan.inside.replace('.webp', 'b.webp') : plan.inside)}
              alt={views[view] + ' · ' + plan.title + (floor && view === 1 ? (plan.loft ? ' · антресоль' : ' · второй этаж') : '')}
            />
          </div>
          <small className="st-caption">
            {plan.album ? 'Эскизный вариант. Фасад, кровлю и расположение проёмов уточняем при проектировании.' : 'Визуализация исходного проекта. Актуальные размеры и расположение проёмов — на вкладке «План».'}
          </small>
        </>
      )}
    </div>
  );
}
